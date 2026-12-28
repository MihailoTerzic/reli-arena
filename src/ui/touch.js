// Kontrole za telefon/tablet: levi dzojstik (upravljanje + gas/kocnica), dugmad desno, kamera prevlacenjem prsta.
import { IS_TOUCH } from '../core/device.js';

export function initTouch({ input, orbit, canvas, onFlip, onPause, onRestart }) {
  if (!IS_TOUCH) return false;
  document.body.classList.add('touch');
  const $ = (id) => document.getElementById(id);
  const zone = $('joy-zone'), base = $('joy-base'), knob = $('joy-knob');
  const RAD = 58;                    // poluprecnik dzojstika u px
  let joyId = null, cx = 0, cy = 0;

  const setJoy = (dx, dy) => {
    const len = Math.hypot(dx, dy), k = len > RAD ? RAD / len : 1;
    dx *= k; dy *= k;
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    const ax = dx / RAD, ay = dy / RAD;
    // osetljivije: pun volan vec na pola hoda palca, mala mrtva zona
    const s = Math.abs(ax) < 0.07 ? 0 : Math.max(-1, Math.min(1, ax / 0.5));
    input.steerAxis = -s;                                      // levo = pozitivno (kao A)
    input.left = ax < -0.2; input.right = ax > 0.2;
    input.up = ay < -0.2; input.down = ay > 0.2;
  };
  const endJoy = () => {
    joyId = null; knob.style.transform = 'translate(0,0)'; base.classList.remove('on');
    base.style.left = base.style.top = base.style.bottom = '';
    input.steerAxis = null; input.left = input.right = input.up = input.down = false;
  };
  zone.addEventListener('pointerdown', (e) => {
    if (joyId !== null) return;
    joyId = e.pointerId; zone.setPointerCapture(joyId);
    // plutajuca "pecurka": pojavi se tamo gde dodirnes (u okviru leve zone)
    const zr = zone.getBoundingClientRect();
    cx = Math.min(zr.right - 70, Math.max(zr.left + 70, e.clientX)); cy = Math.min(zr.bottom - 70, Math.max(zr.top + 70, e.clientY));
    base.style.left = (cx - zr.left - 58) + 'px'; base.style.top = (cy - zr.top - 58) + 'px'; base.style.bottom = 'auto';
    base.classList.add('on'); setJoy(e.clientX - cx, e.clientY - cy);
    e.preventDefault();
  });
  zone.addEventListener('pointermove', (e) => { if (e.pointerId === joyId) setJoy(e.clientX - cx, e.clientY - cy); });
  for (const ev of ['pointerup', 'pointercancel']) zone.addEventListener(ev, (e) => { if (e.pointerId === joyId) endJoy(); });

  // dugmad koja se drze (turbo, rucna kocnica, pogled unazad)
  document.querySelectorAll('#touch [data-hold]').forEach((b) => {
    const key = b.dataset.hold;
    const on = (e) => { input[key] = true; b.classList.add('down'); b.setPointerCapture(e.pointerId); e.preventDefault(); };
    const off = () => { input[key] = false; b.classList.remove('down'); };
    b.addEventListener('pointerdown', on); b.addEventListener('pointerup', off); b.addEventListener('pointercancel', off);
  });
  // dugmad na dodir
  const tap = (id, fn) => $(id).addEventListener('pointerdown', (e) => { fn(); e.preventDefault(); });
  tap('t-flip', onFlip); tap('t-pause', onPause); tap('t-restart', onRestart);

  // kamera: prevlacenje prsta po slobodnom delu ekrana
  let lookId = null, lx = 0, ly = 0;
  canvas.addEventListener('pointerdown', (e) => { if (lookId === null) { lookId = e.pointerId; lx = e.clientX; ly = e.clientY; canvas.setPointerCapture(lookId); } });
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerId !== lookId) return;
    orbit.yaw += (e.clientX - lx) * 0.005;
    orbit.pitch = Math.min(0.9, Math.max(-0.2, orbit.pitch + (e.clientY - ly) * 0.003));
    orbit.idle = 0; lx = e.clientX; ly = e.clientY;
  });
  for (const ev of ['pointerup', 'pointercancel']) canvas.addEventListener(ev, (e) => { if (e.pointerId === lookId) lookId = null; });
  return true;
}
