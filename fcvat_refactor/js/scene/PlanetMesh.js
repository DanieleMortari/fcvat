/**
 * PlanetMesh.js
 * Renders a textured sphere for a planet.
 * Planet radius in Three.js units = planet.R * KM_TO_UNITS.
 *
 * Convention used throughout the app:
 *   +Z = north pole (Earth's spin axis)
 *   XY  = equatorial plane
 *
 * Three.js SphereGeometry has its UV north pole at +Y, so we rotate
 * the mesh +90° about X to bring the texture north to +Z.  This is a
 * UV/texture-only correction and must NOT affect the sidereal spin
 * rotation (which lives on the parent group).
*/

import * as THREE from 'three';
import { KM_TO_UNITS } from './SceneManager.js';

export class PlanetMesh {
  /**
   * @param {object} planet  planet descriptor from planets.json
   * @param {string} [imageBase]  base URL for texture images (default 'images/')
   */
  constructor(planet, imageBase = 'images/') {
    this._planet = planet;
    const r = planet.R * KM_TO_UNITS;

    const geo = new THREE.SphereGeometry(r, 64, 32);
    const mat = new THREE.MeshPhongMaterial({
      color:     0x4488ff,
      shininess: 15,
      specular:  new THREE.Color(0x223355),
    });
    this._mesh = new THREE.Mesh(geo, mat);

    // Tilt mesh so +Y (UV north pole) maps to +Z (orbital north pole).
    // Rotating the mesh +90° about X maps local +Y → world +Z.
    this._mesh.rotation.x = Math.PI / 2;

    // Wrap in a group: the group handles sidereal spin (about Z),
    // the mesh handles only the UV correction.
    this._group = new THREE.Group();
    this._group.add(this._mesh);

    // Load texture
    const loader = new THREE.TextureLoader();
    loader.load(
      `${imageBase}${planet.texture}`,
      tex => {
        mat.map   = tex;
        mat.color.set(0xffffff);
        mat.needsUpdate = true;
      },
      undefined,
      () => { /* texture missing — keep solid blue */ }
    );

    this.object3d = this._group;
  }

  /**
   * Set sidereal rotation angle about Z.
   * @param {number} angle  radians
   */
  setAngle(angle) {
    this._group.rotation.z = angle;
  }

  dispose() {
    this._mesh.geometry.dispose();
    if (this._mesh.material.map) this._mesh.material.map.dispose();
    this._mesh.material.dispose();
  }
}
