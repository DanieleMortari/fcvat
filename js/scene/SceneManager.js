/**
 * SceneManager.js
 * Owns the Three.js WebGLRenderer, Scene, Camera, and OrbitControls.
 * Delegates constellation/planet object updates to child view objects.
 */

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { state }         from '../app/AppState.js';
import { PlanetMesh }    from './PlanetMesh.js';
import { OrbitLine }     from './OrbitLine.js';
import { GroundTrackLine } from './GroundTrackLine.js';
import { SatelliteMarker } from './SatelliteMarker.js';
import { RE } from '../core/AstroConstants.js';

// Scale factor: Three.js units per km (keep planet a reasonable size in NDC)
export const KM_TO_UNITS = 1 / RE;  // Earth radius = 1 unit

export class SceneManager {
  /**
   * @param {HTMLCanvasElement} canvas
   */
  constructor(canvas) {
    this._canvas = canvas;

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

    // ── Camera ────────────────────────────────────────────────────────────
    this.camera = new THREE.PerspectiveCamera(
      45,
      canvas.clientWidth / canvas.clientHeight,
      0.001,
      1000
    );
    this.camera.position.set(0, 0, 4);

    // ── Controls ──────────────────────────────────────────────────────────
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = false;  // damping needs a live rAF loop; we use on-demand rendering
    this.controls.minDistance   = 1.2;
    this.controls.maxDistance   = 20;

    // Re-render whenever the camera moves (drag / zoom / pan) so the view
    // updates immediately even when the animation loop is paused or stopped.
    this.controls.addEventListener('change', () => this.render());

    // ── Lights ────────────────────────────────────────────────────────────
    const ambient = new THREE.AmbientLight(0xffffff, 0.4);
    const sun     = new THREE.DirectionalLight(0xffffff, 1.2);
    sun.position.set(5, 3, 5);
    this.scene.add(ambient, sun);

    // ── Axis helper ───────────────────────────────────────────────────────
    this._axisHelper = new THREE.AxesHelper(1.8);
    this.scene.add(this._axisHelper);

    // ── Equatorial grid ───────────────────────────────────────────────────
    this._equatorialGrid = this._buildEquatorialGrid();
    this._equatorialGrid.visible = false;
    this.scene.add(this._equatorialGrid);

    // ── Scene objects (managed externally, added here) ────────────────────
    this._planetMesh     = null;   // PlanetMesh
    this._orbitLines     = [];     // OrbitLine[]
    this._groundTrack    = null;   // GroundTrackLine
    this._satMarkers     = [];     // SatelliteMarker[]

    // ── Groups ────────────────────────────────────────────────────────────
    // _orbitGroup       : ECI orbit ellipses + satellite markers as one rigid unit.
    //                     rotation.z = 0 in ECI, = -ωₑ·t in ECEF.
    // _groundTrackGroup : ECEF petal curve.
    //                     rotation.z = +ωₑ·t in ECI, = 0 in ECEF.
    this._orbitGroup       = new THREE.Group();
    this._groundTrackGroup = new THREE.Group();
    this.scene.add(this._orbitGroup, this._groundTrackGroup);

    // ── State listeners ───────────────────────────────────────────────────
    state.on('constellation:updated', () => this._rebuildConstellation());
    state.on('constellation:changed', () => this._rebuildConstellation());
    state.on('planet:changed',        () => this._rebuildPlanet());
    state.on('frame:changed',         () => this._rebuildConstellation());
    state.on('visibility:orbits',     e  => { this._setOrbitVisibility(e.detail);    this._refreshFrame(); });
    state.on('visibility:groundTrack',e  => {
      this._groundTrackGroup.visible = e.detail;
      if (this._groundTrack) this._groundTrack.setVisible(e.detail);
      this._refreshFrame();
    });
    state.on('visibility:satellites', e  => { this._satMarkers.forEach(m => m.setVisible(e.detail)); this._refreshFrame(); });
    state.on('visibility:axis',       e  => { this._axisHelper.visible = e.detail;   this._refreshFrame(); });
    state.on('visibility:equatorialPlane', e => { this._equatorialGrid.visible = e.detail; this._refreshFrame(); });
    state.on('color:changed',         ()  => { this._applyColors();                  this._refreshFrame(); });
    state.on('satellite:size',        e  => { this._satMarkers.forEach(m => m.setSize(e.detail)); this._refreshFrame(); });

    // ── Resize observer ───────────────────────────────────────────────────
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
    this._planetMesh = new PlanetMesh(p);
    this.scene.add(this._planetMesh.object3d);
    this._refreshFrame();
  }

  // ── Constellation ─────────────────────────────────────────────────────────

  _rebuildConstellation() {
    // Clear previous objects — markers live inside _orbitGroup now
    this._orbitGroup.clear();
    this._orbitLines  = [];
    this._satMarkers  = [];

    if (this._groundTrack) {
      this._groundTrackGroup.remove(this._groundTrack.object3d);
      this._groundTrack.dispose();
      this._groundTrack = null;
    }

    const fc = state.constellation;
    if (!fc || !fc.sats) return;

    // Orbit lines — always drawn in ECI perifocal frame, one ellipse per satellite
    for (let i = 0; i < fc.sats.length; i++) {
      const line = new OrbitLine(fc.sats[i], { color: state.colors.orbit });
      this._orbitGroup.add(line.object3d);
      this._orbitLines.push(line);
    }

    // Ground track — always built so toggling visibility works at any time.
    // Initial visibility is taken from state.showGroundTrack.
    this._groundTrack = new GroundTrackLine(fc, { color: state.colors.groundTrack });
    this._groundTrackGroup.add(this._groundTrack.object3d);
    this._groundTrack.setVisible(state.showGroundTrack);
    this._groundTrackGroup.visible = state.showGroundTrack;

    // Satellite markers — added to _orbitGroup so they rotate with the orbit
    // ellipses as one rigid unit. This guarantees they stay on their orbit in
    // both ECI and ECEF regardless of the group's rotation.z.
    for (let i = 0; i < fc.sats.length; i++) {
      const marker = new SatelliteMarker(i, { color: state.colors.satellite, size: state.satSize });
      this._orbitGroup.add(marker.object3d);
      this._satMarkers.push(marker);
    }

    this._setOrbitVisibility(state.showOrbits);
    this._refreshFrame();
  }

  _setOrbitVisibility(v) {
    this._orbitLines.forEach(l => l.setVisible(v));
  }

  _applyColors() {
    this._orbitLines.forEach(l => l.setColor(state.colors.orbit));
    this._satMarkers.forEach(m => m.setColor(state.colors.satellite));
    if (this._groundTrack) this._groundTrack.setColor(state.colors.groundTrack);
  }

  // ── Per-frame update ──────────────────────────────────────────────────────

  /**
   * Advance all animated objects to simulation time t [s].
   *
   * Convention (Z = north pole throughout):
   *
   *   ECI mode  — inertial frame is fixed:
   *     • _orbitGroup (ellipses + markers)   rotation.z = 0     (fixed in space)
   *     • _groundTrackGroup                  rotation.z = +ωₑ·t (co-rotates with planet)
   *     • planet mesh                        rotation.z = +ωₑ·t
   *
   *   ECEF mode — Earth-fixed frame:
   *     • _orbitGroup (ellipses + markers)   rotation.z = -ωₑ·t (drift westward)
   *     • _groundTrackGroup                  rotation.z = 0     (fixed with planet)
   *     • planet mesh                        rotation.z = 0
   *
   * @param {number} t  simulation time [s]
   */
  update(t) {
    const fc = state.constellation;
    if (!fc || !fc.sats) return;

    const ecef   = state.referenceFrame === 'ECEF';
    const planet = state.planet;
    const we     = planet ? (2 * Math.PI / Math.abs(planet.rotationPeriod)) : 0;
    // Normalize angle to [0, 2π) so the texture does not jump when sim time wraps
    const angle  = (we * t) % (2 * Math.PI);

    if (ecef) {
      // ECEF: planet and ground track fixed; orbit ellipses counter-rotate
      this._orbitGroup.rotation.z       = -angle;
      this._groundTrackGroup.rotation.z =  0;
      if (this._planetMesh) this._planetMesh.setAngle(0);
    } else {
      // ECI: orbit ellipses fixed; ground track and planet co-rotate
      this._orbitGroup.rotation.z       =  0;
      this._groundTrackGroup.rotation.z =  angle;
      if (this._planetMesh) this._planetMesh.setAngle(angle);
    }

    // Satellite positions — always ECI.
    // The group's rotation.z already encodes the frame transform:
    //   ECI mode:  rotation.z = 0     → ECI positions render as-is ✓
    //   ECEF mode: rotation.z = -ωₑ·t → ECI positions appear Earth-fixed ✓
    // Using ECEF positions here would double-apply the rotation and break sync.
    const positions = fc.getECIPositions(t);

    for (let i = 0; i < positions.length && i < this._satMarkers.length; i++) {
      const { x, y, z } = positions[i];
      this._satMarkers[i].moveTo(x * KM_TO_UNITS, y * KM_TO_UNITS, z * KM_TO_UNITS);
    }
  }

  // ── Render ────────────────────────────────────────────────────────────────

  /**
   * Render one frame at the current simulation time.
   * Called whenever the scene changes while the animation loop is paused
   * (e.g. Apply button, file load, planet change, visibility toggles).
   */
  _refreshFrame() {
    this.update(state.simTime);
    this.render();
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }

  // ── Export ────────────────────────────────────────────────────────────────

  /**
   * Capture the current frame as a PNG blob.
   * @returns {Promise<Blob>}
   */
  capturePNG() {
    return new Promise((resolve, reject) => {
      this.render();
      this._canvas.toBlob(blob => {
        if (blob) resolve(blob);
        else reject(new Error('canvas.toBlob failed'));
      }, 'image/png');
    });
  }

  /**
   * Start a MediaRecorder-based video capture.
   * @param {number} [fps=30]
   * @returns {{ recorder: MediaRecorder, stop: ()=>Promise<Blob> }}
   */
  startVideoCapture(fps = 30) {
    const stream   = this._canvas.captureStream(fps);
    const recorder = new MediaRecorder(stream, { mimeType: 'video/webm;codecs=vp9' });
    const chunks   = [];

    recorder.ondataavailable = e => { if (e.data.size > 0) chunks.push(e.data); };

    const stop = () => new Promise((resolve) => {
      recorder.onstop = () => resolve(new Blob(chunks, { type: 'video/webm' }));
      recorder.stop();
    });

    recorder.start(100);  // collect every 100 ms
    return { recorder, stop };
  }

  // ── Helpers ───────────────────────────────────────────────────────────────

  _buildEquatorialGrid() {
    const geo  = new THREE.BufferGeometry();
    const n    = 72;
    const verts = [];
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2;
      verts.push(Math.cos(a) * 1.05, 0, Math.sin(a) * 1.05);
    }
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
  }
}
