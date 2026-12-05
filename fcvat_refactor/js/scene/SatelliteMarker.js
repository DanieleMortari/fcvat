/**
 * SatelliteMarker.js
 * Renders one satellite as a small 3-D sphere mesh.
 */

import * as THREE from 'three';

// Shared low-poly sphere geometry
const _geo = new THREE.IcosahedronGeometry(1, 1);

// Size range in Three.js units (Earth radius = 1 unit ≈ 6378 km)
const MIN_R = 0.005;   // ~32 km
const MAX_R = 0.05;    // ~320 km

export function satSliderToRadius(v) {
  return MIN_R + (MAX_R - MIN_R) * Math.max(0, Math.min(1, v));
}

export class SatelliteMarker {
  /**
   * @param {number} index
   * @param {{ color?: string, size?: number }} [opts]
   */
  constructor(index, opts = {}) {
    this._index = index;
    const color  = opts.color ?? '#ffffff';
    const slider = opts.size  ?? 0.3;
    const r      = satSliderToRadius(slider);

    this._mat = new THREE.MeshPhongMaterial({
      color,
      emissive:  new THREE.Color(color).multiplyScalar(0.4),
      shininess: 60,
    });

    this._mesh = new THREE.Mesh(_geo, this._mat);
    this._mesh.scale.setScalar(r);

    this.object3d = this._mesh;
  }

  moveTo(x, y, z)    { this._mesh.position.set(x, y, z); }

  setSize(v) { this._mesh.scale.setScalar(satSliderToRadius(v)); }

  setVisible(v) { this._mesh.visible = v; }

  setColor(cssColor) {
    this._mat.color.set(cssColor);
    this._mat.emissive.set(cssColor);
    this._mat.emissive.multiplyScalar(0.4);
  }

  dispose() { this._mat.dispose(); }
}
