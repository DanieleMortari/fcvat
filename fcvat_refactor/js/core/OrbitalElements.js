/**
 * OrbitalElements.js
 * Classical Keplerian orbital elements for one satellite.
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
    if (e < 0 || e >= 1.0) throw new Error(`Illegal eccentricity: ${e}`);
    this.incl  = incl;
    this.omega = omega;
    this.w     = w;
    this.M0    = M0;
    this.e     = e;
    this.a = radiusAtPerigee / (1 - e);
    this.n = Math.sqrt(mu / (this.a * this.a * this.a));
    this.T = TWO_PI / this.n;
  }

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

  getMeanAnomaly(t) { return this.M0 + this.n * t; }
  setPhase(ma)      { this.M0 = ma; }
  getEccentricAnomaly(t) { return this.kepler(this.getMeanAnomaly(t)); }
  getTrueAnomaly(t)      { return this.trueAnomaly(this.kepler(this.getMeanAnomaly(t))); }

  /** Solve Kepler's equation via Newton-Raphson. */
  kepler(M) {
    let E = M;
    const EPS = 1e-6;
    for (let count = 0; count < 100; count++) {
      const Mk   = E - this.e * Math.sin(E);
      const Enew = E + (M - Mk) / (1 - this.e * Math.cos(E));
      if (Math.abs(Enew - E) < EPS) return Enew;
      E = Enew;
    }
    return E;
  }

  /** True anomaly from eccentric anomaly. */
  trueAnomaly(E) {
    return 2.0 * Math.atan2(
      Math.sqrt(1 + this.e) * Math.tan(E / 2.0),
      Math.sqrt(1 - this.e)
    );
  }

  clone() {
    const c = Object.create(OrbitalElements.prototype);
    Object.assign(c, this);
    return c;
  }

  printToFile(lines) {
    const d    = (r) => r * 180 / Math.PI;
    const norm = (r) => { let a = d(r) % 360; if (a < 0) a += 360; return a; };
    lines.push(
      `${this.a} ${this.e} ${norm(this.incl)} ${norm(this.omega)} ${norm(this.w)} ${norm(this.M0)}`
    );
  }

  static getLegend() { return 'a, e, i, RAAN, w, M0'; }

  toString() {
    return `${this.incl} ${this.omega} ${this.w} ${this.a} ${this.e} ${this.T} ${this.M0}`;
  }
}
