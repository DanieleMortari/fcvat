/**
 * OrbitalElements.js
 * Classical Keplerian orbital elements for one satellite.
 * Ported from OrbitalElements.java.
 * No DOM, no Three.js dependencies.
 */

import { TWO_PI } from './AstroConstants.js';

export class OrbitalElements {
  /**
   * @param {number} incl           Inclination [rad]
   * @param {number} omega          RAAN Ω [rad]
   * @param {number} w              Argument of perigee ω [rad]
   * @param {number} M0             Mean anomaly at t=0 [rad]
   * @param {number} e              Eccentricity [0,1)
   * @param {number} radiusAtPerigee  r_p = R_planet + h_p [km]
   * @param {number} mu             Gravitational parameter [km³/s²]
   */
  constructor(incl, omega, w, M0, e, radiusAtPerigee, mu) {
    if (e < 0 || e >= 1.0)
      throw new Error(`Illegal eccentricity: ${e}`);
    this.incl  = incl;
    this.omega = omega;
    this.w     = w;
    this.M0    = M0;
    this.e     = e;
    // Derived
    this.a = radiusAtPerigee / (1 - e);
    this.n = Math.sqrt(mu / (this.a * this.a * this.a));
    this.T = TWO_PI / this.n;
  }

  // ── Getters / setters ──────────────────────────────────────────────────

  getIncl()  { return this.incl; }
  setIncl(v) { this.incl = v; }

  getOmega()  { return this.omega; }
  setOmega(v) { this.omega = v; }

  getW()  { return this.w; }
  setW(v) { this.w = v; }

  getEccentricity()  { return this.e; }
  getSemiMajorAxis() { return this.a; }
  getMeanMotion()    { return this.n; }
  getPeriod()        { return this.T; }

  /**
   * Mean anomaly at time t.
   * @param {number} t  seconds since epoch
   * @returns {number} M [rad]
   */
  getMeanAnomaly(t) { return this.M0 + this.n * t; }

  /**
   * Set mean anomaly at t=0.
   * @param {number} ma [rad]
   */
  setPhase(ma) { this.M0 = ma; }

  /**
   * Eccentric anomaly at time t.
   * @param {number} t seconds
   * @returns {number} E [rad]
   */
  getEccentricAnomaly(t) { return this.kepler(this.getMeanAnomaly(t)); }

  /**
   * True anomaly at time t.
   * @param {number} t seconds
   * @returns {number} ν [rad]
   */
  getTrueAnomaly(t) { return this.trueAnomaly(this.kepler(this.getMeanAnomaly(t))); }

  // ── Orbital mechanics solvers ─────────────────────────────────────────

  /**
   * Solve Kepler's equation M = E - e·sin(E) via Newton-Raphson.
   * Ported exactly from OrbitalElements.kepler().
   * @param {number} M  mean anomaly [rad]
   * @returns {number} E  eccentric anomaly [rad]
   */
  kepler(M) {
    let E = M;
    const EPS = 1e-6;
    const MAX_ITER = 100;
    for (let count = 0; count < MAX_ITER; count++) {
      const Mk   = E - this.e * Math.sin(E);
      const Enew = E + (M - Mk) / (1 - this.e * Math.cos(E));
      if (Math.abs(Enew - E) < EPS) return Enew;
      E = Enew;
    }
    return E;
  }

  /**
   * True anomaly from eccentric anomaly.
   * Ported from OrbitalElements.trueAnomaly().
   * @param {number} E  eccentric anomaly [rad]
   * @returns {number} ν  true anomaly [rad]
   */
  trueAnomaly(E) {
    const num = Math.sqrt(1 + this.e) * Math.tan(E / 2.0);
    const den = Math.sqrt(1 - this.e);
    return 2.0 * Math.atan2(num, den);
  }

  // ── Utility ────────────────────────────────────────────────────────────

  /**
   * Shallow clone.
   * @returns {OrbitalElements}
   */
  clone() {
    const c = Object.create(OrbitalElements.prototype);
    Object.assign(c, this);
    return c;
  }

  /**
   * Append one formatted line to an array.
   * Format: "a e i_deg RAAN_deg w_deg M0_deg"
   * Ported from OrbitalElements.printToFile().
   * @param {string[]} lines  output array
   */
  printToFile(lines) {
    const d = (r) => (r * 180 / Math.PI);
    const norm = (r) => { let a = d(r) % 360; if (a < 0) a += 360; return a; };
    lines.push(
      `${this.a} ${this.e} ${norm(this.incl)} ${norm(this.omega)} ${norm(this.w)} ${norm(this.M0)}`
    );
  }

  /** @returns {string} column legend string */
  static getLegend() {
    return 'a, e, i, RAAN, w, M0';
  }

  toString() {
    return `${this.incl} ${this.omega} ${this.w} ${this.a} ${this.e} ${this.T} ${this.M0}`;
  }
}
