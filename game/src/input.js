// Tumbleworks input — pointer drag/throw, spawn-on-click, wheel size, keys.
import { toolById, spawnToolBody, removeBody, explode } from './world.js';
import { TOOLS } from './config.js';

const TOOLS_KEY = {};
for (const t of TOOLS) TOOLS_KEY[t.key] = t.id;

export function attachInput(canvas, world, ui) {
  const state = {
    pointer: { x: 0, y: 0, down: false },
    dragBody: null,
    dragOffset: { x: 0, y: 0 },
    lastPos: null,
    spawnSize: 1,
    ghost: null,
  };

  function canvasPos(e) {
    const r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) * (canvas.width / r.width), y: (e.clientY - r.top) * (canvas.height / r.height) };
  }

  function pickBody(x, y) {
    // Topmost body whose shape contains the point (circle test, or poly test).
    for (let i = world.bodies.length - 1; i >= 0; i--) {
      const b = world.bodies[i];
      if (b.isStatic || b.dead) continue;
      if (b.shape === 'circle') {
        if (Math.hypot(x - b.x, y - b.y) <= b.r + 6) return b;
      } else {
        const c = Math.cos(-b.angle), s = Math.sin(-b.angle);
        const lx = (x - b.x) * c - (y - b.y) * s;
        const ly = (x - b.x) * s + (y - b.y) * c;
        let inside = true;
        for (let j = 0; j < b.verts.length; j++) {
          const p = b.verts[j];
          const q = b.verts[(j + 1) % b.verts.length];
          const ex = q.x - p.x, ey = q.y - p.y;
          if ((lx - p.x) * -ey + (ly - p.y) * ex < -2) { inside = false; break; }
        }
        if (inside) return b;
      }
    }
    return null;
  }

  function onDown(e) {
    e.preventDefault();
    const p = canvasPos(e);
    state.pointer = { ...p, down: true };
    state.lastPos = { ...p, t: performance.now() };
    const tool = toolById(ui.state.tool);
    if (ui.state.tool === 'grab') {
      const b = pickBody(p.x, p.y);
      if (b) {
        state.dragBody = b;
        state.dragOffset = { x: b.x - p.x, y: b.y - p.y };
        world.drag = { body: b, x: p.x, y: p.y, vx: 0, vy: 0 };
        b.dozing = false; b.sleepTimer = 0;
      }
      return;
    }
    if (ui.state.tool === 'eraser') {
      const b = pickBody(p.x, p.y);
      if (b) removeBody(world, b);
      return;
    }
    // Spawn tools: if the pointer lands on a body, grab it instead of
    // stacking a new one inside it; otherwise spawn the selected piece.
    const hit = pickBody(p.x, p.y);
    if (hit) {
      state.dragBody = hit;
      state.dragOffset = { x: hit.x - p.x, y: hit.y - p.y };
      world.drag = { body: hit, x: p.x, y: p.y, vx: 0, vy: 0 };
      hit.dozing = false; hit.sleepTimer = 0;
      return;
    }
    if (tool.id === 'bomb') {
      const b = spawnToolBody(world, 'bomb', p.x, p.y, { size: state.spawnSize });
      if (b) setTimeout(() => { if (!b.dead) { explode(world, b.x, b.y); b.dead = true; } }, 650);
      return;
    }
    spawnToolBody(world, tool.id, p.x, p.y, { size: state.spawnSize });
    ui.bump('spawned');
  }

  function onMove(e) {
    const p = canvasPos(e);
    const now = performance.now();
    if (state.lastPos) {
      const dt = Math.max(1, now - state.lastPos.t) / 1000;
      state.pointer.vx = (p.x - state.lastPos.x) / dt;
      state.pointer.vy = (p.y - state.lastPos.y) / dt;
    }
    state.pointer = { ...p, down: state.pointer.down, vx: state.pointer.vx || 0, vy: state.pointer.vy || 0 };
    state.lastPos = { ...p, t: now };
    if (world.drag) {
      world.drag.x = p.x + state.dragOffset.x * 0;
      world.drag.y = p.y + state.dragOffset.y * 0;
      world.drag.vx = state.pointer.vx || 0;
      world.drag.vy = state.pointer.vy || 0;
    }
    // Ghost preview for spawn tools.
    const tool = toolById(ui.state.tool);
    if (tool.shape && !world.drag && !state.pointer.down) {
      state.ghost = {
        shape: tool.shape, color: tool.color,
        x: p.x, y: p.y,
        r: (tool.r || 0) * state.spawnSize,
        w: (tool.w || 0) * state.spawnSize,
        h: (tool.h || 0) * state.spawnSize,
      };
    } else {
      state.ghost = null;
    }
  }

  function onUp(e) {
    const p = canvasPos(e);
    if (world.drag) {
      const b = world.drag.body;
      // Fling: hand the body the pointer's velocity (clamped).
      const pvx = Math.max(-1400, Math.min(1400, world.drag.vx || 0));
      const pvy = Math.max(-1400, Math.min(1400, world.drag.vy || 0));
      const speed = Math.hypot(pvx, pvy);
      if (speed > 240) {
        b.vx = pvx * 0.9;
        b.vy = pvy * 0.9;
        b.angVel += (Math.random() - 0.5) * 6;
        b.dozing = false; b.sleepTimer = 0;
      }
      world.drag = null;
    }
    state.dragBody = null;
    state.pointer.down = false;
  }

  canvas.addEventListener('pointerdown', onDown);
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    state.spawnSize = Math.max(0.5, Math.min(2.2, state.spawnSize + (e.deltaY < 0 ? 0.15 : -0.15)));
    ui.showSize(state.spawnSize);
  }, { passive: false });

  window.addEventListener('keydown', (e) => {
    const tool = TOOLS_KEY[e.key];
    if (tool) { ui.setTool(tool); return; }
    if (e.key === ' ') { e.preventDefault(); ui.togglePause(); }
    if (e.key === 'c' || e.key === 'C') ui.clear();
    if (e.key === 'g' || e.key === 'G') ui.flipGravity();
  });

  return state;
}
