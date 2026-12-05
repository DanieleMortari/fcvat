/**
 * UIController.js
 * Wires up the parameter panel inputs to AppState.
 * All angle inputs are in degrees; distances in km.
 */

import { state }     from '../app/AppState.js';
import { FlowerConstellation } from '../core/FlowerConstellation.js';
import { FlowerConstellationPerturbed } from '../core/FlowerConstellationPerturbed.js';

export class UIController {
  /**
   * @param {import('./MenuController.js').MenuController} menuController
   * @param {import('./StatusBar.js').StatusBar} statusBar
   */
  constructor(menuController, statusBar) {
    this._menu   = menuController;
    this._status = statusBar;

    this._bindInputs();
    this._bindButtons();
    this._bindStateListeners();
  }

  // ── Bind <input> fields to state updates ─────────────────────────────────

  _bindInputs() {
    // Map from input element id → parameter key in updateConstellationParams
    const numericMap = {
      'inp-petals':    { key: 'petals',   parse: parseInt },
      'inp-periods':   { key: 'periods',  parse: parseInt },
      'inp-hp':        { key: 'hp',       parse: parseFloat },
      'inp-incl':      { key: 'incl',     parse: parseFloat },
      'inp-w':         { key: 'w',        parse: parseFloat },
      'inp-nsat':      { key: 'nsat',     parse: parseInt },
      'inp-phaseNum':  { key: 'phaseNum', parse: parseInt },
      'inp-phaseDen':  { key: 'phaseDen', parse: parseInt },
      'inp-phasingStep': { key: 'phasingStep', parse: parseInt },
      'inp-startRAAN': { key: 'startRAAN', parse: parseFloat },
      'inp-M0':        { key: 'M0',        parse: parseFloat },
    };

    for (const [id, { key, parse }] of Object.entries(numericMap)) {
      const el = document.getElementById(id);
      if (!el) continue;
      el.addEventListener('change', () => {
        const val = parse(el.value);
        if (!isNaN(val)) {
          state.updateConstellationParams({ [key]: val });
        }
      });
    }

    // Speed multiplier slider
    const speedEl = document.getElementById('inp-speed');
    if (speedEl) {
      speedEl.addEventListener('input', () => {
        state.setSpeedMultiplier(parseFloat(speedEl.value));
        const lbl = document.getElementById('lbl-speed');
        if (lbl) lbl.textContent = `${speedEl.value}×`;
      });
    }

    // Reference frame select
    const frameEl = document.getElementById('sel-frame');
    if (frameEl) {
      frameEl.addEventListener('change', () =>
        state.setReferenceFrame(frameEl.value)
      );
    }

    // Visibility checkboxes
    const visMap = {
      'chk-orbits':     'showOrbits',
      'chk-groundtrack':'showGroundTrack',
      'chk-satellites': 'showSatellites',
    };
    for (const [id, setter] of Object.entries(visMap)) {
      const el = document.getElementById(id);
      if (!el) continue;
      el.addEventListener('change', () => {
        const method = `set${setter.charAt(0).toUpperCase()}${setter.slice(1)}`;
        state[method](el.checked);
      });
    }

    // Perturbations checkbox
    const pertEl = document.getElementById('chk-perturbations');
    if (pertEl) {
      pertEl.addEventListener('change', () => {
        state.setPerturbations(pertEl.checked);
        this._onPerturbationsToggled(pertEl.checked);
      });
    }

    // Satellite size slider
    const satSizeEl = document.getElementById('inp-sat-size');
    const satSizeLbl = document.getElementById('lbl-sat-size');
    if (satSizeEl) {
      satSizeEl.addEventListener('input', () => {
        const v = parseFloat(satSizeEl.value);
        state.setSatSize(v);
        if (satSizeLbl) satSizeLbl.textContent = v.toFixed(2);
      });
    }

    // Simulation date
    const dateEl = document.getElementById('inp-simdate');
    if (dateEl) {
      dateEl.addEventListener('change', () => {
        const d = new Date(dateEl.value + 'Z');
        if (!isNaN(d.getTime()) && state.constellation) {
          state.constellation.setSimDate(d);
          state.setModified(true);
          state.emit('constellation:updated', state.constellation);
        }
      });
    }
  }

  // ── Buttons ───────────────────────────────────────────────────────────────

  _bindButtons() {
    this._bindBtn('btn-apply',      () => this._applyCurrentInputs());
    this._bindBtn('btn-new',        () => this._newConstellation());
  }

  _bindBtn(id, handler) {
    const el = document.getElementById(id);
    if (el) el.addEventListener('click', handler);
  }

  // ── State listeners → update UI ───────────────────────────────────────────

  _bindStateListeners() {
    state.on('constellation:changed', e => this._populateFields(e.detail));
    state.on('constellation:updated', e => this._populateFields(e.detail));
    state.on('constellation:error',   e => this._status.showError(e.detail));
    state.on('planets:loaded',        e => this._populatePlanetSelect(e.detail));
    state.on('modified:changed',      e => this._updateTitle(e.detail));
  }

  // ── Field population ──────────────────────────────────────────────────────

  _populateFields(fc) {
    if (!fc) return;
    const DEG = 180 / Math.PI;
    const set = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.value = (typeof val === 'number') ? val : val;
    };
    set('inp-petals',    fc.petals);
    set('inp-periods',   fc.periods);
    set('inp-hp',        fc.hp.toFixed(2));
    set('inp-incl',      (fc.incl * DEG).toFixed(4));
    set('inp-w',         (fc.w    * DEG).toFixed(4));
    set('inp-nsat',      fc.nsat);
    set('inp-phaseNum',  fc.phaseNum);
    set('inp-phaseDen',  fc.phaseDen);
    set('inp-phasingStep', fc.phasingStep);
    set('inp-startRAAN', (fc.startRAAN * DEG).toFixed(4));
    set('inp-M0',        (fc.M0       * DEG).toFixed(4));

    if (fc.simDate) {
      const iso = fc.simDate.toISOString().slice(0, 19);  // "yyyy-MM-ddTHH:mm:ss"
      set('inp-simdate', iso);
    }

    // Derived display — a, e, i, ω, T, Rp, Ra
    const setSpan = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.textContent = val;
    };
    setSpan('disp-a',     fc.a     ? fc.a.toFixed(2)               : '—');
    setSpan('disp-e',     fc.e     ? fc.e.toFixed(6)               : '—');
    setSpan('disp-i',     fc.incl  != null ? (fc.incl * DEG).toFixed(4) : '—');
    setSpan('disp-omega', fc.w     != null ? (fc.w    * DEG).toFixed(4) : '—');
    setSpan('disp-T',     fc.T     ? (fc.T / 3600).toFixed(4)      : '—');
    const Rp = (fc.a && fc.e != null) ? fc.a * (1 - fc.e) : null;
    const Ra = (fc.a && fc.e != null) ? fc.a * (1 + fc.e) : null;
    setSpan('disp-rp',    Rp ? Rp.toFixed(2) : '—');
    setSpan('disp-ra',    Ra ? Ra.toFixed(2) : '—');
  }

  _populatePlanetSelect(planets) {
    const el = document.getElementById('sel-planet');
    if (!el) return;
    el.innerHTML = '';
    for (const p of planets) {
      const opt   = document.createElement('option');
      opt.value   = p.name;
      opt.textContent = p.name;
      el.appendChild(opt);
    }
    el.addEventListener('change', () => {
      state.emit('planet:select-request', el.value);
    });
    // Select Earth by default
    el.value = 'Earth';
  }

  // ── Handlers ──────────────────────────────────────────────────────────────

  _applyCurrentInputs() {
    // Read all numeric inputs and push to state
    const ids = [
      'inp-petals','inp-periods','inp-hp','inp-incl','inp-w',
      'inp-nsat','inp-phaseNum','inp-phaseDen','inp-phasingStep',
      'inp-startRAAN','inp-M0',
    ];
    const params = {};
    const keyMap = {
      'inp-petals':'petals','inp-periods':'periods','inp-hp':'hp',
      'inp-incl':'incl','inp-w':'w','inp-nsat':'nsat',
      'inp-phaseNum':'phaseNum','inp-phaseDen':'phaseDen',
      'inp-phasingStep':'phasingStep','inp-startRAAN':'startRAAN',
      'inp-M0':'M0',
    };
    for (const id of ids) {
      const el  = document.getElementById(id);
      if (!el) continue;
      const val = parseFloat(el.value);
      if (!isNaN(val)) params[keyMap[id]] = val;
    }
    state.updateConstellationParams(params);
  }

  _setCircular() {
    if (!state.constellation) return;
    state.constellation.setCircularOrbit();
    state.updateConstellationParams({});  // re-evaluate
    this._populateFields(state.constellation);
  }

  _newConstellation() {
    const fc = FlowerConstellation.fromDegrees(2, 1, 600, 63.4, 270, state.planet);
    fc.simDate = new Date();   // default start date = current time
    try {
      fc.evalOrbit();
      fc.createSatellites();
    } catch (e) {
      // ignore — will show error via state event
    }
    state.setConstellation(fc);
  }

  _onPerturbationsToggled(enabled) {
    const fc = state.constellation;
    if (!fc) return;
    if (enabled && !(fc instanceof FlowerConstellationPerturbed)) {
      const fcp = FlowerConstellationPerturbed.fromConstellation(fc);
      try {
        fcp.evalOrbit();
        fcp.createSatellites();
      } catch (e) { /* ignore */ }
      state.setConstellation(fcp);
    } else if (!enabled && fc instanceof FlowerConstellationPerturbed) {
      const base = new FlowerConstellation(fc);
      try {
        base.evalOrbit();
        base.createSatellites();
      } catch (e) { /* ignore */ }
      state.setConstellation(base);
    }
  }

  _updateTitle(modified) {
    const suffix = modified ? ' *' : '';
    const name   = state.fileName ? ` — ${state.fileName}` : '';
    document.title = `FCVAT${name}${suffix}`;
  }
}
