// Runs the colony, moves the camera, and shows read-only cards. You can look, but you can't touch.
import * as S from './sim.js';
import { drawWorld, portrait, puff, BUILD_H } from './draw.js';

const KEY = 'managerofrobots.colony.v1';
const cv = document.getElementById('c'), ctx = cv.getContext('2d');
const $ = (id) => document.getElementById(id);

/* ---------- load, or start fresh ---------- */
let W;
try { const raw = localStorage.getItem(KEY); if (raw) W = JSON.parse(raw); } catch (e) {}
const fresh = !W;
if (!W) W = S.newWorld(Date.now());

// Peeking ahead runs a copy of the colony on a shifted clock; the real one is set aside untouched.
let offset = 0, real = null;
const clock = () => Date.now() + offset;

function save() { if (real) return; W.last = clock(); try { localStorage.setItem(KEY, S.serialize(W)); } catch (e) {} }

function catchUp(onLoad) {
  const now = clock(), gap = now - (W.last || now);
  if (gap < 8000) return;
  const res = S.fastForward(W, W.last, now);
  scatter();
  if (gap > 5 * 60e3) awaySummary(gap, res);
}
// everyone forgets what they were doing and starts over near home
function scatter() {
  for (const r of W.robots) {
    const h = W.buildings.find(b => b.id === r.home) || W.buildings[0];
    r.plan = null; r.x = h.x + h.w / 2 + (Math.random() - 0.5) * 30; r.chargeAt = null;
  }
}

/* ---------- view ---------- */
const V = { w: 0, h: 0, gy: 0, z: 2, cx: 0, base: 2 };
const cam = { cx: 0, z: 2, manualUntil: 0, tourAt: 0, tourX: null };
function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  V.w = innerWidth; V.h = innerHeight;
  cv.width = V.w * dpr; cv.height = V.h * dpr; cv.style.width = V.w + 'px'; cv.style.height = V.h + 'px';
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const tall = V.h > V.w * 1.15;
  V.gy = Math.round(V.h * (tall ? 0.68 : 0.76));
  V.base = tall ? Math.max(2, Math.min(3.2, V.w / 165)) : Math.max(1.6, Math.min(3.2, Math.min(V.w / 300, V.h / 200)));
  V.minZ = tall ? 0.8 : 0.55;
}
addEventListener('resize', resize); resize();
{ const [a, b] = S.span(W); cam.cx = V.cx = (a + b) / 2; cam.z = V.z = V.base; }

function autoCamera(now, dt) {
  const [a, b] = S.span(W);
  const lo = Math.min(a, ...W.robots.map(r => r.x)) - 50, hi = Math.max(b, ...W.robots.map(r => r.x)) + 50;
  const fit = V.w / (hi - lo);
  let z = Math.min(V.base, Math.max(V.base * V.minZ, fit));
  // tall things should fit under the top bar
  const tall = Math.max(60, ...W.buildings.map(o => BUILD_H(o.k)), ...W.projects.map(o => BUILD_H(o.k))) + 30;
  z = Math.min(z, (V.gy - 70) / tall);
  let x = (lo + hi) / 2;
  if (sel) { const r = W.robots.find(q => q.id === sel); if (r) x = r.x + (V.w > 760 ? V.w * 0.27 / z : 0); }
  else if (fit < z) {
    // too wide to see at once: drift between interesting spots
    if (now > cam.tourAt || cam.tourX === null) {
      const spots = [...W.projects.map(p => p.x + p.w / 2), ...W.robots.map(r => r.x)];
      cam.tourX = spots.length ? spots[Math.floor(Math.random() * spots.length)] : x;
      cam.tourAt = now + 35000;
    }
    x = Math.max(lo + V.w / 2 / z, Math.min(hi - V.w / 2 / z, cam.tourX));
  }
  const k = 1 - Math.exp(-dt * 0.6);
  cam.cx += (x - cam.cx) * k; cam.z += (z - cam.z) * k;
}

/* ---------- looking around (drag, scroll, pinch) and tapping ---------- */
const ptrs = new Map(); let drag = null, moved = 0, pinch0 = null;
cv.addEventListener('pointerdown', (e) => { cv.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, e); drag = { x: e.clientX, cx: cam.cx }; moved = 0; if (ptrs.size === 2) pinch0 = { d: pdist(), z: cam.z }; });
cv.addEventListener('pointermove', (e) => {
  if (!ptrs.has(e.pointerId)) return; ptrs.set(e.pointerId, e);
  if (ptrs.size === 2 && pinch0) { cam.z = clampZ(pinch0.z * pdist() / pinch0.d); cam.manualUntil = performance.now() + 25000; moved = 99; return; }
  if (!drag) return;
  const dx = e.clientX - drag.x; moved = Math.max(moved, Math.abs(dx));
  if (moved > 6) { cam.cx = drag.cx - dx / cam.z; cam.manualUntil = performance.now() + 25000; }
});
const up = (e) => { if (ptrs.size === 1 && moved <= 6 && drag) tap(e.clientX, e.clientY); ptrs.delete(e.pointerId); if (ptrs.size < 2) pinch0 = null; if (!ptrs.size) drag = null; };
cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', (e) => { ptrs.delete(e.pointerId); drag = null; });
cv.addEventListener('wheel', (e) => { e.preventDefault(); cam.z = clampZ(cam.z * Math.exp(-e.deltaY * 0.0015)); cam.cx += e.deltaX / cam.z; cam.manualUntil = performance.now() + 25000; }, { passive: false });
function pdist() { const [a, b] = [...ptrs.values()]; return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) || 1; }
const clampZ = (z) => Math.max(V.base * 0.35, Math.min(V.base * 1.8, z));

function toWorld(sx, sy) { return { x: V.cx + (sx - V.w / 2) / V.z, y: (sy - V.gy) / V.z }; }
function tap(sx, sy) {
  const p = toWorld(sx, sy);
  let best = null, bd = 1e9;
  for (const r of W.robots) { const d = Math.abs(r.x - p.x); if (d < 14 && p.y > -44 && p.y < 4 && d < bd) { bd = d; best = r; } }
  if (best) return showRobot(best);
  const hits = [...W.buildings, ...W.projects].filter(o => {
    const w = o.w || 16, x0 = o.w ? o.x : o.x - 10, h = BUILD_H(o.k);
    return p.x >= x0 - 4 && p.x <= x0 + w + 4 && p.y <= 4 && p.y >= -h - 6;
  }).sort((a, b) => (a.w || 16) - (b.w || 16));
  if (hits[0]) return showThing(hits[0]);
  closeCard();
}

/* ---------- cards (read only) ---------- */
let sel = null, cardTimer = null;
const ago = (t) => { const s = (clock() - t) / 1000; if (s < 90) return 'just now'; if (s < 5400) return Math.round(s / 60) + ' minutes ago'; if (s < 129600) return Math.round(s / 3600) + ' hours ago'; return Math.round(s / 86400) + ' days ago'; };
const list = (a) => a.length <= 1 ? (a[0] || 'someone') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function showRobot(r) {
  sel = r.id; cam.manualUntil = 0;
  const home = W.buildings.find(b => b.id === r.home);
  $('cardPic').hidden = false; portrait($('cardPic'), r, Date.now());
  $('cardTitle').textContent = r.name;
  const born = r.first ? `The first robot. Woke up in the escape pod ${ago(r.born)}.` : `Assembled ${ago(r.born)} by ${list(r.parents)}.`;
  const kids = W.robots.filter(q => q.parents && q.parents.includes(r.name)).map(q => q.name);
  const fill = () => {
    const rr = W.robots.find(q => q.id === r.id); if (!rr) return closeCard();
    $('cardBody').innerHTML = `<p>${esc(born)}</p>
      <p class="now">Right now: ${esc(rr.doing || 'thinking')}</p>
      <div class="bat"><span>battery</span><i><b style="width:${Math.round((rr.bat ?? 1) * 100)}%"></b></i></div>
      <p class="small">Helped build ${rr.built} thing${rr.built === 1 ? '' : 's'}.${kids.length ? ` Helped put together ${esc(list(kids.slice(0, 4)))}${kids.length > 4 ? ' and others' : ''}.` : ''} Sleeps in the ${esc(S.KIND[home ? home.k : 'pod'].name)}.</p>`;
  };
  fill(); openCard(); clearInterval(cardTimer); cardTimer = setInterval(fill, 1000);
}
function showThing(o) {
  sel = null; clearInterval(cardTimer);
  $('cardPic').hidden = true;
  const K = S.KIND[o.k], isP = W.projects.includes(o);
  $('cardTitle').textContent = o.k === 'robot' ? `${o.name}, almost` : K.name.replace(/^./, (c) => c.toUpperCase());
  let body;
  if (isP) {
    const pct = Math.round(100 * Math.min(o.done / o.work, 1)), parts = Math.floor(o.delivered);
    body = `<p>${o.k === 'robot' ? 'A new robot is being put together at the assembler.' : 'Under construction.'}</p>
      <div class="bat"><span>built</span><i><b style="width:${pct}%"></b></i></div>
      <p class="small">${parts} of ${o.cost} parts delivered.${o.by.length ? ' Working on it: ' + esc(list(o.by)) + '.' : ''}</p>`;
  } else if (o.k === 'pod') body = `<p>Where it all started. It fell out of the sky ${ago(W.started)} with one robot inside.</p>`;
  else if (o.k === 'heap') body = `<p>A pile of old parts. The robots pick through it for anything useful.</p>`;
  else {
    const extra = { assembler: 'New robots are put together here.', dock: `Home to ${list(W.robots.filter(r => r.home === o.id).map(r => r.name)) || 'nobody yet'}.`, solar: 'Robots plug in here when their batteries run low.', shed: 'Spare parts go here.', mine: 'Better parts, dug out of the hill.', workbench: 'The first thing the first robot built.', statue: `A statue of ${(W.robots.find(r => r.first) || {}).name || 'the first robot'}.`, tower: 'Nobody knows who they’re talking to.', windmill: 'Turns when the wind blows.' }[o.k] || '';
    body = `<p>${esc(extra)}</p><p class="small">Built ${ago(o.at)} by ${esc(list(o.by || []))}.</p>`;
  }
  $('cardBody').innerHTML = body; openCard();
}
function openCard() { $('card').hidden = false; requestAnimationFrame(() => $('card').classList.add('on')); }
function closeCard() { sel = null; clearInterval(cardTimer); $('card').classList.remove('on'); setTimeout(() => { if (!$('card').classList.contains('on')) $('card').hidden = true; }, 200); }
$('cardOk').onclick = closeCard;

// what's going on, in one pill and one card
/* ---------- peeking into the future ---------- */
$('skip').onclick = () => {
  sel = null; clearInterval(cardTimer);
  $('cardPic').hidden = true; $('cardTitle').textContent = 'Skip ahead';
  const ahead = Math.round(offset / 86400e3);
  $('cardBody').innerHTML = `<p>See what the robots will have built by then.${real ? '' : ' Your real colony keeps going at its own pace.'}</p>
    ${real ? `<p class="small">You're looking ${ahead} day${ahead === 1 ? '' : 's'} ahead.</p>` : ''}
    <div class="skipbtns"><button data-d="1">+1 day</button><button data-d="20">+20 days</button>${real ? '<button data-back="1" class="back">back to now</button>' : ''}</div>`;
  $('cardBody').querySelectorAll('button').forEach(b => b.onclick = () => b.dataset.back ? backToNow() : peek(+b.dataset.d));
  openCard();
};
$('peek').onclick = () => backToNow();

function peek(days) {
  closeCard();
  if (!real) { save(); real = W; W = JSON.parse(S.serialize(real)); }
  const from = clock(), before = { n: W.robots.length, b: W.buildings.length };
  offset += days * 86400e3;
  S.fastForward(W, from, clock());
  W.last = clock();
  scatter(); settle();
  const ahead = Math.round(offset / 86400e3);
  $('peekTxt').textContent = `${ahead} day${ahead === 1 ? '' : 's'} from now`;
  $('peek').hidden = false;
  const nr = W.robots.length - before.n, nb = W.buildings.length - before.b;
  toast(`${days === 1 ? 'One day' : days + ' days'} later: ${nr ? `${nr} new robot${nr > 1 ? 's' : ''}, ` : ''}${nb} new thing${nb === 1 ? '' : 's'} built.`, 6000, true);
}
function backToNow() {
  closeCard();
  if (!real) return;
  W = real; real = null; offset = 0;
  catchUp(false); settle();
  $('peek').hidden = true;
  toast('Back to now.', 3000, true);
}
function settle() {
  seenEvents = W.events.length; sel = null;
  const [a, b] = S.span(W); cam.cx = (a + b) / 2; cam.tourX = null; cam.manualUntil = 0;
}

$('plans').onclick = () => {
  sel = null; clearInterval(cardTimer);
  $('cardPic').hidden = true; $('cardTitle').textContent = 'What the robots are up to';
  const ps = W.projects.map(p => { const pct = Math.round(100 * Math.min(p.done / p.work, 1)); return `<div class="row"><span>${p.k === 'robot' ? 'a new robot (' + esc(p.name) + ')' : esc(S.KIND[p.k].name)}</span><i><b style="width:${pct}%"></b></i></div>`; }).join('') || '<p class="small">Nothing under construction. Probably gathering parts.</p>';
  const ev = W.events.slice(-8).reverse().map(e => `<li><span>${esc(ago(e.t))}</span>${esc(e.txt)}</li>`).join('');
  $('cardBody').innerHTML = `${ps}<h3>Lately</h3><ul class="ev">${ev}</ul>`;
  openCard();
};

/* ---------- little notes at the bottom ---------- */
let seenEvents = W.events.length, toastQ = [], toastOn = false;
let toastGen = 0;
function toast(txt, ms = 7000, now = false) {
  if (now) { toastQ.length = 0; toastGen++; toastOn = false; }
  toastQ.push([txt, ms]); if (!toastOn) nextToast();
}
function nextToast() {
  const n = toastQ.shift(); if (!n) { toastOn = false; return; }
  const gen = toastGen;
  toastOn = true; const el = $('toast'); el.textContent = n[0]; el.classList.add('on');
  setTimeout(() => { if (gen !== toastGen) return; el.classList.remove('on'); setTimeout(() => { if (gen === toastGen) nextToast(); }, 600); }, n[1]);
}
function awaySummary(gap, res) {
  const h = gap / 3600e3, when = h < 1.5 ? Math.round(gap / 60e3) + ' minutes' : h < 36 ? Math.round(h) + ' hours' : Math.round(h / 24) + ' days';
  const bits = [];
  if (res.robots > 0) bits.push(`${res.robots} new robot${res.robots > 1 ? 's' : ''}`);
  const things = res.buildings; if (things > 0) bits.push(`${things} new thing${things > 1 ? 's' : ''} built`);
  setTimeout(() => toast(bits.length ? `While you were away (${when}): ${bits.join(', ')}.` : `You were away ${when}. The robots kept busy.`, 9000), 800);
  seenEvents = W.events.length;
}
if (fresh) setTimeout(() => toast('Something fell out of the sky. Just watch.', 8000), 1200);

/* ---------- the loop ---------- */
let last = performance.now(), lastPlan = 0, lastSave = performance.now(), lastWall = Date.now();
function frame(nowP) {
  const dt = Math.min(0.1, (nowP - last) / 1000); last = nowP;
  const wall = Date.now();
  if (wall - lastWall > 8000) catchUp(false);   // the tab slept
  lastWall = wall;
  const now = clock();
  if (nowP - lastPlan > 2000) { S.plan(W, now); lastPlan = nowP; }
  for (const r of [...W.robots]) {
    const res = S.step(W, r, dt, now);
    if (res && res.robot) { puff(res.robot.x, -20, 'confetti', 40); }
    if (res && res.building) { const b = res.building; puff(b.x + b.w / 2, -10, 'dust', 14); }
  }
  W.last = now;
  while (seenEvents < W.events.length) toast(W.events[seenEvents++].txt);
  if (nowP > cam.manualUntil) autoCamera(nowP, dt);
  V.cx = cam.cx; V.z = cam.z;
  const t = nowP / 1000;
  drawWorld(ctx, V, W, now, t, dt, sel);
  hud(now);
  if (nowP - lastSave > 15000) { save(); lastSave = nowP; }
  requestAnimationFrame(frame);
}
let hudAt = 0;
function hud(now) {
  if (Date.now() - hudAt < 500) return; hudAt = Date.now();
  const days = Math.floor((now - W.started) / 86400e3) + 1;
  $('count').textContent = `${W.robots.length} robot${W.robots.length === 1 ? '' : 's'} · day ${days}`;
  const p = [...W.projects].sort((a, b) => b.done / b.work - a.done / a.work)[0];
  $('plans').textContent = p ? `building: ${p.k === 'robot' ? 'a new robot' : S.KIND[p.k].name} · ${Math.round(100 * Math.min(1, p.done / p.work))}%` : 'gathering parts';
}
document.addEventListener('visibilitychange', () => { if (document.hidden) save(); else catchUp(false); });
addEventListener('pagehide', save);
catchUp(true);
seenEvents = W.events.length;
save();
requestAnimationFrame(frame);
