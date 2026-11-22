// Everything you see. World units: x grows to the right, the ground is y = 0, up is negative.
import { KIND } from './sim.js';

export const INK = '#3a2a22';
const TAU = Math.PI * 2;
export const LIGHTS = [];   // glows collected while drawing, added after the night tint
export const FX = [];       // little particles: sparks, dust, puffs, confetti

/* ---------- helpers ---------- */
function seeded(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function mix(c1, c2, t) {
  const p = (c) => c[0] === '#' ? [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)) : c.match(/\d+/g).map(Number);
  const a = p(c1), b = p(c2);
  return `rgb(${a.map((v, i) => Math.round(lerp(v, b[i], t))).join(',')})`;
}
function box(c, x, y, w, h, r, fill, lw = 1.6) {
  c.beginPath(); c.roundRect(x, y, w, h, r); c.fillStyle = fill; c.fill(); c.lineWidth = lw; c.strokeStyle = INK; c.stroke();
}
function circ(c, x, y, r, fill, lw = 1.4) { c.beginPath(); c.arc(x, y, r, 0, TAU); if (fill) { c.fillStyle = fill; c.fill(); } if (lw) { c.lineWidth = lw; c.strokeStyle = INK; c.stroke(); } }
function line(c, pts, lw = 1.6, col = INK) { c.beginPath(); c.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]); c.lineWidth = lw; c.strokeStyle = col; c.lineCap = 'round'; c.lineJoin = 'round'; c.stroke(); }
function gear(c, x, y, r, rot, fill) {
  c.save(); c.translate(x, y); c.rotate(rot); c.beginPath();
  const n = 8;
  for (let i = 0; i < n * 2; i++) { const a = i / (n * 2) * TAU, rr = i % 2 ? r : r * 1.28; c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
  c.closePath(); c.fillStyle = fill; c.fill(); c.lineWidth = 1.2; c.strokeStyle = INK; c.stroke();
  circ(c, 0, 0, r * 0.38, '#fff8ea', 1.1); c.restore();
}

/* ---------- light and sky ---------- */
export function daylight(now) {
  const d = new Date(now), h = d.getHours() + d.getMinutes() / 60;
  if (h >= 7.5 && h <= 17.5) return 1;
  if (h < 5.5 || h > 20.5) return 0;
  return h < 12 ? (h - 5.5) / 2 : (20.5 - h) / 3;
}
function dusk(now) { const d = new Date(now), h = d.getHours() + d.getMinutes() / 60; return Math.max(0, 1 - Math.abs(h - 6.6) / 1.3, 1 - Math.abs(h - 18.8) / 1.6); }

export function drawSky(c, V, now, t) {
  const d = daylight(now), k = dusk(now);
  const top = mix(mix('#141b3d', '#6fcdf0', d), '#8a78c0', k * 0.5);
  const bot = mix(mix('#2d3a6e', '#d2f0fb', d), '#ffb27a', k * 0.85);
  const g = c.createLinearGradient(0, 0, 0, V.h); g.addColorStop(0, top); g.addColorStop(1, bot);
  c.fillStyle = g; c.fillRect(0, 0, V.w, V.h);
  // stars
  if (d < 0.6) {
    const r = seeded(7); c.fillStyle = '#fff';
    for (let i = 0; i < 140; i++) {
      const x = r() * V.w, y = r() * V.gy * 0.85, tw = 0.5 + 0.5 * Math.sin(t * (0.6 + r()) + i);
      c.globalAlpha = (1 - d / 0.6) * (0.35 + 0.6 * tw * r()); c.fillRect(x, y, 1.6, 1.6);
    }
    c.globalAlpha = 1;
  }
  // sun or moon on an arc across the day
  const dt = new Date(now), h = dt.getHours() + dt.getMinutes() / 60;
  const isDay = h >= 6 && h < 19.5;
  const f = isDay ? (h - 6) / 13.5 : ((h + 24 - 19.5) % 24) / 10.5;
  const sx = V.w * (0.1 + 0.8 * f), sy = V.gy - Math.sin(f * Math.PI) * V.gy * 0.75 + 20;
  if (isDay) {
    c.fillStyle = 'rgba(255,240,180,.35)'; c.beginPath(); c.arc(sx, sy, 34, 0, TAU); c.fill();
    c.fillStyle = '#ffe28a'; c.beginPath(); c.arc(sx, sy, 20, 0, TAU); c.fill();
  } else {
    c.fillStyle = '#f4eedc'; c.beginPath(); c.arc(sx, sy, 15, 0, TAU); c.fill();
    c.fillStyle = mix('#141b3d', '#2d3a6e', 0.3); c.beginPath(); c.arc(sx + 6, sy - 3, 13, 0, TAU); c.fill();
  }
}

export function drawBackdrop(c, V, now, t) {
  const d = daylight(now);
  // clouds
  const r = seeded(11);
  c.fillStyle = `rgba(255,255,255,${0.25 + 0.6 * d})`;
  for (let i = 0; i < 7; i++) {
    const span = V.w + 400, x = ((r() * span + t * (3 + r() * 4) - V.cx * V.z * 0.08) % span + span) % span - 200;
    const y = V.gy * (0.12 + r() * 0.35), s = 0.6 + r() * 0.9;
    c.beginPath();
    for (const [dx, dy, rr] of [[0, 0, 18], [20, -8, 22], [42, 0, 17], [22, 6, 16]]) c.moveTo(x + dx * s + rr * s, y + dy * s), c.arc(x + dx * s, y + dy * s, rr * s, 0, TAU);
    c.fill();
  }
  // hills, two layers with parallax
  const layers = [[0.18, mix('#5a6d8f', '#a9d7b0', d), 70, 0.004], [0.4, mix('#3f5a6b', '#86c38a', d), 40, 0.007]];
  for (const [par, col, amp, freq] of layers) {
    c.fillStyle = col; c.beginPath(); c.moveTo(0, V.h);
    for (let x = 0; x <= V.w + 10; x += 10) {
      const wx = (x - V.w / 2) / V.z / 1 + V.cx * par;
      const y = V.gy - amp * (0.55 + 0.25 * Math.sin(wx * freq) + 0.2 * Math.sin(wx * freq * 2.7 + 1.3));
      c.lineTo(x, y);
    }
    c.lineTo(V.w, V.h); c.closePath(); c.fill();
  }
}

export function drawGround(c, a, b, now) {
  const d = daylight(now);
  c.fillStyle = mix('#3d5a3a', '#8fcb6b', d); c.fillRect(a, 0, b - a, 7);
  c.fillStyle = mix('#4a3a30', '#c99a6b', d); c.fillRect(a, 7, b - a, 2000);
  c.strokeStyle = INK; c.lineWidth = 1.6; c.beginPath(); c.moveTo(a, 0); c.lineTo(b, 0); c.stroke();
  c.strokeStyle = mix('#2f472e', '#6bb25c', d); c.lineWidth = 1.2; c.beginPath();
  for (let x = Math.floor(a / 23) * 23; x < b; x += 23) { c.moveTo(x, 0); c.lineTo(x - 2, -5); c.moveTo(x + 3, 0); c.lineTo(x + 5, -4); }
  c.stroke();
  c.fillStyle = mix('#3c2f27', '#b5865b', d);
  for (let x = Math.floor(a / 37) * 37; x < b; x += 37) { const r = seeded(x * 13 + 5); c.beginPath(); c.ellipse(x + r() * 20, 18 + r() * 40, 3 + r() * 3, 2 + r() * 1.5, 0, 0, TAU); c.fill(); }
}

/* ---------- robots ---------- */
export function drawRobot(c, r, o) {
  const L = r.look, t = o.t + r.id * 1.7, s = o.scale || 1;
  const walk = o.anim === 'walk', sleep = o.anim === 'sleep';
  const bob = walk ? Math.abs(Math.sin(t * 9)) * 1.6 : sleep ? 0 : Math.sin(t * 2) * 0.3;
  const body = o.stone ? '#bdb6ab' : L.c;
  const shade = o.stone ? '#a39c92' : mix(L.c, '#3a2a22', 0.22);
  c.save(); c.translate(o.x, o.y || 0); c.scale((o.face || 1) * s, s);
  // locomotion
  if (L.loco === 0) {
    circ(c, 0, -4.5, 4.5, '#5b5550'); c.save(); c.translate(0, -4.5); c.rotate(o.x / 4.5);
    line(c, [-3, 0, 3, 0], 1.1, '#d8d0c4'); line(c, [0, -3, 0, 3], 1.1, '#d8d0c4'); c.restore();
  } else if (L.loco === 1) {
    box(c, -8, -6, 16, 6, 3, '#5b5550', 1.4);
    c.fillStyle = '#d8d0c4'; for (let i = 0; i < 3; i++) { c.beginPath(); c.arc(-5 + i * 5, -3, 1.2, 0, TAU); c.fill(); }
  } else {
    const k = walk ? Math.sin(t * 9) * 2.5 : 0;
    line(c, [-3, -7, -3 + k, 0], 2.6, '#5b5550'); line(c, [3, -7, 3 - k, 0], 2.6, '#5b5550');
    line(c, [-5 + k, 0, -1 + k, 0], 2.2, INK); line(c, [1 - k, 0, 5 - k, 0], 2.2, INK);
  }
  c.translate(0, -bob);
  // arms behind
  const swing = o.anim === 'hammer' ? Math.sin(t * 11) * 0.9 - 0.4 : o.anim === 'dig' ? Math.sin(t * 7) * 0.6 + 0.6 : o.carry ? -2.6 : 0.25;
  c.save(); c.translate(-6, -15); c.rotate(o.carry ? 2.6 : -0.25); line(c, [0, 0, 0, 8], 2.4, shade); c.restore();
  // body
  box(c, -8, -19, 16, 13, 3.5, body);
  box(c, -4.5, -16, 9, 6, 1.5, '#fff6e6', 1.1);
  c.fillStyle = r.bat < 0.25 ? '#e8604c' : '#7ccf8a'; c.fillRect(-3, -14, 6 * Math.max(0.15, r.bat ?? 1), 2);
  // head
  const hy = -19;
  if (L.head === 0) box(c, -7.5, hy - 12, 15, 12, 3.5, body);
  else if (L.head === 1) { c.beginPath(); c.ellipse(0, hy - 6.5, 8.5, 7, 0, 0, TAU); c.fillStyle = body; c.fill(); c.lineWidth = 1.6; c.strokeStyle = INK; c.stroke(); }
  else { c.beginPath(); c.moveTo(-8, hy); c.lineTo(-8, hy - 5); c.arc(0, hy - 5, 8, Math.PI, 0); c.lineTo(8, hy); c.closePath(); c.fillStyle = body; c.fill(); c.lineWidth = 1.6; c.strokeStyle = INK; c.stroke(); }
  // antenna
  const at = hy - (L.head === 2 ? 13 : 12);
  if (L.ant === 0) { line(c, [0, at, 0, at - 6], 1.4); circ(c, 0, at - 7.5, 2, o.stone ? '#bdb6ab' : '#e8604c', 1.2); if (o.night && !o.stone) LIGHTS.push({ x: o.x, y: (o.y || 0) + (at - 7.5 - bob) * s, r: 10, c: '255,120,90' }); }
  else if (L.ant === 1) { c.beginPath(); c.moveTo(0, at); for (let i = 1; i <= 6; i++) c.lineTo(i % 2 ? 2 : -2, at - i * 1.3); c.lineWidth = 1.2; c.strokeStyle = INK; c.stroke(); circ(c, 0, at - 9, 1.8, '#f2c14e', 1.1); }
  else if (L.ant === 2) { line(c, [0, at, 0, at - 4], 1.4); c.beginPath(); c.arc(0, at - 6, 4, Math.PI * 0.15, Math.PI * 0.85, true); c.fillStyle = '#e9e4da'; c.fill(); c.lineWidth = 1.2; c.strokeStyle = INK; c.stroke(); }
  else { line(c, [-4, at + 1, -6, at - 4], 1.3); line(c, [4, at + 1, 6, at - 4], 1.3); }
  // face (eyes look the way it's facing)
  const ey = hy - 6.5, blink = (Math.sin(t * 0.9) > 0.985) || sleep;
  const eyeCol = o.stone ? '#8a8378' : o.night ? '#ffe9a0' : '#1d1512';
  if (blink) { line(c, [-1, ey, 2, ey], 1.4); line(c, [4, ey, 7, ey], 1.4); }
  else if (L.eyes === 0) { circ(c, 0.5, ey, 1.8, eyeCol, 0); circ(c, 5.5, ey, 1.8, eyeCol, 0); }
  else if (L.eyes === 1) { c.fillStyle = '#2a2f3a'; c.beginPath(); c.roundRect(-3, ey - 2.5, 11, 5, 2.5); c.fill(); c.fillStyle = o.stone ? '#8a8378' : o.night ? '#ffe9a0' : '#7fe3ff'; c.fillRect(2 + Math.sin(t * 1.3) * 2, ey - 1, 3, 2); }
  else { circ(c, 3, ey, 2.6, '#fff', 1.1); circ(c, 3.8, ey, 1.2, eyeCol, 0); }
  if (o.night && !blink && !o.stone) LIGHTS.push({ x: o.x + 3 * (o.face || 1) * s, y: (o.y || 0) + (ey - bob) * s, r: 9, c: '255,230,150' });
  // front arm and tool
  c.save(); c.translate(6, -15); c.rotate(o.carry ? -2.6 : swing);
  line(c, [0, 0, 0, 8], 2.4, shade);
  if (o.anim === 'hammer') { line(c, [0, 8, 0, 13], 1.6, '#8a5a3a'); box(c, -3, 12, 6, 3.5, 1, '#9aa0a6', 1.1); }
  if (o.anim === 'dig') { line(c, [0, 8, 0, 14], 1.6, '#8a5a3a'); c.beginPath(); c.moveTo(-3, 14); c.lineTo(3, 14); c.lineTo(0, 18); c.closePath(); c.fillStyle = '#9aa0a6'; c.fill(); c.lineWidth = 1; c.stroke(); }
  c.restore();
  // carried parts
  if (o.carry) { const h = 6 + Math.min(3, o.carry) * 1.5; box(c, -6, hy - 15 - h, 12, h, 1.5, '#d9a46c', 1.3); line(c, [-6, hy - 15 - h / 2, 6, hy - 15 - h / 2], 0.9, '#8a5a3a'); }
  c.restore();
}

function bubble(c, x, y, kind, a) {
  c.save(); c.globalAlpha = a; c.translate(x, y);
  box(c, -9, -16, 18, 14, 6, '#fffaf0', 1.3);
  c.beginPath(); c.moveTo(-3, -2.6); c.lineTo(0, 2); c.lineTo(2, -2.6); c.fillStyle = '#fffaf0'; c.fill(); line(c, [-3, -2, 0, 2, 2, -2], 1.3);
  const cy = -9;
  if (kind === 'heart') { c.fillStyle = '#e8604c'; c.beginPath(); c.moveTo(0, cy + 4); c.bezierCurveTo(-7, cy - 1, -3, cy - 6, 0, cy - 2.5); c.bezierCurveTo(3, cy - 6, 7, cy - 1, 0, cy + 4); c.fill(); }
  else if (kind === 'note') { line(c, [1.5, cy + 3, 1.5, cy - 4, 4, cy - 3], 1.3); circ(c, 0, cy + 3, 1.8, INK, 0); }
  else if (kind === 'gear') gear(c, 0, cy, 3.2, 0, '#f2c14e');
  else if (kind === 'q') { c.fillStyle = INK; c.font = 'bold 10px sans-serif'; c.textAlign = 'center'; c.fillText('?', 0, cy + 4); }
  else if (kind === 'sun') { circ(c, 0, cy, 2.8, '#f2c14e', 1); }
  else if (kind === 'bolt') { c.fillStyle = '#f2c14e'; c.beginPath(); c.moveTo(1, cy - 5); c.lineTo(-3, cy + 1); c.lineTo(0, cy + 1); c.lineTo(-1, cy + 5); c.lineTo(3, cy - 1); c.lineTo(0, cy - 1); c.closePath(); c.fill(); c.lineWidth = 0.8; c.stroke(); }
  else if (kind === 'zz') { c.fillStyle = INK; c.font = 'bold 8px sans-serif'; c.textAlign = 'center'; c.fillText('zz', 0, cy + 3); }
  c.restore();
}

/* ---------- buildings ---------- */
const B = {
  pod(c, b, t, n) {
    c.save(); c.translate(23, -12); c.rotate(-0.12);
    box(c, -22, -16, 44, 28, 14, '#e9e4da');
    c.fillStyle = '#f2a65a'; c.fillRect(-21, 2, 42, 4); c.strokeStyle = INK; c.lineWidth = 1.2; c.strokeRect(-21, 2, 42, 4);
    circ(c, 8, -5, 6.5, n ? '#ffe9a0' : '#9fd8ef', 1.6); if (n) LIGHTS.push({ x: b.x + 31, y: -18, r: 26, c: '255,220,140' });
    box(c, -16, -10, 10, 14, 3, '#cfc8bb', 1.2);
    line(c, [-6, -16, -10, -26, -4, -29], 1.4); circ(c, -4, -29, 1.6, '#e8604c', 1);
    c.restore();
    c.fillStyle = 'rgba(60,40,30,.25)'; c.beginPath(); c.ellipse(23, 0, 26, 3, 0, 0, TAU); c.fill();
  },
  heap(c, b, t, n) {
    c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(10, -22, 30, -32, 50, -30); c.bezierCurveTo(72, -30, 88, -14, 96, 0); c.closePath();
    c.fillStyle = '#b7a58f'; c.fill(); c.lineWidth = 1.6; c.strokeStyle = INK; c.stroke();
    const r = seeded(b.id * 31);
    for (let i = 0; i < 14; i++) {
      const x = 12 + r() * 72, y = -4 - r() * (24 - Math.abs(x - 48) * 0.4), k = Math.floor(r() * 4);
      if (k === 0) gear(c, x, y, 3 + r() * 3, r() * 6, pick2(r));
      else if (k === 1) { c.save(); c.translate(x, y); c.rotate(r() * 3); box(c, -7, -2, 14, 4, 2, '#9aa0a6', 1.1); c.restore(); }
      else if (k === 2) circ(c, x, y, 3.5, '#5b5550', 1.2);
      else { c.save(); c.translate(x, y); c.rotate(r() - 0.5); box(c, -5, -4, 10, 7, 1, pick2(r), 1.1); c.restore(); }
    }
  },
  workbench(c, b, t, n) {
    box(c, 4, -36, 32, 16, 2, '#d8b48a', 1.3);
    c.fillStyle = INK; for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) c.fillRect(8 + i * 7, -32 + j * 7, 1.2, 1.2);
    line(c, [10, -33, 10, -24], 1.6, '#8a5a3a'); box(c, 7, -27, 6, 3, 1, '#9aa0a6', 1); gear(c, 25, -28, 3, t * 0.2, '#f2c14e');
    box(c, 0, -20, 40, 5, 1.5, '#c98b57');
    line(c, [4, -15, 4, 0], 2.4, '#8a5a3a'); line(c, [36, -15, 36, 0], 2.4, '#8a5a3a');
    box(c, 26, -25, 8, 5, 1, '#6b7a86', 1.2);
  },
  assembler(c, b, t, n, W) {
    box(c, 56, -66, 9, 22, 1.5, '#b5654a');
    box(c, 0, -50, 72, 50, 3, '#e7d9c3');
    c.beginPath(); c.moveTo(0, -50); for (let i = 0; i < 4; i++) { c.lineTo(i * 18 + 9, -60); c.lineTo(i * 18 + 18, -50); }
    c.fillStyle = '#9fb7c6'; c.fill(); c.lineWidth = 1.6; c.strokeStyle = INK; c.stroke();
    const busy = W && W.projects.some(p => p.k === 'robot');
    gear(c, 18, -32, 7, busy ? t * 0.8 : 0, '#f2a65a');
    c.beginPath(); c.moveTo(34, 0); c.lineTo(34, -20); c.arc(46, -20, 12, Math.PI, 0); c.lineTo(58, 0); c.fillStyle = n ? '#5a4a3a' : '#4b3f36'; c.fill(); c.lineWidth = 1.6; c.stroke();
    if (n || busy) LIGHTS.push({ x: b.x + 46, y: -14, r: 30, c: '255,200,120' });
    box(c, 4, -47, 26, 7, 1, '#fff6e6', 1.1); c.fillStyle = INK; c.font = '4.4px sans-serif'; c.textAlign = 'center'; c.fillText('ASSEMBLY', 17, -42); c.textAlign = 'left';
  },
  dock(c, b, t, n) {
    const col = ['#cfe7f2', '#f6d6c8', '#dff0d0', '#efe1f6', '#fbe9b8'][b.id % 5];
    c.beginPath(); c.roundRect(2, -34, 34, 34, [17, 17, 3, 3]); c.fillStyle = col; c.fill(); c.lineWidth = 1.6; c.strokeStyle = INK; c.stroke();
    c.beginPath(); c.moveTo(12, 0); c.lineTo(12, -12); c.arc(19, -12, 7, Math.PI, 0); c.lineTo(26, 0); c.fillStyle = '#8a6a52'; c.fill(); c.stroke();
    circ(c, 19, -25, 4, n ? '#ffe9a0' : '#9fd8ef', 1.3); if (n) LIGHTS.push({ x: b.x + 19, y: -25, r: 18, c: '255,220,140' });
    circ(c, 24, -6, 0.9, INK, 0);
  },
  solar(c, b, t, n) {
    line(c, [17, 0, 17, -18], 2.4, '#6b7a86');
    c.save(); c.translate(17, -22); c.rotate(-0.35);
    box(c, -16, -6, 32, 10, 1, '#3e6fa3', 1.5);
    c.strokeStyle = 'rgba(255,255,255,.5)'; c.lineWidth = 0.8; c.beginPath(); for (let i = 1; i < 4; i++) { c.moveTo(-16 + i * 8, -6); c.lineTo(-16 + i * 8, 4); } c.moveTo(-16, -1); c.lineTo(16, -1); c.stroke();
    c.restore();
    box(c, 22, -9, 10, 9, 1.5, '#e9e4da', 1.2); circ(c, 27, -5, 1.4, '#7ccf8a', 0);
    if (n) LIGHTS.push({ x: b.x + 27, y: -5, r: 7, c: '140,255,160' });
  },
  shed(c, b, t, n) {
    box(c, 2, -28, 44, 28, 1, '#d9a46c');
    c.strokeStyle = 'rgba(90,50,30,.35)'; c.lineWidth = 0.9; c.beginPath(); for (let x = 8; x < 46; x += 6) { c.moveTo(x, -28); c.lineTo(x, 0); } c.stroke();
    c.beginPath(); c.moveTo(-2, -26); c.lineTo(24, -40); c.lineTo(50, -26); c.closePath(); c.fillStyle = '#b5654a'; c.fill(); c.lineWidth = 1.6; c.strokeStyle = INK; c.stroke();
    box(c, 14, -20, 16, 20, 1, '#5a4636', 1.3); box(c, 16, -8, 8, 8, 1, '#d9a46c', 1); box(c, 20, -14, 8, 6, 1, '#c98b57', 1);
    box(c, 34, -8, 10, 8, 1, '#c98b57', 1.2);
  },
  mine(c, b, t, n) {
    c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(6, -30, 24, -48, 38, -46); c.bezierCurveTo(54, -44, 64, -22, 66, 0); c.closePath();
    c.fillStyle = '#9b9187'; c.fill(); c.lineWidth = 1.6; c.strokeStyle = INK; c.stroke();
    const r = seeded(b.id); c.fillStyle = '#857b72'; for (let i = 0; i < 8; i++) { c.beginPath(); c.ellipse(10 + r() * 46, -8 - r() * 26, 4, 3, 0, 0, TAU); c.fill(); }
    c.beginPath(); c.moveTo(24, 0); c.lineTo(24, -16); c.arc(34, -16, 10, Math.PI, 0); c.lineTo(44, 0); c.fillStyle = '#2a2220'; c.fill(); c.stroke();
    line(c, [22, 0, 22, -18, 46, -18, 46, 0], 2.6, '#8a5a3a');
    line(c, [8, -1, 60, -1], 1.2, '#6b6058');
    box(c, 48, -9, 12, 7, 1.5, '#6b7a86', 1.2); circ(c, 51, -2, 1.6, '#3a3430', 1); circ(c, 57, -2, 1.6, '#3a3430', 1);
    circ(c, 34, -30, 2.2, '#ffe28a', 1); if (n) LIGHTS.push({ x: b.x + 34, y: -30, r: 16, c: '255,220,140' });
  },
  garden(c, b, t, n) {
    box(c, 0, -6, 50, 6, 1, '#8a5a3a', 1.3);
    const r = seeded(b.id * 7), cols = ['#e8604c', '#f2c14e', '#e58c9a', '#c59be0', '#fff6e6'];
    for (let i = 0; i < 9; i++) {
      const x = 4 + i * 5.2 + r() * 2, h = 6 + r() * 6, sw = Math.sin(t * 1.2 + i) * 0.8;
      line(c, [x, -6, x + sw, -6 - h], 1.1, '#4f8a3f'); circ(c, x + sw, -6 - h, 2.2, cols[Math.floor(r() * 5)], 0.9);
    }
  },
  windmill(c, b, t, n) {
    c.beginPath(); c.moveTo(6, 0); c.lineTo(13, -96); c.lineTo(17, -96); c.lineTo(24, 0); c.closePath(); c.fillStyle = '#e9e4da'; c.fill(); c.lineWidth = 1.6; c.strokeStyle = INK; c.stroke();
    for (let y = -20; y > -90; y -= 18) line(c, [8 + (-y) * 0.06, y, 22 - (-y) * 0.06, y - 9], 0.9, '#9a9188');
    c.save(); c.translate(15, -98); c.rotate(t * (0.8 + 0.3 * Math.sin(t * 0.07)) + b.id);
    for (let i = 0; i < 3; i++) { c.rotate(TAU / 3); c.beginPath(); c.moveTo(0, -2); c.quadraticCurveTo(10, -6, 32, -3); c.lineTo(32, 2); c.quadraticCurveTo(10, 3, 0, 2); c.closePath(); c.fillStyle = '#fff6e6'; c.fill(); c.lineWidth = 1.3; c.stroke(); }
    c.restore(); circ(c, 15, -98, 3, '#f2a65a', 1.3);
  },
  tower(c, b, t, n) {
    line(c, [2, 0, 11, -140], 1.8); line(c, [24, 0, 15, -140], 1.8);
    for (let y = 0; y > -136; y -= 14) { const a = 2 + (-y) * 9 / 140, z = 24 - (-y) * 9 / 140, a2 = 2 + (-(y - 14)) * 9 / 140, z2 = 24 - (-(y - 14)) * 9 / 140; line(c, [a, y, z2, y - 14], 0.9, '#7a6e64'); line(c, [z, y, a2, y - 14], 0.9, '#7a6e64'); line(c, [a, y, z, y], 0.9, '#7a6e64'); }
    c.save(); c.translate(20, -110); c.rotate(-0.5); c.beginPath(); c.arc(0, 0, 8, -Math.PI / 2, Math.PI / 2); c.closePath(); c.fillStyle = '#e9e4da'; c.fill(); c.lineWidth = 1.3; c.strokeStyle = INK; c.stroke(); c.restore();
    const on = Math.sin(t * 2.4) > 0.2; circ(c, 13, -144, 3, on ? '#ff5a4a' : '#8a3a30', 1.2);
    if (on) LIGHTS.push({ x: b.x + 13, y: -144, r: n ? 26 : 10, c: '255,80,60' });
  },
  statue(c, b, t, n, W) {
    box(c, 2, -18, 32, 18, 1.5, '#cfc8bb'); box(c, 0, -22, 36, 5, 1.5, '#bdb6ab');
    box(c, 10, -12, 16, 7, 1, '#d9a46c', 1);
    const first = W && W.robots.find(r => r.first);
    if (first) drawRobot(c, first, { x: b.x + 18 - b.x, y: -22, t: 0, scale: 1.6, stone: true, face: 1 });
  },
  tree(c, b, t, n, W, now) {
    const age = (now - b.at) / 3600e3, s = clamp(0.35 + age / 48, 0.35, 1) * (0.8 + (b.id % 5) * 0.08);
    const r = seeded(b.id * 3), sway = Math.sin(t * 0.8 + b.id) * 1.2 * s;
    c.save(); c.scale(s, s);
    line(c, [0, 0, sway * 0.3, -26], 4, '#8a5a3a');
    const col = ['#7cbf5e', '#5fae58', '#8fcb6b', '#6aa84f'][b.id % 4], dark = n ? mix(col, '#1a2038', 0.4) : col;
    for (let i = 0; i < 5; i++) circ(c, sway + (r() - 0.5) * 18, -30 - r() * 16, 8 + r() * 4, dark, 1.4);
    c.restore();
  },
  lamp(c, b, t, n) {
    line(c, [0, 0, 0, -38, 6, -42], 2.2, '#4b4f55');
    box(c, 3, -42, 8, 5, 2, n ? '#ffe9a0' : '#e9e4da', 1.2);
    if (n) LIGHTS.push({ x: b.x + 7, y: -38, r: 36, c: '255,225,150' });
  },
};
function pick2(r) { return ['#f2a65a', '#6bb8e8', '#e8604c', '#9acd7c', '#d9d4cc', '#f2c14e'][Math.floor(r() * 6)]; }
export const BUILD_H = (k) => k === 'tree' ? 50 : k === 'lamp' ? 44 : KIND[k].h || 30;

export function drawBuilding(c, b, t, night, W, now) {
  c.save(); c.translate(b.x, 0); B[b.k](c, b, t, night, W, now); c.restore();
}

export function drawProject(c, p, t, night, W, now) {
  const K = KIND[p.k], f = Math.min(1, p.done / p.work), h = BUILD_H(p.k);
  c.save(); c.translate(p.x, 0);
  if (p.k === 'robot') {
    // a robot taking shape on a little platform by the assembler door
    const px = 46 + 30;
    box(c, px - 10, -4, 20, 4, 1, '#9aa0a6', 1.2);
    c.save(); c.beginPath(); c.rect(px - 20, -4 - 40 * f, 40, 40 * f); c.clip();
    drawRobot(c, { look: p.look, id: 0, bat: f }, { x: px, y: -4, t, face: -1, anim: 'sleep' });
    c.restore();
    c.setLineDash([2, 2]); c.strokeStyle = 'rgba(58,42,34,.5)'; c.lineWidth = 1; c.strokeRect(px - 9, -38, 18, 34); c.setLineDash([]);
    crates(c, px + 14, p);
  } else if (K.decor) {
    line(c, [0, 0, 0, -8], 1.4, '#8a5a3a'); box(c, -4, -12, 8, 5, 1, '#fff6e6', 1);
    if (p.done > 0) { c.save(); c.translate(0, 0); c.scale(f, f); B[p.k](c, { ...p, at: now }, t, night, W, now); c.restore(); }
    crates(c, 8, p);
  } else {
    // stakes, scaffolding, and the real thing rising from the ground
    c.save(); c.beginPath(); c.rect(-10, -h * f - 2, p.w + 20, h * f + 4); c.clip();
    c.globalAlpha = 0.95; B[p.k](c, { ...p, id: p.id }, t, false, W, now); c.restore();
    c.strokeStyle = '#8a5a3a'; c.lineWidth = 1.6; c.lineCap = 'round';
    c.beginPath();
    const top = -Math.max(18, Math.min(h, 70) * Math.max(f, 0.35) + 6);
    for (const x of [-3, p.w + 3]) { c.moveTo(x, 0); c.lineTo(x, top); }
    for (let y = -12; y > top; y -= 14) { c.moveTo(-5, y); c.lineTo(p.w + 5, y); }
    c.stroke();
    if (p.done < 1) { c.setLineDash([3, 3]); c.strokeStyle = 'rgba(58,42,34,.45)'; c.lineWidth = 1; c.strokeRect(0, -h, p.w, h); c.setLineDash([]); }
    crates(c, p.w + 10, p);
  }
  c.restore();
}
function crates(c, x, p) {
  const n = Math.min(6, Math.ceil(Math.max(0, p.cost - p.delivered) / Math.max(1, p.cost / 6)));
  // crates still owed shown faint; delivered ones solid
  const have = 6 - n;
  for (let i = 0; i < Math.min(6, have); i++) box(c, x + (i % 3) * 7, -6 - Math.floor(i / 3) * 6, 6, 6, 1, '#d9a46c', 1);
}

/* ---------- particles ---------- */
export function puff(x, y, k, n = 1) {
  for (let i = 0; i < n; i++) FX.push({ x, y, vx: (Math.random() - 0.5) * (k === 'spark' ? 50 : k === 'confetti' ? 70 : 8), vy: k === 'spark' ? -30 - Math.random() * 30 : k === 'confetti' ? -60 - Math.random() * 40 : -10 - Math.random() * 6, life: k === 'smoke' ? 3 : k === 'confetti' ? 2.2 : 0.6, max: k === 'smoke' ? 3 : k === 'confetti' ? 2.2 : 0.6, k, c: ['#e8604c', '#f2c14e', '#6bb8e8', '#9acd7c', '#c59be0'][Math.floor(Math.random() * 5)] });
  if (FX.length > 400) FX.splice(0, FX.length - 400);
}
export function drawFX(c, dt) {
  for (let i = FX.length - 1; i >= 0; i--) {
    const p = FX[i]; p.life -= dt; if (p.life <= 0) { FX.splice(i, 1); continue; }
    p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.k !== 'smoke') p.vy += (p.k === 'confetti' ? 80 : 140) * dt;
    const a = p.life / p.max;
    if (p.k === 'spark') { c.fillStyle = `rgba(255,${180 + 60 * a | 0},80,${a})`; c.fillRect(p.x, p.y, 1.6, 1.6); LIGHTS.push({ x: p.x, y: p.y, r: 4, c: '255,200,90' }); }
    else if (p.k === 'dust') { c.fillStyle = `rgba(160,130,100,${a * 0.7})`; c.beginPath(); c.arc(p.x, p.y, 2 + (1 - a) * 2, 0, TAU); c.fill(); }
    else if (p.k === 'smoke') { c.fillStyle = `rgba(235,230,225,${a * 0.6})`; c.beginPath(); c.arc(p.x, p.y, 3 + (1 - a) * 6, 0, TAU); c.fill(); }
    else { c.fillStyle = p.c; c.globalAlpha = Math.min(1, a * 2); c.fillRect(p.x, p.y, 2.4, 2.4); c.globalAlpha = 1; }
  }
}

/* ---------- a whole frame ---------- */
export function drawWorld(c, V, W, now, t, dt, sel) {
  const night = daylight(now) < 0.45;
  LIGHTS.length = 0;
  drawSky(c, V, now, t);
  drawBackdrop(c, V, now, t);
  c.save();
  c.translate(V.w / 2 - V.cx * V.z, V.gy); c.scale(V.z, V.z);
  const L = V.cx - V.w / 2 / V.z - 60, R = V.cx + V.w / 2 / V.z + 60;
  drawGround(c, L, R, now);
  const vis = (o) => o.x + (o.w || 0) > L - 160 && o.x < R + 40;
  c.lineJoin = 'round';
  for (const b of W.buildings) if (b.k === 'tree' && vis(b)) drawBuilding(c, b, t, night, W, now);
  for (const b of W.buildings) if (b.k !== 'tree' && b.k !== 'lamp' && vis(b)) drawBuilding(c, b, t, night, W, now);
  for (const p of W.projects) if (vis(p)) drawProject(c, p, t, night, W, now);
  for (const r of W.robots) {
    if (!vis(r)) continue;
    const age = (now - r.born) / 3600e3, s = Math.min(1, 0.8 + age / 10);
    drawRobot(c, r, { x: r.x, t, anim: r.anim, face: r.face, carry: r.carry, night, scale: s });
    if (r.anim === 'hammer' && Math.random() < dt * 6) puff(r.x + 11 * (r.face || 1), -6, 'spark', 2);
    if (r.anim === 'dig' && Math.random() < dt * 3) puff(r.x + 10 * (r.face || 1), -2, 'dust', 1);
  }
  for (const b of W.buildings) if (b.k === 'lamp' && vis(b)) drawBuilding(c, b, t, night, W, now);
  const asm = W.buildings.find(b => b.k === 'assembler');
  if (asm && W.projects.some(p => p.k === 'robot') && Math.random() < dt * 0.9) puff(asm.x + 60, -68, 'smoke');
  drawFX(c, dt);
  for (const r of W.robots) if (r.bt > 0 && r.bubble && vis(r)) bubble(c, r.x + 4 * (r.face || 1), -38, r.bubble, Math.min(1, r.bt * 2));
  if (sel) {
    const r = W.robots.find(q => q.id === sel);
    if (r) { const y = -48 + Math.sin(t * 4) * 2; c.fillStyle = '#fff6e6'; c.beginPath(); c.moveTo(r.x - 5, y - 7); c.lineTo(r.x + 5, y - 7); c.lineTo(r.x, y); c.closePath(); c.fill(); c.lineWidth = 1.4; c.strokeStyle = INK; c.stroke(); }
  }
  c.restore();
  // night tint, then lights on top
  const d = daylight(now);
  if (d < 1) { c.fillStyle = `rgba(16,20,58,${0.5 * Math.pow(1 - d, 1.4) * (1 - dusk(now) * 0.4)})`; c.fillRect(0, 0, V.w, V.h); }
  if (d < 0.7) {
    c.save(); c.globalCompositeOperation = 'lighter';
    const a = (0.7 - d) / 0.7;
    for (const l of LIGHTS) {
      const x = V.w / 2 + (l.x - V.cx) * V.z, y = V.gy + l.y * V.z, r = l.r * V.z;
      if (x < -r || x > V.w + r) continue;
      const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(${l.c},${0.45 * a})`); g.addColorStop(1, `rgba(${l.c},0)`);
      c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2);
    }
    c.restore();
  }
}

export function portrait(cv, r, now) {
  const c = cv.getContext('2d'), w = cv.width, h = cv.height;
  c.clearRect(0, 0, w, h);
  c.fillStyle = '#d2f0fb'; c.beginPath(); c.roundRect(0, 0, w, h, 14); c.fill();
  c.fillStyle = '#8fcb6b'; c.fillRect(0, h - 22, w, 22);
  c.save(); c.beginPath(); c.roundRect(0, 0, w, h, 14); c.clip();
  drawRobot(c, r, { x: w / 2, y: h - 22, t: now / 1000, scale: 2.6, face: 1, anim: 'idle' });
  c.restore();
}
