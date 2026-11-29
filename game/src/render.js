// Tumbleworks renderer — Canvas 2D dusk scene: gradient sky, sun glow,
// drifting clouds, layered hills, floor, bodies, particles, drag line.
// Shot mode renders with time frozen at 0 so captures are deterministic.

import { WORLD_W, WORLD_H, FLOOR_TOP, FLOOR_H, COLORS } from './config.js';

// Cloud puffs, placed once per renderer (seeded by the world seed).
function makeClouds(seed) {
  let a = seed >>> 0;
  const next = () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const clouds = [];
  for (let i = 0; i < 7; i++) {
    clouds.push({
      x: next() * WORLD_W,
      y: 30 + next() * 110,
      s: 0.6 + next() * 1.1,
      drift: 3 + next() * 7,
    });
  }
  return clouds;
}

export class Renderer {
  constructor(canvas, seed = 1) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.clouds = makeClouds(seed * 2654435761 + 97);
    this.time = 0;
  }

  draw(world, view = {}) {
    const ctx = this.ctx;
    const t = world.frozen ? 0 : this.time;
    const W = WORLD_W;
    const H = WORLD_H;
    const shakeX = world.shakeMag ? (Math.random() - 0.5) * world.shakeMag : 0;
    const shakeY = world.shakeMag ? (Math.random() - 0.5) * world.shakeMag : 0;

    ctx.save();
    ctx.translate(shakeX, shakeY);

    // Sky.
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, COLORS.skyTop);
    sky.addColorStop(0.55, COLORS.skyMid);
    sky.addColorStop(1, COLORS.skyLow);
    ctx.fillStyle = sky;
    ctx.fillRect(-20, -20, W + 40, H + 40);

    // Sun glow, low on the right.
    const sunX = W * 0.78;
    const sunY = 150;
    const glow = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 150);
    glow.addColorStop(0, 'rgba(255, 217, 160, 0.95)');
    glow.addColorStop(0.35, 'rgba(255, 170, 110, 0.55)');
    glow.addColorStop(1, 'rgba(255, 170, 110, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(sunX - 160, sunY - 160, 320, 320);
    ctx.fillStyle = COLORS.sun;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 34, 0, Math.PI * 2);
    ctx.fill();

    // Clouds.
    ctx.fillStyle = 'rgba(255, 235, 220, 0.20)';
    for (const c of this.clouds) {
      const cx = ((c.x + t * c.drift) % (W + 220)) - 110;
      const cy = c.y;
      const s = c.s;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 52 * s, 15 * s, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + 34 * s, cy + 5 * s, 36 * s, 12 * s, 0, 0, Math.PI * 2);
      ctx.ellipse(cx - 36 * s, cy + 6 * s, 32 * s, 11 * s, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Hills — two smooth silhouettes.
    ctx.fillStyle = COLORS.hillFar;
    ctx.beginPath();
    ctx.moveTo(-20, FLOOR_TOP);
    for (let x = -20; x <= W + 20; x += 40) {
      ctx.lineTo(x, FLOOR_TOP - 46 - Math.sin(x * 0.006 + 1.2) * 26);
    }
    ctx.lineTo(W + 20, FLOOR_TOP);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = COLORS.hillNear;
    ctx.beginPath();
    ctx.moveTo(-20, FLOOR_TOP);
    for (let x = -20; x <= W + 20; x += 40) {
      ctx.lineTo(x, FLOOR_TOP - 18 - Math.sin(x * 0.009 + 4.0) * 14);
    }
    ctx.lineTo(W + 20, FLOOR_TOP);
    ctx.closePath();
    ctx.fill();

    // Floor.
    ctx.fillStyle = COLORS.floor;
    ctx.fillRect(-20, FLOOR_TOP, W + 40, FLOOR_H + 20);
    ctx.fillStyle = COLORS.floorTop;
    ctx.fillRect(-20, FLOOR_TOP, W + 40, 5);

    // Pendulum chains.
    for (const c of world.constraints) {
      if (!c.body || c.body.dead) continue;
      ctx.strokeStyle = 'rgba(220, 210, 235, 0.8)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(c.px, c.py);
      ctx.lineTo(c.body.x, c.body.y);
      ctx.stroke();
      ctx.fillStyle = '#d8cde8';
      ctx.beginPath();
      ctx.arc(c.px, c.py, 5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Bodies.
    for (const b of world.bodies) {
      if (b.dead || b.isStatic) continue;
      this.drawBody(ctx, b, t);
    }

    // Particles.
    for (const p of world.particles) {
      const a = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (0.5 + a * 0.5), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Drag line + ghost preview.
    if (view.dragBody && !view.dragBody.dead) {
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(view.dragBody.x, view.dragBody.y);
      ctx.lineTo(view.pointer.x, view.pointer.y);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    if (view.ghost && view.pointer.inside) {
      const g = view.ghost;
      ctx.globalAlpha = 0.4;
      ctx.fillStyle = COLORS.ghost;
      ctx.beginPath();
      if (g.shape === 'circle') ctx.arc(view.pointer.x, view.pointer.y, g.r, 0, Math.PI * 2);
      else ctx.rect(view.pointer.x - g.w / 2, view.pointer.y - g.h / 2, g.w, g.h);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    ctx.restore();
  }

  drawBody(ctx, b, t) {
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(b.angle);
    if (b.shape === 'circle') {
      if (b.isBalloon) {
        // Balloon: envelope + knot + string.
        ctx.fillStyle = b.color;
        ctx.beginPath();
        ctx.arc(0, 0, b.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.35)';
        ctx.beginPath();
        ctx.arc(-b.r * 0.35, -b.r * 0.4, b.r * 0.28, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(240,230,250,0.7)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(0, b.r);
        ctx.quadraticCurveTo(6, b.r + 22, -4, b.r + 44);
        ctx.stroke();
        ctx.fillStyle = '#3a2b4a';
        ctx.fillRect(-5, b.r + 42, 10, 8);
      } else if (b.isBomb) {
        // Bomb: dark sphere, fuse, sparking tip.
        ctx.fillStyle = b.color;
        ctx.beginPath();
        ctx.arc(0, 0, b.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.25)';
        ctx.beginPath();
        ctx.arc(-b.r * 0.3, -b.r * 0.35, b.r * 0.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#8a6a3a';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(0, -b.r);
        ctx.quadraticCurveTo(6, -b.r - 8, 2, -b.r - 12);
        ctx.stroke();
        const flick = 0.6 + 0.4 * Math.sin(t * 30 + b.id);
        ctx.fillStyle = `rgba(255, ${Math.floor(180 * flick)}, 60, 0.95)`;
        ctx.beginPath();
        ctx.arc(2, -b.r - 13, 3.5 + flick * 2, 0, Math.PI * 2);
        ctx.fill();
        // Fuse urgency ring.
        if (b.bombTimer > 0) {
          ctx.strokeStyle = 'rgba(255, 90, 60, 0.9)';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(0, 0, b.r + 4, -Math.PI / 2, -Math.PI / 2 + (b.bombTimer / 650) * Math.PI * 2);
          ctx.stroke();
        }
      } else {
        // Ball / superball / wrecker.
        ctx.fillStyle = b.color;
        ctx.beginPath();
        ctx.arc(0, 0, b.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.25)';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.35)';
        ctx.beginPath();
        ctx.arc(-b.r * 0.35, -b.r * 0.4, b.r * 0.3, 0, Math.PI * 2);
        ctx.fill();
        if (b.kind === 'wrecker') {
          ctx.strokeStyle = 'rgba(255,255,255,0.35)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(-b.r * 0.7, 0);
          ctx.lineTo(b.r * 0.7, 0);
          ctx.moveTo(0, -b.r * 0.7);
          ctx.lineTo(0, b.r * 0.7);
          ctx.stroke();
        }
        if (b.kind === 'superball') {
          ctx.strokeStyle = 'rgba(255,255,255,0.7)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(0, 0, b.r * 0.62, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
    } else if (b.shape === 'box') {
      const w = b.w;
      const h = b.h;
      ctx.fillStyle = b.color;
      ctx.fillRect(-w / 2, -h / 2, w, h);
      ctx.strokeStyle = 'rgba(0,0,0,0.3)';
      ctx.lineWidth = 2;
      ctx.strokeRect(-w / 2, -h / 2, w, h);
      if (b.kind === 'crate') {
        // Cross-brace + nails.
        ctx.strokeStyle = 'rgba(0,0,0,0.28)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-w / 2 + 3, -h / 2 + 3);
        ctx.lineTo(w / 2 - 3, h / 2 - 3);
        ctx.moveTo(w / 2 - 3, -h / 2 + 3);
        ctx.lineTo(-w / 2 + 3, h / 2 - 3);
        ctx.stroke();
      } else if (b.kind === 'plank') {
        ctx.strokeStyle = 'rgba(0,0,0,0.25)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(-w / 2 + 4, 0);
        ctx.lineTo(w / 2 - 4, 0);
        ctx.stroke();
        ctx.fillStyle = 'rgba(0,0,0,0.3)';
        ctx.beginPath();
        ctx.arc(-w / 2 + 8, 0, 2, 0, Math.PI * 2);
        ctx.arc(w / 2 - 8, 0, 2, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      // Triangle wedge.
      ctx.fillStyle = b.color;
      ctx.beginPath();
      ctx.moveTo(b.verts[0][0], b.verts[0][1]);
      for (let i = 1; i < b.verts.length; i++) ctx.lineTo(b.verts[i][0], b.verts[i][1]);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.3)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.3)';
      ctx.beginPath();
      ctx.moveTo(b.verts[0][0], b.verts[0][1]);
      ctx.lineTo((b.verts[0][0] + b.verts[1][0]) / 2, (b.verts[0][1] + b.verts[1][1]) / 2);
      ctx.lineTo((b.verts[0][0] + b.verts[2][0]) / 2, (b.verts[0][1] + b.verts[2][1]) / 2);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
}
