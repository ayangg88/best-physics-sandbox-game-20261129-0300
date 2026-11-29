// Deterministic screenshot scenes. Each shot builds a fixed scene from a
// seed, then pre-simulates a fixed number of physics steps so the capture
// shows the game mid-action, identically on every load.
// ?shot=start|play|end|chaos&seed=1
import { applyPreset, spawnToolBody, explode, burst, stepPendulum } from './world.js';
import { makeBody } from './physics.js';
import { stepWorld } from './physics.js';
import { updateParticles } from './world.js';
import { WORLD } from './config.js';
import { mulberry32, pick } from './random.js';

function simSteps(world, n, events) {
  const dt = 1 / 60;
  for (let i = 0; i < n; i++) {
    for (let s = 0; s < WORLD.substeps; s++) stepWorld(world, dt / WORLD.substeps, events || null);
    stepPendulum(world, dt);
    updateParticles(world, dt);
    world.time += dt;
  }
}

export function applyShot(world, name, seed) {
  const W = world.width, H = world.height;
  const floorY = H - 2;
  if (name === 'start') {
    // Tidy opening: pyramid + a few balls and balloons.
    applyPreset(world, 'pyramid', seed);
    spawnToolBody(world, 'ball', W * 0.2, 120);
    spawnToolBody(world, 'bouncy', W * 0.24, 60);
    spawnToolBody(world, 'balloon', W * 0.8, floorY - 120);
    spawnToolBody(world, 'balloon', W * 0.86, floorY - 200);
    simSteps(world, 45); // settle slightly
  } else if (name === 'play') {
    // Domino run mid-topple, plus a small tower being hit by a heavy ball.
    applyPreset(world, 'domino', seed);
    const rng = mulberry32(seed * 31 + 5);
    const cx = W * 0.76;
    for (let r = 0; r < 3; r++) {
      const n = 3 - r;
      const y = floorY - 23 - r * 44;
      for (let i = 0; i < n; i++) {
        const x = cx + (i - (n - 1) / 2) * 48;
        world.bodies.push(makeBody({ x, y, shape: 'box', w: 46, h: 46, restitution: 0.12, friction: 0.7, color: pick(rng, ['#c98f4e', '#e07a5f', '#ffd166']), label: 'crate' }));
      }
    }
    const wreck = makeBody({ x: W * 0.52, y: floorY - 90, shape: 'circle', r: 30, restitution: 0.1, friction: 0.5, density: 6, color: '#3d405b', label: 'heavy' });
    wreck.vx = 380;
    world.bodies.push(wreck);
    simSteps(world, 150); // 2.5 s: dominoes falling, wrecker incoming
    // Balloons placed after the sim so they hang mid-air for the capture.
    spawnToolBody(world, 'balloon', W * 0.3, 190);
    spawnToolBody(world, 'balloon', W * 0.44, 130);
  } else if (name === 'end') {
    // A bridge holding balls and crates — the payoff of building.
    applyPreset(world, 'bridge', seed);
    spawnToolBody(world, 'crate', W * 0.5, H - 260);
    spawnToolBody(world, 'ball', W * 0.44, H - 300);
    spawnToolBody(world, 'bouncy', W * 0.56, H - 320);
    simSteps(world, 240); // 4 s: everything settles onto the bridge
    burst(world, W * 0.5, H - 230, '#ffd166', 24, 200);
    simSteps(world, 12);
    spawnToolBody(world, 'balloon', W * 0.12, floorY - 160);
  } else if (name === 'chaos') {
    // Avalanche mid-fall + a bomb going off in the middle of it.
    applyPreset(world, 'avalanche', seed);
    simSteps(world, 55);
    explode(world, W * 0.5, H * 0.45);
    simSteps(world, 36); // 0.6 s of blast
  } else {
    applyPreset(world, 'tower', seed);
    simSteps(world, 60);
  }
  world.shake = 0;
}
