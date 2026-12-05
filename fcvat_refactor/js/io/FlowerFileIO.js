/**
 * FlowerFileIO.js
 * Save/load Flower Constellation files (.flower and .json).
 * All file operations are browser-based (download blob / file-input).
 */

import { FlowerConstellation } from '../core/FlowerConstellation.js';
import { state }               from '../app/AppState.js';

export class FlowerFileIO {

  // ── Save ──────────────────────────────────────────────────────────────────

  static saveLegacy(fc = state.constellation, filename) {
    if (!fc) throw new Error('No constellation to save.');
    const text = fc.serialize();
    const name = filename || fc.fileName || (fc.notes ? `${fc.notes}.flower` : 'constellation.flower');
    FlowerFileIO._download(new Blob([text], { type: 'text/plain' }), name);
    fc.setModified(false);
    state.setFileName(name);
    state.setModified(false);
  }

  static saveJSON(fc = state.constellation, filename) {
    if (!fc) throw new Error('No constellation to save.');
    const json = JSON.stringify(fc.toJSON(), null, 2);
    const base = (filename || fc.fileName || fc.notes || 'constellation').replace(/\.flower$/, '');
    const name = base.endsWith('.json') ? base : `${base}.json`;
    FlowerFileIO._download(new Blob([json], { type: 'application/json' }), name);
    state.setFileName(name);
    state.setModified(false);
  }

  static exportElements(fc = state.constellation, filename) {
    if (!fc)      throw new Error('No constellation to export.');
    if (!fc.sats) throw new Error('Call evalOrbit() and createSatellites() first.');
    const text = fc.exportText();
    const name = filename || `F${fc.petals}-${fc.periods}-${fc.nsat}.export`;
    FlowerFileIO._download(new Blob([text], { type: 'text/plain' }), name);
  }

  // ── Load ──────────────────────────────────────────────────────────────────

  static async open() {
    const file = await FlowerFileIO._pickFile('.flower,.json');
    return FlowerFileIO.loadFile(file);
  }

  static async loadFile(file) {
    const text = await file.text();
    const fc   = FlowerFileIO.parseText(text, file.name);
    state.setFileName(file.name);
    return fc;
  }

  static parseText(text, name = '') {
    const trimmed = text.trimStart();
    if (trimmed.startsWith('{')) {
      return FlowerConstellation.fromJSON(JSON.parse(trimmed));
    }
    return FlowerConstellation.deserialize(text, name);
  }

  static async handleDrop(ev) {
    ev.preventDefault();
    const files = [...ev.dataTransfer.files].filter(
      f => f.name.endsWith('.flower') || f.name.endsWith('.json')
    );
    if (!files.length) return null;
    return FlowerFileIO.loadFile(files[0]);
  }

  // ── PNG / Video export ────────────────────────────────────────────────────

  static downloadPNG(pngBlob, filename = 'fcvat_screenshot.png') {
    FlowerFileIO._download(pngBlob, filename);
  }

  static downloadVideo(videoBlob, filename = 'fcvat_animation.webm') {
    FlowerFileIO._download(videoBlob, filename);
  }

  // ── Helpers ──────────────────────────────────────────────────────────────

  static _download(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a   = document.createElement('a');
    a.href     = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }

  static _pickFile(accept) {
    return new Promise((resolve, reject) => {
      const input    = document.createElement('input');
      input.type     = 'file';
      input.accept   = accept;
      input.onchange = () => {
        if (input.files && input.files[0]) resolve(input.files[0]);
        else reject(new Error('No file selected'));
      };
      input.click();
    });
  }
}
