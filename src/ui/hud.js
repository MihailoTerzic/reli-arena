// HUD: speedometer, boost bar, score, toasts and the 'car is on its roof' hint
import { Score } from '../game/score.js';

const $ = (id) => document.getElementById(id);

export class Hud {
  constructor() {
    this.toastEl = $('toast');
    this.toastTimer = 0;
    this.kmh = $('kmh');
    this.boost = $('boostfill');
    this.hint = $('hint');
    this.sc = { n: $('sc-n'), t: $('sc-t'), p: $('sc-p'), time: $('sc-time') };
    this.scoreAcc = 0;
  }

  showToast(txt, ms = 2500) {
    this.toastEl.textContent = txt;
    this.toastEl.style.opacity = 1;
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => { this.toastEl.style.opacity = 0; }, ms);
  }

  setTotal(n) { this.sc.t.textContent = n; }

  /* Updates the score (4x per second or when something gets smashed). Returns true once everything is smashed. */
  tickScore(score, dt) {
    this.scoreAcc += dt;
    if (this.scoreAcc <= 0.25 && !score.changed) return false;
    this.scoreAcc = 0;
    const { sc } = this;
    sc.t.textContent = score.total; sc.n.textContent = score.count; sc.p.textContent = score.points; sc.time.textContent = Score.fmt(score.time);
    const done = score.changed && score.finished;
    score.changed = false;
    return done;
  }

  updateSpeed(jeep) {
    this.kmh.textContent = Math.round(Math.abs(jeep.speed) * 3.6);
    this.boost.style.width = (jeep.boost * 100).toFixed(0) + '%';
  }

  setFlipHint(on) { this.hint.style.opacity = on ? 1 : 0; }
}
