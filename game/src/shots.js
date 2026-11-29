// Tumbleworks shots — seeded, pre-simulated, frozen scenes for the dossier
// screenshots. Each shot builds a fresh world from the seed, runs a fixed
// number of frames, places its balloons AFTER the sim (balloons float away
// in ~4 s, so they must hang mid-air for the capture), then freezes.

import { WORLD_W, WORLD_H, FLOOR_TOP } from './config.js';
import { GameWorld } from './world.js';

export const SHOT_NAMES = ['start', 'play', 'end', 'chaos'];

function runFrames(world, n) {
  for (let i = 0; i < n; i++) world.step();
}

export function buildShot(name, seed = 1) {
  const world = new GameWorld(seed);
  const W = WORLD_W;
  const H = WORLD_H;

  if (name === 'start') {
    world.loadPreset('pyramid');
    world.spawn('ball', W * 0.5 - 180, FLOOR_TOP - 120, 1);
    world.spawn('ball', W * 0.5 + 190, FLOOR_TOP - 90, 0.85);
    runFrames(world, 45);
    world.spawn('balloon', W * 0.18, 150, 1);
    world.spawn('balloon', W * 0.84, 110, 0.9);
  } else if (name === 'play') {
    world.loadPreset('dominoes');
    // 3-row mini tower at 0.76W.
    const size = 46;
    const pitch = 44;
    for (let r = 0; r < 3; r++) {
      const n = 3 - r;
      const y = FLOOR_TOP - size / 2 - r * pitch;
      for (let i = 0; i < n; i++) {
        world.spawn('crate', W * 0.76 + (i - (n - 1) / 2) * pitch, y, 1);
      }
    }
    // Wrecker rolling in from 0.52W.
    world.spawn('wrecker', W * 0.52, FLOOR_TOP - 30, 1, { vx: 380 });
    runFrames(world, 150);
    world.spawn('balloon', W * 0.3, 190, 1);
    world.spawn('balloon', W * 0.44, 130, 0.9);
  } else if (name === 'end') {
    world.loadPreset('bridge');
    const topY = H - 150;
    world.spawn('crate', W * 0.5 - 140, topY - 70, 0.9);
    world.spawn('ball', W * 0.5 + 40, topY - 80, 1);
    world.spawn('superball', W * 0.5 + 150, topY - 60, 0.8);
    runFrames(world, 240);
    // Gold burst above the bridge, a few frames of flight, then freeze.
    world.burst(W * 0.5, H - 230, 46, ['#ffd23f', '#ffe9b0', '#ffffff'], 300, 1.0, 4);
    runFrames(world, 12);
    world.spawn('balloon', W * 0.12, FLOOR_TOP - 160, 1);
  } else if (name === 'chaos') {
    world.loadPreset('avalanche');
    runFrames(world, 55);
    world.explode(W * 0.5, H * 0.45);
    runFrames(world, 36);
  } else {
    world.loadPreset('pyramid');
    runFrames(world, 45);
  }

  world.frozen = true;
  world.time = 0;
  return world;
}
