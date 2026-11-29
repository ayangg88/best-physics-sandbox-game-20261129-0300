// Tumbleworks entry point — wires world, renderer, HUD and input together.
// `?shot=<name>&seed=1` renders a frozen pre-simulated scene (for the dossier
// screenshots); without it, the game starts as an interactive pyramid sandbox.

import { WORLD_W, WORLD_H, FRAME_DT, KIND } from './config.js';
import { GameWorld } from './world.js';
import { Renderer } from './render.js';
import { Input } from './input.js';
import { HUD } from './ui.js';
import { Sfx } from './audio.js';
import { buildShot, SHOT_NAMES } from './shots.js';

const params = new URLSearchParams(location.search);
const shotName = params.get('shot');
const seed = parseInt(params.get('seed') || '1', 10) || 1;

const canvas = document.getElementById('game');
canvas.width = WORLD_W;
canvas.height = WORLD_H;

const sfx = new Sfx();
let world;
if (shotName && SHOT_NAMES.includes(shotName)) {
  world = buildShot(shotName, seed);
} else {
  world = new GameWorld(seed);
  world.loadPreset('pyramid');
}
world.sfx = sfx;

const renderer = new Renderer(canvas, seed);
const hud = new HUD({
  onTool: () => {},
  onPreset: (id) => {
    world.loadPreset(id);
  },
  onGravity: (v) => {
    world.gravityScale = v;
  },
  onFlip: () => {
    world.gravityFlipped = !world.gravityFlipped;
    sfx.flip();
    hud.toast(world.gravityFlipped ? 'Gravity flipped!' : 'Gravity normal');
  },
  onShake: () => {
    for (const b of world.bodies) {
      if (b.dead || b.isStatic) continue;
      b.vx += (Math.random() - 0.5) * 500;
      b.vy -= Math.random() * 260;
      b.angVel += (Math.random() - 0.5) * 8;
      b.settled = false;
      b.idleTime = 0;
    }
    world.shakeMag = Math.max(world.shakeMag, 10);
    hud.toast('Shake!');
  },
  onPause: () => {
    world.paused = !world.paused;
    hud.setPaused(world.paused);
    hud.toast(world.paused ? 'Paused' : 'Playing');
  },
  onClear: () => {
    world.clearDynamic();
  },
});

const input = new Input(canvas, world, {
  getTool: () => hud.tool,
  setTool: (id) => hud.setTool(id),
  onSpawn: () => {},
  onPause: () => {
    world.paused = !world.paused;
    hud.setPaused(world.paused);
  },
  onClear: () => world.clearDynamic(),
  onFlip: () => {
    world.gravityFlipped = !world.gravityFlipped;
    sfx.flip();
    hud.toast(world.gravityFlipped ? 'Gravity flipped!' : 'Gravity normal');
  },
  setScale: () => {},
});

// First gesture unlocks audio.
window.addEventListener('pointerdown', () => sfx.unlock(), { once: true });

// Ghost preview shape for the current tool.
function ghostFor(tool, scale) {
  const k = KIND[tool];
  if (!k) return null;
  if (k.r) return { shape: 'circle', r: k.r * scale };
  return { shape: 'box', w: k.w * scale, h: k.h * scale };
}

// Game loop: fixed 1/60 steps with an accumulator; FPS counted per second.
let acc = 0;
let last = performance.now();
let frames = 0;
let fps = 60;
let fpsTime = last;

function frame(now) {
  const dtMs = Math.min(100, now - last);
  last = now;
  frames++;
  if (now - fpsTime >= 1000) {
    fps = (frames * 1000) / (now - fpsTime);
    frames = 0;
    fpsTime = now;
  }
  if (!world.frozen) {
    acc += dtMs / 1000;
    let n = 0;
    while (acc >= FRAME_DT && n < 4) {
      world.step();
      acc -= FRAME_DT;
      n++;
    }
    if (n === 4) acc = 0; // drop backlog after a hitch, never spiral
    renderer.time += dtMs / 1000;
  }
  renderer.draw(world, {
    dragBody: world.dragBody,
    pointer: input.pointer,
    ghost: hud.tool === 'grab' || hud.tool === 'erase' ? null : ghostFor(hud.tool, input.scale),
  });
  hud.updateStats({
    bodies: world.bodyCount(),
    settled: world.settledCount(),
    spawned: world.spawned,
    fell: world.fellOff,
    chaos: world.chaos,
    fps,
  });
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Test/debug handle (used by the local Playwright checks, not by the game).
window.TUMBLEWORKS = {
  world,
  hud,
  input,
  version: 'tumbleworks-repair-1',
  stepFrames(n) {
    for (let i = 0; i < n; i++) world.step();
  },
  pyramidReport() {
    const crates = world.bodies.filter((b) => !b.dead && !b.isStatic && b.kind === 'crate');
    const angles = crates.map((b) => Math.abs(b.angle));
    const moving = crates.filter((b) => Math.sqrt(b.speedSq()) > 8 || Math.abs(b.angVel) > 0.2).length;
    return {
      crates: crates.length,
      maxAngle: angles.length ? Math.max(...angles) : 0,
      tilted: angles.filter((a) => a > 0.1).length,
      moving,
    };
  },
  bridgeReport() {
    const planks = world.bodies.filter((b) => !b.dead && !b.isStatic && b.kind === 'plank');
    return planks.map((p) => ({ x: Math.round(p.x), y: Math.round(p.y), angle: +p.angle.toFixed(3) }));
  },
};
