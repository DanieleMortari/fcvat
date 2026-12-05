/**
 * SceneManager.js
 * Owns the Three.js WebGLRenderer, Scene, Camera, and OrbitControls.
 *
 * Coordinate convention used throughout this app:
 *   +Z = Earth's north pole (celestial north in ECI)
 *   XY  = equatorial plane
 *   Three.js default camera looks down -Z, but OrbitControls handle this.
 */

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { state }           from '../app/AppState.js';
import { PlanetMesh }      from './PlanetMesh.js';
import { OrbitLine }       from './OrbitLine.js';
import { GroundTrackLine } from './GroundTrackLine.js';
import { SatelliteMarker } from './SatelliteMarker.js';
import { RE }              from '../core/AstroConstants.js';

/** Scale factor: Earth radius = 1 Three.js unit. */
export const KM_TO_UNITS = 1 / RE;

export class SceneManager {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {string} [imageBase]  base path for planet textures (default 'images/')
   */
  constructor(canvas, imageBase = 'images/') {
    this._canvas    = canvas;
    this._imageBase = imageBase;

    // ── Renderer ─────────────────────────────────────────────────────────
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      preserveDrawingBuffer: true,   // needed for PNG export
    });
    this.renderer.setPixelRatio(window.devicePixelRatio);
    this.renderer.setSize(canvas.clientWidth, canvas.clientHeight);

    // ── Scene ─────────────────────────────────────────────────────────────
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x000005);

    // ── Starfield background ──────────────────────────────────────────────
    this._addStarfield();

    // ── Camera ────────────────────────────────────────────────────────────
    // Start above the north pole (+Z), looking toward origin.
    this.camera = new THREE.PerspectiveCamera(
      45,
      canvas.clientWidth / canvas.clientHeight,
      0.001,
      1000
    );
    this.camera.position.set(0, -4, 2);
    this.camera.up.set(0, 0, 1);   // Z-up so OrbitControls respect the pole

    // ── Controls ──────────────────────────────────────────────────────────
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = false;
    this.controls.minDistance   = 1.2;
    this.controls.maxDistance   = 20;
    this.controls.addEventListener('change', () => this.render());

    // ── Lights ────────────────────────────────────────────────────────────
    const ambient = new THREE.AmbientLight(0xffffff, 0.4);
    const sun     = new THREE.DirectionalLight(0xffffff, 1.2);
    sun.position.set(5, 3, 5);
    this.scene.add(ambient, sun);

    // ── Axis helper (X=red, Y=green, Z=blue) ─────────────────────────────
    // Z (blue) points north, as per the orbital mechanics convention.
    this._axisHelper = new THREE.AxesHelper(1.8);
    this.scene.add(this._axisHelper);

    // ── Equatorial grid (flat ring in XY plane, z=0) ──────────────────────
    // Z-up means the equatorial plane is XY (z=0).
    this._equatorialGrid = this._buildEquatorialGrid();
    this._equatorialGrid.visible = false;
    this.scene.add(this._equatorialGrid);

    // ── Scene objects ─────────────────────────────────────────────────────
    this._planetMesh  = null;
    this._orbitLines  = [];
    this._groundTrack = null;
    this._satMarkers  = [];

    // ── Groups ────────────────────────────────────────────────────────────
    // _orbitGroup:       ECI orbit ellipses + satellite markers.
    //                    ECI: rotation.z = 0     (fixed in space)
    //                    ECEF: rotation.z = -ωₑ·t (counter-rotates with Earth)
    // _groundTrackGroup: ECEF petal curve.
    //                    ECI:  rotation.z = +ωₑ·t (co-rotates with planet)
    //                    ECEF: rotation.z = 0     (fixed with planet)
    this._orbitGroup       = new THREE.Group();
    this._groundTrackGroup = new THREE.Group();
    this.scene.add(this._orbitGroup, this._groundTrackGroup);

    // ── State listeners ───────────────────────────────────────────────────
    state.on('constellation:updated', () => this._rebuildConstellation());
    state.on('constellation:changed', () => this._rebuildConstellation());
    state.on('planet:changed',        () => this._rebuildPlanet());
    state.on('frame:changed',         () => this._rebuildConstellation());
    state.on('visibility:orbits',     e  => { this._setOrbitVisibility(e.detail); this._refreshFrame(); });
    state.on('visibility:groundTrack',e  => {
      this._groundTrackGroup.visible = e.detail;
      // If enabling and no ground track exists yet, build it now.
      if (e.detail && !this._groundTrack) {
        const fc = state.constellation;
        if (fc && fc.sats) {
          try {
            this._groundTrack = new GroundTrackLine(fc, { color: state.colors.groundTrack });
            this._groundTrackGroup.add(this._groundTrack.object3d);
          } catch (err) {
            console.warn('GroundTrackLine build failed:', err);
          }
        }
      } else if (this._groundTrack) {
        this._groundTrack.setVisible(e.detail);
      }
      this._refreshFrame();
    });
    state.on('visibility:satellites', e  => { this._satMarkers.forEach(m => m.setVisible(e.detail)); this._refreshFrame(); });
    state.on('visibility:axis',       e  => { this._axisHelper.visible = e.detail; this._refreshFrame(); });
    state.on('visibility:equatorialPlane', e => { this._equatorialGrid.visible = e.detail; this._refreshFrame(); });
    state.on('color:changed',         ()  => { this._applyColors(); this._refreshFrame(); });
    state.on('satellite:size',        e  => { this._satMarkers.forEach(m => m.setSize(e.detail)); this._refreshFrame(); });

    // ── Resize ────────────────────────────────────────────────────────────
    new ResizeObserver(() => this._onResize()).observe(canvas.parentElement ?? canvas);
  }

  // ── Planet ────────────────────────────────────────────────────────────────

  _rebuildPlanet() {
    if (this._planetMesh) {
      this.scene.remove(this._planetMesh.object3d);
      this._planetMesh.dispose();
    }
    const p = state.planet;
    if (!p) return;
    this._planetMesh = new PlanetMesh(p, this._imageBase);
    this.scene.add(this._planetMesh.object3d);
    this._refreshFrame();
  }

  // ── Constellation ─────────────────────────────────────────────────────────

  _rebuildConstellation() {
    this._orbitGroup.clear();
    this._orbitLines = [];
    this._satMarkers = [];

    if (this._groundTrack) {
      this._groundTrackGroup.remove(this._groundTrack.object3d);
      this._groundTrack.dispose();
      this._groundTrack = null;
    }

    const fc = state.constellation;
    if (!fc || !fc.sats) return;

    for (let i = 0; i < fc.sats.length; i++) {
      const line = new OrbitLine(fc.sats[i], { color: state.colors.orbit });
      this._orbitGroup.add(line.object3d);
      this._orbitLines.push(line);
    }

    if (state.showGroundTrack) {
      try {
        this._groundTrack = new GroundTrackLine(fc, { color: state.colors.groundTrack });
        this._groundTrackGroup.add(this._groundTrack.object3d);
      } catch (err) {
        console.warn('GroundTrackLine build failed:', err);
      }
    }

    for (let i = 0; i < fc.sats.length; i++) {
      const marker = new SatelliteMarker(i, { color: state.colors.satellite, size: state.satSize });
      this._orbitGroup.add(marker.object3d);
      this._satMarkers.push(marker);
    }

    this._setOrbitVisibility(state.showOrbits);
    this._refreshFrame();
  }

  _setOrbitVisibility(v) { this._orbitLines.forEach(l => l.setVisible(v)); }

  _applyColors() {
    this._orbitLines.forEach(l => l.setColor(state.colors.orbit));
    this._satMarkers.forEach(m => m.setColor(state.colors.satellite));
    if (this._groundTrack) this._groundTrack.setColor(state.colors.groundTrack);
  }

  // ── Per-frame update ──────────────────────────────────────────────────────

  /**
   * Advance all animated objects to simulation time t [s].
   *
   * ECI mode:
   *   • _orbitGroup      rotation.z = 0         (fixed in space)
   *   • _groundTrackGroup rotation.z = +ωₑ·t    (rotates with planet)
   *   • planet mesh       rotation.z = +ωₑ·t
   *
   * ECEF mode:
   *   • _orbitGroup      rotation.z = -ωₑ·t    (drifts westward)
   *   • _groundTrackGroup rotation.z = 0        (fixed with planet)
   *   • planet mesh       rotation.z = 0
   *
   * @param {number} t  simulation time [s]
   */
  update(t) {
    const fc = state.constellation;
    if (!fc || !fc.sats) return;

    const ecef  = state.referenceFrame === 'ECEF';
    const planet = state.planet;
    const we    = planet ? (2 * Math.PI / Math.abs(planet.rotationPeriod)) : 0;
    const angle = we * t;

    if (ecef) {
      this._orbitGroup.rotation.z       = -angle;
      this._groundTrackGroup.rotation.z =  0;
      if (this._planetMesh) this._planetMesh.setAngle(0);
    } else {
      this._orbitGroup.rotation.z       =  0;
      this._groundTrackGroup.rotation.z =  angle;
      if (this._planetMesh) this._planetMesh.setAngle(angle);
    }

    // Satellite positions are always computed in ECI.
    // The group's rotation.z applies the frame transform automatically.
    const positions = fc.getECIPositions(t);
    for (let i = 0; i < positions.length && i < this._satMarkers.length; i++) {
      const { x, y, z } = positions[i];
      this._satMarkers[i].moveTo(x * KM_TO_UNITS, y * KM_TO_UNITS, z * KM_TO_UNITS);
    }
  }

  // ── Render ────────────────────────────────────────────────────────────────

  _refreshFrame() {
    this.update(state.simTime);
    this.render();
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }

  // ── Export ────────────────────────────────────────────────────────────────

  capturePNG() {
    return new Promise((resolve, reject) => {
      this.render();
      this._canvas.toBlob(blob => {
        if (blob) resolve(blob);
        else reject(new Error('canvas.toBlob failed'));
      }, 'image/png');
    });
  }

  startVideoCapture(fps = 30) {
    const stream   = this._canvas.captureStream(fps);
    const recorder = new MediaRecorder(stream, { mimeType: 'video/webm;codecs=vp9' });
    const chunks   = [];

    recorder.ondataavailable = e => { if (e.data.size > 0) chunks.push(e.data); };

    const stop = () => new Promise((resolve) => {
      recorder.onstop = () => resolve(new Blob(chunks, { type: 'video/webm' }));
      recorder.stop();
    });

    recorder.start(100);
    return { recorder, stop };
  }

  // ── Helpers ───────────────────────────────────────────────────────────────

  _addStarfield() {
    const count  = 4000;
    const verts  = new Float32Array(count * 3);
    for (let i = 0; i < count * 3; i++) {
      verts[i] = (Math.random() - 0.5) * 900;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    const mat = new THREE.PointsMaterial({ color: 0xffffff, size: 0.3, sizeAttenuation: true });
    this.scene.add(new THREE.Points(geo, mat));
  }

  _buildEquatorialGrid() {
    // Equatorial plane = XY plane (z=0) in Z-up convention.
    const n     = 72;
    const verts = [];
    const r     = 1.05;   // just outside Earth's radius in Three.js units
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2;
      verts.push(Math.cos(a) * r, Math.sin(a) * r, 0);   // XY plane, z=0
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    return new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0x334455 }));
  }

  _onResize() {
    const w = this._canvas.clientWidth;
    const h = this._canvas.clientHeight;
    if (w === 0 || h === 0) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.render();
  }
}
