// Ulazna tacka: povezuje renderer, fiziku, igru, kameru, ulaz, HUD i menije, pa pokrece glavnu petlju.
import { CFG } from './core/config.js';
import { IS_TOUCH } from './core/device.js';
import { createRenderer } from './core/renderer.js';
import { createPhysics } from './core/physics.js';
import { loadGameAssets } from './core/gameAssets.js';
import { createInput } from './core/input.js';
import { Sound } from './audio/audio.js';
import { createGame } from './game/setup.js';
import { CameraRig } from './game/cameraRig.js';
import { Hud } from './ui/hud.js';
import { Menus } from './ui/menus.js';
import { initTouch } from './ui/touch.js';

const $ = (id) => document.getElementById(id);
const canvas = $('c');

// ---- osnova: grafika + fizika + modeli ----
const gfx = createRenderer(canvas);
const { world, mats } = createPhysics();
const { jeepScene, assets } = await loadGameAssets();

// ---- igra ----
const sound = new Sound();
const hud = new Hud();
const game = createGame({ scene: gfx.scene, world, mats, assets, jeepScene, sound });
const { jeep, score, structures, props, terrain } = game;
hud.setTotal(score.total);

const rig = new CameraRig(gfx.camera, canvas, $('lockhint'));
const clock = { last: performance.now() / 1000 };       // vreme prethodnog frejma (resetuje se posle pauze)

const resetCar = () => { game.resetCar(); rig.snap(); };
const resetAll = () => { game.resetAll(); rig.snap(); };
const input = createInput({ onReset: resetCar, onFlip: () => jeep.flip() });

// ---- meniji i kontrole na dodir ----
const menus = new Menus({
  canvas, sound, input,
  showStart: CFG.showStartScreen,
  toast: (txt, ms) => hud.showToast(txt, ms),
  onResume: () => { clock.last = performance.now() / 1000; },
  onRestartCar: resetCar,
  onResetAll: resetAll,
});
initTouch({ input, orbit: rig.orbit, canvas, onFlip: () => jeep.flip(), onPause: () => menus.togglePause(), onRestart: resetCar });

// audio kontekst sme da krene tek posle korisnicke radnje
for (const ev of ['keydown', 'pointerdown']) window.addEventListener(ev, () => sound.unlock());

// ---- glavna petlja ----
let idleRenderAt = -99;
let stuckT = 0, stuckToastAt = -99;

function frame() {
  requestAnimationFrame(frame);
  const now = performance.now() / 1000;
  if (!menus.started) { if (now - idleRenderAt < 0.3) return; idleRenderAt = now; }   // na start ekranu scena stoji: crtaj retko da telefon ne guši

  const dt = Math.min(0.1, now - clock.last);
  clock.last = now;

  if (!menus.paused) {
    terrain.update(dt);
    structures.wakeNear(jeep.chassis.position);

    // ako se gas drzi a auto ne ide, ponudi pomoc
    if ((input.up || input.down) && Math.abs(jeep.speed) < 0.8) stuckT += dt; else stuckT = 0;
    if (stuckT > 3 && now - stuckToastAt > 15) {
      stuckToastAt = now; stuckT = 0;
      hud.showToast(IS_TOUCH ? 'Zaglavio si? Probaj FLIP ili ↺' : 'Zaglavio si? Probaj rikverc, F (okreni auto) ili R (vrati auto)', 4500);
    }

    jeep.update(dt, input);
    world.step(CFG.fixedStep, dt, CFG.maxSubSteps);

    sound.update(dt, jeep, input);
    if (!score.started && Math.abs(jeep.speed) > 2) score.started = true;      // tajmer krece kad auto krene
    score.update(dt);
    if (hud.tickScore(score, dt)) { hud.showToast('Sve srušeno! Vreme ' + score.timeText(), 6000); sound.pling(); }

    if (jeep.chassis.position.y < -15) resetCar();             // pad sa mape
    hud.setFlipHint(jeep.flippedTime > 1.5);
  }

  jeep.sync(now);
  props.sync(); structures.sync();

  const carPos = rig.update(jeep, input, dt, now);
  gfx.followCamera(carPos);
  gfx.renderer.render(gfx.scene, gfx.camera);
  hud.updateSpeed(jeep);
}

// ---- start ----
if (import.meta.env.DEV) {       // samo u razvoju (npm run dev): pristup iz konzole pregledaca
  window.__game = { score, sound, orbit: rig.orbit, world, jeep, props, structures, camera: gfx.camera, scene: gfx.scene, renderer: gfx.renderer, input };
}
const loading = $('loading');
loading.style.opacity = 0;
setTimeout(() => loading.remove(), 500);
menus.markReady();
frame();
