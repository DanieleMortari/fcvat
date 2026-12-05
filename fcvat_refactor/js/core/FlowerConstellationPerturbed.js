/**
 * FlowerConstellationPerturbed.js
 * Extends FlowerConstellation with J2 perturbation effects.
 * Ported from FlowerConstellationPerturbed.java (Keunjoo Park).
 */

import { MU_EARTH, RE, TS, J2, TWO_PI, modulo } from './AstroConstants.js';
import { Rotation } from './Rotation.js';
import { OrbitalElements } from './OrbitalElements.js';
import { FlowerSatellite } from './FlowerSatellite.js';
import { FlowerConstellation } from './FlowerConstellation.js';

const FOUR_PI2  = 4 * Math.PI * Math.PI;
const ONE_THIRD = 1 / 3;

export class FlowerConstellationPerturbed extends FlowerConstellation {

  static fromConstellation(fc) {
    return new FlowerConstellationPerturbed({
      petals:      fc.petals,
      periods:     fc.periods,
      hp:          fc.hp,
      incl:        fc.incl,
      w:           fc.w,
      startRAAN:   fc.startRAAN,
      M0:          fc.M0,
      nsat:        fc.nsat,
      phaseNum:    fc.phaseNum,
      phaseDen:    fc.phaseDen,
      phasingStep: fc.phasingStep,
      rangeRAAN:   fc.rangeRAAN,
      azimuth:     fc.azimuth,
      colatitude:  fc.colatitude,
      notes:       fc.notes,
      fileName:    fc.fileName,
      simDate:     fc.simDate,
      planet:      fc.planet,
    });
  }

  constructor(opts = {}) {
    super(opts);
    this._winit       = this.w;
    this._RAAN        = this.startRAAN;
    this._meanAnomaly = 0;
    this._tEpoch      = 0;
  }

  // ── J2-corrected mean motion (fixed RAAN) ─────────────────────────────────

  evalOrbit(dt = 0) {
    const rotPeriod = Math.abs(this.planet.rotationPeriod);
    this.T = (this.periods * rotPeriod) / this.petals;
    this.a = Math.pow((MU_EARTH * this.T * this.T) / FOUR_PI2, ONE_THIRD);

    if (this.hp > this.a - RE) {
      throw new Error('Perigee altitude > apogee altitude.');
    }

    this.e = 1 - (RE + this.hp) / this.a;

    const n0      = Math.sqrt(MU_EARTH / (this.a * this.a * this.a));
    const p       = this.a * (1 - this.e * this.e);
    const J2d     = J2 * Math.pow(RE / p, 2);
    const sini    = Math.sin(this.incl);

    this.meanMotion = n0 * (
      1 + (3 / 4) * J2d * (2 - 3 * sini * sini) * Math.sqrt(1 - this.e * this.e)
    );

    this.T = TWO_PI * Math.sqrt((this.a * this.a * this.a) / MU_EARTH);

    const we       = TWO_PI / rotPeriod;
    const stepRAAN = this.rangeRAAN * this.phaseNum / this.phaseDen;

    this.vnode = new Float64Array(this.nsat);
    this.vma   = new Float64Array(this.nsat);
    this.vnode[0] = this.startRAAN;
    this.vma[0]   = 0;

    for (let i = 0; i < this.nsat - 1; i++) {
      this.vnode[i + 1] = this.vnode[i] + stepRAAN;
      this.vma  [i + 1] = this.vma[i]   - this.meanMotion * stepRAAN / we;
    }
  }

  // ── Full J2 propagation (RAAN + perigee drift) ────────────────────────────

  J2evalOrbit(dt) {
    const rotPeriod = Math.abs(this.planet.rotationPeriod);
    this.T = (this.periods * rotPeriod) / this.petals;
    this.a = Math.pow((MU_EARTH * this.T * this.T) / FOUR_PI2, ONE_THIRD);

    if (this.hp > this.a - RE) {
      throw new Error('Perigee altitude > apogee altitude.');
    }

    this.e = 1 - (RE + this.hp) / this.a;

    const n0      = Math.sqrt(MU_EARTH / (this.a * this.a * this.a));
    const p       = this.a * (1 - this.e * this.e);
    const J2d     = J2 * Math.pow(RE / p, 2);
    const sini    = Math.sin(this.incl);
    const cosi    = Math.cos(this.incl);

    this.meanMotion = n0 * (
      1 + (3 / 4) * J2d * (2 - 3 * sini * sini) * Math.sqrt(1 - this.e * this.e)
    );

    this.T = TWO_PI * Math.sqrt((this.a * this.a * this.a) / MU_EARTH);

    const Omegadot = -(3 / 2) * J2d * this.meanMotion * cosi;
    const stepRAAN = this.rangeRAAN * this.phaseNum / this.phaseDen;

    this._RAAN += Omegadot * dt;
    if (Math.abs(this._RAAN * 180 / Math.PI) > 360)
      this._RAAN -= TWO_PI * Math.sign(this._RAAN);

    this.w += (3 / 4) * J2d * this.meanMotion * (5 * cosi * cosi - 1) * dt;
    if (Math.abs(this.w * 180 / Math.PI) > 360)
      this.w -= TWO_PI * Math.sign(this.w);

    const we = TWO_PI / rotPeriod;
    this.vnode = new Float64Array(this.nsat);
    this.vma   = new Float64Array(this.nsat);
    this.vnode[0] = this._RAAN;
    this.vma[0]   = 0;

    for (let i = 0; i < this.nsat - 1; i++) {
      this.vnode[i + 1] = this.vnode[i] + stepRAAN;
      this.vma  [i + 1] = this.vma[i]   - this.meanMotion * stepRAAN / we;
    }
  }

  pointOnRelOrbit(t, M) {
    const p  = this.a * (1 - this.e * this.e);
    const we = TWO_PI / Math.abs(this.planet.rotationPeriod);

    if (M === undefined) {
      M = (this.vma ? this.vma[0] : 0) + this.meanMotion * t;
    }

    const nu = this.trueAnomaly(this.kepler(M));
    const r  = p / (1 + this.e * Math.cos(nu));
    const pos0 = [r * Math.cos(nu), r * Math.sin(nu), 0];

    const RAAN = this._RAAN ?? this.startRAAN;
    const ro   = Rotation.getEuler313(RAAN, this.incl, this.w);
    const roT  = ro.getTranspose();
    const re   = new Rotation(we * t, Rotation.Z_AXIS);
    const rm   = Rotation.mul(re, roT);

    const m   = rm.getRotMatrix();
    const pos = [0, 0, 0];
    for (let k = 0; k < 3; k++)
      for (let j = 0; j < 3; j++)
        pos[k] += m[k][j] * pos0[j];

    return { x: pos[0], y: pos[1], z: pos[2] };
  }

  getPetalOrbitPointsJ2(predictionInterval, method = 0, baseSteps = 200) {
    const Tr = this.periods * Math.abs(this.planet.rotationPeriod);
    const dt = Tr / (baseSteps * this.periods);

    this._tEpoch += predictionInterval;

    if (method === 1) this.J2evalOrbit(predictionInterval);
    else              this.evalOrbit(predictionInterval);

    const n0      = Math.sqrt(MU_EARTH / (this.a * this.a * this.a));
    const p       = this.a * (1 - this.e * this.e);
    const J2d     = J2 * Math.pow(RE / p, 2);
    const sini    = Math.sin(this.incl);
    this.meanMotion = n0 * (
      1 + (3 / 4) * J2d * (2 - 3 * sini * sini) * Math.sqrt(1 - this.e * this.e)
    );

    const pts = [];
    let M = this._meanAnomaly;
    for (let t = 0; t < Tr; t += dt) {
      M += this.meanMotion * dt;
      const pt = this.pointOnRelOrbit(t, M);
      pts.push(pt.x, pt.y, pt.z);
    }
    this._meanAnomaly = M;
    return new Float32Array(pts);
  }

  getECIPositions(t) {
    if (!this.vnode || !this.vma) this.evalOrbit();
    const positions = [];
    for (let i = 0; i < this.nsat; i++) {
      const p  = this.a * (1 - this.e * this.e);
      const M  = this.vma[i] + this.meanMotion * t;
      const nu = this.trueAnomaly(this.kepler(M));
      const r  = p / (1 + this.e * Math.cos(nu));

      const pf  = [r * Math.cos(nu), r * Math.sin(nu), 0];
      const rot = Rotation.getEuler313(this.vnode[i], this.incl, this.w).getTranspose();
      rot.rotate(pf);
      positions.push({ x: pf[0], y: pf[1], z: pf[2] });
    }
    return positions;
  }

  resetJ2() {
    this.w            = this._winit;
    this._RAAN        = this.startRAAN;
    this._meanAnomaly = 0;
    this._tEpoch      = 0;
    this.modified     = true;
  }

  toString() {
    return (
      `FlowerConstellationPerturbed(Np=${this.petals}, Nd=${this.periods}, ` +
      `hp=${this.hp}km, i=${(this.incl * 180 / Math.PI).toFixed(1)}°, ` +
      `Ns=${this.nsat}, RAAN=${(this._RAAN * 180 / Math.PI).toFixed(2)}°)`
    );
  }
}
