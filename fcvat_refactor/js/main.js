/**
 * main.js
 * Application entry point.
 * Boots all subsystems in order: scene → status/date → animation → UI → planets → constellation.
 */

import { state }          from './app/AppState.js';
import { planetManager }  from './app/PlanetManager.js';
import { AnimationLoop }  from './app/AnimationLoop.js';
import { SceneManager }   from './scene/SceneManager.js';
import { StatusBar }      from './ui/StatusBar.js';
import { DateDisplay }    from './ui/DateDisplay.js';
import { UIController }   from './ui/UIController.js';
import { MenuController } from './ui/MenuController.js';
import { FlowerConstellation } from './core/FlowerConstellation.js';

async function boot() {
  // ── 1. Scene ────────────────────────────────────────────────────────────
  const canvas = document.getElementById('render-canvas');
  if (!canvas) { console.error('No #render-canvas found'); return; }

  // Images are in the 'images/' folder next to index.html
  const sceneManager = new SceneManager(canvas, 'images/');

  // ── 2. Status / date display ─────────────────────────────────────────────
  const statusBarEl = document.getElementById('status-bar');
  const statusBar   = new StatusBar(statusBarEl ?? document.body);
  const dateEl      = document.getElementById('date-display');
  const dateDisplay = new DateDisplay(dateEl);

  // ── 3. Animation loop ────────────────────────────────────────────────────
  const animLoop = new AnimationLoop(sceneManager);

  // ── 4. UI controllers ────────────────────────────────────────────────────
  const menuController = new MenuController(animLoop, sceneManager, statusBar);
  const uiController   = new UIController(menuController, statusBar);

  // ── 5. Load planets ──────────────────────────────────────────────────────
  try {
    await planetManager.load('data/planets.json');
    statusBar.showMessage('Planets loaded.', 2000);
  } catch (err) {
    console.warn('Could not load planets.json, using Earth defaults.', err);
    state.setPlanets([{
      name: 'Earth', mu: 398600.4415, R: 6378.1363,
      rotationPeriod: 86164.09, texture: 'earth.jpg',
      equatorialRadius: 6378.1363, polarRadius: 6356.7516,
    }]);
    state.setPlanet(state.planets[0]);
  }

  // ── 6. Build default constellation ──────────────────────────────────────
  const earth = state.planet ?? planetManager.getByName('earth');
  const fc    = FlowerConstellation.fromDegrees(2, 1, 600, 63.4, 270, earth);
  try {
    fc.evalOrbit();
    fc.createSatellites();
    fc.setNotes('Default');
    state.setConstellation(fc);
    statusBar.showMessage('Default constellation loaded.  Drag a .flower file onto the canvas to open another.', 5000);
  } catch (err) {
    statusBar.showError(`Could not evaluate default orbit: ${err.message}`);
  }

  // ── 7. Initial render (paused — user presses ▶ to start) ─────────────────
  sceneManager.update(0);
  sceneManager.render();

  // Expose for console debugging
  window._fcvat = { state, sceneManager, animLoop, fc };

  console.log('FCVAT booted successfully.');
}

boot().catch(err => console.error('FCVAT boot failed:', err));
