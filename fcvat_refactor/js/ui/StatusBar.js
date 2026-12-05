/**
 * StatusBar.js
 * Updates the status/info bar at the bottom of the page.
 */

import { state } from '../app/AppState.js';

export class StatusBar {
  constructor(container) {
    this._el      = container;
    this._msgEl   = container.querySelector('#status-message');
    this._timeEl  = container.querySelector('#status-time');
    this._orbitEl = container.querySelector('#status-orbit');

    state.on('time:changed',          e => this._updateTime(e.detail));
    state.on('constellation:changed', e => this._updateOrbit(e.detail));
    state.on('constellation:updated', e => this._updateOrbit(e.detail));
    state.on('constellation:error',   e => this.showError(e.detail));
    state.on('modified:changed',      e => this._updateModified(e.detail));
  }

  showMessage(msg, autoHideMs = 0) {
    if (!this._msgEl) return;
    this._msgEl.textContent = msg;
    this._msgEl.className   = 'status-msg';
    if (autoHideMs > 0)
      setTimeout(() => { if (this._msgEl) this._msgEl.textContent = ''; }, autoHideMs);
  }

  showError(msg) {
    if (!this._msgEl) return;
    this._msgEl.textContent = `⚠ ${msg}`;
    this._msgEl.className   = 'status-error';
  }

  clearMessage() {
    if (this._msgEl) { this._msgEl.textContent = ''; this._msgEl.className = ''; }
  }

  _updateTime(t) {
    if (!this._timeEl) return;
    const fc  = state.constellation;
    const T   = fc ? fc.T : 0;
    const s   = Math.round(t);
    const days = Math.floor(s / 86400);
    const hh  = Math.floor((s % 86400) / 3600).toString().padStart(2, '0');
    const mm  = Math.floor((s % 3600)  / 60).toString().padStart(2, '0');
    const ss  = (s % 60).toString().padStart(2, '0');
    const elapsed = `${days}d ${hh}:${mm}:${ss}`;
    let pct = '';
    if (T > 0) pct = ` (${((t % T) / T * 100).toFixed(1)}%)`;
    this._timeEl.textContent = `t = ${elapsed}${pct}`;
  }

  _updateOrbit(fc) {
    if (!this._orbitEl || !fc) return;
    const DEG = 180 / Math.PI;
    const e   = fc.e    != null ? fc.e.toFixed(4)         : '–';
    const a   = fc.a    != null ? fc.a.toFixed(1)         : '–';
    const T   = fc.T    != null ? (fc.T / 3600).toFixed(3): '–';
    const i   = fc.incl != null ? (fc.incl * DEG).toFixed(2) : '–';
    this._orbitEl.textContent = `a=${a} km  e=${e}  i=${i}°  T=${T} h  Ns=${fc.nsat}`;
  }

  _updateModified(modified) {
    if (!this._msgEl) return;
    if (modified && !this._msgEl.textContent) {
      this._msgEl.textContent = 'Unsaved changes';
      this._msgEl.className   = 'status-modified';
    } else if (!modified && this._msgEl.className === 'status-modified') {
      this._msgEl.textContent = '';
    }
  }
}
