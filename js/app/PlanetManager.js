/**
 * PlanetManager.js
 * Loads planet data from planets.json and manages the active planet.
 */

import { state } from './AppState.js';
import { MU_EARTH, RE, TS } from '../core/AstroConstants.js';

export class PlanetManager {
  constructor() {
    this._byName = new Map();
  }

  /**
   * Fetch and parse data/planets.json, populate state.
   * @param {string} [url='data/planets.json']
   */
  async load(url = 'data/planets.json') {
    const resp = await fetch(url);
    if (!resp.ok) throw new Error(`Failed to load planets: ${resp.status}`);
    const list = await resp.json();

    this._byName.clear();
    for (const p of list) {
      // Normalise to the internal planet descriptor shape used by FlowerConstellation
      const descriptor = {
        name:           p.name,
        mu:             p.mu,
        R:              p.equatorialRadius,
        rotationPeriod: p.rotationPeriod,
        texture:        p.texture,
        equatorialRadius: p.equatorialRadius,
        polarRadius:    p.polarRadius,
      };
      this._byName.set(p.name.toLowerCase(), descriptor);
    }

    state.setPlanets([...this._byName.values()]);

    // Default to Earth
    const earth = this._byName.get('earth');
    if (earth) state.setPlanet(earth);

    return [...this._byName.values()];
  }

  /**
   * @param {string} name  case-insensitive
   * @returns {object|undefined}
   */
  getByName(name) {
    return this._byName.get(name.toLowerCase());
  }

  /** @returns {object[]} */
  getAll() {
    return [...this._byName.values()];
  }

  /**
   * Select the active planet by name.
   * @param {string} name
   */
  select(name) {
    const p = this.getByName(name);
    if (!p) throw new Error(`Unknown planet: ${name}`);
    state.setPlanet(p);
    return p;
  }
}

export const planetManager = new PlanetManager();
