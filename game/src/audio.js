// Tiny WebAudio blips for impacts — synthesized, no assets, muted until the
// first user gesture (browsers require it). Safe to skip if audio is denied.
let ctx = null;
let enabled = true;
let lastPlay = 0;

export function initAudio() {
  window.addEventListener('pointerdown', () => {
    if (!ctx) {
      try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { ctx = null; }
    }
    if (ctx && ctx.state === 'suspended') ctx.resume();
  }, { once: false });
}

export function blip(speed) {
  if (!ctx || !enabled || ctx.state !== 'running') return;
  const now = performance.now();
  if (now - lastPlay < 70) return; // throttle: chaotic scenes would spam
  lastPlay = now;
  const vol = Math.max(0.02, Math.min(0.22, speed / 4000));
  const freq = 180 + Math.min(420, speed * 0.35);
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = 'sine';
  o.frequency.setValueAtTime(freq, ctx.currentTime);
  o.frequency.exponentialRampToValueAtTime(Math.max(60, freq * 0.5), ctx.currentTime + 0.09);
  g.gain.setValueAtTime(vol, ctx.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.1);
  o.connect(g).connect(ctx.destination);
  o.start();
  o.stop(ctx.currentTime + 0.11);
}

export function boom() {
  if (!ctx || !enabled || ctx.state !== 'running') return;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = 'sawtooth';
  o.frequency.setValueAtTime(120, ctx.currentTime);
  o.frequency.exponentialRampToValueAtTime(32, ctx.currentTime + 0.35);
  g.gain.setValueAtTime(0.3, ctx.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.4);
  o.connect(g).connect(ctx.destination);
  o.start();
  o.stop(ctx.currentTime + 0.42);
}

export function setAudioEnabled(v) { enabled = v; }
