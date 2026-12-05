/**
 * PlanetMesh.js
 * Renders a textured sphere for a planet.
 * Planet radius in Three.js units = planet.R * KM_TO_UNITS.
 */

import * as THREE from 'three';
import { KM_TO_UNITS } from './SceneManager.js';
import { TWO_PI } from '../core/AstroConstants.js';

export class PlanetMesh {
  /**
   * @param {object} planet  planet descriptor from planets.json
   */
  constructor(planet) {
    this._planet = planet;
    const r = planet.R * KM_TO_UNITS;

    // Sphere geometry
    const geo  = new THREE.SphereGeometry(r, 64, 32);
    const mat  = new THREE.MeshPhongMaterial({
      color:     0x4488ff,
      shininess: 15,
      specular:  new THREE.Color(0x223355),
    });
    this._mesh = new THREE.Mesh(geo, mat);

    // Rotate the mesh -90° on X so the equatorial texture band sits on the
    // equatorial plane (XY) and the north pole points along +Z, matching the
    // orbital mechanics convention used everywhere else in the app.
    // This is a UV/texture-only correction and must NOT be applied to the
    // sidereal-spin rotation (which is on the parent group below).
    this._mesh.rotation.x = Math.PI / 2;

    // Wrap in a group so setAngle() can spin about Z without disturbing the
    // mesh's fixed X correction above.
    this._group = new THREE.Group();
    this._group.add(this._mesh);

    // Attempt to load texture
    const loader = new THREE.TextureLoader();
    loader.load(
      `../images/${planet.texture}`,
      tex => {
        mat.map     = tex;
        mat.color.set(0xffffff);
        mat.needsUpdate = true;
      },
      undefined,
      () => { /* texture not found — keep solid color */ }
    );

    /** @type {THREE.Object3D} — add this to the scene, not the raw mesh */
    this.object3d = this._group;
  }

  /**
   * Set the planet's sidereal rotation angle directly.
   * Called by SceneManager.update() with ωₑ·t in ECI, 0 in ECEF.
   * Rotates the group (not the mesh) so the X texture-correction is unaffected.
   * @param {number} angle  radians about Z axis
   */
  setAngle(angle) {
    this._group.rotation.z = angle;
  }

  dispose() {
    this._mesh.geometry.dispose();
    if (this._mesh.material.map) this._mesh.material.map.dispose();
    this._mesh.material.dispose();
    this._group.remove(this._mesh);
  }
}
