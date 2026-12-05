/**
 * Rotation.js
 * 3×3 rotation matrix arithmetic.
 * Ported exactly from Rotation.java (no DOM, no Three.js).
 */

export const X_AXIS = 0;
export const Y_AXIS = 1;
export const Z_AXIS = 2;

export class Rotation {
  /**
   * Construct a Rotation.
   * - new Rotation()           → identity
   * - new Rotation(angle, axis) → elementary rotation
   * - new Rotation(matrix)     → from 3×3 nested array [[],[],[]]
   * @param {number|number[][]|undefined} angleOrMatrix
   * @param {number|undefined} axis  0=X, 1=Y, 2=Z
   */
  constructor(angleOrMatrix, axis) {
    // Store as flat row-major Float64Array
    this._r = new Float64Array(9);

    if (angleOrMatrix === undefined) {
      this._identity();
    } else if (typeof angleOrMatrix === 'number') {
      this._identity();
      this._setRotationAngleAxis(angleOrMatrix, axis);
    } else {
      // 3×3 nested array
      this._setFromMatrix(angleOrMatrix);
    }
  }

  // ── Private helpers ──────────────────────────────────────────────────────

  _identity() {
    this._r.fill(0);
    this._r[0] = this._r[4] = this._r[8] = 1.0;
  }

  /** r[row][col] accessed as r[row*3 + col] */
  _get(row, col) { return this._r[row * 3 + col]; }
  _set(row, col, v) { this._r[row * 3 + col] = v; }

  _setFromMatrix(m) {
    for (let i = 0; i < 3; i++)
      for (let j = 0; j < 3; j++)
        this._set(i, j, m[i][j]);
  }

  /**
   * Ported from Rotation.setRotation(double angle, int axis).
   * @param {number} angle  radians
   * @param {number} axis   X_AXIS | Y_AXIS | Z_AXIS
   */
  _setRotationAngleAxis(angle, axis) {
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    this._r.fill(0);
    switch (axis) {
      case X_AXIS:
        this._r[0] = 1;
        this._r[4] = c;  this._r[5] = s;
        this._r[7] = -s; this._r[8] = c;
        break;
      case Y_AXIS:
        this._r[0] = c;  this._r[2] = -s;
        this._r[4] = 1;
        this._r[6] = s;  this._r[8] = c;
        break;
      case Z_AXIS:
        this._r[0] = c;  this._r[1] = s;
        this._r[3] = -s; this._r[4] = c;
        this._r[8] = 1;
        break;
      default:
        throw new Error('Unknown rotation axis: ' + axis);
    }
  }

  // ── Public API ──────────────────────────────────────────────────────────

  /**
   * Returns the 3×3 matrix as nested arrays [[r00,r01,r02],[r10,...],[r20,...]].
   * @returns {number[][]}
   */
  getRotMatrix() {
    return [
      [this._r[0], this._r[1], this._r[2]],
      [this._r[3], this._r[4], this._r[5]],
      [this._r[6], this._r[7], this._r[8]],
    ];
  }

  /**
   * Apply this rotation to vector v IN PLACE (mutates v).
   * @param {number[]} v  length-3 array
   */
  rotate(v) {
    const t0 = this._r[0]*v[0] + this._r[1]*v[1] + this._r[2]*v[2];
    const t1 = this._r[3]*v[0] + this._r[4]*v[1] + this._r[5]*v[2];
    const t2 = this._r[6]*v[0] + this._r[7]*v[1] + this._r[8]*v[2];
    v[0] = t0; v[1] = t1; v[2] = t2;
  }

  /**
   * Returns the transpose (= inverse for rotation matrices) as a new Rotation.
   * @returns {Rotation}
   */
  getTranspose() {
    const rt = new Rotation();
    for (let i = 0; i < 3; i++)
      for (let j = 0; j < 3; j++)
        rt._set(j, i, this._get(i, j));
    return rt;
  }

  /**
   * Trace of the rotation matrix.
   * @returns {number}
   */
  trace() {
    return this._r[0] + this._r[4] + this._r[8];
  }

  // ── Static factory methods ───────────────────────────────────────────────

  /**
   * Returns the zero matrix (not a valid rotation; used internally).
   * @returns {Rotation}
   */
  static zeros() {
    const r = new Rotation();
    r._r.fill(0);
    return r;
  }

  /**
   * Matrix product r1 × r2 → new Rotation.
   * @param {Rotation} r1
   * @param {Rotation} r2
   * @returns {Rotation}
   */
  static mul(r1, r2) {
    const m = Rotation.zeros();
    for (let i = 0; i < 3; i++)
      for (let j = 0; j < 3; j++)
        for (let k = 0; k < 3; k++)
          m._r[i*3+j] += r1._r[i*3+k] * r2._r[k*3+j];
    return m;
  }

  /**
   * 3-1-3 Euler rotation R3(omega) × R1(i) × R3(w).
   * Standard transformation from inertial frame to orbital frame.
   * Ported from Rotation.getEuler313().
   * @param {number} omega  RAAN [rad]
   * @param {number} i      inclination [rad]
   * @param {number} w      argument of perigee [rad]
   * @returns {Rotation}
   */
  static getEuler313(omega, i, w) {
    const r1 = new Rotation(omega, Z_AXIS);
    const r2 = new Rotation(i, X_AXIS);
    const r3 = new Rotation(w, Z_AXIS);
    const temp = Rotation.mul(r2, r1);
    return Rotation.mul(r3, temp);
  }
}

// Static axis constants on the class itself so callers can use Rotation.Z_AXIS etc.
Rotation.X_AXIS = X_AXIS;
Rotation.Y_AXIS = Y_AXIS;
Rotation.Z_AXIS = Z_AXIS;
