/**
 * FlowerConstellation.js
 * Core math model for a Flower Constellation.
 * Ported from FlowerConstellation.java (Mortari, Wilkins, Bruccoleri 2003-2007).
 *
 * All angles stored internally in RADIANS.
 */

import {
  MU_EARTH, RE, TS, J2, HPMIN, TWO_PI,
  modulo, gcd, gast, dateToJulian,
} from './AstroConstants.js';
import { Rotation } from './Rotation.js';
import { OrbitalElements } from './OrbitalElements.js';
import { FlowerSatellite } from './FlowerSatellite.js';

const FOUR_PI2  = 4 * Math.PI * Math.PI;
const ONE_THIRD = 1 / 3;
const FILE_VER  = 2.717;

export class FlowerConstellation {
  /**
   * @param {object} opts
   */
  constructor(opts = {}) {
    this.petals      = opts.petals      ?? 2;
    this.periods     = opts.periods     ?? 1;
    this.hp          = opts.hp          ?? 600.0;
    this.incl        = opts.incl        ?? 0.0;
    this.w           = opts.w           ?? (3 * Math.PI / 2);

    const defaultNsat = this.petals + 1;
    this.nsat        = opts.nsat        ?? defaultNsat;
    this.phaseNum    = opts.phaseNum    ?? 1;
    this.phaseDen    = opts.phaseDen    ?? this.nsat;
    this.phasingStep = opts.phasingStep ?? 0;
    this.rangeRAAN   = opts.rangeRAAN   ?? TWO_PI;
    this.startRAAN   = opts.startRAAN   ?? 0.0;
    this.M0          = opts.M0          ?? 0.0;
    this.azimuth     = opts.azimuth     ?? 0.0;
    this.colatitude  = opts.colatitude  ?? 0.0;
    this.notes       = opts.notes       ?? '';
    this.fileName    = opts.fileName    ?? null;
    this.simDate     = opts.simDate     ?? null;
    this.planet      = opts.planet      ?? FlowerConstellation.EARTH;

    // Derived (populated by evalOrbit)
    this.T          = 0;
    this.a          = 0;
    this.e          = 0;
    this.sma        = 0;
    this.meanMotion = 0;
    this.vnode      = null;
    this.vma        = null;
    this.sats       = null;
    this.modified   = true;
  }

  static get EARTH() {
    return { mu: MU_EARTH, R: RE, rotationPeriod: TS };
  }

  // ── Static factories ───────────────────────────────────────────────────────

  static fromDegrees(Np, Nd, hp, inclDeg, wDeg, planet) {
    return new FlowerConstellation({
      petals: Np, periods: Nd, hp,
      incl: inclDeg * Math.PI / 180,
      w:    wDeg    * Math.PI / 180,
      planet,
    });
  }

  static fromDegreesFull(Np, Nd, hp, inclDeg, wDeg, RAAN0deg, M0deg, planet) {
    return new FlowerConstellation({
      petals: Np, periods: Nd, hp,
      incl:      inclDeg  * Math.PI / 180,
      w:         wDeg     * Math.PI / 180,
      startRAAN: RAAN0deg * Math.PI / 180,
      M0:        M0deg    * Math.PI / 180,
      planet,
    });
  }

  // ── J2-compatible SMA ─────────────────────────────────────────────────────

  static compatibleSMA(Np, Nd, ecc, inc, niter = 3) {
    const EarthSpinRate = 7.2921158553e-5;
    const mu  = MU_EARTH;
    const Req = RE;

    const n   = EarthSpinRate * Np / Nd;
    const a0  = Math.pow(mu / (n * n), ONE_THIRD);

    const sini = Math.sin(inc);
    const cosi = Math.cos(inc);
    const ume2 = 1 - ecc * ecc;
    const cost = 0.75 * J2 * (Req * Req) / (ume2 * ume2);
    const Cm   = cost * (2 - 3 * sini * sini) * Math.sqrt(ume2);
    const CO   = -2 * cost * cosi;
    const Cw   = cost * (5 * cosi * cosi - 1);
    const Cn   = Np * CO + Nd * Cw;
    const c_0  = Cn + Nd * Cm;

    let sma = a0;
    for (let k = 0; k < niter; k++) {
      const a2 = sma * sma;
      const a4 = a2 * a2;
      const f  = Np * EarthSpinRate * a4 - n * (Nd * a2 + Cn) * (a2 + Cm);
      const df = (3 * Nd * a4 + 7 * c_0 * a2 + 11 * Cm * Cn) * n / (2 * sma);
      sma = sma - f / df;
    }
    return sma;
  }

  // ── Core orbit evaluation ─────────────────────────────────────────────────

  evalOrbit() {
    const { mu, R } = this._planetParams();

    this.T = (this.periods * Math.abs(this.planet.rotationPeriod)) / this.petals;
    this.a = Math.pow((mu * this.T * this.T) / FOUR_PI2, ONE_THIRD);

    if (this.a < R + HPMIN) {
      throw new Error(
        `Orbit too low (a=${this.a.toFixed(1)} km). Increase Nd or decrease Np.`
      );
    }
    if (this.hp > this.a - R) {
      throw new Error('Perigee altitude > apogee altitude — increase Np or reduce hp.');
    }

    this.meanMotion = Math.sqrt(mu / (this.a * this.a * this.a));
    this.e   = 1 - (R + this.hp) / this.a;
    this.sma = FlowerConstellation.compatibleSMA(
      this.petals, this.periods, this.e, this.incl, 3
    );

    const stepRAAN = this.rangeRAAN * this.phaseNum / this.phaseDen;
    const stepM    = -stepRAAN * (this.petals / this.periods)
                     - (this.phasingStep / this.periods) * TWO_PI;

    this.vnode = new Float64Array(this.nsat);
    this.vma   = new Float64Array(this.nsat);
    this.vnode[0] = this.startRAAN;
    this.vma[0]   = this.M0;

    for (let i = 0; i < this.nsat - 1; i++) {
      this.vnode[i + 1] = modulo(this.vnode[i] + stepRAAN, TWO_PI);
      this.vma  [i + 1] = modulo(this.vma[i]   + stepM,   TWO_PI);
    }
  }

  createSatellites() {
    const { mu, R } = this._planetParams();
    this.sats = [];
    for (let i = 0; i < this.nsat; i++) {
      const oe = new OrbitalElements(
        this.incl, this.vnode[i], this.w, this.vma[i],
        this.e, R + this.hp, mu
      );
      this.sats.push(new FlowerSatellite(oe, `Sat-${i}`));
    }
  }

  // ── Kepler solver ─────────────────────────────────────────────────────────

  kepler(M) {
    let E = M;
    const EPS = 1e-6;
    for (let k = 0; k < 100; k++) {
      const dE = (M - E + this.e * Math.sin(E)) / (1 - this.e * Math.cos(E));
      E += dE;
      if (Math.abs(dE) < EPS) break;
    }
    return E;
  }

  trueAnomaly(E) {
    return 2 * Math.atan2(
      Math.sqrt(1 + this.e) * Math.tan(E / 2),
      Math.sqrt(1 - this.e)
    );
  }

  // ── Position helpers ──────────────────────────────────────────────────────

  position(i, t) {
    const p  = this.a * (1 - this.e * this.e);
    const nu = this.trueAnomaly(this.kepler(this.vma[i] + this.meanMotion * t));
    return p / (1 + this.e * Math.cos(nu));
  }

  /**
   * One point on the relative (ECEF) petal orbit at time t [s].
   */
  pointOnRelOrbit(t) {
    const SAT = 0;
    const p   = this.a * (1 - this.e * this.e);
    const we  = TWO_PI / Math.abs(this.planet.rotationPeriod);

    const M  = this.vma[SAT] + this.meanMotion * t;
    const nu = this.trueAnomaly(this.kepler(M));
    const r  = p / (1 + this.e * Math.cos(nu));

    const pos0 = [r * Math.cos(nu), r * Math.sin(nu), 0];

    const ro  = Rotation.getEuler313(this.vnode[SAT], this.incl, this.w);
    const roT = ro.getTranspose();
    const re  = new Rotation(we * t, Rotation.Z_AXIS);
    const rm  = Rotation.mul(re, roT);

    const m   = rm.getRotMatrix();
    const pos = [0, 0, 0];
    for (let k = 0; k < 3; k++)
      for (let j = 0; j < 3; j++)
        pos[k] += m[k][j] * pos0[j];

    return { x: pos[0], y: pos[1], z: pos[2] };
  }

  // ── Ground track (ECEF petal curve) ──────────────────────────────────────

  /**
   * Build the petal ground-track geometry with adaptive refinement.
   * @returns {Float32Array} flat XYZ [km]
   */
  getPetalOrbitPoints(baseSteps = 200, maxSegLen2 = 150000) {
    const Tr = this.periods * Math.abs(this.planet.rotationPeriod);
    const dt = Tr / (baseSteps * this.periods);
    const pts = [];

    let ptOld = this.pointOnRelOrbit(0);
    pts.push(ptOld.x, ptOld.y, ptOld.z);

    for (let t = dt; t <= Tr + 1e-9; t += dt) {
      const ptNew = this.pointOnRelOrbit(Math.min(t, Tr));
      this._refineCurve(ptOld, ptNew, t - dt, Math.min(t, Tr), dt, pts, maxSegLen2);
      ptOld = ptNew;
    }
    return new Float32Array(pts);
  }

  _refineCurve(p1, p2, t1, t2, dt, pts, maxSegLen2) {
    const dx = p1.x - p2.x, dy = p1.y - p2.y, dz = p1.z - p2.z;
    if (dx*dx + dy*dy + dz*dz > maxSegLen2 && dt > 0.5) {
      const tm = (t1 + t2) / 2;
      const pm = this.pointOnRelOrbit(tm);
      this._refineCurve(p1, pm, t1, tm, dt / 2, pts, maxSegLen2);
      this._refineCurve(pm, p2, tm, t2, dt / 2, pts, maxSegLen2);
    } else {
      pts.push(p2.x, p2.y, p2.z);
    }
  }

  // ── ECI / ECEF satellite positions ───────────────────────────────────────

  /**
   * ECI Cartesian positions for all satellites at time t [s].
   */
  getECIPositions(t) {
    if (!this.sats) throw new Error('Call evalOrbit() and createSatellites() first.');
    const positions = [];
    for (const sat of this.sats) {
      const oe = sat.orbEl;
      const p  = oe.a * (1 - oe.e * oe.e);
      const nu = oe.getTrueAnomaly(t);
      const r  = p / (1 + oe.e * Math.cos(nu));

      const pf  = [r * Math.cos(nu), r * Math.sin(nu), 0];
      const rot = Rotation.getEuler313(oe.omega, oe.incl, oe.w).getTranspose();
      rot.rotate(pf);
      positions.push({ x: pf[0], y: pf[1], z: pf[2] });
    }
    return positions;
  }

  /**
   * ECEF positions for all satellites at time t [s] from epoch.
   */
  getECEFPositions(t) {
    const eciPos  = this.getECIPositions(t);
    const epochMs = this.simDate ? this.simDate.getTime() : 0;
    const thetaG  = gast(new Date(epochMs + t * 1000));
    const cosG    = Math.cos(thetaG);
    const sinG    = Math.sin(thetaG);
    return eciPos.map(({ x, y, z }) => ({
      x:  x * cosG + y * sinG,
      y: -x * sinG + y * cosG,
      z,
    }));
  }

  // ── Axis re-orientation ───────────────────────────────────────────────────

  getOrientationMatrix() {
    const cth  = Math.cos(this.colatitude);
    const sth  = Math.sin(this.colatitude);
    const cphi = Math.cos(this.azimuth);
    const sphi = Math.sin(this.azimuth);
    return [
      [cth * cphi * cphi + sphi * sphi, (cth - 1) * sphi * cphi, cphi * sth],
      [(cth - 1) * sphi * cphi, cth * sphi * sphi + cphi * cphi, sphi * sth],
      [cphi * sth,              sphi * sth,                       cth       ],
    ];
  }

  getOrbitNormal(k) {
    const si = Math.sin(this.incl);
    return [
       si * Math.sin(this.vnode[k]),
      -si * Math.cos(this.vnode[k]),
       Math.cos(this.incl),
    ];
  }

  getPerigeeVector(k) {
    const cw  = Math.cos(this.w);
    const sw  = Math.sin(this.w);
    const cOM = Math.cos(this.vnode[k]);
    const sOM = Math.sin(this.vnode[k]);
    const ci  = Math.cos(this.incl);
    return [
      cw * cOM - sw * sOM * ci,
      cw * sOM - sw * cOM * ci,
      sw * Math.sin(this.incl),
    ];
  }

  getRotatedOrbitalAngles(k) {
    const rn = this.getOrbitNormal(k);
    const rp = this.getPerigeeVector(k);
    const M  = this.getOrientationMatrix();

    const rotVec = (v) => {
      const out = [0, 0, 0];
      for (let i = 0; i < 3; i++)
        for (let j = 0; j < 3; j++)
          out[i] += M[i][j] * v[j];
      return out;
    };
    const rnR = rotVec(rn);
    const rpR = rotVec(rp);

    const newIncl    = Math.acos(Math.max(-1, Math.min(1, rnR[2])));
    const sinNewIncl = Math.sin(newIncl);

    if (Math.abs(sinNewIncl) > 1e-9) {
      const sinNewOM = rnR[0] / sinNewIncl;
      const cosNewOM = -rnR[1] / sinNewIncl;
      const newOM    = Math.atan2(sinNewOM, cosNewOM);
      const sinNewW  = rpR[2] / sinNewIncl;
      const cosNewW  = rpR[0] * cosNewOM + rpR[1] * sinNewOM;
      const newW     = Math.atan2(sinNewW, cosNewW);
      return { incl: newIncl, omega: newOM, w: newW };
    }
    return { incl: newIncl, omega: 0, w: 0 };
  }

  // ── Setters / Getters ─────────────────────────────────────────────────────

  setPetals(v)          { this.petals     = v; this.modified = true; }
  setPeriods(v)         { this.periods    = v; this.modified = true; }
  setPerigeeHeight(v)   { this.hp         = v; this.modified = true; }
  setInclination(v)     { this.incl       = v; this.modified = true; }
  setPerigeeArgument(v) { this.w          = v; this.modified = true; }
  setRAANRange(v)       { this.rangeRAAN  = v; this.modified = true; }
  setStartRAAN(v)       { this.startRAAN  = v; this.modified = true; }
  setAzimuth(v)         { this.azimuth    = v; this.modified = true; }
  setColatitude(v)      { this.colatitude = v; this.modified = true; }
  setNotes(v)           { this.notes      = v; this.modified = true; }
  setM0(v)              { this.M0         = v; this.modified = true; }
  setPhasing(num, den)  { this.phaseNum   = num; this.phaseDen = den; this.modified = true; }
  setPhasingStep(v)     { this.phasingStep = v; this.modified = true; }

  setOrbParameters(ns, phaseNum, phaseDen, phasingStep) {
    if (ns <= 0 || phaseDen === 0)  throw new Error('Invalid ns or phaseDen');
    if (ns > 1000)                  throw new Error('Too many satellites (> 1000)');
    if (phasingStep < 0 || phasingStep > this.periods)
      throw new Error(`Invalid phasingStep: ${phasingStep}`);
    this.nsat        = ns;
    this.phaseNum    = phaseNum;
    this.phaseDen    = phaseDen;
    this.phasingStep = phasingStep;
    this.modified    = true;
  }

  getPeriod()          { return this.T; }
  getPetals()          { return this.petals; }
  getPeriods()         { return this.periods; }
  getPerigeeHeight()   { return this.hp; }
  getInclination()     { return this.incl; }
  getPerigeeArgument() { return this.w; }
  getRAANRange()       { return this.rangeRAAN; }
  getStartRAAN()       { return this.startRAAN; }
  getM0()              { return this.M0; }
  getAzimuth()         { return this.azimuth; }
  getColatitude()      { return this.colatitude; }
  getNotes()           { return this.notes; }
  isModified()         { return this.modified; }
  setModified(b)       { this.modified = b; }
  getFileName()        { return this.fileName; }
  setFileName(s)       { this.fileName = s; }
  getSimDate()         { return this.simDate; }
  setSimDate(d)        { this.simDate = d; }
  getSatellites()      { return this.sats ? [...this.sats] : []; }
  getSatelliteCount()  { return this.nsat; }

  setCircularOrbit() {
    const { mu, R } = this._planetParams();
    this.T  = (this.periods * Math.abs(this.planet.rotationPeriod)) / this.petals;
    this.a  = Math.pow((mu * this.T * this.T) / FOUR_PI2, ONE_THIRD);
    this.hp = this.a - R;
    this.modified = true;
  }

  // ── File I/O: legacy .flower format ───────────────────────────────────────

  serialize() {
    const DEG = 180 / Math.PI;
    const lines = [`# Flower Constellations 2003 - ${FILE_VER}`];
    if (this.notes) lines.push(`% ${this.notes}`);
    lines.push('# Version',              String(FILE_VER));
    lines.push('# Number of petals',     String(this.petals));
    lines.push('# Number of periods',    String(this.periods));
    lines.push('# Number of satellites', String(this.nsat));
    lines.push('# Phase Numerator',      String(this.phaseNum));
    lines.push('# Phase Denominator',    String(this.phaseDen));
    lines.push('# Perigee height [km]',  String(this.hp));
    lines.push('# Range of RAAN [deg]',  String(this.rangeRAAN * DEG));
    lines.push('# Inclination [deg]',    String(this.incl      * DEG));
    lines.push('# Perigee Argument [deg]', String(this.w       * DEG));
    lines.push('# RAAN of first satellite', String(this.startRAAN * DEG));
    lines.push('# Colatitude and azimuth');
    lines.push(String(this.colatitude * DEG));
    lines.push(String(this.azimuth    * DEG));
    lines.push('# phasing step',         String(this.phasingStep));
    if (this.simDate) {
      lines.push('# Simulation start date');
      lines.push(this.simDate.toISOString());
    }
    return lines.join('\n') + '\n';
  }

  static deserialize(text, fileName) {
    const RAD = Math.PI / 180;
    const fc  = new FlowerConstellation();
    fc.fileName = fileName ?? null;
    let field = 0;

    for (const rawLine of text.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line) continue;
      if (line.startsWith('%')) { fc.notes = line.slice(2).trimStart(); continue; }
      if (line.startsWith('#!')) continue;
      if (line.startsWith('#'))  continue;

      switch (field) {
        case 0:
          if (Math.abs(parseFloat(line) - FILE_VER) > 0.001)
            throw new Error(`Wrong .flower version: expected ${FILE_VER}, got ${line}`);
          break;
        case  1: fc.petals      = parseInt(line, 10);      break;
        case  2: fc.periods     = parseInt(line, 10);      break;
        case  3: fc.nsat        = parseInt(line, 10);      break;
        case  4: fc.phaseNum    = parseInt(line, 10);      break;
        case  5: fc.phaseDen    = parseInt(line, 10);      break;
        case  6: fc.hp          = parseFloat(line);        break;
        case  7: fc.rangeRAAN   = parseFloat(line) * RAD;  break;
        case  8: fc.incl        = parseFloat(line) * RAD;  break;
        case  9: fc.w           = parseFloat(line) * RAD;  break;
        case 10: fc.startRAAN   = parseFloat(line) * RAD;  break;
        case 11: fc.colatitude  = parseFloat(line) * RAD;  break;
        case 12: fc.azimuth     = parseFloat(line) * RAD;  break;
        case 13: fc.phasingStep = parseInt(line, 10);      break;
        case 14: fc.simDate     = new Date(line);          break;
        default: break;
      }
      field++;
    }

    if (field <= 10) fc.azimuth = fc.colatitude = 0;
    if (field <= 12) fc.phasingStep = 0;

    fc.modified = false;
    return fc;
  }

  // ── JSON v3 format ────────────────────────────────────────────────────────

  toJSON() {
    const DEG = 180 / Math.PI;
    return {
      version:     3,
      petals:      this.petals,
      periods:     this.periods,
      nsat:        this.nsat,
      phaseNum:    this.phaseNum,
      phaseDen:    this.phaseDen,
      phasingStep: this.phasingStep,
      hp:          this.hp,
      rangeRAAN:   this.rangeRAAN  * DEG,
      incl:        this.incl       * DEG,
      w:           this.w          * DEG,
      startRAAN:   this.startRAAN  * DEG,
      colatitude:  this.colatitude * DEG,
      azimuth:     this.azimuth    * DEG,
      M0:          this.M0         * DEG,
      notes:       this.notes,
      simDate:     this.simDate ? this.simDate.toISOString() : null,
    };
  }

  static fromJSON(obj) {
    const RAD = Math.PI / 180;
    if (obj.version !== 3) throw new Error(`Unsupported JSON version: ${obj.version}`);
    return new FlowerConstellation({
      petals:      obj.petals,
      periods:     obj.periods,
      nsat:        obj.nsat,
      phaseNum:    obj.phaseNum,
      phaseDen:    obj.phaseDen,
      phasingStep: obj.phasingStep ?? 0,
      hp:          obj.hp,
      rangeRAAN:   (obj.rangeRAAN  ?? 360) * RAD,
      incl:        (obj.incl       ?? 0)   * RAD,
      w:           (obj.w          ?? 270) * RAD,
      startRAAN:   (obj.startRAAN  ?? 0)   * RAD,
      colatitude:  (obj.colatitude ?? 0)   * RAD,
      azimuth:     (obj.azimuth    ?? 0)   * RAD,
      M0:          (obj.M0         ?? 0)   * RAD,
      notes:       obj.notes   ?? '',
      simDate:     obj.simDate ? new Date(obj.simDate) : null,
    });
  }

  // ── Export ────────────────────────────────────────────────────────────────

  exportText() {
    if (!this.sats) throw new Error('Call createSatellites() first.');
    const DEG  = 180 / Math.PI;
    const norm = (deg) => ((deg % 360) + 360) % 360;
    const lines = [`% Format: ${OrbitalElements.getLegend()} (units: Km, Deg)`];

    if (this.colatitude === 0) {
      for (const sat of this.sats) {
        const buf = [];
        sat.printToFile(buf);
        lines.push(...buf);
      }
    } else {
      for (let k = 0; k < this.sats.length; k++) {
        const oa = this.getRotatedOrbitalAngles(k);
        lines.push([
          this.sma.toFixed(6),
          this.e.toFixed(6),
          norm(oa.incl  * DEG).toFixed(6),
          norm(oa.omega * DEG).toFixed(6),
          norm(oa.w     * DEG).toFixed(6),
          norm(this.vma[k] * DEG).toFixed(6),
        ].join(' '));
      }
    }
    return lines.join('\n') + '\n';
  }

  // ── Internal helpers ──────────────────────────────────────────────────────

  _planetParams() {
    return { mu: this.planet.mu ?? MU_EARTH, R: this.planet.R ?? RE };
  }

  toString() {
    return (
      `FlowerConstellation(Np=${this.petals}, Nd=${this.periods}, ` +
      `hp=${this.hp}km, i=${(this.incl * 180 / Math.PI).toFixed(1)}°, Ns=${this.nsat})`
    );
  }
}
