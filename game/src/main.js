// Tumbleworks — bootstrap, game loop, resize, screenshot-shot mode.
import { createWorld, applyPreset, clearDynamic, shakeAll, countSettled, stepPendulum } from './world.js';
import { stepWorld } from './physics.js';
import { updateParticles, burst } from './world.js';
import { drawWorld } from './render.js';
import { attachInput } from './input.js';
import { createUI } from './ui.js';
import { applyShot } from './shots.js';
import { WORLD } from './config.js';
import { initAudio, blip, boom } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const shotName = params.get('shot');
const seed = parseInt(params.get('seed') || '1', 10) || 1;

let W = 0, H = 0;
let world = null;
let inputState = null;

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  W = window.innerWidth;
  H = window.innerHeight;
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  canvas.style.width = `${W}px`;
  canvas.style.height = `${H}px`;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (world) {
    world.width = W;
    world.height = H;
    // Move the static bounds to the new edges.
    for (const b of world.bodies) {
      if (!b.isStatic) continue;
      if (b.label === 'floor') { b.x = W / 2; b.y = H + 24; b.w = W + 400; }
    }
  }
}

function handleEvents(events) {
  for (const e of events) {
    if (e.type === 'impact') {
      burst(world, e.x, e.y, e.color, Math.min(8, Math.round(e.speed / 90)), Math.min(260, e.speed * 0.4));
      blip(e.speed);
    } else if (e.type === 'fell') {
      world.toppled++;
      burst(world, e.x, e.y, '#b9b4d6', 8, 140);
    }
  }
}

function buildUI() {
  return createUI(world, {
    onPreset: (id) => {
      applyPreset(world, id, (Math.random() * 1000) | 0);
      document.getElementById('toast')?.classList.add('show');
    },
    onShake: () => shakeAll(world),
    onClear: () => {
      clearDynamic(world);
      world.pendulum = null;
    },
  });
}

function init() {
  resize();
  world = createWorld(W, H);
  initAudio();
  const ui = buildUI();
  inputState = attachInput(canvas, world, ui);
  window.__tumbleworks = { world, ui };

  if (shotName) {
    // Deterministic scene, pre-simulated, then frozen for the capture.
    applyShot(world, shotName, seed);
    world.paused = true;
    document.title = `Tumbleworks — ${shotName}`;
  } else {
    applyPreset(world, 'tower', 7);
  }

  window.addEventListener('resize', resize);

  let last = performance.now();
  let acc = 0;
  const STEP = 1 / 60;
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (world.shake > 0) world.shake = Math.max(0, world.shake - dt * 26);
    if (!world.paused) {
      acc += dt * (world.slowmo ? 0.35 : 1);
      let guard = 0;
      while (acc >= STEP && guard < 4) {
        acc -= STEP;
        guard++;
        const events = [];
        for (let s = 0; s < WORLD.substeps; s++) stepWorld(world, STEP / WORLD.substeps, events);
        stepPendulum(world, STEP);
        updateParticles(world, STEP);
        world.time += STEP;
        handleEvents(events);
      }
      if (guard >= 4) acc = 0;
    }
    drawWorld(ctx, world, { drag: world.drag, ghost: inputState.ghost });
    ui.update();
  }
  requestAnimationFrame(frame);
}

init();
