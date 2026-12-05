/**
 * FlowerConstellationPerturbed.js
 * Extends FlowerConstellation with J2 perturbation effects.
 * Ported from FlowerConstellationPerturbed.java (Keunjoo Park).
 *
 * Two perturbation modes:
 *   evalOrbit(dt)   – updates mean-motion with J2 correction, holds RAAN fixed
 *   J2evalOrbit(dt) – additionally propagates RAAN drift and perigee drift
 */

import { MU_EARTH, RE, TS, J2, TWO_PI, modulo } from './AstroConstants.js';
import { Rotation } from './Rotation.js';
import { OrbitalElements } from './OrbitalElements.js';
import { FlowerSatellite } from './FlowerSatellite.js';
import { FlowerConstellation } from './FlowerConstellation.js';

const FOUR_PI2  = 4 * Math.PI * Math.PI;
const ONE_THIRD = 1 / 3;

export class FlowerConstellationPerturbed extends FlowerConstellation {
  /**
   * Construct from an existing FlowerConstellation (type-promotion).
   * @param {FlowerConstellation} fc
   */
  static fromConstellation(fc) {
    const fcp = new FlowerConstellationPerturbed({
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
    return fcp;
  }

  /**
   * @param {object} opts — same as FlowerConstellation plus optional nsat override
   */
  constructor(opts = {}) {
    super(opts);
    this._winit       = this.w;          // initial arg of perigee
    this._RAAN        = this.startRAAN;  // current accumulated RAAN (J2-drifted)
    this._meanAnomaly = 0;               // current mean anomaly epoch
    this._tEpoch      = 0;               // elapsed time accumulator
  }

  // ── J2-perturbed orbit evaluation (fixed RAAN) ─────────────────────────

  /**
   * Evaluate orbit elements with J2-corrected mean motion.
   * RAAN is NOT drifted; use J2evalOrbit for full J2 effects.
   * Mirrors Java evalOrbit(dt).
   * @param {number} [dt=0]  elapsed time since last call [s] (unused in this variant)
   */
  evalOrbit(dt = 0) {
    this.T = (this.periods * TS) / this.petals;
    this.a = Math.pow((MU_EARTH * this.T * this.T) / FOUR_PI2, ONE_THIRD);

    if (this.hp > this.a - RE) {
      throw new Error('Perigee altitude greater than apogee altitude — circular orbit assumed.');
    }

    this.e = 1 - (RE + this.hp) / this.a;

    const n0      = Math.sqrt(MU_EARTH / (this.a * this.a * this.a));
    const p       = this.a * (1 - this.e * this.e);
    const J2dummy = J2 * Math.pow(RE / p, 2);
    const sini    = Math.sin(this.incl);

    this.meanMotion = n0 * (
      1 + (3 / 4) * J2dummy * (2 - 3 * sini * sini) * Math.sqrt(1 - this.e * this.e)
    );

    // Recompute unperturbed T for geometry (Java does this too)
    this.T = TWO_PI * Math.sqrt((this.a * this.a * this.a) / MU_EARTH);

    const we       = TWO_PI / TS;
    const stepRAAN = this.rangeRAAN * this.phaseNum / this.phaseDen;

    this.vnode = new Float64Array(this.nsat);
    this.vma   = new Float64Array(this.nsat);

    // RAAN held at startRAAN; no drift applied here
    this.vnode[0] = this.startRAAN;
    this.vma[0]   = 0;

    for (let i = 0; i < this.nsat - 1; i++) {
      this.vnode[i + 1] = this.vnode[i] + stepRAAN;
      this.vma  [i + 1] = this.vma[i]   - this.meanMotion * stepRAAN / we;
    }
  }

  // ── Full J2 propagation (RAAN drift + perigee drift) ───────────────────

  /**
   * Propagate RAAN and argument of perigee by J2 effects over interval dt [s].
   * Call once per animation step to accumulate long-term drift.
   * Mirrors Java J2evalOrbit(dt).
   * @param {number} dt  propagation interval [s]
   */
  J2evalOrbit(dt) {
    this.T = (this.periods * TS) / this.petals;
    this.a = Math.pow((MU_EARTH * this.T * this.T) / FOUR_PI2, ONE_THIRD);

    if (this.hp > this.a - RE) {
      throw new Error('Perigee altitude greater than apogee altitude.');
    }

    this.e = 1 - (RE + this.hp) / this.a;

    const n0      = Math.sqrt(MU_EARTH / (this.a * this.a * this.a));
    const p       = this.a * (1 - this.e * this.e);
    const J2dummy = J2 * Math.pow(RE / p, 2);
    const sini    = Math.sin(this.incl);
    const cosi    = Math.cos(this.incl);

    this.meanMotion = n0 * (
      1 + (3 / 4) * J2dummy * (2 - 3 * sini * sini) * Math.sqrt(1 - this.e * this.e)
    );

    this.T = TWO_PI * Math.sqrt((this.a * this.a * this.a) / MU_EARTH);

    // RAAN drift rate [rad/s]
    const Omegadot = -(3 / 2) * J2dummy * this.meanMotion * cosi;

    const stepRAAN = this.rangeRAAN * this.phaseNum / this.phaseDen;

    // Accumulate RAAN drift
    this._RAAN += Omegadot * dt;
    if (Math.abs(this._RAAN * 180 / Math.PI) > 360) {
      this._RAAN -= TWO_PI * Math.sign(this._RAAN);
    }

    // Accumulate perigee drift
    this.w += (3 / 4) * J2dummy * this.meanMotion * (5 * cosi * cosi - 1) * dt;
    if (Math.abs(this.w * 180 / Math.PI) > 360) {
      this.w -= TWO_PI * Math.sign(this.w);
    }

    // Rebuild node/MA vectors with drifted RAAN
    const we = TWO_PI / TS;
    this.vnode = new Float64Array(this.nsat);
    this.vma   = new Float64Array(this.nsat);
    this.vnode[0] = this._RAAN;
    this.vma[0]   = 0;

    for (let i = 0; i < this.nsat - 1; i++) {
      this.vnode[i + 1] = this.vnode[i] + stepRAAN;
      this.vma  [i + 1] = this.vma[i]   - this.meanMotion * stepRAAN / we;
    }
  }

  // ── ECEF petal orbit geometry (with J2) ──────────────────────────────────

  /**
   * Compute a point on the relative (ECEF) orbit using the J2-corrected
   * mean motion and the accumulated RAAN.
   * Uses current this._RAAN and this.w (which may have been drifted by J2evalOrbit).
   * @param {number} t   time within one repeat period [s]
   * @param {number} [M] mean anomaly override (optional)
   * @returns {{x:number, y:number, z:number}}
   */
  pointOnRelOrbit(t, M) {
    const p  = this.a * (1 - this.e * this.e);
    const we = TWO_PI / TS;

    if (M === undefined) {
      M = (this.vma ? this.vma[0] : 0) + this.meanMotion * t;
    }

    const nu = this.trueAnomaly(this.kepler(M));
    const r  = p / (1 + this.e * Math.cos(nu));

    const pos0 = [r * Math.cos(nu), r * Math.sin(nu), 0];

    // Use accumulated RAAN from J2 drift
    const RAAN = this._RAAN ?? this.startRAAN;
    const ro   = Rotation.getEuler313(RAAN, this.incl, this.w);
    const roT  = ro.getTranspose();

    const re = new Rotation(we * t, Rotation.Z_AXIS);
    const rm = Rotation.mul(re, roT);

    const m   = rm.getRotMatrix();
    const pos = [0, 0, 0];
    for (let k = 0; k < 3; k++)
      for (let j = 0; j < 3; j++)
        pos[k] += m[k][j] * pos0[j];

    return { x: pos[0], y: pos[1], z: pos[2] };
  }

  /**
   * Build petal orbit point array with optional J2 perturbation method.
   * @param {number} predictionInterval  elapsed time since last call [s]
   * @param {number} [method=0]          0 = fixed-RAAN J2 motion, 1 = full RAAN+perigee drift
   * @param {number} [baseSteps=200]
   * @returns {Float32Array}
   */
  getPetalOrbitPointsJ2(predictionInterval, method = 0, baseSteps = 200) {
    const Tr = this.periods * TS;
    const dt = Tr / (baseSteps * this.periods);

    this._tEpoch += predictionInterval;

    if (method === 1) {
      this.J2evalOrbit(predictionInterval);
    } else {
      this.evalOrbit(predictionInterval);
    }

    // Recompute J2 mean motion for M propagation
    const n0      = Math.sqrt(MU_EARTH / (this.a * this.a * this.a));
    const p       = this.a * (1 - this.e * this.e);
    const J2dummy = J2 * Math.pow(RE / p, 2);
    const sini    = Math.sin(this.incl);
    this.meanMotion = n0 * (
      1 + (3 / 4) * J2dummy * (2 - 3 * sini * sini) * Math.sqrt(1 - this.e * this.e)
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

  // ── ECI positions with J2-corrected mean motion ──────────────────────────

  /**
   * Return ECI positions for all satellites at time t [s], using J2-corrected
   * mean motion and (if J2evalOrbit has been called) drifted RAAN/w.
   * @param {number} t
   * @returns {Array<{x:number,y:number,z:number}>}
   */
  getECIPositions(t) {
    if (!this.vnode || !this.vma) {
      this.evalOrbit();
    }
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

  // ── Reset accumulated drift ──────────────────────────────────────────────

  /** Reset J2 accumulation state back to initial conditions. */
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
