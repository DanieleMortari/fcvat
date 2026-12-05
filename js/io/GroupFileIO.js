/**
 * GroupFileIO.js
 * Save/load a named group of FlowerConstellation objects as a JSON file.
 * The group format is a JSON array of FlowerConstellation v3 objects.
 *
 * This replaces the legacy Java group-file mechanism (which stored multiple
 * .flower references in a list file).
 */

import { FlowerConstellation } from '../core/FlowerConstellation.js';

export class GroupFileIO {

  /**
   * Serialize an array of FlowerConstellation objects to a JSON group string.
   * @param {FlowerConstellation[]} constellations
   * @param {string} [groupName]
   * @returns {string}
   */
  static serialize(constellations, groupName = '') {
    return JSON.stringify(
      {
        version:   1,
        type:      'fcvat-group',
        name:      groupName,
        createdAt: new Date().toISOString(),
        constellations: constellations.map(fc => fc.toJSON()),
      },
      null,
      2
    );
  }

  /**
   * Deserialize a group JSON string back to FlowerConstellation objects.
   * @param {string} text
   * @returns {{ name: string, constellations: FlowerConstellation[] }}
   */
  static deserialize(text) {
    const obj = JSON.parse(text);
    if (obj.type !== 'fcvat-group')
      throw new Error('Not an FCVAT group file.');
    const constellations = (obj.constellations || []).map(c => FlowerConstellation.fromJSON(c));
    return { name: obj.name || '', constellations };
  }

  /**
   * Trigger a browser download of the group.
   * @param {FlowerConstellation[]} constellations
   * @param {string} [filename]
   * @param {string} [groupName]
   */
  static save(constellations, filename = 'group.fcgroup', groupName = '') {
    const text = GroupFileIO.serialize(constellations, groupName);
    const blob = new Blob([text], { type: 'application/json' });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement('a');
    a.href     = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }

  /**
   * Open a file-picker and load a group file.
   * @returns {Promise<{ name: string, constellations: FlowerConstellation[] }>}
   */
  static async open() {
    return new Promise((resolve, reject) => {
      const input   = document.createElement('input');
      input.type    = 'file';
      input.accept  = '.fcgroup,.json';
      input.onchange = async () => {
        if (!input.files || !input.files[0]) { reject(new Error('No file selected')); return; }
        const text = await input.files[0].text();
        resolve(GroupFileIO.deserialize(text));
      };
      input.click();
    });
  }

  /**
   * Load a group from a File object (e.g. from drag-and-drop).
   * @param {File} file
   * @returns {Promise<{ name: string, constellations: FlowerConstellation[] }>}
   */
  static async loadFile(file) {
    const text = await file.text();
    return GroupFileIO.deserialize(text);
  }
}
