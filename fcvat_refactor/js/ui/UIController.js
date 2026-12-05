/**
 * UIController.js
 * Wires up all the left-panel form inputs to AppState.
 * All angle inputs are in degrees; distances in km.
 */

import { state }     from '../app/AppState.js';
import { FlowerConstellation } from '../core/FlowerConstellation.js';
import { FlowerConstellationPerturbed } from '../core/FlowerConstellationPerturbed.js';

export class UIController {
  constructor(menuController, statusBar) {
    this._menu   = menuController;
    this._status = statusBar;

    this._bindInputs();
    this._bindButtons();
    this._bindStateListeners();
  }

  _bindInputs() {
    const numericMap = {
      'inp-petals':      { key: 'petals',      parse: parseInt },
      'inp-periods':     { key: 'periods',     parse: parseInt },
      'inp-hp':          { key: 'hp',          parse: parseFloat },
      'inp-incl':        { key: 'incl',        parse: parseFloat },
      'inp-w':           { key: 'w',           parse: parseFloat },
      'inp-nsat':        { key: 'nsat',        parse: parseInt },
      'inp-phaseNum':    { key: 'phaseNum',    parse: parseInt },
      'inp-phaseDen':    { key: 'phaseDen',    parse: parseInt },
      'inp-phasingStep': { key: 'phasingStep', parse: parseInt },
      'inp-startRAAN':   { key: 'startRAAN',   parse: parseFloat },
      'inp-M0':          { key: 'M0',          parse: parseFloat },
      'inp-rangeRAAN':   { key: 'rangeRAAN',   parse: parseFloat },
      'inp-colatitude':  { key: 'colatitude',  parse: parseFloat },
      'inp-azimuth':     { key: 'azimuth',     parse: parseFloat },
    };

    for (const [id, { key, parse }] of Object.entries(numericMap)) {
      const el = document.getElementById(id);
      if (!el) continue;
      el.addEventListener('change', () => {
        const val = parse(el.value);
        if (!isNaN(val)) state.updateConstellationParams({ [key]: val });
      });
    }

    // Speed slider
    const speedEl = document.getElementById('inp-speed');
    if (speedEl) {
      speedEl.addEventListener('input', () => {
        state.setSpeedMultiplier(parseFloat(speedEl.value));
        const lbl = document.getElementById('lbl-speed');
        if (lbl) lbl.textContent = `${speedEl.value}×`;
      });
    }

    // Reference frame
    const frameEl = document.getElementById('sel-frame');
    if (frameEl) {
      frameEl.addEventListener('change', () => state.setReferenceFrame(frameEl.value));
    }

    // Visibility checkboxes
    const visMap = {
      'chk-orbits':     'setShowOrbits',
      'chk-groundtrack':'setShowGroundTrack',
      'chk-satellites': 'setShowSatellites',
      'chk-axis':       'setShowAxis',
      'chk-equatorial': 'setShowEquatorialPlane',
    };
    for (const [id, setter] of Object.entries(visMap)) {
      const el = document.getElementById(id);
      if (!el) continue;
      el.addEventListener('change', () => state[setter](el.checked));
    }

    // Perturbations
    const pertEl = document.getElementById('chk-perturbations');
    if (pertEl) {
      pertEl.addEventListener('change', () => {
        state.setPerturbations(pertEl.checked);
        this._onPerturbationsToggled(pertEl.checked);
      });
    }

    // Satellite size
    const satSizeEl  = document.getElementById('inp-sat-size');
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

    // Notes
    const notesEl = document.getElementById('inp-notes');
    if (notesEl) {
      notesEl.addEventListener('change', () => {
        if (state.constellation) {
          state.constellation.setNotes(notesEl.value);
          state.setModified(true);
        }
      });
    }
  }

  _bindButtons() {
    this._bindBtn('btn-apply',    () => this._applyCurrentInputs());
    this._bindBtn('btn-circular', () => this._setCircular());
    this._bindBtn('btn-new',      () => this._newConstellation());
  }

  _bindBtn(id, handler) {
    const el = document.getElementById(id);
    if (el) el.addEventListener('click', handler);
  }

  _bindStateListeners() {
    state.on('constellation:changed', e => this._populateFields(e.detail));
    state.on('constellation:updated', e => this._populateFields(e.detail));
    state.on('constellation:error',   e => this._status.showError(e.detail));
    state.on('planets:loaded',        e => this._populatePlanetSelect(e.detail));
    state.on('modified:changed',      e => this._updateTitle(e.detail));
  }

  _populateFields(fc) {
    if (!fc) return;
    const DEG = 180 / Math.PI;
    const set = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.value = val;
    };
    set('inp-petals',      fc.petals);
    set('inp-periods',     fc.periods);
    set('inp-hp',          fc.hp.toFixed(2));
    set('inp-incl',        (fc.incl * DEG).toFixed(4));
    set('inp-w',           (fc.w    * DEG).toFixed(4));
    set('inp-nsat',        fc.nsat);
    set('inp-phaseNum',    fc.phaseNum);
    set('inp-phaseDen',    fc.phaseDen);
    set('inp-phasingStep', fc.phasingStep);
    set('inp-startRAAN',   (fc.startRAAN * DEG).toFixed(4));
    set('inp-M0',          (fc.M0        * DEG).toFixed(4));
    set('inp-rangeRAAN',   (fc.rangeRAAN * DEG).toFixed(4));
    set('inp-colatitude',  (fc.colatitude * DEG).toFixed(4));
    set('inp-azimuth',     (fc.azimuth    * DEG).toFixed(4));
    set('inp-notes',       fc.notes ?? '');

    if (fc.simDate) {
      set('inp-simdate', fc.simDate.toISOString().slice(0, 19));
    }

    // Derived display — these are <span> elements, must use textContent not .value
    const setSpan = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.textContent = val;
    };
    setSpan('disp-a',   fc.a   ? fc.a.toFixed(2)          : '—');
    setSpan('disp-e',   fc.e   ? fc.e.toFixed(6)          : '—');
    setSpan('disp-T',   fc.T   ? (fc.T / 3600).toFixed(4) : '—');
    setSpan('disp-sma', fc.sma ? fc.sma.toFixed(2)        : '—');
  }

  _populatePlanetSelect(planets) {
    const el = document.getElementById('sel-planet');
    if (!el) return;
    el.innerHTML = '';
    for (const p of planets) {
      const opt = document.createElement('option');
      opt.value = p.name;
      opt.textContent = p.name;
      el.appendChild(opt);
    }
    el.value = 'Earth';
    el.addEventListener('change', () => {
      state.emit('planet:select-request', el.value);
    });
  }

  _applyCurrentInputs() {
    const keyMap = {
      'inp-petals':'petals','inp-periods':'periods','inp-hp':'hp',
      'inp-incl':'incl','inp-w':'w','inp-nsat':'nsat',
      'inp-phaseNum':'phaseNum','inp-phaseDen':'phaseDen',
      'inp-phasingStep':'phasingStep','inp-startRAAN':'startRAAN',
      'inp-M0':'M0','inp-rangeRAAN':'rangeRAAN',
      'inp-colatitude':'colatitude','inp-azimuth':'azimuth',
    };
    const params = {};
    for (const [id, key] of Object.entries(keyMap)) {
      const el  = document.getElementById(id);
      if (!el) continue;
      const val = parseFloat(el.value);
      if (!isNaN(val)) params[key] = val;
    }
    state.updateConstellationParams(params);
  }

  _setCircular() {
    if (!state.constellation) return;
    state.constellation.setCircularOrbit();
    state.updateConstellationParams({});
    this._populateFields(state.constellation);
  }

  _newConstellation() {
    const fc = FlowerConstellation.fromDegrees(2, 1, 600, 63.4, 270, state.planet);
    try { fc.evalOrbit(); fc.createSatellites(); } catch (e) {}
    state.setConstellation(fc);
  }

  _onPerturbationsToggled(enabled) {
    const fc = state.constellation;
    if (!fc) return;
    if (enabled && !(fc instanceof FlowerConstellationPerturbed)) {
      const fcp = FlowerConstellationPerturbed.fromConstellation(fc);
      try { fcp.evalOrbit(); fcp.createSatellites(); } catch (e) {}
      state.setConstellation(fcp);
    } else if (!enabled && fc instanceof FlowerConstellationPerturbed) {
      const base = new FlowerConstellation(fc);
      try { base.evalOrbit(); base.createSatellites(); } catch (e) {}
      state.setConstellation(base);
    }
  }

  _updateTitle(modified) {
    const suffix = modified ? ' *' : '';
    const name   = state.fileName ? ` — ${state.fileName}` : '';
    document.title = `FCVAT${name}${suffix}`;
  }
}
