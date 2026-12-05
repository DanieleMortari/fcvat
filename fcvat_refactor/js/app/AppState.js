/**
 * AppState.js
 * Central observable state store for FCVAT.
 * Extends EventTarget so any module can listen for changes.
 */

export class AppState extends EventTarget {
  constructor() {
    super();

    // ── Constellation ──────────────────────────────────────────────────
    this.constellation = null;
    this.perturbationsEnabled = false;

    // ── Animation ──────────────────────────────────────────────────────
    this.playing         = false;
    this.speedMultiplier = 500;
    this.simTime         = 0;
    this.simDuration     = 0;

    // ── View ────────────────────────────────────────────────────────────
    this.referenceFrame    = 'ECI';
    this.showOrbits        = true;
    this.showGroundTrack   = true;
    this.showSatellites    = true;
    this.satSize           = 0.3;
    this.showAxis          = true;
    this.showEquatorialPlane = false;

    // ── Planet ──────────────────────────────────────────────────────────
    this.planet  = null;
    this.planets = [];

    // ── Colors ──────────────────────────────────────────────────────────
    this.colors = {
      orbit:       '#00ff88',
      groundTrack: '#ff8800',
      satellite:   '#ffffff',
      planet:      '#4488ff',
    };

    // ── File ────────────────────────────────────────────────────────────
    this.fileName = null;
    this.modified = false;
  }

  // ── Event helpers ─────────────────────────────────────────────────────────

  emit(name, detail) {
    this.dispatchEvent(new CustomEvent(name, { detail }));
  }

  on(event, handler)  { this.addEventListener(event, handler); }
  off(event, handler) { this.removeEventListener(event, handler); }

  // ── Setters ───────────────────────────────────────────────────────────────

  setConstellation(fc) {
    this.constellation = fc;
    this.simTime       = 0;
    this.simDuration   = fc ? (fc.T || 0) * (fc.petals  || 1) : 0;
    this.modified      = false;
    this.emit('constellation:changed', fc);
  }

  setPerturbations(enabled) {
    this.perturbationsEnabled = Boolean(enabled);
    this.emit('perturbations:changed', this.perturbationsEnabled);
  }

  setPlaying(playing) {
    this.playing = Boolean(playing);
    this.emit('animation:playing', this.playing);
  }

  setSimTime(t) {
    this.simTime = t;
    this.emit('time:changed', t);
  }

  setSpeedMultiplier(mult) {
    this.speedMultiplier = mult;
    this.emit('speed:changed', mult);
  }

  setReferenceFrame(frame) {
    this.referenceFrame = frame;
    this.emit('frame:changed', frame);
  }

  setPlanet(planet) {
    this.planet = planet;
    this.emit('planet:changed', planet);
  }

  setPlanets(list) {
    this.planets = list;
    this.emit('planets:loaded', list);
  }

  setColor(key, cssColor) {
    this.colors[key] = cssColor;
    this.emit('color:changed', { key, color: cssColor });
  }

  setShowOrbits(v)          { this.showOrbits          = v; this.emit('visibility:orbits',          v); }
  setShowGroundTrack(v)     { this.showGroundTrack      = v; this.emit('visibility:groundTrack',     v); }
  setShowSatellites(v)      { this.showSatellites       = v; this.emit('visibility:satellites',      v); }
  setShowAxis(v)            { this.showAxis             = v; this.emit('visibility:axis',             v); }
  setShowEquatorialPlane(v) { this.showEquatorialPlane  = v; this.emit('visibility:equatorialPlane', v); }
  setSatSize(v)             { this.satSize = v;             this.emit('satellite:size',              v); }

  setFileName(name) { this.fileName = name; this.emit('file:changed', name); }
  setModified(v)    { this.modified = v;    this.emit('modified:changed', v); }

  // ── Constellation parameter update ────────────────────────────────────────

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
