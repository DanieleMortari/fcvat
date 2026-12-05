/**
 * SatelliteMarker.js
 * Renders one satellite as a small 3-D sphere mesh.
 * Uses standard depth testing so it is correctly occluded by the planet
 * and any other opaque geometry.
 */

import * as THREE from 'three';
import { KM_TO_UNITS } from './SceneManager.js';

// Shared low-poly sphere geometry (icosahedron looks better at small sizes)
const _geo = new THREE.IcosahedronGeometry(1, 1);  // radius 1, subdivisions 1 → 20 faces

// Size range in Three.js units (Earth radius = 1 unit = 6378 km)
// MIN_R  → slider = 0  (smallest visible dot)
// MAX_R  → slider = 1  (large, unmissable dot)
const MIN_R = 0.005;   // ~32 km — just visible
const MAX_R = 0.05;    // ~320 km — large

/** Convert a 0–1 slider value to a world-space radius. */
export function satSliderToRadius(v) {
  return MIN_R + (MAX_R - MIN_R) * Math.max(0, Math.min(1, v));
}

export class SatelliteMarker {
  /**
   * @param {number} index      satellite index
   * @param {{ color?: string, size?: number }} [opts]
   *   size is a 0–1 slider value (default 0.3 → ~0.014 units, ~90 km)
   */
  constructor(index, opts = {}) {
    this._index = index;

    const color  = opts.color ?? '#ffffff';
    const slider = opts.size  ?? 0.3;
    const r      = satSliderToRadius(slider);

    this._mat = new THREE.MeshPhongMaterial({
      color:     color,
      emissive:  new THREE.Color(color).multiplyScalar(0.4),
      shininess: 60,
    });

    this._mesh = new THREE.Mesh(_geo, this._mat);
    this._mesh.scale.setScalar(r);

    this.object3d = this._mesh;
  }

  /**
   * Move the marker to a position already in Three.js units.
   * @param {number} x
   * @param {number} y
   * @param {number} z
   */
  moveTo(x, y, z) {
    this._mesh.position.set(x, y, z);
  }

  /**
   * Set size from a 0–1 slider value.
   * @param {number} v  0 = minimum, 1 = maximum
   */
  setSize(v) {
    this._mesh.scale.setScalar(satSliderToRadius(v));
  }

  setVisible(v) { this._mesh.visible = v; }

  setColor(cssColor) {
    this._mat.color.set(cssColor);
    this._mat.emissive.set(cssColor);
    this._mat.emissive.multiplyScalar(0.4);
  }

  dispose() {
    this._mat.dispose();
    // _geo is shared — do not dispose it
  }
}
