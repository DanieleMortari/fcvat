/**
 * GroupFileIO.js
 * Save/load a named group of FlowerConstellation objects as a JSON file.
 */

import { FlowerConstellation } from '../core/FlowerConstellation.js';

export class GroupFileIO {

  static serialize(constellations, groupName = '') {
    return JSON.stringify({
      version:        1,
      type:           'fcvat-group',
      name:           groupName,
      createdAt:      new Date().toISOString(),
      constellations: constellations.map(fc => fc.toJSON()),
    }, null, 2);
  }

  static deserialize(text) {
    const obj = JSON.parse(text);
    if (obj.type !== 'fcvat-group') throw new Error('Not an FCVAT group file.');
    const constellations = (obj.constellations || []).map(c => FlowerConstellation.fromJSON(c));
    return { name: obj.name || '', constellations };
  }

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

  static async loadFile(file) {
    const text = await file.text();
    return GroupFileIO.deserialize(text);
  }
}
