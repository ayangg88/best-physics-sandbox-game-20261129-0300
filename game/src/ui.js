// Tumbleworks HUD — DOM toolbar (brand, tools, presets, gravity, actions),
// stats panel (bodies / settled / spawned / fell off / CHAOS / FPS), hint line,
// toasts. All DOM; the canvas stays purely for the game.

import { TOOLS, PRESETS } from './config.js';

export class HUD {
  constructor(hooks) {
    this.hooks = hooks; // { onTool, onPreset, onGravity, onFlip, onShake, onPause, onClear }
    this.tool = 'ball';
    this._toastTimer = null;
    this.build();
  }

  build() {
    const bar = document.createElement('div');
    bar.id = 'toolbar';
    bar.innerHTML = `
      <div class="brand">TUMBLE<span>WORKS</span></div>
      <div class="group" id="tools"></div>
      <div class="group" id="presets"></div>
      <div class="group gravity">
        <label>Gravity <span id="gravVal">1.0&times;</span></label>
        <input id="gravSlider" type="range" min="0" max="2" step="0.05" value="1">
      </div>
      <div class="group actions">
        <button id="btnFlip" title="Flip gravity (G)">Flip</button>
        <button id="btnShake" title="Shake the world">Shake</button>
        <button id="btnPause" title="Pause (Space)">Pause</button>
        <button id="btnClear" title="Clear all bodies (C)">Clear</button>
      </div>`;
    document.body.prepend(bar);

    const toolsEl = bar.querySelector('#tools');
    for (const t of TOOLS) {
      const b = document.createElement('button');
      b.className = 'tool';
      b.dataset.tool = t.id;
      b.title = `${t.hint}  [${t.key}]`;
      b.innerHTML = `<span class="key">${t.key}</span>${t.label}`;
      b.addEventListener('click', () => this.setTool(t.id));
      toolsEl.appendChild(b);
    }
    this.setTool('ball');

    const presetsEl = bar.querySelector('#presets');
    for (const p of PRESETS) {
      const b = document.createElement('button');
      b.className = 'preset';
      b.textContent = p.label;
      b.addEventListener('click', () => {
        this.hooks.onPreset?.(p.id);
        this.toast(`${p.label} loaded`);
      });
      presetsEl.appendChild(b);
    }

    const slider = bar.querySelector('#gravSlider');
    slider.addEventListener('input', () => {
      const v = parseFloat(slider.value);
      bar.querySelector('#gravVal').innerHTML = `${v.toFixed(2)}&times;`;
      this.hooks.onGravity?.(v);
    });

    bar.querySelector('#btnFlip').addEventListener('click', () => this.hooks.onFlip?.());
    bar.querySelector('#btnShake').addEventListener('click', () => this.hooks.onShake?.());
    bar.querySelector('#btnPause').addEventListener('click', () => this.hooks.onPause?.());
    bar.querySelector('#btnClear').addEventListener('click', () => {
      this.hooks.onClear?.();
      this.toast('Cleared');
    });

    const stats = document.createElement('div');
    stats.id = 'stats';
    stats.innerHTML = `
      <div><b id="stBodies">0</b> bodies</div>
      <div><b id="stSettled">0</b> settled</div>
      <div><b id="stSpawned">0</b> spawned</div>
      <div><b id="stFell">0</b> fell off</div>
      <div class="chaos"><span>CHAOS</span><div class="meter"><div id="chaosFill"></div></div><b id="stChaos">0</b></div>
      <div><b id="stFps">60</b> fps</div>`;
    document.body.appendChild(stats);

    const hint = document.createElement('div');
    hint.id = 'hint';
    hint.textContent = 'Click to drop · Drag with Grab to fling · Wheel resizes · 1–0 tools · Space pause · G flip gravity';
    document.body.appendChild(hint);

    const toast = document.createElement('div');
    toast.id = 'toast';
    document.body.appendChild(toast);
    this.toastEl = toast;
  }

  setTool(id) {
    this.tool = id;
    document.querySelectorAll('.tool').forEach((b) => {
      b.classList.toggle('active', b.dataset.tool === id);
    });
    this.hooks.onTool?.(id);
  }

  updateStats(s) {
    const set = (id, v) => {
      const el = document.getElementById(id);
      if (el) el.textContent = String(v);
    };
    set('stBodies', s.bodies);
    set('stSettled', s.settled);
    set('stSpawned', s.spawned);
    set('stFell', s.fell);
    set('stChaos', Math.round(s.chaos));
    set('stFps', Math.round(s.fps));
    const fill = document.getElementById('chaosFill');
    if (fill) {
      // Square-root scale: raw CHAOS runs ~10^2 at rest to ~10^6 in an
      // explosion, so a linear meter barely moves during normal play.
      // sqrt(chaos / 250000) puts a busy scene near 20% and pegs at blasts.
      const pct = Math.min(100, Math.sqrt(s.chaos / 250000) * 100);
      fill.style.width = `${pct.toFixed(1)}%`;
    }
  }

  setPaused(paused) {
    const b = document.getElementById('btnPause');
    if (b) b.textContent = paused ? 'Resume' : 'Pause';
  }

  toast(msg) {
    if (!this.toastEl) return;
    this.toastEl.textContent = msg;
    this.toastEl.classList.add('show');
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => this.toastEl.classList.remove('show'), 1600);
  }
}
