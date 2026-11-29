// Tumbleworks world — bodies, spawning, presets, particles, explosions.
import { makeBody, worldVerts } from './physics.js';
import { WORLD, TOOLS } from './config.js';
import { mulberry32, range, pick } from './random.js';

export function createWorld(width, height) {
  const world = {
    width, height,
    bodies: [],
    particles: [],
    gravityScale: 1,
    gravityFlip: false,
    paused: false,
    slowmo: false,
    shake: 0,
    drag: null,
    score: 0, // bodies settled standing
    toppled: 0, // bodies that fell off the world
    spawned: 0,
    explosions: 0,
    time: 0,
    wind: 0,
    rng: mulberry32(20261129),
  };
  // Static bounds: floor, ceiling, side walls.
  const floor = makeBody({ x: width / 2, y: height + 24, shape: 'box', w: width + 400, h: 48, isStatic: true, friction: 0.8, restitution: 0.2, color: '#241f3a' });
  floor.label = 'floor';
  const left = makeBody({ x: -24, y: height / 2, shape: 'box', w: 48, h: height * 3, isStatic: true, friction: 0.4, color: '#241f3a' });
  const right = makeBody({ x: width + 24, y: height / 2, shape: 'box', w: 48, h: height * 3, isStatic: true, friction: 0.4, color: '#241f3a' });
  const ceil = makeBody({ x: width / 2, y: -340, shape: 'box', w: width + 400, h: 48, isStatic: true, friction: 0.4, color: '#241f3a' });
  world.bodies.push(floor, left, right, ceil);
  world.floor = floor;
  return world;
}

export function toolById(id) {
  return TOOLS.find((t) => t.id === id) || TOOLS[0];
}

export function spawnToolBody(world, toolId, x, y, opts = {}) {
  if (world.bodies.length >= WORLD.maxBodies + 4) return null;
  const t = toolById(toolId);
  if (!t.shape) return null;
  const size = opts.size || 1;
  const body = makeBody({
    x, y,
    shape: t.shape,
    r: (t.r || 0) * size,
    w: (t.w || 0) * size,
    h: (t.h || 0) * size,
    angle: opts.angle ?? (t.shape === 'box' ? (world.rng() - 0.5) * 0.2 : 0),
    restitution: t.rest,
    friction: t.fric,
    density: t.density || 1,
    color: t.color,
    label: t.id,
    isBalloon: !!t.float,
    isBomb: t.id === 'bomb',
  });
  world.bodies.push(body);
  world.spawned++;
  return body;
}

export function removeBody(world, body) {
  body.dead = true;
  burst(world, body.x, body.y, body.color, 10, 120);
}

export function burst(world, x, y, color, n, speed) {
  for (let i = 0; i < n; i++) {
    const a = world.rng() * Math.PI * 2;
    const s = range(world.rng, speed * 0.3, speed);
    world.particles.push({
      x, y,
      vx: Math.cos(a) * s, vy: Math.sin(a) * s - speed * 0.25,
      life: range(world.rng, 0.35, 0.8), maxLife: 0.8,
      size: range(world.rng, 2, 5),
      color, gravity: 700,
    });
  }
  if (world.particles.length > 500) world.particles.splice(0, world.particles.length - 500);
}

export function explode(world, x, y) {
  world.explosions++;
  const R = 190;
  burst(world, x, y, '#ffb703', 46, 520);
  burst(world, x, y, '#fb8500', 30, 380);
  burst(world, x, y, '#ffffff', 16, 260);
  world.shake = 14;
  for (const b of world.bodies) {
    if (b.isStatic || b.dead) continue;
    const dx = b.x - x, dy = b.y - y;
    const d = Math.hypot(dx, dy);
    if (d > R + 60) continue;
    const f = d < 1 ? 1 : 1 - d / (R + 60);
    const s = 900 * f + 220;
    b.vx += (dx / (d || 1)) * s;
    b.vy += (dy / (d || 1)) * s - 160 * f;
    b.angVel += (world.rng() - 0.5) * 14 * f;
    b.dozing = false; b.sleepTimer = 0;
  }
}

export function updateParticles(world, dt) {
  for (const p of world.particles) {
    p.vy += p.gravity * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 1 - 1.2 * dt;
    p.life -= dt;
    if (p.y > world.height - 2) { p.y = world.height - 2; p.vy *= -0.4; p.vx *= 0.7; }
  }
  world.particles = world.particles.filter((p) => p.life > 0);
}

export function clearDynamic(world) {
  for (const b of world.bodies) if (!b.isStatic) b.dead = true;
  world.bodies = world.bodies.filter((b) => b.isStatic);
  world.particles = [];
  world.score = 0;
  world.toppled = 0;
}

export function shakeAll(world) {
  for (const b of world.bodies) {
    if (b.isStatic || b.dead) continue;
    b.vx += range(world.rng, -260, 260);
    b.vy += range(world.rng, -320, -40);
    b.angVel += range(world.rng, -6, 6);
    b.dozing = false; b.sleepTimer = 0;
  }
  world.shake = 10;
}

// --- presets ---------------------------------------------------------------

function addPillar(world, x, topY, w = 46) {
  const h = world.height - topY;
  const p = makeBody({ x, y: topY + h / 2, shape: 'box', w, h, isStatic: true, friction: 0.8, color: '#5a5470' });
  p.label = 'pillar';
  world.bodies.push(p);
  return p;
}

export function applyPreset(world, presetId, seed = 7) {
  const rng = mulberry32(seed * 7919 + 13);
  const W = world.width, H = world.height;
  const floorY = H - 2;
  clearDynamic(world);
  if (presetId === 'tower') {
    const cx = W * 0.5;
    let y = floorY;
    const colors = ['#ffd166', '#ef476f', '#06d6a0', '#118ab2', '#e07a5f'];
    for (let i = 0; i < 9; i++) {
      const w = 74 - i * 4;
      y -= 23;
      const b = makeBody({ x: cx + range(rng, -4, 4), y, shape: 'box', w, h: 46, angle: range(rng, -0.05, 0.05), restitution: 0.1, friction: 0.75, color: colors[i % colors.length], label: 'crate' });
      world.bodies.push(b);
      y -= 23;
    }
    spawnToolBody(world, 'ball', cx, 60);
    spawnToolBody(world, 'bouncy', cx + 120, 40);
  } else if (presetId === 'pyramid') {
    const cx = W * 0.5;
    const rows = 6;
    for (let r = 0; r < rows; r++) {
      const n = rows - r;
      const y = floorY - 23 - r * 44;
      for (let i = 0; i < n; i++) {
        const x = cx + (i - (n - 1) / 2) * 48;
        const b = makeBody({ x, y, shape: 'box', w: 46, h: 46, restitution: 0.12, friction: 0.7, color: pick(rng, ['#c98f4e', '#e07a5f', '#ffd166', '#118ab2']), label: 'crate' });
        world.bodies.push(b);
      }
    }
    spawnToolBody(world, 'heavy', cx - 260, 90);
  } else if (presetId === 'domino') {
    const x0 = W * 0.14;
    for (let i = 0; i < 16; i++) {
      const x = x0 + i * 56;
      const b = makeBody({ x, y: floorY - 40, shape: 'box', w: 16, h: 80, angle: 0, restitution: 0.05, friction: 0.4, color: i % 2 ? '#ef476f' : '#ffd166', label: 'domino' });
      world.bodies.push(b);
    }
    // A ball rolling in to knock the first domino over.
    const ball = spawnToolBody(world, 'ball', x0 - 90, floorY - 120);
    if (ball) { ball.vx = 420; }
    spawnToolBody(world, 'tri', W * 0.82, floorY - 34);
    spawnToolBody(world, 'tri', W * 0.88, floorY - 34);
  } else if (presetId === 'bridge') {
    // Three pillars, two level planks meeting on the middle pillar: every
    // plank end rests on a pillar, so the deck holds under load.
    const leftX = W * 0.28, midX = W * 0.5, rightX = W * 0.72;
    const topY = H - 150;
    addPillar(world, leftX, topY);
    addPillar(world, midX, topY);
    addPillar(world, rightX, topY);
    const leftPlank = makeBody({ x: (leftX + midX) / 2, y: topY - 8, shape: 'box', w: (midX - leftX) - 4, h: 16, restitution: 0.05, friction: 0.7, color: '#e07a5f', label: 'plank' });
    const rightPlank = makeBody({ x: (midX + rightX) / 2, y: topY - 8, shape: 'box', w: (rightX - midX) - 4, h: 16, restitution: 0.05, friction: 0.7, color: '#e07a5f', label: 'plank' });
    world.bodies.push(leftPlank, rightPlank);
    spawnToolBody(world, 'ball', W * 0.5, topY - 90);
    spawnToolBody(world, 'ball', W * 0.5 - 60, topY - 160);
    spawnToolBody(world, 'crate', W * 0.5 + 40, topY - 70);
    spawnToolBody(world, 'bouncy', W * 0.16, 60);
  } else if (presetId === 'avalanche') {
    const colors = ['#ffd166', '#ef476f', '#06d6a0', '#118ab2', '#e07a5f', '#9b5de5'];
    for (let i = 0; i < 40; i++) {
      const x = range(rng, W * 0.15, W * 0.85);
      const y = range(rng, -320, -30);
      const kind = rng();
      if (kind < 0.6) {
        const b = makeBody({ x, y, shape: 'circle', r: range(rng, 12, 26), restitution: range(rng, 0.3, 0.85), friction: 0.4, color: pick(rng, colors), label: 'ball' });
        world.bodies.push(b);
      } else if (kind < 0.85) {
        const s = range(rng, 30, 52);
        const b = makeBody({ x, y, shape: 'box', w: s, h: s, angle: range(rng, 0, 1.5), restitution: 0.15, friction: 0.7, color: pick(rng, colors), label: 'crate' });
        world.bodies.push(b);
      } else {
        const b = makeBody({ x, y, shape: 'poly', r: range(rng, 24, 36), restitution: 0.2, friction: 0.55, color: pick(rng, colors), label: 'tri' });
        world.bodies.push(b);
      }
    }
    spawnToolBody(world, 'bomb', W * 0.5, 120);
  } else if (presetId === 'pendulum') {
    // A heavy wrecker ball hung from a high anchor by a visual chain; it
    // swings because we give it a sideways shove, and a distance constraint
    // in stepPendulum keeps it on its circle.
    const px = W * 0.62, py = 40;
    const ball = makeBody({ x: px + 260, y: 300, shape: 'circle', r: 34, restitution: 0.1, friction: 0.5, density: 6, color: '#3d405b', label: 'heavy' });
    world.bodies.push(ball);
    world.pendulum = { px, py, body: ball, len: Math.hypot(ball.x - px, ball.y - py) };
    const cx = W * 0.3;
    for (let r = 0; r < 4; r++) {
      const n = 4 - r;
      const y = floorY - 23 - r * 44;
      for (let i = 0; i < n; i++) {
        const x = cx + (i - (n - 1) / 2) * 48;
        const b = makeBody({ x, y, shape: 'box', w: 46, h: 46, restitution: 0.12, friction: 0.7, color: pick(rng, ['#c98f4e', '#e07a5f', '#ffd166']), label: 'crate' });
        world.bodies.push(b);
      }
    }
    ball.vx = -260;
  }
  world.preset = presetId;
}

export function stepPendulum(world, dt) {
  const p = world.pendulum;
  if (!p || p.body.dead) return;
  const b = p.body;
  // Constrain the ball to a circle around the pivot (a stiff distance joint).
  const dx = b.x - p.px, dy = b.y - p.py;
  const d = Math.hypot(dx, dy) || 1;
  const nx = dx / d, ny = dy / d;
  const err = d - p.len;
  b.x -= nx * err * 0.9;
  b.y -= ny * err * 0.9;
  const vr = b.vx * nx + b.vy * ny;
  b.vx -= nx * vr;
  b.vy -= ny * vr;
}

export function countSettled(world) {
  let n = 0;
  for (const b of world.bodies) {
    if (!b.isStatic && b.dozing) n++;
  }
  return n;
}

export { worldVerts };
