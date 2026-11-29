// Tumbleworks physics — a small deterministic impulse engine written from scratch.
// Bodies: circle / box / triangle (convex polygon). Solver: sequential impulses
// with ACCUMULATED normal + friction impulses, restitution as a bias captured
// at contact time, and one positional-correction pass (slop 0.5, percent 0.6).
// The world steps it in 4 substeps of dt = 1/240 — that is what keeps tall
// stacks standing. No dependencies, no Math.random in here.

import { GRAVITY, RESTITUTION_MIN_SPEED } from './config.js';

let NEXT_ID = 1;

// ---------------------------------------------------------------------------
// Bodies
// ---------------------------------------------------------------------------

export class Body {
  constructor(shape, opts = {}) {
    this.id = NEXT_ID++;
    this.shape = shape; // 'circle' | 'box' | 'poly'
    this.kind = opts.kind || 'crate';
    this.x = opts.x || 0;
    this.y = opts.y || 0;
    this.angle = opts.angle || 0;
    this.vx = opts.vx || 0;
    this.vy = opts.vy || 0;
    this.angVel = opts.angVel || 0;
    this.restitution = opts.restitution ?? 0.2;
    this.friction = opts.friction ?? 0.5;
    this.density = opts.density ?? 1;
    this.color = opts.color || '#888888';
    this.isStatic = !!opts.isStatic;
    this.isBalloon = !!opts.isBalloon;
    this.isBomb = !!opts.isBomb;
    this.bombTimer = opts.isBomb ? 0 : -1; // ms since spawn, -1 = not a bomb
    this.exploded = false;
    this.idleTime = 0; // seconds spent nearly still (for the settled count)
    this.settled = false;
    this.dead = false;
    this.userData = opts.userData || null;

    if (shape === 'circle') {
      this.r = opts.r || 10;
      this.area = Math.PI * this.r * this.r;
    } else if (shape === 'box') {
      this.w = opts.w || 40;
      this.h = opts.h || 40;
      this.area = this.w * this.h;
      this.verts = boxVerts(this.w, this.h);
    } else {
      // poly: verts are [x, y] pairs in local space, wound CCW.
      this.verts = (opts.verts || [[0, -20], [20, 20], [-20, 20]]).map((v) => [v[0], v[1]]);
      this.area = Math.abs(polygonArea(this.verts));
    }

    if (this.isStatic) {
      this.mass = Infinity;
      this.invMass = 0;
      this.inertia = Infinity;
      this.invInertia = 0;
    } else {
      this.mass = Math.max(this.area * this.density * 0.001, 0.001);
      this.invMass = 1 / this.mass;
      this.inertia = polygonInertia(this) * this.mass;
      this.invInertia = this.inertia > 0 ? 1 / this.inertia : 0;
    }
  }

  // World-space vertices (poly/box only).
  worldVerts() {
    const c = Math.cos(this.angle);
    const s = Math.sin(this.angle);
    return this.verts.map(([lx, ly]) => [this.x + lx * c - ly * s, this.y + lx * s + ly * c]);
  }

  // World-space outward edge normals for SAT.
  axes() {
    const wv = this.worldVerts();
    const out = [];
    for (let i = 0; i < wv.length; i++) {
      const a = wv[i];
      const b = wv[(i + 1) % wv.length];
      const ex = b[0] - a[0];
      const ey = b[1] - a[1];
      const len = Math.hypot(ex, ey) || 1;
      out.push([-ey / len, ex / len]); // outward for CCW winding
    }
    return out;
  }

  speedSq() {
    return this.vx * this.vx + this.vy * this.vy;
  }
}

function boxVerts(w, h) {
  const hw = w / 2;
  const hh = h / 2;
  return [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]];
}

export function polygonArea(verts) {
  let a = 0;
  for (let i = 0; i < verts.length; i++) {
    const p = verts[i];
    const q = verts[(i + 1) % verts.length];
    a += p[0] * q[1] - q[0] * p[1];
  }
  return a / 2;
}

// Second moment of area about the centroid for a convex polygon, via the
// cross-product formula. Circles/boxes use their closed forms instead.
export function polygonInertia(body) {
  if (body.shape === 'circle') return 0.5 * body.r * body.r;
  if (body.shape === 'box') return (body.w * body.w + body.h * body.h) / 12;
  let num = 0;
  let den = 0;
  const v = body.verts;
  for (let i = 0; i < v.length; i++) {
    const p = v[i];
    const q = v[(i + 1) % v.length];
    const cross = Math.abs(p[0] * q[1] - q[0] * p[1]);
    num += cross * (p[0] * p[0] + p[0] * q[0] + q[0] * q[0] + p[1] * p[1] + p[1] * q[1] + q[1] * q[1]);
    den += cross;
  }
  return den > 0 ? num / (6 * den) : 1;
}

// ---------------------------------------------------------------------------
// Factories
// ---------------------------------------------------------------------------

export function makeCircle(x, y, r, opts = {}) {
  return new Body('circle', { ...opts, x, y, r });
}

export function makeBox(x, y, w, h, opts = {}) {
  return new Body('box', { ...opts, x, y, w, h });
}

export function makeTriangle(x, y, r, opts = {}) {
  // Wedge: apex up, base down.
  const verts = [[0, -r], [r * 0.95, r * 0.8], [-r * 0.95, r * 0.8]];
  return new Body('poly', { ...opts, x, y, verts });
}

export function makeStaticBox(x, y, w, h, opts = {}) {
  return new Body('box', { ...opts, x, y, w, h, isStatic: true });
}

// ---------------------------------------------------------------------------
// Contacts
// ---------------------------------------------------------------------------

function cross2(ax, ay, bx, by) {
  return ax * by - ay * bx;
}

// Is point p (world) inside convex polygon with world verts wv?
// Uses cross(edge, point - edgeStart) >= 0 for every CCW edge.
function pointInPoly(px, py, wv) {
  for (let i = 0; i < wv.length; i++) {
    const a = wv[i];
    const b = wv[(i + 1) % wv.length];
    if (cross2(b[0] - a[0], b[1] - a[1], px - a[0], py - a[1]) < 0) return false;
  }
  return true;
}

// Distance from a point to the nearest edge of a convex polygon (point inside).
function depthInsidePoly(px, py, wv) {
  let best = Infinity;
  for (let i = 0; i < wv.length; i++) {
    const a = wv[i];
    const b = wv[(i + 1) % wv.length];
    const ex = b[0] - a[0];
    const ey = b[1] - a[1];
    const len = Math.hypot(ex, ey) || 1;
    // Signed distance to the edge line (positive inside for CCW).
    const d = cross2(ex / len, ey / len, px - a[0], py - a[1]);
    if (d < best) best = d;
  }
  return best;
}

function closestOnSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy || 1;
  let t = ((px - ax) * dx + (py - ay) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  return [ax + dx * t, ay + dy * t];
}

function projectPoly(wv, ax, ay) {
  let lo = Infinity;
  let hi = -Infinity;
  for (const [x, y] of wv) {
    const d = x * ax + y * ay;
    if (d < lo) lo = d;
    if (d > hi) hi = d;
  }
  return [lo, hi];
}

// One contact point. Normal points from A toward B.
function contact(a, b, px, py, nx, ny, pen) {
  return {
    a, b, px, py, nx, ny, pen,
    accN: 0, accT: 0, bias: 0, kn: 0, kt: 0,
    rAx: 0, rAy: 0, rBx: 0, rBy: 0,
    friction: Math.min(a.friction, b.friction),
    restitution: Math.max(a.restitution, b.restitution),
  };
}

function collideCircleCircle(a, b, out) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  const sum = a.r + b.r;
  if (dist >= sum) return;
  const nx = dist > 0.001 ? dx / dist : 1;
  const ny = dist > 0.001 ? dy / dist : 0;
  const pen = sum - dist;
  const px = a.x + nx * (a.r - pen / 2);
  const py = a.y + ny * (a.r - pen / 2);
  out.push(contact(a, b, px, py, nx, ny, pen));
}

function collideCirclePoly(circle, poly, out, circleIsA) {
  const wv = poly.worldVerts();
  const axes = poly.axes();
  // SAT: poly face axes + axis from poly centre to circle centre.
  let minOverlap = Infinity;
  let minAxis = null;
  const allAxes = [...axes];
  const dxc = circle.x - poly.x;
  const dyc = circle.y - poly.y;
  const dc = Math.hypot(dxc, dyc) || 1;
  allAxes.push([dxc / dc, dyc / dc]);
  for (const [ax, ay] of allAxes) {
    const [lo, hi] = projectPoly(wv, ax, ay);
    const c = circle.x * ax + circle.y * ay;
    const overlap = Math.min(hi, c + circle.r) - Math.max(lo, c - circle.r);
    if (overlap <= 0) return;
    if (overlap < minOverlap) {
      minOverlap = overlap;
      minAxis = [ax, ay];
    }
  }
  // Contact point: closest point on the polygon to the circle centre.
  let bestPt = null;
  let bestDist = Infinity;
  if (pointInPoly(circle.x, circle.y, wv)) {
    // Centre inside: push out along the min axis from the nearest edge.
    let edgePt = null;
    let edgeBest = Infinity;
    for (let i = 0; i < wv.length; i++) {
      const p = closestOnSegment(circle.x, circle.y, wv[i][0], wv[i][1], wv[(i + 1) % wv.length][0], wv[(i + 1) % wv.length][1]);
      const d = Math.hypot(circle.x - p[0], circle.y - p[1]);
      if (d < edgeBest) {
        edgeBest = d;
        edgePt = p;
      }
    }
    bestPt = edgePt;
    bestDist = edgeBest;
  } else {
    for (let i = 0; i < wv.length; i++) {
      const p = closestOnSegment(circle.x, circle.y, wv[i][0], wv[i][1], wv[(i + 1) % wv.length][0], wv[(i + 1) % wv.length][1]);
      const d = Math.hypot(circle.x - p[0], circle.y - p[1]);
      if (d < bestDist) {
        bestDist = d;
        bestPt = p;
      }
    }
  }
  // Normal: from poly toward circle.
  let nx = circle.x - bestPt[0];
  let ny = circle.y - bestPt[1];
  const nl = Math.hypot(nx, ny);
  if (nl < 0.001) {
    nx = minAxis[0];
    ny = minAxis[1];
  } else {
    nx /= nl;
    ny /= nl;
  }
  const pen = circle.r - bestDist + (pointInPoly(circle.x, circle.y, wv) ? bestDist * 2 : 0);
  const c = circleIsA
    ? contact(circle, poly, bestPt[0], bestPt[1], -nx, -ny, Math.max(pen, 0.5))
    : contact(poly, circle, bestPt[0], bestPt[1], nx, ny, Math.max(pen, 0.5));
  out.push(c);
}

function collidePolyPoly(a, b, out) {
  const av = a.worldVerts();
  const bv = b.worldVerts();
  const axes = [...a.axes(), ...b.axes()];
  let minOverlap = Infinity;
  let minAxis = null;
  for (const [ax, ay] of axes) {
    const [alo, ahi] = projectPoly(av, ax, ay);
    const [blo, bhi] = projectPoly(bv, ax, ay);
    const overlap = Math.min(ahi, bhi) - Math.max(alo, blo);
    if (overlap <= 0) return;
    if (overlap < minOverlap) {
      minOverlap = overlap;
      minAxis = [ax, ay];
    }
  }
  // Normal must point from A toward B.
  const dcx = b.x - a.x;
  const dcy = b.y - a.y;
  if (dcx * minAxis[0] + dcy * minAxis[1] < 0) {
    minAxis = [-minAxis[0], -minAxis[1]];
  }
  // Contact points: vertices of one poly inside the other, deepest first.
  const candidates = [];
  for (const [x, y] of av) {
    if (pointInPoly(x, y, bv)) candidates.push({ x, y, depth: depthInsidePoly(x, y, bv) });
  }
  for (const [x, y] of bv) {
    if (pointInPoly(x, y, av)) candidates.push({ x, y, depth: depthInsidePoly(x, y, av) });
  }
  candidates.sort((p, q) => q.depth - p.depth);
  const chosen = candidates.slice(0, 2);
  if (chosen.length === 0) {
    // Edge-edge crossing fallback: deepest vertices along the min axis.
    let da = null;
    let db = null;
    let bestA = -Infinity;
    let bestB = Infinity;
    for (const [x, y] of av) {
      const d = x * minAxis[0] + y * minAxis[1];
      if (d > bestA) {
        bestA = d;
        da = [x, y];
      }
    }
    for (const [x, y] of bv) {
      const d = x * minAxis[0] + y * minAxis[1];
      if (d < bestB) {
        bestB = d;
        db = [x, y];
      }
    }
    const mx = (da[0] + db[0]) / 2;
    const my = (da[1] + db[1]) / 2;
    out.push(contact(a, b, mx, my, minAxis[0], minAxis[1], minOverlap));
    return;
  }
  for (const c of chosen) {
    out.push(contact(a, b, c.x, c.y, minAxis[0], minAxis[1], Math.max(c.depth, 0.5)));
  }
}

export function detectContacts(bodies) {
  const out = [];
  for (let i = 0; i < bodies.length; i++) {
    const a = bodies[i];
    if (a.dead) continue;
    for (let j = i + 1; j < bodies.length; j++) {
      const b = bodies[j];
      if (b.dead) continue;
      if (a.isStatic && b.isStatic) continue;
      // Cheap broadphase: bounding circles.
      const ra = a.shape === 'circle' ? a.r : Math.hypot(a.w || 0, a.h || 0) / 2 || 40;
      const rb = b.shape === 'circle' ? b.r : Math.hypot(b.w || 0, b.h || 0) / 2 || 40;
      const rr = a.shape === 'poly' ? 40 : ra;
      const rrb = b.shape === 'poly' ? 40 : rb;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      if (dx * dx + dy * dy > (rr + rrb) * (rr + rrb) + 400) continue;
      if (a.shape === 'circle' && b.shape === 'circle') collideCircleCircle(a, b, out);
      else if (a.shape === 'circle') collideCirclePoly(a, b, out, true);
      else if (b.shape === 'circle') collideCirclePoly(b, a, out, false);
      else collidePolyPoly(a, b, out);
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Solver
// ---------------------------------------------------------------------------

function applyImpulse(body, jx, jy, rx, ry) {
  if (body.isStatic) return;
  body.vx += jx * body.invMass;
  body.vy += jy * body.invMass;
  body.angVel += body.invInertia * (rx * jy - ry * jx);
}

function prepareContact(c) {
  const { a, b } = c;
  c.rAx = c.px - a.x;
  c.rAy = c.py - a.y;
  c.rBx = c.px - b.x;
  c.rBy = c.py - b.y;
  const rnA = c.rAx * c.ny - c.rAy * c.nx;
  const rnB = c.rBx * c.ny - c.rBy * c.nx;
  c.kn = a.invMass + b.invMass + a.invInertia * rnA * rnA + b.invInertia * rnB * rnB;
  const rtA = c.rAx * c.nx - c.rAy * -c.ny; // r x tangent, tangent = (-ny, nx)
  const tx = -c.ny;
  const ty = c.nx;
  const rtAv = c.rAx * ty - c.rAy * tx;
  const rtBv = c.rBx * ty - c.rBy * tx;
  c.kt = a.invMass + b.invMass + a.invInertia * rtAv * rtAv + b.invInertia * rtBv * rtBv;
  // Restitution bias, captured once at contact time: only when the bodies
  // approach faster than the threshold, so resting stacks never jitter.
  const rvx = b.vx + -b.angVel * c.rBy - (a.vx + -a.angVel * c.rAy);
  const rvy = b.vy + b.angVel * c.rBx - (a.vy + a.angVel * c.rAx);
  const vn = rvx * c.nx + rvy * c.ny;
  c.bias = vn < -RESTITUTION_MIN_SPEED ? -c.restitution * vn : 0;
}

function solveContactVelocity(c) {
  const { a, b } = c;
  const tx = -c.ny;
  const ty = c.nx;
  // Relative velocity at the contact point.
  const rvx = b.vx + -b.angVel * c.rBy - (a.vx + -a.angVel * c.rAy);
  const rvy = b.vy + b.angVel * c.rBx - (a.vy + a.angVel * c.rAx);
  // Normal impulse, accumulated and never negative.
  const vn = rvx * c.nx + rvy * c.ny;
  let dLambda = (c.bias - vn) / (c.kn || 1);
  const oldN = c.accN;
  c.accN = Math.max(0, oldN + dLambda);
  dLambda = c.accN - oldN;
  applyImpulse(a, -c.nx * dLambda, -c.ny * dLambda, c.rAx, c.rAy);
  applyImpulse(b, c.nx * dLambda, c.ny * dLambda, c.rBx, c.rBy);
  // Friction, accumulated and clamped by Coulomb against TOTAL normal impulse.
  const rvx2 = b.vx + -b.angVel * c.rBy - (a.vx + -a.angVel * c.rAy);
  const rvy2 = b.vy + b.angVel * c.rBx - (a.vy + a.angVel * c.rAx);
  const vt = rvx2 * tx + rvy2 * ty;
  let dLambdaT = -vt / (c.kt || 1);
  const maxF = c.friction * c.accN;
  const oldT = c.accT;
  c.accT = Math.max(-maxF, Math.min(maxF, oldT + dLambdaT));
  dLambdaT = c.accT - oldT;
  applyImpulse(a, -tx * dLambdaT, -ty * dLambdaT, c.rAx, c.rAy);
  applyImpulse(b, tx * dLambdaT, ty * dLambdaT, c.rBx, c.rBy);
}

function correctPositions(contacts) {
  // ONE iteration, slop 0.5, percent 0.6 — more over-corrects and feeds energy.
  for (const c of contacts) {
    const { a, b } = c;
    const totalInv = a.invMass + b.invMass;
    if (totalInv <= 0) continue;
    const corr = Math.max(c.pen - 0.5, 0) * 0.6 / totalInv;
    const cx = c.nx * corr;
    const cy = c.ny * corr;
    if (!a.isStatic) {
      a.x -= cx * a.invMass;
      a.y -= cy * a.invMass;
    }
    if (!b.isStatic) {
      b.x += cx * b.invMass;
      b.y += cy * b.invMass;
    }
  }
}

// One physics substep. Gravity is applied by the caller through `gravity`
// (signed px/s^2) so flips and sliders work; balloons add their own lift.
export function stepPhysics(bodies, dt, gravity) {
  // Integrate forces.
  for (const b of bodies) {
    if (b.dead || b.isStatic) continue;
    b.vy += gravity * dt;
    if (b.isBalloon) {
      b.vy -= 620 * dt;
      if (b.vy < -140) b.vy = -140;
    }
  }
  const contacts = detectContacts(bodies);
  for (const c of contacts) prepareContact(c);
  // Velocity iterations with accumulated impulses.
  for (let it = 0; it < 10; it++) {
    for (const c of contacts) solveContactVelocity(c);
  }
  // Integrate positions.
  for (const b of bodies) {
    if (b.dead || b.isStatic) continue;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.angle += b.angVel * dt;
    // Gentle angular damping keeps stacks from slowly toppling.
    b.angVel *= 0.999;
  }
  correctPositions(contacts);
  return contacts;
}

export { GRAVITY };
