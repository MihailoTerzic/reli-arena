// Brojac srusenih predmeta + tajmer. Predmet se racuna kad se pomeri > 1 m od mesta ili se nagne/prevrne.
import * as CANNON from 'cannon-es';

const POINTS = { crate: 10, barrel: 15, cone: 5 };
const UP = new CANNON.Vec3(0, 1, 0), tmp = new CANNON.Vec3();

export class Score {
  constructor(props, structures, onSmash) {
    this.onSmash = onSmash;
    this.items = [];
    for (const it of props.items) if (it.body.kind) this.items.push({ body: it.body, home: it.home.p.clone(), kind: it.body.kind });
    for (const it of structures.dyn) if (it.body.kind) this.items.push({ body: it.body, home: it.home.p.clone(), kind: it.body.kind });
    this.reset();
  }
  reset() {
    this.total = this.items.length;
    this.count = 0; this.points = 0; this.time = 0; this.settle = 0; this.started = false; this._acc = 0; this.finished = false; this.changed = true;
    for (const it of this.items) it.done = false;
  }
  update(dt) {
    if (this.finished) return;
    this.settle += dt;
    if (this.started) this.time += dt;
    this._acc += dt;
    if (this._acc < 0.15) return;
    this._acc = 0;
    const grace = this.settle < 3;      // prvih par sekundi se predmeti "sleguju" na teren - to se ne racuna
    for (const it of this.items) {
      if (it.done) continue;
      const b = it.body;
      b.quaternion.vmult(UP, tmp);
      if (grace) { if (tmp.y < 0.6) { it.done = true; this.total--; this.changed = true; } else it.home.copy(b.position); continue; }
      if (b.position.distanceTo(it.home) > 1 || tmp.y < 0.6) {
        it.done = true; this.count++; this.points += POINTS[it.kind] || 5; this.changed = true;
        this.onSmash && this.onSmash(it.kind, b);
      }
    }
    if (this.count >= this.total) { this.finished = true; this.changed = true; }
  }
  timeText() { return Score.fmt(this.time); }
  static fmt(t) { const m = Math.floor(t / 60), s = Math.floor(t % 60); return m + ':' + String(s).padStart(2, '0'); }
}
