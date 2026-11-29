// Tumbleworks world — bodies, presets, particles, explosions, per-frame step.
// The world owns the ground + walls, runs 4 physics substeps per frame, and
// tracks the stats the HUD shows (spawned, fell off, settled, CHAOS).

import {
  WORLD_W, WORLD_H, FLOOR_TOP, GRAVITY, SUBSTEPS, FRAME_DT,
  BOMB_FUSE_MS, BOMB_RADIUS, BOMB_POWER, BALLOON_MAX_RISE, KIND,
} from './config.js';
import { makeCircle, makeBox, makeTriangle, makeStaticBox, stepPhysics } from './physics.js';
import { mulberry32, range, pick } from './random.js';

export class GameWorld {
  constructor(seed = 1) {
    this.seed = seed;
    this.rng = mulberry32(seed);
    this.bodies = [];
    this.particles = [];
    this.constraints = []; // { body, px, py, len } distance constraints (pendulum)
    this.time = 0;
    this.paused = false;
    this.gravityScale = 1;
    this.gravityFlipped = false;
    this.shakeMag = 0;
    this.spawned = 0;
    this.fellOff = 0;
    this.chaos = 0; // total kinetic energy, for the CHAOS meter
    this.frozen = false; // shot mode: render a pre-simulated scene, never step
    this.sfx = null; // optional { thud(v), pop(), boom(), click() }
    this.dragBody = null;
    this.dragTarget = { x: 0, y: 0 };
    this._impactCooldown = 0;

    // Ground + side walls (static).
    this.addBody(makeStaticBox(WORLD_W / 2, FLOOR_TOP + 18, WORLD_W + 400, 36, { kind: 'floor', color: '#241a33' }));
    this.addBody(makeStaticBox(-20, WORLD_H / 2, 40, WORLD_H * 2, { kind: 'wall', color: '#241a33' }));
    this.addBody(makeStaticBox(WORLD_W + 20, WORLD_H / 2, 40, WORLD_H * 2, { kind: 'wall', color: '#241a33' }));
  }

  addBody(b) {
    this.bodies.push(b);
    return b;
  }

  removeBody(b) {
    b.dead = true;
  }

  bodyCount() {
    return this.bodies.filter((b) => !b.dead && !b.isStatic).length;
  }

  settledCount() {
    return this.bodies.filter((b) => !b.dead && !b.isStatic && b.settled).length;
  }

  gravity() {
    return GRAVITY * this.gravityScale * (this.gravityFlipped ? -1 : 1);
  }

  // -- spawning -------------------------------------------------------------

  spawn(kindId, x, y, scale = 1, opts = {}) {
    const k = KIND[kindId];
    if (!k) return null;
    let b = null;
    const s = scale;
    if (kindId === 'ball' || kindId === 'superball' || kindId === 'wrecker' || kindId === 'balloon' || kindId === 'bomb') {
      b = makeCircle(x, y, k.r * s, {
        kind: kindId, restitution: k.rest, friction: k.fric, density: k.dens, color: k.color,
        isBalloon: kindId === 'balloon', isBomb: kindId === 'bomb', ...opts,
      });
    } else if (kindId === 'crate') {
      b = makeBox(x, y, k.w * s, k.h * s, { kind: kindId, restitution: k.rest, friction: k.fric, density: k.dens, color: k.color, ...opts });
    } else if (kindId === 'plank') {
      b = makeBox(x, y, k.w * s, k.h * s, { kind: kindId, restitution: k.rest, friction: k.fric, density: k.dens, color: k.color, ...opts });
    } else if (kindId === 'wedge') {
      b = makeTriangle(x, y, k.r * s, { kind: kindId, restitution: k.rest, friction: k.fric, density: k.dens, color: k.color, ...opts });
    }
    if (b) {
      this.addBody(b);
      this.spawned++;
      this.sfx?.click?.();
    }
    return b;
  }

  // -- presets --------------------------------------------------------------

  clearDynamic() {
    for (const b of this.bodies) if (!b.isStatic) b.dead = true;
    this.particles = [];
    this.constraints = [];
    this.dragBody = null;
    this.spawned = 0;
    this.fellOff = 0;
  }

  loadPreset(id) {
    this.clearDynamic();
    const W = WORLD_W;
    const H = WORLD_H;
    const rng = mulberry32(this.seed + id.length * 7919);
    if (id === 'tower') {
      // Nine shrinking crates, a ball tucked between some layers.
      let y = FLOOR_TOP;
      let w = 58;
      for (let i = 0; i < 9; i++) {
        y -= w / 2;
        this.spawn('crate', W / 2 + (i % 2 === 0 ? 3 : -3), y, w / 46);
        y -= w / 2;
        w *= 0.88;
        if (i === 3 || i === 6) this.spawn('ball', W / 2 + 34, y - 10, 0.8);
      }
      this.spawn('superball', W / 2, y - 40, 0.7);
    } else if (id === 'pyramid') {
      // Six rows of crates, 46px wide, 44px pitch.
      const rows = 6;
      const size = 46;
      const pitch = 44;
      for (let r = 0; r < rows; r++) {
        const n = rows - r;
        const y = FLOOR_TOP - size / 2 - r * pitch;
        for (let i = 0; i < n; i++) {
          const x = W / 2 + (i - (n - 1) / 2) * pitch;
          this.spawn('crate', x, y, 1);
        }
      }
      this.spawn('ball', W / 2 - 120, FLOOR_TOP - 60, 1);
      this.spawn('ball', W / 2 + 130, FLOOR_TOP - 40, 0.8);
    } else if (id === 'dominoes') {
      const startX = 150;
      for (let i = 0; i < 16; i++) {
        const x = startX + i * 52;
        const b = makeBox(x, FLOOR_TOP - 40, 16, 80, { kind: 'crate', restitution: 0.12, friction: 0.5, density: 1, color: '#e8b23f' });
        this.addBody(b);
        this.spawned++;
      }
      this.spawn('ball', startX - 70, FLOOR_TOP - 22, 1, { vx: 260 });
      this.spawn('wedge', startX + 16 * 52 + 90, FLOOR_TOP - 30, 1);
      this.spawn('wedge', startX + 16 * 52 + 170, FLOOR_TOP - 30, 1, { angle: Math.PI });
    } else if (id === 'bridge') {
      // Three pillars, two level planks meeting on the middle pillar.
      const topY = H - 150;
      const xs = [0.28 * W, 0.5 * W, 0.72 * W];
      for (const x of xs) {
        const h = FLOOR_TOP - topY;
        const pillar = makeBox(x, topY + h / 2, 26, h, { kind: 'crate', restitution: 0.1, friction: 0.6, density: 1, color: '#7a5a9e' });
        this.addBody(pillar);
        this.spawned++;
      }
      const span = xs[1] - xs[0];
      const plankW = span - 4;
      for (const cx of [(xs[0] + xs[1]) / 2, (xs[1] + xs[2]) / 2]) {
        const p = makeBox(cx, topY - 8, plankW, 16, { kind: 'plank', restitution: 0.08, friction: 0.6, density: 0.8, color: '#c89b5a' });
        this.addBody(p);
        this.spawned++;
      }
      this.spawn('ball', xs[0] + 30, topY - 50, 0.9);
      this.spawn('crate', xs[1] + 60, topY - 60, 0.8);
      this.spawn('superball', xs[2] - 40, topY - 45, 0.7);
    } else if (id === 'avalanche') {
      // Forty mixed bodies rained from above, plus one live bomb.
      const kinds = ['ball', 'superball', 'crate', 'plank', 'wedge', 'balloon'];
      for (let i = 0; i < 40; i++) {
        const kind = pick(rng, kinds);
        const x = range(rng, 80, W - 80);
        const y = range(rng, -260, 60);
        const s = range(rng, 0.7, 1.3);
        this.spawn(kind, x, y, s, { vx: range(rng, -40, 40) });
      }
      this.spawn('bomb', W / 2, -40, 1);
    } else if (id === 'pendulum') {
      // Wrecker on a chain over a 4-row pyramid target.
      const px = W * 0.3;
      const py = 70;
      const ball = this.spawn('wrecker', px + 150, py + 190, 1);
      if (ball) this.constraints.push({ body: ball, px, py, len: 240 });
      const rows = 4;
      const size = 46;
      const pitch = 44;
      for (let r = 0; r < rows; r++) {
        const n = rows - r;
        const y = FLOOR_TOP - size / 2 - r * pitch;
        for (let i = 0; i < n; i++) {
          this.spawn('crate', W * 0.72 + (i - (n - 1) / 2) * pitch, y, 1);
        }
      }
      this.spawn('superball', W * 0.72, FLOOR_TOP - rows * pitch - 40, 0.8);
    }
  }

  // -- particles ------------------------------------------------------------

  burst(x, y, n, colors, speed = 320, life = 0.9, size = 4) {
    for (let i = 0; i < n; i++) {
      const a = this.rng() * Math.PI * 2;
      const v = speed * (0.3 + this.rng() * 0.7);
      this.particles.push({
        x, y,
        vx: Math.cos(a) * v, vy: Math.sin(a) * v - 120,
        life: life * (0.6 + this.rng() * 0.6), maxLife: life,
        color: colors[Math.floor(this.rng() * colors.length)],
        size: size * (0.6 + this.rng() * 0.8),
      });
    }
  }

  puff(x, y, color = '#b9a8c9') {
    this.burst(x, y, 8, [color, '#ffffff'], 90, 0.5, 3);
  }

  // -- explosions -----------------------------------------------------------

  explode(x, y, radius = BOMB_RADIUS) {
    const colors = ['#ffd23f', '#ff7a3c', '#ff5d73'];
    this.burst(x, y, 92, colors, 520, 1.1, 5);
    this.burst(x, y, 20, ['#ffffff', '#ffe9b0'], 260, 0.5, 3);
    this.shakeMag = Math.max(this.shakeMag, 14);
    this.sfx?.boom?.();
    for (const b of this.bodies) {
      if (b.dead || b.isStatic) continue;
      const dx = b.x - x;
      const dy = b.y - y;
      const d = Math.hypot(dx, dy);
      if (d > radius || d < 0.01) continue;
      const fall = 1 - d / radius;
      const imp = BOMB_POWER * fall;
      const nx = dx / d;
      const ny = dy / d;
      b.vx += nx * imp * b.invMass * 0.06;
      b.vy += ny * imp * b.invMass * 0.06 - 60 * fall;
      b.angVel += (this.rng() - 0.5) * 6 * fall;
    }
  }

  // -- per-frame step ---------------------------------------------------------

  step() {
    if (this.paused || this.frozen) return;
    const dt = FRAME_DT / SUBSTEPS;
    const g = this.gravity();
    for (let s = 0; s < SUBSTEPS; s++) {
      // Drag spring: pull the grabbed body toward the pointer.
      if (this.dragBody && !this.dragBody.dead) {
        const b = this.dragBody;
        const tx = this.dragTarget.x - b.x;
        const ty = this.dragTarget.y - b.y;
        b.vx += (tx * 14 - b.vx) * 0.6;
        b.vy += (ty * 14 - b.vy) * 0.6;
      }
      stepPhysics(this.bodies, dt, g);
      this.solveConstraints();
    }
    this.time += FRAME_DT;
    this._impactCooldown = Math.max(0, this._impactCooldown - FRAME_DT);

    // Bombs: fuse then detonate.
    for (const b of this.bodies) {
      if (b.dead || !b.isBomb || b.exploded) continue;
      b.bombTimer += FRAME_DT * 1000;
      if (b.bombTimer >= BOMB_FUSE_MS) {
        b.exploded = true;
        this.explode(b.x, b.y);
        this.removeBody(b);
        this.burst(b.x, b.y, 10, ['#888899'], 120, 0.4, 3);
      }
    }

    // Particles.
    for (const p of this.particles) {
      p.life -= FRAME_DT;
      p.vy += 500 * FRAME_DT;
      p.x += p.vx * FRAME_DT;
      p.y += p.vy * FRAME_DT;
    }
    this.particles = this.particles.filter((p) => p.life > 0);

    // Fallen bodies leave with a dust puff.
    for (const b of this.bodies) {
      if (b.dead || b.isStatic) continue;
      if (b.y > WORLD_H + 240) {
        this.puff(b.x, WORLD_H - 10);
        this.removeBody(b);
        this.fellOff++;
        if (this.dragBody === b) this.dragBody = null;
      }
    }
    this.bodies = this.bodies.filter((b) => !b.dead);

    // Settled bookkeeping + CHAOS (total kinetic energy).
    let chaos = 0;
    for (const b of this.bodies) {
      if (b.isStatic || b.dead) continue;
      const ke = 0.5 * b.mass * b.speedSq() + 0.5 * (b.inertia || 0) * b.angVel * b.angVel;
      chaos += ke;
      const speed = Math.sqrt(b.speedSq()) + Math.abs(b.angVel) * 20;
      if (speed < 6) {
        b.idleTime += FRAME_DT;
        if (b.idleTime > 1.2) b.settled = true;
      } else {
        b.idleTime = 0;
        b.settled = false;
      }
      // Hard impacts thud + spark.
      if (speed > 420 && this._impactCooldown <= 0) {
        this._impactCooldown = 0.12;
        this.sfx?.thud?.(Math.min(1, speed / 900));
        if (speed > 620) this.burst(b.x, b.y, 5, ['#ffe9b0', '#ffffff'], 140, 0.35, 2.5);
      }
    }
    this.chaos = chaos;
    this.shakeMag *= 0.88;
    if (this.shakeMag < 0.2) this.shakeMag = 0;
  }

  solveConstraints() {
    for (const c of this.constraints) {
      const b = c.body;
      if (!b || b.dead || b.isStatic) continue;
      const dx = b.x - c.px;
      const dy = b.y - c.py;
      const d = Math.hypot(dx, dy) || 1;
      const diff = (d - c.len) / d;
      // Positional: keep the ball on the chain.
      b.x -= dx * diff * 0.5;
      b.y -= dy * diff * 0.5;
      // Velocity: remove the radial component.
      const nx = dx / d;
      const ny = dy / d;
      const vr = b.vx * nx + b.vy * ny;
      b.vx -= nx * vr;
      b.vy -= ny * vr;
    }
  }
}
