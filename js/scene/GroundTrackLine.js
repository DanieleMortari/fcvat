/**
 * GroundTrackLine.js
 * Renders the ECEF petal ground-track curve for a Flower Constellation.
 * The curve is computed once (it is time-invariant in ECEF).
 */

import * as THREE from 'three';
import { KM_TO_UNITS } from './SceneManager.js';

export class GroundTrackLine {
  /**
   * @param {import('../core/FlowerConstellation.js').FlowerConstellation} fc
   * @param {{ color?: string|number, baseSteps?: number }} [opts]
   */
  constructor(fc, opts = {}) {
    const color     = opts.color     ?? '#ff8800';
    const baseSteps = opts.baseSteps ?? 200;

    const raw = fc.getPetalOrbitPoints(baseSteps); // Float32Array, flat XYZ [km]

    const verts = new Float32Array(raw.length);
    for (let i = 0; i < raw.length; i += 3) {
      verts[i]     = raw[i]     * KM_TO_UNITS;
      verts[i + 1] = raw[i + 1] * KM_TO_UNITS;
      verts[i + 2] = raw[i + 2] * KM_TO_UNITS;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    const mat = new THREE.LineBasicMaterial({ color });

    this.object3d = new THREE.Line(geo, mat);
    this._mat     = mat;
  }

  setVisible(v) { this.object3d.visible = v; }

  setColor(cssColor) {
    this._mat.color.set(cssColor);
  }

  dispose() {
    this.object3d.geometry.dispose();
    this._mat.dispose();
  }
}
