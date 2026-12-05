/**
 * FlowerFileIO.js
 * Save/load Flower Constellation files in both the legacy .flower format
 * and the new JSON v3 format, plus orbital-element export.
 *
 * All file operations are browser-based:
 *   - Save  → anchor download via Blob URL
 *   - Load  → <input type="file"> or drag-and-drop text
 */

import { FlowerConstellation } from '../core/FlowerConstellation.js';
import { state }               from '../app/AppState.js';

export class FlowerFileIO {

  // ── Save (download) ──────────────────────────────────────────────────────

  /**
   * Trigger a browser download of the constellation in legacy .flower format.
   * @param {FlowerConstellation} [fc]  defaults to state.constellation
   * @param {string} [filename]
   */
  static saveLegacy(fc = state.constellation, filename) {
    if (!fc) throw new Error('No constellation to save.');
    const text = fc.serialize();
    const name = filename || fc.fileName || (fc.notes ? `${fc.notes}.flower` : 'constellation.flower');
    FlowerFileIO._download(new Blob([text], { type: 'text/plain' }), name);
    fc.setModified(false);
    state.setFileName(name);
    state.setModified(false);
  }

  /**
   * Trigger a browser download in JSON v3 format.
   * @param {FlowerConstellation} [fc]
   * @param {string} [filename]
   */
  static saveJSON(fc = state.constellation, filename) {
    if (!fc) throw new Error('No constellation to save.');
    const json = JSON.stringify(fc.toJSON(), null, 2);
    const base = (filename || fc.fileName || fc.notes || 'constellation').replace(/\.flower$/, '');
    const name = base.endsWith('.json') ? base : `${base}.json`;
    FlowerFileIO._download(new Blob([json], { type: 'application/json' }), name);
    state.setFileName(name);
    state.setModified(false);
  }

  /**
   * Export orbital elements as plain text (.export).
   * @param {FlowerConstellation} [fc]
   * @param {string} [filename]
   */
  static exportElements(fc = state.constellation, filename) {
    if (!fc) throw new Error('No constellation to export.');
    if (!fc.sats) throw new Error('Call evalOrbit() and createSatellites() first.');
    const text = fc.exportText();
    const name = filename || `F${fc.petals}-${fc.periods}-${fc.nsat}.export`;
    FlowerFileIO._download(new Blob([text], { type: 'text/plain' }), name);
  }

  // ── Load (open) ──────────────────────────────────────────────────────────

  /**
   * Open a file-picker dialog and load the selected file.
   * Detects format automatically (JSON or legacy .flower).
   * @returns {Promise<FlowerConstellation>}
   */
  static async open() {
    const file = await FlowerFileIO._pickFile('.flower,.json');
    return FlowerFileIO.loadFile(file);
  }

  /**
   * Load a File object (from input or drop).
   * @param {File} file
   * @returns {Promise<FlowerConstellation>}
   */
  static async loadFile(file) {
    const text = await file.text();
    const fc   = FlowerFileIO.parseText(text, file.name);
    state.setConstellation(fc);
    state.setFileName(file.name);
    return fc;
  }

  /**
   * Parse a text string as either JSON v3 or legacy .flower.
   * @param {string} text
   * @param {string} [name]   original file name (used as hint)
   * @returns {FlowerConstellation}
   */
  static parseText(text, name = '') {
    const trimmed = text.trimStart();
    if (trimmed.startsWith('{')) {
      // JSON format
      const obj = JSON.parse(trimmed);
      return FlowerConstellation.fromJSON(obj);
    } else {
      // Legacy .flower format
      return FlowerConstellation.deserialize(text, name);
    }
  }

  /**
   * Handle a drop event on the canvas / document.
   * @param {DragEvent} ev
   * @returns {Promise<FlowerConstellation|null>}
   */
  static async handleDrop(ev) {
    ev.preventDefault();
    const files = [...ev.dataTransfer.files].filter(
      f => f.name.endsWith('.flower') || f.name.endsWith('.json')
    );
    if (!files.length) return null;
    return FlowerFileIO.loadFile(files[0]);
  }

  // ── PNG / Video export ────────────────────────────────────────────────────

  /**
   * Download a PNG blob as a file.
   * @param {Blob} pngBlob
   * @param {string} [filename]
   */
  static downloadPNG(pngBlob, filename = 'fcvat_screenshot.png') {
    FlowerFileIO._download(pngBlob, filename);
  }

  /**
   * Download a video blob as a .webm file.
   * @param {Blob} videoBlob
   * @param {string} [filename]
   */
  static downloadVideo(videoBlob, filename = 'fcvat_animation.webm') {
    FlowerFileIO._download(videoBlob, filename);
  }

  // ── Helpers ──────────────────────────────────────────────────────────────

  static _download(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a   = document.createElement('a');
    a.href    = url;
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
