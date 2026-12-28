// Procedurno generisan zvuk (Web Audio): motor, turbo, voda/blato, zanos, udarci, rusenje. Nema audio fajlova.
export class Sound {
  constructor() { this.ctx = null; this.muted = false; this.enabled = true; this.paused = false; this._t = {}; this._prevGrounded = 0; this._prevVy = 0; }

  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended' && !this.paused) this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const c = this.ctx = new AC();
    this.master = c.createGain(); this.master.gain.value = this.muted ? 0 : 0.55;
    const comp = c.createDynamicsCompressor();
    this.master.connect(comp); comp.connect(c.destination);
    // bafer belog suma (2 s)
    const nb = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = nb.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.noiseBuf = nb;
    const loop = (type, freq, q) => {
      const src = c.createBufferSource(); src.buffer = nb; src.loop = true;
      const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q || 0.7;
      const g = c.createGain(); g.gain.value = 0;
      src.connect(f); f.connect(g); g.connect(this.master); src.start();
      return { f, g };
    };
    // motor: pila + kvadrat kroz low-pass
    this.eng = { o1: c.createOscillator(), o2: c.createOscillator(), f: c.createBiquadFilter(), g: c.createGain() };
    this.eng.o1.type = 'sawtooth'; this.eng.o2.type = 'square';
    this.eng.f.type = 'lowpass'; this.eng.f.frequency.value = 600; this.eng.g.gain.value = 0;
    this.eng.o1.connect(this.eng.f); this.eng.o2.connect(this.eng.f); this.eng.f.connect(this.eng.g); this.eng.g.connect(this.master);
    this.eng.o1.start(); this.eng.o2.start();
    this.turbo = loop('bandpass', 1100, 0.8);
    this.water = loop('lowpass', 900, 0.5);
    this.squeal = loop('bandpass', 1900, 9);
    this.wind = loop('lowpass', 500, 0.5);
  }

  setMuted(m) { this.muted = m; if (this.master) this.master.gain.setTargetAtTime(m ? 0 : 0.55, this.ctx.currentTime, 0.05); }
  toggleMute() { this.setMuted(!this.muted); return this.muted; }
  setPaused(p) { this.paused = p; if (!this.ctx) return; if (p) this.ctx.suspend(); else this.ctx.resume(); }

  update(dt, jeep, input) {
    const c = this.ctx;
    if (!c || this.paused || !this.enabled) { if (c && !this.enabled) this._silence(); return; }
    const now = c.currentTime, sp = Math.abs(jeep.speed);
    // "stepenice": 5 brzina, obrtaji padaju pri promeni
    const lims = [0, 5, 10, 16, 23, 40];
    let gi = 0; while (gi < 4 && sp > lims[gi + 1]) gi++;
    const rpm = Math.min(1, (sp - lims[gi]) / (lims[gi + 1] - lims[gi]));
    const thr = input.up || input.down ? 1 : 0;
    const boost = jeep.boosting ? 1 : 0;
    const f0 = 34 + rpm * 62 + gi * 4 + thr * 10 + boost * 18;
    this.eng.o1.frequency.setTargetAtTime(f0, now, 0.04);
    this.eng.o2.frequency.setTargetAtTime(f0 * 0.5, now, 0.04);
    this.eng.f.frequency.setTargetAtTime(350 + rpm * 500 + thr * 450 + boost * 400, now, 0.06);
    this.eng.g.gain.setTargetAtTime(0.06 + thr * 0.07 + rpm * 0.03, now, 0.06);
    this.turbo.g.gain.setTargetAtTime(boost * 0.13, now, 0.08);
    const wet = jeep.terrain === 'water' ? 1 : jeep.terrain === 'mud' ? 0.8 : 0;
    this.water.f.frequency.setTargetAtTime(jeep.terrain === 'mud' ? 350 : 1100, now, 0.1);
    this.water.g.gain.setTargetAtTime(wet * Math.min(1, sp / 9) * 0.32, now, 0.08);
    this.squeal.g.gain.setTargetAtTime(jeep.handbrake && sp > 6 ? 0.12 : 0, now, 0.05);
    this.wind.g.gain.setTargetAtTime(Math.min(1, sp / 34) * 0.07, now, 0.2);
    // sletanje posle skoka
    if (this._prevGrounded === 0 && jeep.grounded >= 2 && this._prevVy < -4) this.thud(Math.min(1, -this._prevVy / 14), 90);
    this._prevGrounded = jeep.grounded; this._prevVy = jeep.chassis.velocity.y;
  }
  _silence() { const n = this.ctx.currentTime; for (const g of [this.eng.g, this.turbo.g, this.water.g, this.squeal.g, this.wind.g]) g.gain.setTargetAtTime(0, n, 0.05); }

  // ---- kratki zvuci ----
  _gate(key, ms) { const t = performance.now(); if (t - (this._t[key] || 0) < ms) return false; this._t[key] = t; return true; }
  _burst(type, freq, q, vol, dur) {
    const c = this.ctx, s = c.createBufferSource(); s.buffer = this.noiseBuf;
    const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = c.createGain(); g.gain.setValueAtTime(vol, c.currentTime); g.gain.exponentialRampToValueAtTime(0.0008, c.currentTime + dur);
    s.connect(f); f.connect(g); g.connect(this.master);
    s.start(c.currentTime, Math.random() * 1.5); s.stop(c.currentTime + dur + 0.05);
  }
  _tone(freq, vol, dur, type = 'sine', slide = 1) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, c.currentTime); o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * slide), c.currentTime + dur);
    g.gain.setValueAtTime(vol, c.currentTime); g.gain.exponentialRampToValueAtTime(0.0008, c.currentTime + dur);
    o.connect(g); g.connect(this.master); o.start(); o.stop(c.currentTime + dur + 0.05);
  }
  thud(v, freq = 110) { if (!this.ctx || this.paused || !this.enabled || !this._gate('thud', 90)) return; this._tone(freq, 0.5 * v, 0.28, 'sine', 0.4); this._burst('lowpass', 260, 0.7, 0.45 * v, 0.2); }
  impact(kind, v) {
    if (!this.ctx || this.paused || !this.enabled || v < 2.5) return;
    const k = Math.min(1, v / 14);
    if (kind === 'crate') { if (this._gate('crate', 70)) { this._burst('bandpass', 650, 1.2, 0.7 * k, 0.14); this._tone(150, 0.3 * k, 0.12, 'triangle', 0.6); } }
    else if (kind === 'barrel') { if (this._gate('barrel', 90)) { this._tone(230, 0.35 * k, 0.4, 'sine', 0.9); this._tone(560, 0.2 * k, 0.3, 'sine', 0.95); this._burst('bandpass', 1500, 2, 0.25 * k, 0.1); } }
    else if (kind === 'cone') { if (this._gate('cone', 80)) this._burst('bandpass', 1100, 1.5, 0.35 * k, 0.08); }
    else this.thud(k, 80 + 40 * (1 - k));
  }
  smash(kind) {
    if (!this.ctx || this.paused || !this.enabled || !this._gate('smash', 60)) return;
    if (kind === 'crate') { this._burst('highpass', 1800, 0.7, 0.4, 0.16); this._burst('bandpass', 420, 1, 0.5, 0.22); }
    else if (kind === 'barrel') { this._tone(420, 0.25, 0.25, 'square', 0.5); this._burst('highpass', 2500, 0.7, 0.25, 0.1); }
    else this._burst('highpass', 2200, 0.7, 0.25, 0.08);
  }
  pling() { if (!this.ctx || this.paused) return; [660, 880, 1320].forEach((f, i) => setTimeout(() => this._tone(f, 0.22, 0.5, 'triangle', 1), i * 130)); }
}
