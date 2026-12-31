// Pebble Lane Curling — synthesized sound, WebAudio only, no audio files.
// One job: every sound the game makes, built from oscillators and filtered
// noise so the game stays offline and self-contained.
//   delivery: a rising whoosh as the stone leaves the hack
//   sweep: a brushing noise loop while sweeping (start/stop)
//   collision: a granite thud, louder for harder hits
//   success: a bright chime when a stone finishes in the house
//   end: a short fanfare at the end of an end
//   click: UI clicks
export class SoundBank {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.sweepNodes = null;
  }
  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    return this.ctx;
  }
  setMuted(m) { this.muted = m; if (m) this.stopSweep(); }
  _noiseBuffer(ctx, seconds = 1) {
    const buf = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }
  _tone(freq, dur, type = 'sine', vol = 0.18, when = 0, slideTo = null) {
    const ctx = this.ensure(); if (!ctx || this.muted) return;
    const t = ctx.currentTime + when;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(ctx.destination);
    o.start(t); o.stop(t + dur + 0.05);
  }
  click() { this._tone(660, 0.07, 'triangle', 0.12); }
  delivery() {
    const ctx = this.ensure(); if (!ctx || this.muted) return;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource(); src.buffer = this._noiseBuffer(ctx, 0.6);
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.2;
    f.frequency.setValueAtTime(300, t);
    f.frequency.exponentialRampToValueAtTime(1800, t + 0.45);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.22, t + 0.08);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
    src.connect(f); f.connect(g); g.connect(ctx.destination);
    src.start(t); src.stop(t + 0.6);
  }
  startSweep() {
    const ctx = this.ensure(); if (!ctx || this.muted || this.sweepNodes) return;
    const src = ctx.createBufferSource(); src.buffer = this._noiseBuffer(ctx, 1); src.loop = true;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 0.8;
    const g = ctx.createGain(); g.gain.value = 0.0;
    g.gain.linearRampToValueAtTime(0.14, ctx.currentTime + 0.12);
    // Brushing rhythm: tremolo on the gain.
    const lfo = ctx.createOscillator(); lfo.frequency.value = 7;
    const lfoGain = ctx.createGain(); lfoGain.gain.value = 0.05;
    lfo.connect(lfoGain); lfoGain.connect(g.gain);
    src.connect(f); f.connect(g); g.connect(ctx.destination);
    src.start(); lfo.start();
    this.sweepNodes = { src, lfo, g };
  }
  stopSweep() {
    if (!this.sweepNodes) return;
    const { src, lfo, g } = this.sweepNodes; this.sweepNodes = null;
    try {
      g.gain.linearRampToValueAtTime(0.0001, this.ctx.currentTime + 0.08);
      src.stop(this.ctx.currentTime + 0.1); lfo.stop(this.ctx.currentTime + 0.1);
    } catch { /* already stopped */ }
  }
  collision(strength) {
    const v = Math.min(0.5, 0.08 + strength / 900);
    this._tone(140, 0.12, 'sine', v, 0, 70);
    this._tone(320, 0.06, 'triangle', v * 0.5);
  }
  success() {
    this._tone(523.25, 0.16, 'sine', 0.16);
    this._tone(659.25, 0.16, 'sine', 0.16, 0.09);
    this._tone(783.99, 0.28, 'sine', 0.18, 0.18);
  }
  endFanfare() {
    const notes = [392, 523.25, 659.25, 783.99];
    notes.forEach((n, i) => this._tone(n, 0.3, 'triangle', 0.16, i * 0.12));
    this._tone(1046.5, 0.5, 'sine', 0.14, 0.5);
  }
}
