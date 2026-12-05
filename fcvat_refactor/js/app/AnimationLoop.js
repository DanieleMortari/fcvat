/**
 * AnimationLoop.js
 * Drives the Three.js render loop and advances simulation time.
 */

import * as THREE from 'three';
import { state } from './AppState.js';

export class AnimationLoop {
  /**
   * @param {import('../scene/SceneManager.js').SceneManager} sceneManager
   */
  constructor(sceneManager) {
    this._scene   = sceneManager;
    this._clock   = new THREE.Clock(false);
    this._rafId   = null;
    this._running = false;
  }

  start() {
    if (this._running) return;
    this._running = true;
    this._clock.start();
    state.setPlaying(true);
    this._tick();
  }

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

  toggle() { this._running ? this.pause() : this.start(); }

  reset() {
    state.setSimTime(0);
    this._scene.update(0);
    this._scene.render();
  }

  seekTo(t) {
    state.setSimTime(t);
    this._scene.update(t);
    this._scene.render();
  }

  _tick() {
    if (!this._running) return;
    this._rafId = requestAnimationFrame(() => this._tick());

    const dt = this._clock.getDelta();
    const ds = dt * state.speedMultiplier;

    let t = state.simTime + ds;
    if (state.simDuration > 0) {
      t = t % state.simDuration;
    }
    state.setSimTime(t);

    this._scene.update(t);
    this._scene.render();
  }
}
