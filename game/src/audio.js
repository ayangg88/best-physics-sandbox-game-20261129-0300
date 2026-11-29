// Tumbleworks audio — tiny WebAudio synth, no assets. The context is created
// lazily on the first user gesture (browsers block audio before interaction),
// so every method guards on `this.ctx` and silently no-ops until then.

export class Sfx {
  constructor() {
    this.ctx = null;
    this.enabled = true;
  }

  ensure() {
    if (!this.ctx) {
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) this.ctx = new AC();
      } catch {
        this.ctx = null;
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    return this.ctx;
  }

  unlock() {
    this.ensure();
  }

  _tone(freq, dur, type, gain) {
    const ctx = this.ensure();
    if (!ctx || !this.enabled) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq * 0.5), t + dur);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  _noise(dur, gain, lowpass) {
    const ctx = this.ensure();
    if (!ctx || !this.enabled) return;
    const t = ctx.currentTime;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filt = ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.value = lowpass;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filt).connect(g).connect(ctx.destination);
    src.start(t);
  }

  click() {
    this._tone(620, 0.07, 'triangle', 0.08);
  }

  pop() {
    this._tone(880, 0.12, 'sine', 0.1);
  }

  thud(v = 0.5) {
    this._tone(110, 0.12, 'sine', 0.05 + v * 0.12);
    this._noise(0.08, 0.03 + v * 0.06, 400);
  }

  boom() {
    this._noise(0.7, 0.35, 900);
    this._tone(55, 0.5, 'sine', 0.3);
  }

  flip() {
    this._tone(300, 0.18, 'sine', 0.09);
  }
}
