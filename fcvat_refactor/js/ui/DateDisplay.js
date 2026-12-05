/**
 * DateDisplay.js
 * Shows the real-world simulation date overlaid on the 3D canvas.
 */

import { state } from '../app/AppState.js';

export class DateDisplay {
  constructor(el) {
    this._el      = el;
    this._fmtDate = new Intl.DateTimeFormat('en-US', {
      timeZone: 'UTC', year: 'numeric', month: '2-digit', day: '2-digit',
    });
    this._fmtTime = new Intl.DateTimeFormat('en-US', {
      timeZone: 'UTC', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
    });

    state.on('time:changed',          e => this._update(e.detail));
    state.on('constellation:changed', () => this._update(0));
  }

  _update(t) {
    if (!this._el) return;
    const fc      = state.constellation;
    const epochMs = (fc && fc.simDate) ? fc.simDate.getTime() : 0;
    const d       = new Date(epochMs + t * 1000);
    this._el.textContent = `${this._fmtDate.format(d)} ${this._fmtTime.format(d)} UTC`;
  }
}
