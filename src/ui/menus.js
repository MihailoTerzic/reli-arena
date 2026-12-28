// START GAME ekran i meni pauze (Esc). Simulacija stoji dok je pauza ili dok se ne klikne START GAME.
import { IS_TOUCH } from '../core/device.js';
import { clearInput } from '../core/input.js';

const $ = (id) => document.getElementById(id);
const show = (el, display = 'flex') => { el.classList.remove('hidden'); el.classList.add(display); };
const hide = (el, display = 'flex') => { el.classList.remove(display); el.classList.add('hidden'); };

export class Menus {
  /**
   * @param opts.showStart   da li se prikazuje START GAME ekran
   */
  constructor({ canvas, sound, input, toast, showStart, onResume, onRestartCar, onResetAll }) {
    Object.assign(this, { canvas, sound, input, toast, onResume });
    this.started = !showStart;
    this.paused = showStart;
    this.ready = !showStart;          // START dugme se ukljucuje tek kad se sve ucita
    this.pauseEl = $('pause');
    this.startEl = $('start');
    this.soundBtn = $('pause-sound');

    $('start-go').addEventListener('click', () => this.startGame());
    $('resume').addEventListener('click', () => this.setPaused(false));
    $('pause-restart').addEventListener('click', () => { onRestartCar(); this.setPaused(false); });
    $('pause-reset').addEventListener('click', () => { onResetAll(); this.setPaused(false); });
    this.soundBtn.addEventListener('click', () => this.toggleMute());
    $('pause-full').addEventListener('click', () => this.toggleFullscreen());

    window.addEventListener('keydown', (e) => {
      if (e.code === 'KeyM' && !e.repeat) { this.toggleMute(true); return; }
      if (!this.started) {
        if (this.ready && (e.code === 'Enter' || e.code === 'Space')) { e.preventDefault(); this.startGame(); }
        return;
      }
      if (e.code === 'Escape' && !e.repeat) this.setPaused(!this.paused);   // kad je kursor zakljucan, Esc samo oslobadja kursor (vidi dole)
    });
    document.addEventListener('pointerlockchange', () => {
      if (this.started && document.pointerLockElement !== canvas) this.setPaused(true);
    });
  }

  /** Poziva se kad je sve ucitano: pojavljuje se START GAME. */
  markReady() {
    this.ready = true;
    if (!this.started) show(this.startEl);
  }

  startGame() {
    if (this.started || !this.ready) return;
    this.started = true; this.paused = false;
    hide(this.startEl);
    this.sound.unlock(); this.onResume();
    if (IS_TOUCH) { try { document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }); } catch (e) { /* ignore */ } }
    else { try { this.canvas.requestPointerLock(); } catch (e) { /* ignore */ } }
  }

  setPaused(on) {
    if (on === this.paused) return;
    this.paused = on;
    this.sound.setPaused(on);
    this.pauseEl.style.display = on ? 'flex' : 'none';
    if (on) clearInput(this.input);
    else {
      this.onResume();
      if (!IS_TOUCH) { try { this.canvas.requestPointerLock(); } catch (e) { /* ignore */ } }
    }
  }

  /** Dugme na ekranu (☰) */
  togglePause() { if (this.started) this.setPaused(!this.paused); }

  toggleMute(withToast = false) {
    const muted = this.sound.toggleMute();
    this.soundBtn.textContent = 'Zvuk: ' + (muted ? 'isključen' : 'uključen');
    if (withToast) this.toast(muted ? 'Zvuk isključen' : 'Zvuk uključen', 1200);
  }

  toggleFullscreen() {
    const d = document.documentElement;
    if (document.fullscreenElement) { document.exitFullscreen?.(); return; }
    try { (d.requestFullscreen?.() || d.webkitRequestFullscreen?.())?.catch?.(() => {}); } catch (e) { /* nije podrzano */ }
    try { screen.orientation?.lock?.('landscape').catch(() => {}); } catch (e) { /* nije podrzano */ }
  }
}
