/**
 * MenuController.js
 * Wires up all toolbar menu items (File, View, Animation).
 */

import { state }          from '../app/AppState.js';
import { FlowerFileIO }   from '../io/FlowerFileIO.js';
import { GroupFileIO }    from '../io/GroupFileIO.js';
import { FlowerConstellation } from '../core/FlowerConstellation.js';
import { planetManager }  from '../app/PlanetManager.js';

export class MenuController {
  constructor(animLoop, sceneManager, statusBar) {
    this._anim    = animLoop;
    this._scene   = sceneManager;
    this._status  = statusBar;
    this._captureSession = null;

    this._bindMenu();
  }

  _bindMenu() {
    // File menu
    this._on('menu-new',          () => this._newConstellation());
    this._on('menu-open',         () => this._openFile());
    this._on('menu-save',         () => this._save());
    this._on('menu-saveas',       () => this._saveAs());
    this._on('menu-save-json',    () => this._saveJSON());
    this._on('menu-export-elems', () => this._exportElements());
    this._on('menu-export-png',   () => this._exportPNG());
    this._on('menu-export-video', () => this._toggleVideoCapture());
    this._on('menu-open-group',   () => this._openGroup());
    this._on('menu-save-group',   () => this._saveGroup());

    // Animation menu
    this._on('menu-play',   () => this._anim.start());
    this._on('menu-pause',  () => this._anim.pause());
    this._on('menu-stop',   () => this._anim.reset());
    this._on('menu-toggle', () => this._anim.toggle());

    // View — reference frame
    this._on('menu-frame-eci',  () => this._setFrame('ECI'));
    this._on('menu-frame-ecef', () => this._setFrame('ECEF'));

    state.on('frame:changed', e => this._syncFrameMenu(e.detail));
    this._syncFrameMenu(state.referenceFrame);

    // Toolbar play/pause/stop buttons
    this._on('btn-play',  () => this._anim.start());
    this._on('btn-pause', () => this._anim.pause());
    this._on('btn-stop',  () => this._anim.reset());

    // Planet select
    state.on('planet:select-request', e => {
      try {
        const p = planetManager.select(e.detail);
        if (state.constellation) {
          state.constellation.planet = p;
          state.updateConstellationParams({});
        }
      } catch (err) {
        this._status.showError(err.message);
      }
    });

    // Drag-and-drop on canvas
    const canvas = document.getElementById('render-canvas');
    if (canvas) {
      canvas.addEventListener('dragover', e => e.preventDefault());
      canvas.addEventListener('drop',     e => this._onDrop(e));
    }

    // Help
    this._on('menu-about', () => this._showAbout());
  }

  // ── File operations ────────────────────────────────────────────────────────

  _newConstellation() {
    if (state.modified && !confirm('Unsaved changes will be lost. Continue?')) return;
    const fc = FlowerConstellation.fromDegrees(2, 1, 600, 63.4, 270, state.planet);
    try { fc.evalOrbit(); fc.createSatellites(); } catch(e) {}
    state.setConstellation(fc);
    state.setFileName(null);
    this._status.showMessage('New constellation created.', 3000);
  }

  async _openFile() {
    try {
      const fc = await FlowerFileIO.open();
      fc.evalOrbit();
      fc.createSatellites();
      state.setConstellation(fc);
      this._status.showMessage(`Loaded: ${state.fileName}`, 3000);
    } catch (err) {
      if (err.message !== 'No file selected')
        this._status.showError(err.message);
    }
  }

  _save() {
    if (!state.constellation) return;
    if (!state.fileName) { this._saveAs(); return; }
    try {
      if (state.fileName.endsWith('.json')) FlowerFileIO.saveJSON();
      else                                  FlowerFileIO.saveLegacy();
      this._status.showMessage('Saved.', 2000);
    } catch (err) {
      this._status.showError(err.message);
    }
  }

  _saveAs() {
    const fc = state.constellation;
    if (!fc) return;
    const name = prompt('Save as (.flower or .json):', state.fileName || 'constellation.flower');
    if (!name) return;
    try {
      if (name.endsWith('.json')) FlowerFileIO.saveJSON(fc, name);
      else                        FlowerFileIO.saveLegacy(fc, name);
      this._status.showMessage(`Saved as ${name}`, 2000);
    } catch (err) {
      this._status.showError(err.message);
    }
  }

  _saveJSON() {
    try {
      FlowerFileIO.saveJSON();
      this._status.showMessage('Exported JSON.', 2000);
    } catch (err) {
      this._status.showError(err.message);
    }
  }

  _exportElements() {
    try {
      FlowerFileIO.exportElements();
      this._status.showMessage('Orbital elements exported.', 2000);
    } catch (err) {
      this._status.showError(err.message);
    }
  }

  async _exportPNG() {
    try {
      const blob = await this._scene.capturePNG();
      const name = `fcvat_${Date.now()}.png`;
      FlowerFileIO.downloadPNG(blob, name);
      this._status.showMessage(`Screenshot saved: ${name}`, 2000);
    } catch (err) {
      this._status.showError(err.message);
    }
  }

  _toggleVideoCapture() {
    if (!this._captureSession) {
      this._captureSession = this._scene.startVideoCapture(30);
      const btn = document.getElementById('menu-export-video');
      if (btn) btn.textContent = 'Stop Video Capture';
      this._status.showMessage('Video capture started…', 0);
    } else {
      this._captureSession.stop().then(blob => {
        const name = `fcvat_${Date.now()}.webm`;
        FlowerFileIO.downloadVideo(blob, name);
        this._captureSession = null;
        const btn = document.getElementById('menu-export-video');
        if (btn) btn.textContent = 'Export Video (WebM)…';
        this._status.showMessage(`Video saved: ${name}`, 3000);
      });
    }
  }

  // ── Group operations ──────────────────────────────────────────────────────

  async _openGroup() {
    try {
      const { name, constellations } = await GroupFileIO.open();
      if (constellations.length === 0) {
        this._status.showMessage('Group file is empty.', 3000);
        return;
      }
      const fc = constellations[0];
      fc.evalOrbit();
      fc.createSatellites();
      state.setConstellation(fc);
      this._status.showMessage(
        `Group "${name}" loaded (${constellations.length} constellation(s)).`, 4000
      );
    } catch (err) {
      if (err.message !== 'No file selected')
        this._status.showError(err.message);
    }
  }

  _saveGroup() {
    const fc = state.constellation;
    if (!fc) return;
    const name = prompt('Group name:', '');
    if (name === null) return;
    GroupFileIO.save([fc], `${name || 'group'}.fcgroup`, name);
    this._status.showMessage('Group saved.', 2000);
  }

  // ── Drag-and-drop ─────────────────────────────────────────────────────────

  async _onDrop(ev) {
    try {
      const fc = await FlowerFileIO.handleDrop(ev);
      if (!fc) return;
      fc.evalOrbit();
      fc.createSatellites();
      state.setConstellation(fc);
      this._status.showMessage(`Loaded: ${state.fileName}`, 3000);
    } catch (err) {
      this._status.showError(err.message);
    }
  }

  // ── Reference frame ───────────────────────────────────────────────────────

  _setFrame(frame) {
    state.setReferenceFrame(frame);
    const sel = document.getElementById('sel-frame');
    if (sel) sel.value = frame;
  }

  _syncFrameMenu(frame) {
    const eciEl  = document.getElementById('menu-frame-eci');
    const ecefEl = document.getElementById('menu-frame-ecef');
    if (!eciEl || !ecefEl) return;
    eciEl.textContent  = (frame === 'ECI'  ? '✓ ' : '  ') + 'ECI (Inertial frame)';
    ecefEl.textContent = (frame === 'ECEF' ? '✓ ' : '  ') + 'ECEF (Earth-fixed frame)';
  }

  // ── About ─────────────────────────────────────────────────────────────────

  _showAbout() {
    alert(
      'FCVAT — Flower Constellation Visualization and Analysis Tool\n\n' +
      'JavaScript/Three.js port of the original Java application\n' +
      'by Mortari, Wilkins, Bruccoleri (2003–2007).\n\n' +
      'Controls:\n' +
      '  • Left drag — rotate view\n' +
      '  • Right drag / two-finger drag — pan\n' +
      '  • Scroll / pinch — zoom\n' +
      '  • Drag a .flower or .json file onto the canvas to load it\n\n' +
      'Powered by Three.js r165'
    );
  }

  _on(id, handler) {
    const el = document.getElementById(id);
    if (el) el.addEventListener('click', handler);
  }
}
