// Tumbleworks rendering — canvas 2D, warm dusk palette, soft shadows.
import { PALETTE } from './config.js';
import { worldVerts } from './physics.js';

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  r = Math.max(0, Math.min(255, r + amt));
  g = Math.max(0, Math.min(255, g + amt));
  b = Math.max(0, Math.min(255, b + amt));
  return `rgb(${r},${g},${b})`;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function drawBackground(ctx, W, H, time) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, PALETTE.skyTop);
  g.addColorStop(0.55, PALETTE.skyMid);
  g.addColorStop(1, PALETTE.skyLow);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  // Sun glow.
  const sg = ctx.createRadialGradient(W * 0.82, H * 0.2, 8, W * 0.82, H * 0.2, 130);
  sg.addColorStop(0, 'rgba(255, 209, 102, 0.85)');
  sg.addColorStop(0.35, 'rgba(255, 209, 102, 0.22)');
  sg.addColorStop(1, 'rgba(255, 209, 102, 0)');
  ctx.fillStyle = sg;
  ctx.fillRect(W * 0.82 - 140, H * 0.2 - 140, 280, 280);
  ctx.fillStyle = '#ffe9a8';
  ctx.beginPath();
  ctx.arc(W * 0.82, H * 0.2, 26, 0, Math.PI * 2);
  ctx.fill();
  // Drifting clouds.
  ctx.fillStyle = 'rgba(255,255,255,0.10)';
  for (let i = 0; i < 4; i++) {
    const cx = ((i * 331 + time * 12) % (W + 260)) - 130;
    const cy = 46 + i * 34;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 74, 15, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 44, cy + 6, 52, 12, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Hills.
  ctx.fillStyle = PALETTE.hillFar;
  ctx.beginPath();
  ctx.moveTo(0, H);
  for (let x = 0; x <= W; x += 40) ctx.lineTo(x, H - 150 - Math.sin(x * 0.006 + 1.2) * 42);
  ctx.lineTo(W, H);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = PALETTE.hillNear;
  ctx.beginPath();
  ctx.moveTo(0, H);
  for (let x = 0; x <= W; x += 40) ctx.lineTo(x, H - 96 - Math.sin(x * 0.009 + 4.0) * 30);
  ctx.lineTo(W, H);
  ctx.closePath();
  ctx.fill();
  // Floor.
  ctx.fillStyle = PALETTE.floor;
  ctx.fillRect(0, H - 26, W, 26);
  ctx.fillStyle = PALETTE.floorEdge;
  ctx.fillRect(0, H - 28, W, 3);
  ctx.strokeStyle = PALETTE.grid;
  ctx.lineWidth = 1;
  for (let x = 40; x < W; x += 40) {
    ctx.beginPath();
    ctx.moveTo(x, H - 26);
    ctx.lineTo(x, H);
    ctx.stroke();
  }
}

function drawBody(ctx, b) {
  ctx.save();
  ctx.translate(b.x, b.y);
  ctx.rotate(b.angle);
  // Soft drop shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  if (b.shape === 'circle') {
    ctx.beginPath();
    ctx.ellipse(3, 4, b.r * 0.95, b.r * 0.9, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  if (b.shape === 'circle') {
    const g = ctx.createRadialGradient(-b.r * 0.35, -b.r * 0.4, b.r * 0.1, 0, 0, b.r);
    g.addColorStop(0, shade(b.color, 60));
    g.addColorStop(0.7, b.color);
    g.addColorStop(1, shade(b.color, -50));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, b.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 2;
    ctx.stroke();
    // Gloss highlight.
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath();
    ctx.ellipse(-b.r * 0.35, -b.r * 0.45, b.r * 0.32, b.r * 0.18, -0.6, 0, Math.PI * 2);
    ctx.fill();
    if (b.isBomb) {
      ctx.strokeStyle = '#ffb703';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, -b.r);
      ctx.quadraticCurveTo(6, -b.r - 10, 12, -b.r - 12);
      ctx.stroke();
      ctx.fillStyle = '#ffb703';
      ctx.beginPath();
      ctx.arc(12, -b.r - 12, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = `bold ${Math.round(b.r * 0.9)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('!', 0, 1);
    }
    if (b.isBalloon) {
      ctx.strokeStyle = 'rgba(255,255,255,0.6)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, b.r);
      ctx.quadraticCurveTo(4, b.r + 14, 0, b.r + 26);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.beginPath();
      ctx.moveTo(-5, b.r - 1);
      ctx.lineTo(5, b.r - 1);
      ctx.lineTo(0, b.r + 7);
      ctx.closePath();
      ctx.fill();
    }
    if (b.label === 'heavy') {
      ctx.strokeStyle = 'rgba(0,0,0,0.4)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, b.r * 0.55, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-b.r * 0.55, 0);
      ctx.lineTo(b.r * 0.55, 0);
      ctx.stroke();
    }
  } else {
    const verts = b.verts;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const v of verts) {
      minX = Math.min(minX, v.x); minY = Math.min(minY, v.y);
      maxX = Math.max(maxX, v.x); maxY = Math.max(maxY, v.y);
    }
    const w = maxX - minX, h = maxY - minY;
    const g = ctx.createLinearGradient(minX, minY, maxX, maxY);
    g.addColorStop(0, shade(b.color, 34));
    g.addColorStop(1, shade(b.color, -38));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(verts[0].x, verts[0].y);
    for (let i = 1; i < verts.length; i++) ctx.lineTo(verts[i].x, verts[i].y);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 2;
    ctx.stroke();
    if (b.label === 'crate') {
      ctx.strokeStyle = 'rgba(0,0,0,0.28)';
      ctx.lineWidth = 2;
      ctx.strokeRect(minX + 5, minY + 5, w - 10, h - 10);
      ctx.beginPath();
      ctx.moveTo(minX + 5, minY + 5);
      ctx.lineTo(maxX - 5, maxY - 5);
      ctx.moveTo(maxX - 5, minY + 5);
      ctx.lineTo(minX + 5, maxY - 5);
      ctx.stroke();
    }
    if (b.label === 'plank') {
      ctx.strokeStyle = 'rgba(0,0,0,0.25)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(minX + 8, 0);
      ctx.lineTo(maxX - 8, 0);
      ctx.stroke();
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.beginPath();
      ctx.arc(minX + 10, 0, 2.4, 0, Math.PI * 2);
      ctx.arc(maxX - 10, 0, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
    if (b.label === 'domino') {
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.beginPath();
      ctx.arc(0, -h * 0.22, 3.4, 0, Math.PI * 2);
      ctx.arc(0, h * 0.22, 3.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

export function drawWorld(ctx, world, view) {
  const W = world.width, H = world.height;
  ctx.save();
  if (world.shake > 0.3) {
    ctx.translate((Math.random() - 0.5) * world.shake, (Math.random() - 0.5) * world.shake);
  }
  drawBackground(ctx, W, H, world.time);
  // Pendulum chain.
  if (world.pendulum && !world.pendulum.body.dead) {
    const p = world.pendulum;
    ctx.strokeStyle = '#d8d3f0';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(p.px, p.py);
    ctx.lineTo(p.body.x, p.body.y);
    ctx.stroke();
    ctx.fillStyle = '#8d86b8';
    ctx.beginPath();
    ctx.arc(p.px, p.py, 7, 0, Math.PI * 2);
    ctx.fill();
  }
  // Bodies (the static bounds stay invisible — the floor is scenery).
  for (const b of world.bodies) {
    if (b.isStatic) {
      if (b.label === 'pillar') {
        ctx.save();
        ctx.translate(b.x, b.y);
        ctx.rotate(b.angle);
        const g = ctx.createLinearGradient(-b.w / 2, 0, b.w / 2, 0);
        g.addColorStop(0, shade(b.color, 30));
        g.addColorStop(1, shade(b.color, -30));
        ctx.fillStyle = g;
        roundRect(ctx, -b.w / 2, -b.h / 2, b.w, b.h, 6);
        ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.35)';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.14)';
        ctx.fillRect(-b.w / 2 + 5, -b.h / 2 + 5, 5, b.h - 10);
        ctx.restore();
      }
      continue;
    }
    drawBody(ctx, b);
  }
  // Drag line + ghost preview.
  if (view.drag) {
    const d = view.drag;
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(d.body.x, d.body.y);
    ctx.lineTo(d.x, d.y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = '#fff';
    ctx.beginPath();
    ctx.arc(d.x, d.y, 9, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (view.ghost) {
    const gh = view.ghost;
    ctx.save();
    ctx.globalAlpha = 0.45;
    ctx.fillStyle = gh.color;
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    if (gh.shape === 'circle') ctx.arc(gh.x, gh.y, gh.r, 0, Math.PI * 2);
    else ctx.rect(gh.x - gh.w / 2, gh.y - gh.h / 2, gh.w, gh.h);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
  // Particles.
  for (const p of world.particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.restore();
  // Vignette.
  const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.45, W / 2, H / 2, W * 0.72);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(10,6,24,0.35)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, W, H);
}
