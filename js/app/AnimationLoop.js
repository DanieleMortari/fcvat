/**
 * AnimationLoop.js
 * Drives the Three.js render loop and advances simulation time.
 * Uses THREE.Clock for delta-time; multiplies by speedMultiplier.
 */

import * as THREE from 'three';
import { state } from './AppState.js';

export class AnimationLoop {
  /**
   * @param {import('../scene/SceneManager.js').SceneManager} sceneManager
   */
  constructor(sceneManager) {
    this._scene   = sceneManager;
    this._clock   = new THREE.Clock(false); // don't autostart
    this._rafId   = null;
    this._running = false;
  }

  /** Start (or resume) the animation loop. */
  start() {
    if (this._running) return;
    this._running = true;
    this._clock.start();
    state.setPlaying(true);
    this._tick();
  }

  /** Pause the animation loop (keeps current simTime). */
  pause() {
    if (!this._running) return;
    this._running = false;
    this._clock.stop();
    if (this._rafId !== null) {
      cancelAnimationFrame(this._rafId);
      this._rafId = null;
    }
    state.setPlaying(false);
  }

  /** Toggle play/pause. */
  toggle() {
    this._running ? this.pause() : this.start();
  }

  /** Reset simulation time to zero and re-render one frame. */
  reset() {
    state.setSimTime(0);
    this._scene.update(0);
    this._scene.render();
  }

  /** Advance to a specific time (also renders one frame). */
  seekTo(t) {
    state.setSimTime(t);
    this._scene.update(t);
    this._scene.render();
  }

  _tick() {
    if (!this._running) return;
    this._rafId = requestAnimationFrame(() => this._tick());

    const dt = this._clock.getDelta();                    // real seconds
    const ds = dt * state.speedMultiplier;                // simulated seconds

    let t = state.simTime + ds;
    if (state.simDuration > 0) {
      t = t % state.simDuration;                          // wrap at end of repeat period
    }
    state.setSimTime(t);

    this._scene.update(t);
    this._scene.render();
  }
}
