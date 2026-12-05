/**
 * main.js
 * Application entry point.
 * Boots all subsystems in order: planets → scene → UI → animation → default constellation.
 */

import { state }          from './app/AppState.js';
import { planetManager }  from './app/PlanetManager.js';
import { AnimationLoop }  from './app/AnimationLoop.js';
import { SceneManager }   from './scene/SceneManager.js';
import { StatusBar }      from './ui/StatusBar.js';
import { UIController }   from './ui/UIController.js';
import { MenuController } from './ui/MenuController.js';
import { FlowerConstellation } from './core/FlowerConstellation.js';

async function boot() {
  // ── 1. Scene ────────────────────────────────────────────────────────────
  const canvas = document.getElementById('render-canvas');
  if (!canvas) { console.error('No #render-canvas found'); return; }

  const sceneManager = new SceneManager(canvas);

  // ── 2. Status bar ────────────────────────────────────────────────────────
  const statusBarEl = document.getElementById('status-bar');
  const statusBar   = new StatusBar(statusBarEl ?? document.body);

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
    // Inject a minimal Earth descriptor so the app still works
    state.setPlanets([{ name: 'Earth', mu: 398600.4415, R: 6378.1363, rotationPeriod: 86164.09, texture: 'earth.jpg', equatorialRadius: 6378.1363, polarRadius: 6356.7516 }]);
    state.setPlanet(state.planets[0]);
  }

  // ── 6. Build default constellation ──────────────────────────────────────
  const earth = state.planet ?? planetManager.getByName('earth');
  const fc    = FlowerConstellation.fromDegrees(2, 1, 600, 63.4, 270, earth);
  fc.simDate  = new Date();   // auto-populate start date with current time
  try {
    fc.evalOrbit();
    fc.createSatellites();
    fc.setNotes('Default');
    state.setConstellation(fc);
    statusBar.showMessage('Default constellation loaded.', 3000);
  } catch (err) {
    statusBar.showError(`Could not evaluate default orbit: ${err.message}`);
  }

  // ── 7. Start render loop (paused — user presses Play) ────────────────────
  // Render one frame so the scene is visible immediately
  sceneManager.update(0);
  sceneManager.render();

  // Expose for debugging in the browser console
  window._fcvat = { state, sceneManager, animLoop, fc };

  console.log('FCVAT booted successfully.');
}

boot().catch(err => console.error('FCVAT boot failed:', err));
