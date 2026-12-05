/**
 * FlowerSatellite.js
 * One satellite in a Flower Constellation.
 * Ported from FlowerSatellite.java.
 */

import { MU_EARTH, RE } from './AstroConstants.js';
import { OrbitalElements } from './OrbitalElements.js';

export class FlowerSatellite {
  /**
   * @param {OrbitalElements} [orbEl]  if omitted, uses default orbit (incl=63.4°, e=0.5, w=270°)
   * @param {string} [name]
   */
  constructor(orbEl, name) {
    if (!orbEl) {
      orbEl = new OrbitalElements(
        Math.toRadians ? Math.toRadians(63.4) : (63.4 * Math.PI / 180),
        0.0,
        270 * Math.PI / 180,
        0.0,
        0.5,
        RE,
        MU_EARTH
      );
    }
    this.orbEl = orbEl.clone();
    this.name  = name || '';
    /** Semi-latus rectum p = a(1-e²) [km] */
    this._p = this.orbEl.a * (1 - this.orbEl.e * this.orbEl.e);
  }

  // ── Accessors ─────────────────────────────────────────────────────────

  /** @returns {OrbitalElements} clone of the orbital elements */
  getOrbit() { return this.orbEl.clone(); }
  /** @param {OrbitalElements} oe */
  setOrbit(oe) { this.orbEl = oe.clone(); this._p = this.orbEl.a * (1 - this.orbEl.e * this.orbEl.e); }

  getName()    { return this.name; }
  setName(n)   { this.name = n; }
  getPeriod()  { return this.orbEl.T; }

  // ── Orbital position ──────────────────────────────────────────────────

  /**
   * Radius at time t [km].
   * @param {number} t  seconds since epoch
   * @returns {number}
   */
  getRadius(t) {
    const nu = this.orbEl.getTrueAnomaly(t);
    return this._p / (1 + this.orbEl.e * Math.cos(nu));
  }

  /**
   * Position in the orbital (perifocal) frame at time t.
   * Returns {x, y, z} in km; z is always 0 in this frame.
   * @param {number} t  seconds since epoch
   * @returns {{x:number, y:number, z:number}}
   */
  getPosition(t) {
    const nu = this.orbEl.getTrueAnomaly(t);
    const r  = this._p / (1 + this.orbEl.e * Math.cos(nu));
    return { x: r * Math.cos(nu), y: r * Math.sin(nu), z: 0 };
  }

  /**
   * Orbit geometry: 4n points computed from eccentric anomaly symmetry.
   * Ported from FlowerSatellite.getOrbitGeomByEccAnom(n).
   * @param {number} [n=50]  quarter-ellipse point count
   * @returns {Float32Array}  flat XYZ array, length 4n*3
   */
  getOrbitPoints(n = 50) {
    const e  = this.orbEl.e;
    const a  = this.orbEl.a;
    const b  = a * Math.sqrt(1 - e * e);
    const ae = a * e;
    const aux = Math.PI / (2 * n);

    const i2 = 2 * n;
    const i4 = 4 * n;
    const pts = new Float32Array((i4 + 1) * 3);

    // Four symmetric quadrants
    for (let k = 1; k < n; k++) {
      const E = k * aux;
      const x = a * Math.cos(E);
      const y = b * Math.sin(E);
      const set = (idx, px, py) => {
        pts[idx*3]   = px - ae;
        pts[idx*3+1] = py;
        pts[idx*3+2] = 0;
      };
      set(k,        x,  y);
      set(i2 - k,  -x,  y);
      set(i2 + k,  -x, -y);
      set(i4 - k,   x, -y);
    }
    // Cardinal points
    const set0 = (idx, px, py) => { pts[idx*3] = px; pts[idx*3+1] = py; pts[idx*3+2] = 0; };
    set0(0,    a * (1 - e),  0);
    set0(n,   -ae,           b);
    set0(i2,  -a * (1 + e), 0);
    set0(3*n, -ae,          -b);
    // Close the loop
    pts[i4*3]   = pts[0];
    pts[i4*3+1] = pts[1];
    pts[i4*3+2] = 0;

    return pts;
  }

  /**
   * Returns the 3-1-3 Euler angles (in radians) needed to transform
   * from inertial to orbital frame.
   * Ported from FlowerSatellite.getOrbitTransform().
   * @returns {{ omega:number, incl:number, w:number }}
   */
  getOrbitTransform() {
    return {
      omega: this.orbEl.omega,
      incl:  this.orbEl.incl,
      w:     this.orbEl.w,
    };
  }

  /**
   * Append one formatted orbital-element line to an array.
   * @param {string[]} lines
   */
  printToFile(lines) {
    this.orbEl.printToFile(lines);
  }

  toString() {
    return `${this.name} ${this.orbEl.toString()}`;
  }
}
