// Tumbleworks input — mouse/touch pointer + keyboard.
// Click spawns the selected tool, Grab drags with a spring and flings on a
// fast release, Erase removes the body under the cursor, wheel resizes spawns.
// Pointer velocity is tracked so releases above 240 px/s throw the body.

import { SCALE_MIN, SCALE_MAX, FLING_MIN_SPEED, FLING_FACTOR } from './config.js';

export class Input {
  constructor(canvas, world, hooks) {
    this.canvas = canvas;
    this.world = world;
    this.hooks = hooks; // { getTool, setTool, onSpawn, onClear, onPause, onFlip, onShake, getScale, setScale }
    this.pointer = { x: 0, y: 0, inside: false, down: false, vx: 0, vy: 0 };
    this.scale = 1;
    this._lastX = 0;
    this._lastY = 0;
    this._lastT = 0;
    this._grabbed = null;
    this._erasing = false;
    this._spawnedAtDown = false;
    this.attach();
  }

  toWorld(e) {
    const r = this.canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) / r.width) * this.canvas.width,
      y: ((e.clientY - r.top) / r.height) * this.canvas.height,
    };
  }

  bodyAt(x, y) {
    let best = null;
    let bestD = Infinity;
    for (const b of this.world.bodies) {
      if (b.dead || b.isStatic) continue;
      let d;
      if (b.shape === 'circle') {
        d = Math.hypot(b.x - x, b.y - y) - b.r;
      } else {
        // Rotate the point into body space and test the AABB.
        const c = Math.cos(-b.angle);
        const s = Math.sin(-b.angle);
        const lx = (x - b.x) * c - (y - b.y) * s;
        const ly = (x - b.x) * s + (y - b.y) * c;
        const hw = (b.w || 70) / 2;
        const hh = (b.h || 70) / 2;
        d = Math.max(Math.abs(lx) - hw, Math.abs(ly) - hh);
      }
      if (d < 8 && d < bestD) {
        bestD = d;
        best = b;
      }
    }
    return best;
  }

  attach() {
    const cv = this.canvas;
    cv.addEventListener('pointerdown', (e) => {
      cv.setPointerCapture(e.pointerId);
      const p = this.toWorld(e);
      this.pointer.x = p.x;
      this.pointer.y = p.y;
      this.pointer.down = true;
      this.pointer.inside = true;
      this._lastX = p.x;
      this._lastY = p.y;
      this._lastT = performance.now();
      this._spawnedAtDown = false;
      const tool = this.hooks.getTool();
      if (tool === 'grab') {
        const b = this.bodyAt(p.x, p.y);
        if (b) {
          this._grabbed = b;
          this.world.dragBody = b;
          this.world.dragTarget = { x: p.x, y: p.y };
          b.settled = false;
          b.idleTime = 0;
        }
      } else if (tool === 'erase') {
        this._erasing = true;
        const b = this.bodyAt(p.x, p.y);
        if (b) {
          this.world.puff(b.x, b.y);
          this.world.removeBody(b);
        }
      } else {
        this.world.spawn(tool, p.x, p.y, this.scale);
        this._spawnedAtDown = true;
        this.hooks.onSpawn?.(tool);
      }
    });

    cv.addEventListener('pointermove', (e) => {
      const p = this.toWorld(e);
      const now = performance.now();
      const dt = Math.max(1, now - this._lastT) / 1000;
      this.pointer.vx = (p.x - this._lastX) / dt;
      this.pointer.vy = (p.y - this._lastY) / dt;
      this._lastX = p.x;
      this._lastY = p.y;
      this._lastT = now;
      this.pointer.x = p.x;
      this.pointer.y = p.y;
      this.pointer.inside = true;
      if (this._grabbed) {
        this.world.dragTarget = { x: p.x, y: p.y };
      } else if (this._erasing) {
        const b = this.bodyAt(p.x, p.y);
        if (b) {
          this.world.puff(b.x, b.y);
          this.world.removeBody(b);
        }
      }
    });

    const release = () => {
      this.pointer.down = false;
      if (this._grabbed) {
        const b = this._grabbed;
        const speed = Math.hypot(this.pointer.vx, this.pointer.vy);
        if (speed > FLING_MIN_SPEED) {
          b.vx = this.pointer.vx * FLING_FACTOR;
          b.vy = this.pointer.vy * FLING_FACTOR;
          b.settled = false;
          b.idleTime = 0;
        }
        this._grabbed = null;
        this.world.dragBody = null;
      }
      this._erasing = false;
    };
    cv.addEventListener('pointerup', release);
    cv.addEventListener('pointercancel', release);
    cv.addEventListener('pointerleave', () => {
      this.pointer.inside = false;
    });
    cv.addEventListener('pointerenter', () => {
      this.pointer.inside = true;
    });

    cv.addEventListener('wheel', (e) => {
      e.preventDefault();
      const dir = e.deltaY > 0 ? -1 : 1;
      this.scale = Math.max(SCALE_MIN, Math.min(SCALE_MAX, this.scale + dir * 0.1));
      this.hooks.setScale?.(this.scale);
    }, { passive: false });

    window.addEventListener('keydown', (e) => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
      const k = e.key.toLowerCase();
      const toolKeys = { 1: 'ball', 2: 'superball', 3: 'crate', 4: 'plank', 5: 'wedge', 6: 'wrecker', 7: 'balloon', 8: 'bomb', 9: 'grab', 0: 'erase' };
      if (toolKeys[e.key]) {
        this.hooks.setTool(toolKeys[e.key]);
        e.preventDefault();
      } else if (k === ' ') {
        this.hooks.onPause?.();
        e.preventDefault();
      } else if (k === 'c') {
        this.hooks.onClear?.();
      } else if (k === 'g') {
        this.hooks.onFlip?.();
      }
    });
  }
}
