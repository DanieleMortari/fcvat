/**
 * OrbitLine.js
 * Renders the elliptical orbit path for one satellite in ECI frame.
 * Uses the perifocal-to-ECI 3-1-3 rotation to orient the ellipse.
 */

import * as THREE from 'three';
import { Rotation } from '../core/Rotation.js';
import { KM_TO_UNITS } from './SceneManager.js';

export class OrbitLine {
  /**
   * @param {import('../core/FlowerSatellite.js').FlowerSatellite} sat
   * @param {{ color?: string|number, segments?: number }} [opts]
   */
  constructor(sat, opts = {}) {
    this._sat   = sat;
    const color = opts.color    ?? '#00ff88';
    const n     = opts.segments ?? 100;

    const pts  = sat.getOrbitPoints(n);           // flat XYZ in perifocal frame [km]
    const oe   = sat.orbEl;
    const rot  = Rotation.getEuler313(oe.omega, oe.incl, oe.w).getTranspose();

    // Transform every point from perifocal to ECI
    const verts = new Float32Array(pts.length);
    for (let i = 0; i < pts.length; i += 3) {
      const v = [pts[i], pts[i + 1], pts[i + 2]];
      rot.rotate(v);
      verts[i]     = v[0] * KM_TO_UNITS;
      verts[i + 1] = v[1] * KM_TO_UNITS;
      verts[i + 2] = v[2] * KM_TO_UNITS;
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
