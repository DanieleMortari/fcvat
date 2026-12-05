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
   *   new Rotation()             → identity
   *   new Rotation(angle, axis)  → elementary rotation
   *   new Rotation(matrix)       → from 3×3 nested array
   */
  constructor(angleOrMatrix, axis) {
    this._r = new Float64Array(9);

    if (angleOrMatrix === undefined) {
      this._identity();
    } else if (typeof angleOrMatrix === 'number') {
      this._identity();
      this._setRotationAngleAxis(angleOrMatrix, axis);
    } else {
      this._setFromMatrix(angleOrMatrix);
    }
  }

  _identity() {
    this._r.fill(0);
    this._r[0] = this._r[4] = this._r[8] = 1.0;
  }

  _get(row, col) { return this._r[row * 3 + col]; }
  _set(row, col, v) { this._r[row * 3 + col] = v; }

  _setFromMatrix(m) {
    for (let i = 0; i < 3; i++)
      for (let j = 0; j < 3; j++)
        this._set(i, j, m[i][j]);
  }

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

  /** Returns 3×3 matrix as nested arrays. */
  getRotMatrix() {
    return [
      [this._r[0], this._r[1], this._r[2]],
      [this._r[3], this._r[4], this._r[5]],
      [this._r[6], this._r[7], this._r[8]],
    ];
  }

  /** Apply this rotation to vector v IN PLACE. */
  rotate(v) {
    const t0 = this._r[0]*v[0] + this._r[1]*v[1] + this._r[2]*v[2];
    const t1 = this._r[3]*v[0] + this._r[4]*v[1] + this._r[5]*v[2];
    const t2 = this._r[6]*v[0] + this._r[7]*v[1] + this._r[8]*v[2];
    v[0] = t0; v[1] = t1; v[2] = t2;
  }

  /** Returns the transpose (= inverse for rotation matrices) as a new Rotation. */
  getTranspose() {
    const rt = new Rotation();
    for (let i = 0; i < 3; i++)
      for (let j = 0; j < 3; j++)
        rt._set(j, i, this._get(i, j));
    return rt;
  }

  trace() { return this._r[0] + this._r[4] + this._r[8]; }

  static zeros() {
    const r = new Rotation();
    r._r.fill(0);
    return r;
  }

  /** Matrix product r1 × r2 → new Rotation. */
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
   * Standard perifocal-to-ECI frame transformation.
   */
  static getEuler313(omega, i, w) {
    const r1 = new Rotation(omega, Z_AXIS);
    const r2 = new Rotation(i, X_AXIS);
    const r3 = new Rotation(w, Z_AXIS);
    return Rotation.mul(r3, Rotation.mul(r2, r1));
  }
}

Rotation.X_AXIS = X_AXIS;
Rotation.Y_AXIS = Y_AXIS;
Rotation.Z_AXIS = Z_AXIS;
