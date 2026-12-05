/**
 * AppState.js
 * Central observable state store for FCVAT.
 * Extends EventTarget so any module can listen for changes.
 *
 * Usage:
 *   import { state } from './AppState.js';
 *   state.on('constellation:changed', e => console.log(e.detail));
 *   state.setConstellation(fc);
 */

export class AppState extends EventTarget {
  constructor() {
    super();

    // ── Constellation ──────────────────────────────────────────────────
    /** @type {import('../core/FlowerConstellation.js').FlowerConstellation|null} */
    this.constellation = null;

    /** @type {boolean} true = J2 perturbations active */
    this.perturbationsEnabled = false;

    // ── Animation ──────────────────────────────────────────────────────
    /** @type {boolean} */
    this.playing = false;

    /** @type {number} animation speed multiplier (1 = real-time) */
    this.speedMultiplier = 500;

    /** @type {number} simulation time [seconds since epoch] */
    this.simTime = 0;

    /** @type {number} simulation duration [seconds] — one full repeat period by default */
    this.simDuration = 0;

    // ── View ────────────────────────────────────────────────────────────
    /** @type {'ECI'|'ECEF'} */
    this.referenceFrame = 'ECI';

    /** @type {boolean} show orbit lines */
    this.showOrbits = false;

    /** @type {boolean} show ground track */
    this.showGroundTrack = false;

    /** @type {boolean} show satellite markers */
    this.showSatellites = true;

    /** @type {number} satellite size, 0–1 slider value (default 0.3) */
    this.satSize = 0.3;

    /** @type {boolean} show planet axis */
    this.showAxis = true;

    /** @type {boolean} show equatorial plane grid */
    this.showEquatorialPlane = false;

    // ── Planet ──────────────────────────────────────────────────────────
    /** @type {object|null} currently active planet data record from planets.json */
    this.planet = null;

    /** @type {object[]} full planet list loaded from planets.json */
    this.planets = [];

    // ── Colors ──────────────────────────────────────────────────────────
    this.colors = {
      orbit:       '#00ff88',
      groundTrack: '#ff8800',
      satellite:   '#ffffff',
      planet:      '#4488ff',
    };

    // ── File ────────────────────────────────────────────────────────────
    /** @type {string|null} currently open file name */
    this.fileName = null;

    /** @type {boolean} unsaved changes */
    this.modified = false;
  }

  // ── Convenience emit ────────────────────────────────────────────────────

  /**
   * Emit a CustomEvent with the given name and optional detail.
   * @param {string} name
   * @param {*} [detail]
   */
  emit(name, detail) {
    this.dispatchEvent(new CustomEvent(name, { detail }));
  }

  /**
   * Add an event listener (alias for addEventListener).
   * @param {string} event
   * @param {Function} handler
   */
  on(event, handler) {
    this.addEventListener(event, handler);
  }

  /**
   * Remove an event listener (alias for removeEventListener).
   * @param {string} event
   * @param {Function} handler
   */
  off(event, handler) {
    this.removeEventListener(event, handler);
  }

  // ── Setters that emit events ─────────────────────────────────────────────

  /** @param {import('../core/FlowerConstellation.js').FlowerConstellation} fc */
  setConstellation(fc) {
    this.constellation = fc;
    this.simTime = 0;
    this.simDuration = fc ? (fc.T || 0) * (fc.petals  || 1) : 0;
    this.modified = false;
    this.emit('constellation:changed', fc);
  }

  /** @param {boolean} enabled */
  setPerturbations(enabled) {
    this.perturbationsEnabled = Boolean(enabled);
    this.emit('perturbations:changed', this.perturbationsEnabled);
  }

  setPlaying(playing) {
    this.playing = Boolean(playing);
    this.emit('animation:playing', this.playing);
  }

  /** @param {number} t simulation time in seconds */
  setSimTime(t) {
    this.simTime = t;
    this.emit('time:changed', t);
  }

  /** @param {number} mult */
  setSpeedMultiplier(mult) {
    this.speedMultiplier = mult;
    this.emit('speed:changed', mult);
  }

  /** @param {'ECI'|'ECEF'} frame */
  setReferenceFrame(frame) {
    this.referenceFrame = frame;
    this.emit('frame:changed', frame);
  }

  /** @param {object} planet */
  setPlanet(planet) {
    this.planet = planet;
    this.emit('planet:changed', planet);
  }

  /** @param {object[]} list */
  setPlanets(list) {
    this.planets = list;
    this.emit('planets:loaded', list);
  }

  /** @param {string} key  one of 'orbit','groundTrack','satellite','planet' */
  setColor(key, cssColor) {
    this.colors[key] = cssColor;
    this.emit('color:changed', { key, color: cssColor });
  }

  setShowOrbits(v)          { this.showOrbits          = v; this.emit('visibility:orbits',          v); }
  setShowGroundTrack(v)     { this.showGroundTrack      = v; this.emit('visibility:groundTrack',     v); }
  setShowSatellites(v)      { this.showSatellites       = v; this.emit('visibility:satellites',      v); }
  setShowAxis(v)            { this.showAxis             = v; this.emit('visibility:axis',             v); }
  setShowEquatorialPlane(v) { this.showEquatorialPlane  = v; this.emit('visibility:equatorialPlane', v); }
  /** @param {number} v  0–1 slider value */
  setSatSize(v)             { this.satSize = v;             this.emit('satellite:size',              v); }

  setFileName(name) {
    this.fileName = name;
    this.emit('file:changed', name);
  }

  setModified(v) {
    this.modified = v;
    this.emit('modified:changed', v);
  }

  // ── Constellation parameter helpers ──────────────────────────────────────

  /**
   * Apply updated constellation parameters and re-evaluate the orbit.
   * Emits 'constellation:updated'.
   * @param {object} params  key/value pairs matching FlowerConstellation setters
   */
  updateConstellationParams(params) {
    const fc = this.constellation;
    if (!fc) return;

    const RAD = Math.PI / 180;
    for (const [key, value] of Object.entries(params)) {
      switch (key) {
        case 'petals':      fc.setPetals(value);                    break;
        case 'periods':     fc.setPeriods(value);                   break;
        case 'hp':          fc.setPerigeeHeight(value);             break;
        case 'incl':        fc.setInclination(value * RAD);         break;
        case 'w':           fc.setPerigeeArgument(value * RAD);     break;
        case 'startRAAN':   fc.setStartRAAN(value * RAD);           break;
        case 'M0':          fc.setM0(value * RAD);                  break;
        case 'rangeRAAN':   fc.setRAANRange(value * RAD);           break;
        case 'phaseNum':    fc.setPhasing(value, fc.phaseDen);      break;
        case 'phaseDen':    fc.setPhasing(fc.phaseNum, value);      break;
        case 'phasingStep': fc.setPhasingStep(value);               break;
        case 'colatitude':  fc.setColatitude(value * RAD);          break;
        case 'azimuth':     fc.setAzimuth(value * RAD);             break;
        case 'nsat':
          fc.setOrbParameters(value, fc.phaseNum, fc.phaseDen, fc.phasingStep);
          break;
        default:
          console.warn('AppState.updateConstellationParams: unknown key', key);
      }
    }

    try {
      fc.evalOrbit();
      fc.createSatellites();
      this.simDuration = fc.T * fc.petals;
      this.modified    = true;
      this.emit('constellation:updated', fc);
    } catch (err) {
      this.emit('constellation:error', err.message);
    }
  }
}

/** Singleton instance used throughout the app. */
export const state = new AppState();
