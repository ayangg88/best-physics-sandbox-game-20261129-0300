// Tumbleworks HUD — toolbar, presets, gravity control, live stats (DOM overlay).
import { TOOLS, PRESETS } from './config.js';
import { countSettled } from './world.js';

const TOOL_ICON = {
  ball: '●', bouncy: '◎', crate: '▣', plank: '▬', tri: '▲',
  heavy: '⬤', balloon: '🎈', bomb: '💣', grab: '✋', eraser: '⌫',
};

export function createUI(world, hooks) {
  const root = document.getElementById('hud');
  root.innerHTML = '';
  const state = { tool: 'ball', paused: false };

  const bar = document.createElement('div');
  bar.className = 'hud-bar';
  bar.innerHTML = `
    <div class="brand">TUMBLE<span>WORKS</span></div>
    <div class="tools" id="tools"></div>
    <div class="sep"></div>
    <div class="presets" id="presets"></div>
    <div class="sep"></div>
    <label class="grav">Gravity <input id="grav" type="range" min="0" max="2" step="0.1" value="1"><span id="grav-val">1.0×</span></label>
    <button class="hbtn" id="flip" title="Flip gravity (G)">⇅ Flip</button>
    <button class="hbtn" id="shake" title="Shake everything">〰 Shake</button>
    <button class="hbtn" id="pause" title="Pause (Space)">⏸ Pause</button>
    <button class="hbtn danger" id="clear" title="Clear the board (C)">✕ Clear</button>
  `;
  root.appendChild(bar);

  const toolsEl = bar.querySelector('#tools');
  for (const t of TOOLS) {
    const b = document.createElement('button');
    b.className = 'tool';
    b.dataset.tool = t.id;
    b.title = `${t.label} — ${t.hint} [${t.key}]`;
    b.innerHTML = `<span class="ico">${TOOL_ICON[t.id] || '•'}</span><span class="lbl">${t.label}</span><span class="key">${t.key}</span>`;
    b.addEventListener('click', () => setTool(t.id));
    toolsEl.appendChild(b);
  }

  const presetsEl = bar.querySelector('#presets');
  for (const p of PRESETS) {
    const b = document.createElement('button');
    b.className = 'preset';
    b.title = p.hint;
    b.textContent = p.label;
    b.addEventListener('click', () => hooks.onPreset(p.id));
    presetsEl.appendChild(b);
  }

  const grav = bar.querySelector('#grav');
  const gravVal = bar.querySelector('#grav-val');
  grav.addEventListener('input', () => {
    world.gravityScale = parseFloat(grav.value);
    gravVal.textContent = `${world.gravityScale.toFixed(1)}×`;
  });
  bar.querySelector('#flip').addEventListener('click', () => flipGravity());
  bar.querySelector('#shake').addEventListener('click', () => hooks.onShake());
  bar.querySelector('#pause').addEventListener('click', () => togglePause());
  bar.querySelector('#clear').addEventListener('click', () => clear());

  const stats = document.createElement('div');
  stats.className = 'hud-stats';
  stats.innerHTML = `
    <div class="stat"><b id="st-bodies">0</b><span>bodies</span></div>
    <div class="stat"><b id="st-settled">0</b><span>settled</span></div>
    <div class="stat"><b id="st-spawned">0</b><span>spawned</span></div>
    <div class="stat"><b id="st-toppled">0</b><span>fell off</span></div>
    <div class="chaos"><span>CHAOS</span><div class="meter"><div id="chaos-fill"></div></div></div>
    <div class="stat"><b id="st-fps">60</b><span>fps</span></div>
  `;
  root.appendChild(stats);

  const hint = document.createElement('div');
  hint.className = 'hud-hint';
  hint.innerHTML = `<span id="hint-text">Click empty space to drop a piece · drag any body to fling it · scroll to resize · keys 0–9 switch tools</span>`;
  root.appendChild(hint);

  const toast = document.createElement('div');
  toast.className = 'hud-toast';
  toast.id = 'toast';
  root.appendChild(toast);

  function setTool(id) {
    state.tool = id;
    for (const b of toolsEl.querySelectorAll('.tool')) {
      b.classList.toggle('active', b.dataset.tool === id);
    }
    const t = TOOLS.find((x) => x.id === id);
    document.getElementById('hint-text').textContent = t
      ? `${t.label}: ${t.hint} · click empty space to drop · drag bodies to fling`
      : '';
  }

  function togglePause() {
    state.paused = !state.paused;
    world.paused = state.paused;
    bar.querySelector('#pause').textContent = state.paused ? '▶ Play' : '⏸ Pause';
  }

  function clear() {
    hooks.onClear();
  }

  function flipGravity() {
    world.gravityFlip = !world.gravityFlip;
    showToast(world.gravityFlip ? 'Gravity flipped — everything falls UP!' : 'Gravity back to normal');
  }

  function showToast(msg) {
    toast.textContent = msg;
    toast.classList.add('show');
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => toast.classList.remove('show'), 2200);
  }

  function showSize(s) {
    showToast(`Spawn size ${s.toFixed(2)}×`);
  }

  function bump() { /* reserved for a spawn counter pop */ }

  let lastFpsT = performance.now();
  let frames = 0;
  let fps = 60;

  function update() {
    const now = performance.now();
    frames++;
    if (now - lastFpsT >= 500) {
      fps = Math.round((frames * 1000) / (now - lastFpsT));
      frames = 0;
      lastFpsT = now;
      document.getElementById('st-fps').textContent = fps;
    }
    const dyn = world.bodies.filter((b) => !b.isStatic).length;
    document.getElementById('st-bodies').textContent = dyn;
    document.getElementById('st-settled').textContent = countSettled(world);
    document.getElementById('st-spawned').textContent = world.spawned;
    document.getElementById('st-toppled').textContent = world.toppled;
    let ke = 0;
    for (const b of world.bodies) {
      if (b.isStatic) continue;
      ke += 0.5 * b.mass * (b.vx * b.vx + b.vy * b.vy);
    }
    const chaos = Math.max(0, Math.min(1, ke / 900000));
    document.getElementById('chaos-fill').style.width = `${Math.round(chaos * 100)}%`;
    document.getElementById('chaos-fill').style.background = chaos > 0.66 ? '#ef476f' : chaos > 0.33 ? '#ffd166' : '#06d6a0';
  }

  setTool('ball');
  return { state, setTool, togglePause, clear, flipGravity, showToast, showSize, bump, update };
}
