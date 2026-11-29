// Tumbleworks physics — a small impulse-based rigid-body engine written
// from scratch. Bodies are circles, boxes or convex polygons. Collisions use
// SAT narrowphase; the solver runs sequential impulses with restitution,
// Coulomb friction and positional correction. Deterministic for a fixed call
// sequence: no Math.random, no Date, no wall-clock input inside the step.
import { WORLD } from './config.js';

let NEXT_ID = 1;

function polyArea(verts) {
  let a = 0;
  for (let i = 0; i < verts.length; i++) {
    const p = verts[i];
    const q = verts[(i + 1) % verts.length];
    a += p.x * q.y - q.x * p.y;
  }
  return a / 2;
}

function polyInertia(verts, mass) {
  // Moment of inertia of a polygon about its centroid, parallel-axis form.
  let num = 0;
  let den = 0;
  for (let i = 0; i < verts.length; i++) {
    const p = verts[i];
    const q = verts[(i + 1) % verts.length];
    const cross = Math.abs(p.x * q.y - q.x * p.y);
    num += cross * (p.x * p.x + p.x * q.x + q.x * q.x + p.y * p.y + p.y * q.y + q.y * q.y);
    den += cross;
  }
  return den === 0 ? mass * 100 : (mass / 6) * (num / den);
}

export function makeBody(opts) {
  const b = {
    id: NEXT_ID++,
    x: opts.x, y: opts.y,
    vx: opts.vx || 0, vy: opts.vy || 0,
    angle: opts.angle || 0, angVel: opts.angVel || 0,
    shape: opts.shape, // 'circle' | 'box' | 'poly'
    r: opts.r || 0,
    w: opts.w || 0, h: opts.h || 0,
    verts: null, // local-space vertices for box/poly
    restitution: opts.restitution ?? 0.3,
    friction: opts.friction ?? 0.5,
    density: opts.density ?? 1,
    color: opts.color || '#ffd166',
    label: opts.label || '',
    isStatic: !!opts.isStatic,
    isBalloon: !!opts.isBalloon,
    isBomb: !!opts.isBomb,
    dead: false,
    sleepTimer: 0,
    dozing: false,
  };
  if (b.shape === 'box') {
    const hw = b.w / 2, hh = b.h / 2;
    b.verts = [
      { x: -hw, y: -hh }, { x: hw, y: -hh },
      { x: hw, y: hh }, { x: -hw, y: hh },
    ];
  } else if (b.shape === 'poly') {
    // Equilateral triangle pointing up, circumradius r.
    const r = b.r;
    b.verts = [
      { x: 0, y: -r },
      { x: r * 0.866, y: r * 0.5 },
      { x: -r * 0.866, y: r * 0.5 },
    ];
  }
  let mass;
  let inertia;
  if (b.shape === 'circle') {
    mass = Math.PI * b.r * b.r * b.density;
    inertia = 0.5 * mass * b.r * b.r;
  } else {
    const area = Math.abs(polyArea(b.verts));
    mass = area * b.density;
    inertia = polyInertia(b.verts, mass);
  }
  // Scale mass down so the impulses stay in a friendly numeric range.
  const scale = 0.001;
  b.mass = mass * scale;
  b.invMass = b.isStatic ? 0 : 1 / b.mass;
  b.inertia = inertia * scale;
  b.invI = b.isStatic || b.inertia === 0 ? 0 : 1 / b.inertia;
  return b;
}

export function worldVerts(b) {
  const c = Math.cos(b.angle), s = Math.sin(b.angle);
  return b.verts.map((v) => ({ x: b.x + v.x * c - v.y * s, y: b.y + v.x * s + v.y * c }));
}

function axesOf(verts) {
  const axes = [];
  for (let i = 0; i < verts.length; i++) {
    const p = verts[i];
    const q = verts[(i + 1) % verts.length];
    const ex = q.x - p.x, ey = q.y - p.y;
    const len = Math.hypot(ex, ey) || 1;
    axes.push({ x: -ey / len, y: ex / len });
  }
  return axes;
}

function project(verts, ax) {
  let lo = Infinity, hi = -Infinity;
  for (const v of verts) {
    const d = v.x * ax.x + v.y * ax.y;
    if (d < lo) lo = d;
    if (d > hi) hi = d;
  }
  return { lo, hi };
}

// --- contact generation ---------------------------------------------------

function circleCircle(a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  const rSum = a.r + b.r;
  if (dist >= rSum || dist === 0) {
    if (dist !== 0) return null;
    return [{ px: a.x, py: a.y, nx: 1, ny: 0, pen: rSum }];
  }
  return [{ px: a.x + (dx / dist) * a.r, py: a.y + (dy / dist) * a.r, nx: dx / dist, ny: dy / dist, pen: rSum - dist }];
}

function circlePoly(circle, poly, flip) {
  const verts = worldVerts(poly);
  // Closest point on the polygon boundary to the circle centre.
  let best = null;
  let bestD2 = Infinity;
  for (let i = 0; i < verts.length; i++) {
    const p = verts[i];
    const q = verts[(i + 1) % verts.length];
    const ex = q.x - p.x, ey = q.y - p.y;
    const len2 = ex * ex + ey * ey || 1;
    let t = ((circle.x - p.x) * ex + (circle.y - p.y) * ey) / len2;
    t = Math.max(0, Math.min(1, t));
    const cx = p.x + ex * t, cy = p.y + ey * t;
    const d2 = (circle.x - cx) ** 2 + (circle.y - cy) ** 2;
    if (d2 < bestD2) { bestD2 = d2; best = { x: cx, y: cy }; }
  }
  // Is the centre inside the polygon?
  let inside = true;
  let minPen = Infinity;
  let minAxis = null;
  for (const ax of axesOf(verts)) {
    const pr = project(verts, ax);
    const c = circle.x * ax.x + circle.y * ax.y;
    if (c < pr.lo || c > pr.hi) { inside = false; break; }
    const pen = Math.min(c - pr.lo, pr.hi - c);
    if (pen < minPen) { minPen = pen; minAxis = ax; }
  }
  if (inside) {
    // Push the circle out along the shallowest axis.
    const sgn = (circle.x - poly.x) * minAxis.x + (circle.y - poly.y) * minAxis.y >= 0 ? 1 : -1;
    const nx = minAxis.x * sgn, ny = minAxis.y * sgn;
    return [{ px: circle.x - nx * circle.r, py: circle.y - ny * circle.r, nx, ny, pen: minPen + circle.r }];
  }
  const dist = Math.sqrt(bestD2);
  if (dist >= circle.r) return null;
  const nx = dist === 0 ? 0 : (circle.x - best.x) / dist;
  const ny = dist === 0 ? -1 : (circle.y - best.y) / dist;
  const out = { px: best.x, py: best.y, nx, ny, pen: circle.r - dist };
  return flip ? [{ ...out, nx: -nx, ny: -ny }] : [out];
}

function polyPoly(a, b) {
  const va = worldVerts(a);
  const vb = worldVerts(b);
  const axes = [...axesOf(va), ...axesOf(vb)];
  let minPen = Infinity;
  let minAxis = null;
  for (const ax of axes) {
    const pa = project(va, ax);
    const pb = project(vb, ax);
    const overlap = Math.min(pa.hi, pb.hi) - Math.max(pa.lo, pb.lo);
    if (overlap <= 0) return null;
    if (overlap < minPen) { minPen = overlap; minAxis = ax; }
  }
  // Normal should point from A to B.
  const dx = b.x - a.x, dy = b.y - a.y;
  if (dx * minAxis.x + dy * minAxis.y < 0) minAxis = { x: -minAxis.x, y: -minAxis.y };
  // Contacts: vertices of each body inside the other (up to 2, deepest first).
  // With our clockwise winding (screen coords, y down) a point is inside when
  // cross(edge, point - p) >= 0 on every edge; depth is the smallest such
  // cross divided by the edge length.
  const inside = (p, verts) => {
    for (let i = 0; i < verts.length; i++) {
      const q = verts[i];
      const r = verts[(i + 1) % verts.length];
      const ex = r.x - q.x, ey = r.y - q.y;
      if (ex * (p.y - q.y) - ey * (p.x - q.x) < -0.01) return false;
    }
    return true;
  };
  const depthOf = (p, verts) => {
    let d = Infinity;
    for (let i = 0; i < verts.length; i++) {
      const q = verts[i];
      const r = verts[(i + 1) % verts.length];
      const ex = r.x - q.x, ey = r.y - q.y;
      const len = Math.hypot(ex, ey) || 1;
      const dd = (ex * (p.y - q.y) - ey * (p.x - q.x)) / len;
      if (dd < d) d = dd;
    }
    return d;
  };
  const contacts = [];
  for (const v of vb) if (inside(v, va)) contacts.push({ p: v, d: depthOf(v, va) });
  for (const v of va) if (inside(v, vb)) contacts.push({ p: v, d: depthOf(v, vb) });
  contacts.sort((p, q) => p.d - q.d);
  const chosen = contacts.slice(0, 2);
  if (chosen.length === 0) {
    // Fallback: midpoint of the two centres projected onto the axis.
    const px = (a.x + b.x) / 2, py = (a.y + b.y) / 2;
    return [{ px, py, nx: minAxis.x, ny: minAxis.y, pen: minPen }];
  }
  return chosen.map((c) => ({
    px: c.p.x, py: c.p.y, nx: minAxis.x, ny: minAxis.y, pen: minPen,
  }));
}

function collide(a, b) {
  if (a.shape === 'circle' && b.shape === 'circle') return circleCircle(a, b);
  if (a.shape === 'circle') return circlePoly(a, b, true); // flip: normal must run a -> b
  if (b.shape === 'circle') return circlePoly(b, a, false); // already points a(poly) -> b(circle)
  return polyPoly(a, b);
}

// --- solver -----------------------------------------------------------------

function applyImpulse(body, ix, iy, px, py) {
  if (body.invMass === 0) return;
  body.vx += ix * body.invMass;
  body.vy += iy * body.invMass;
  const rx = px - body.x, ry = py - body.y;
  body.angVel += body.invI * (rx * iy - ry * ix);
}

function solveContact(a, b, c, dt) {
  const rxA = c.px - a.x, ryA = c.py - a.y;
  const rxB = c.px - b.x, ryB = c.py - b.y;
  const vaX = a.vx - a.angVel * ryA, vaY = a.vy + a.angVel * rxA;
  const vbX = b.vx - b.angVel * ryB, vbY = b.vy + b.angVel * rxB;
  const rvX = vbX - vaX, rvY = vbY - vaY;
  const vn = rvX * c.nx + rvY * c.ny;
  const kn =
    a.invMass + b.invMass +
    a.invI * (rxA * c.ny - ryA * c.nx) ** 2 +
    b.invI * (rxB * c.ny - ryB * c.nx) ** 2;
  if (kn === 0) return;
  // Normal impulse, accumulated across iterations and never negative: a
  // contact may push bodies apart but never pull them together. The
  // restitution bias (c.bias) applies only on the first solve of the step.
  const bias = c.biasUsed ? 0 : (c.bias || 0);
  c.biasUsed = true;
  const jnRaw = (bias - vn) / kn;
  const accN = Math.max(0, (c.accN || 0) + jnRaw);
  const jn = accN - (c.accN || 0);
  c.accN = accN;
  const ix = jn * c.nx, iy = jn * c.ny;
  applyImpulse(a, -ix, -iy, c.px, c.py);
  applyImpulse(b, ix, iy, c.px, c.py);
  // Friction, accumulated and clamped by Coulomb's law against the total
  // normal impulse so far — never more than mu * accN in total.
  const tx = -c.ny, ty = c.nx;
  const rv2X = (b.vx - b.angVel * ryB) - (a.vx - a.angVel * ryA);
  const rv2Y = (b.vy + b.angVel * rxB) - (a.vy + a.angVel * rxA);
  const vt = rv2X * tx + rv2Y * ty;
  const kt =
    a.invMass + b.invMass +
    a.invI * (rxA * ty - ryA * tx) ** 2 +
    b.invI * (rxB * ty - ryB * tx) ** 2;
  if (kt === 0) return;
  const mu = Math.sqrt(a.friction * b.friction);
  const jtRaw = -vt / kt;
  const accT = Math.max(-mu * accN, Math.min(mu * accN, (c.accT || 0) + jtRaw));
  const jt = accT - (c.accT || 0);
  c.accT = accT;
  applyImpulse(a, -jt * tx, -jt * ty, c.px, c.py);
  applyImpulse(b, jt * tx, jt * ty, c.px, c.py);
}

function positionalCorrection(a, b, c) {
  const slop = 0.5;
  const percent = 0.6;
  const corr = (Math.max(c.pen - slop, 0) / (a.invMass + b.invMass)) * percent;
  if (!Number.isFinite(corr) || corr === 0) return;
  a.x -= c.nx * corr * a.invMass;
  a.y -= c.ny * corr * a.invMass;
  b.x += c.nx * corr * b.invMass;
  b.y += c.ny * corr * b.invMass;
}

// --- world step ---------------------------------------------------------------

export function stepWorld(world, dt, events) {
  const bodies = world.bodies;
  const g = WORLD.gravity * world.gravityScale * (world.gravityFlip ? -1 : 1);
  for (const b of bodies) {
    if (b.isStatic || b.dead) continue;
    if (b.isBalloon) {
      // Buoyancy: rises gently, capped, with extra air drag.
      b.vy -= (WORLD.gravity * 1.35 + g * 0.2) * dt * 0.4;
      b.vx *= 1 - 0.6 * dt;
      b.vy = Math.max(b.vy, -140);
    } else {
      b.vy += g * dt;
    }
    // Gentle air drag so nothing accelerates forever.
    b.vx *= 1 - 0.02 * dt;
    b.vy *= 1 - 0.005 * dt;
    // Mouse spring pulling the dragged body toward the pointer.
    if (world.drag && world.drag.body === b) {
      const d = world.drag;
      const k = WORLD.dragStiffness;
      const tx = d.x + d.vx * 0.05;
      const ty = d.y + d.vy * 0.05;
      b.vx += (tx - b.x) * k * 60 * dt;
      b.vy += (ty - b.y) * k * 60 * dt;
      b.vx *= WORLD.dragDamping ** (dt * 60);
      b.vy *= WORLD.dragDamping ** (dt * 60);
    }
  }
  // Integrate positions.
  for (const b of bodies) {
    if (b.isStatic || b.dead) continue;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.angle += b.angVel * dt;
    b.angVel *= 1 - 0.15 * dt;
  }
  // Broadphase (cheap AABB reject) + narrowphase.
  const contacts = [];
  for (let i = 0; i < bodies.length; i++) {
    const a = bodies[i];
    if (a.dead) continue;
    for (let j = i + 1; j < bodies.length; j++) {
      const b = bodies[j];
      if (b.dead) continue;
      if (a.isStatic && b.isStatic) continue;
      const ra = a.shape === 'circle' ? a.r : Math.max(a.w, a.h) * 0.75;
      const rb = b.shape === 'circle' ? b.r : Math.max(b.w, b.h) * 0.75;
      if (Math.abs(a.x - b.x) > ra + rb + 4 || Math.abs(a.y - b.y) > ra + rb + 4) continue;
      const cs = collide(a, b);
      if (!cs) continue;
      for (const c of cs) {
        // Restitution bias from the approach speed at contact time.
        const vn0 = (b.vx - a.vx) * c.nx + (b.vy - a.vy) * c.ny;
        c.bias = vn0 < -60 ? Math.max(a.restitution, b.restitution) * -vn0 : 0;
        contacts.push({ a, b, c });
      }
    }
  }
  for (let it = 0; it < WORLD.velocityIterations; it++) {
    for (const { a, b, c } of contacts) solveContact(a, b, c, dt);
  }
  for (let it = 0; it < WORLD.positionIterations; it++) {
    for (const { a, b, c } of contacts) positionalCorrection(a, b, c);
  }
  // Impact events (particles + sound) + sleep bookkeeping + cleanup.
  for (const { a, b, c } of contacts) {
    const rvX = b.vx - a.vx, rvY = b.vy - a.vy;
    const vn = Math.abs(rvX * c.nx + rvY * c.ny);
    if (vn > 170 && events) events.push({ type: 'impact', x: c.px, y: c.py, speed: vn, color: b.color });
  }
  for (const b of bodies) {
    if (b.isStatic || b.dead) continue;
    const speed = Math.hypot(b.vx, b.vy) + Math.abs(b.angVel) * 20;
    if (speed < WORLD.sleepSpeed) {
      b.sleepTimer += dt;
      if (b.sleepTimer > WORLD.sleepTime) {
        b.dozing = true;
        b.vx *= 0.9; b.vy *= 0.9; b.angVel *= 0.9;
      }
    } else {
      b.sleepTimer = 0;
      b.dozing = false;
    }
    if (b.y > world.height + 400 || b.x < -600 || b.x > world.width + 600) {
      b.dead = true;
      if (events) events.push({ type: 'fell', x: Math.max(0, Math.min(world.width, b.x)), y: world.height - 4 });
    }
  }
  world.bodies = bodies.filter((b) => !b.dead);
}
