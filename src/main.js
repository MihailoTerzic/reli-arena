// wires everything together, then runs the loop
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

// graphics, physics, models
const gfx = createRenderer(canvas);
const { world, mats } = createPhysics();
const { jeepScene, assets } = await loadGameAssets();

// game
const sound = new Sound();
const hud = new Hud();
const game = createGame({ scene: gfx.scene, world, mats, assets, jeepScene, sound });
const { jeep, score, structures, props, terrain } = game;
hud.setTotal(score.total);

const rig = new CameraRig(gfx.camera, canvas, $('lockhint'));
const clock = { last: performance.now() / 1000 };  // time of the previous frame

const resetCar = () => { game.resetCar(); rig.snap(); };
const resetAll = () => { game.resetAll(); rig.snap(); };
const input = createInput({ onReset: resetCar, onFlip: () => jeep.flip() });

// menus and touch
const menus = new Menus({
  canvas, sound, input,
  showStart: CFG.showStartScreen,
  toast: (txt, ms) => hud.showToast(txt, ms),
  onResume: () => { clock.last = performance.now() / 1000; },
  onRestartCar: resetCar,
  onResetAll: resetAll,
});
initTouch({ input, orbit: rig.orbit, canvas, onFlip: () => jeep.flip(), onPause: () => menus.togglePause(), onRestart: resetCar });

// browsers only allow audio after a user gesture
for (const ev of ['keydown', 'pointerdown']) window.addEventListener(ev, () => sound.unlock());

// main loop
let idleRenderAt = -99;
let stuckT = 0, stuckToastAt = -99;

function frame() {
  requestAnimationFrame(frame);
  const now = performance.now() / 1000;
  if (!menus.started) { if (now - idleRenderAt < 0.3) return; idleRenderAt = now; }  // start screen: render rarely

  const dt = Math.min(0.1, now - clock.last);
  clock.last = now;

  if (!menus.paused) {
    terrain.update(dt);
    structures.wakeNear(jeep.chassis.position);

    // stuck? show a hint
    if ((input.up || input.down) && Math.abs(jeep.speed) < 0.8) stuckT += dt; else stuckT = 0;
    if (stuckT > 3 && now - stuckToastAt > 15) {
      stuckToastAt = now; stuckT = 0;
      hud.showToast(IS_TOUCH ? 'Stuck? Try FLIP or ↺' : 'Stuck? Try reverse, F (flip car) or R (reset car)', 4500);
    }

    jeep.update(dt, input);
    world.step(CFG.fixedStep, dt, CFG.maxSubSteps);

    sound.update(dt, jeep, input);
    if (!score.started && Math.abs(jeep.speed) > 2) score.started = true;  // timer starts when the car first moves
    score.update(dt);
    if (hud.tickScore(score, dt)) { hud.showToast('All smashed! Time ' + score.timeText(), 6000); sound.pling(); }

    if (jeep.chassis.position.y < -15) resetCar();  // fell off the map
    hud.setFlipHint(jeep.flippedTime > 1.5);
  }

  jeep.sync(now);
  props.sync(); structures.sync();

  const carPos = rig.update(jeep, input, dt, now);
  gfx.followCamera(carPos);
  gfx.renderer.render(gfx.scene, gfx.camera);
  hud.updateSpeed(jeep);
}

// start
if (import.meta.env.DEV) {  // dev only, handy from the console
  window.__game = { score, sound, orbit: rig.orbit, world, jeep, props, structures, camera: gfx.camera, scene: gfx.scene, renderer: gfx.renderer, input };
}
const loading = $('loading');
loading.style.opacity = 0;
setTimeout(() => loading.remove(), 500);
menus.markReady();
frame();
