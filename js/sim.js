// The colony: what exists, what's being built, and how the robots decide what to do.
// Nothing here touches the page. main.js runs it; draw.js paints it.

export const SPEED = 15;        // world units per second, walking
export const DIG = 18;          // seconds to pull parts off a source
export const CARRY = 3;         // parts per haul
export const SWING = 12;        // seconds of hammering per build visit
export const CAP = 40;          // most robots the colony will make
export const MAX_AWAY = 30 * 86400e3; // catch up at most 30 days

export const KIND = {
  pod:       { name: 'escape pod',     w: 46, h: 34, store: true, charge: 1, home: 2 },
  heap:      { name: 'scrap heap',     w: 96, h: 30, source: 2 },
  workbench: { name: 'workbench',      w: 40, h: 30, cost: 6,  work: 90 },
  assembler: { name: 'assembler',      w: 72, h: 62, cost: 20, work: 300 },
  dock:      { name: 'sleeping dock',  w: 38, h: 36, cost: 12, work: 180, home: 2 },
  solar:     { name: 'charging pad',   w: 34, h: 32, cost: 10, work: 150, charge: 2 },
  shed:      { name: 'parts shed',     w: 50, h: 38, cost: 16, work: 220, store: true },
  mine:      { name: 'mine',           w: 66, h: 46, cost: 40, work: 600, source: 3, left: true },
  garden:    { name: 'flower garden',  w: 50, h: 14, cost: 5,  work: 120 },
  windmill:  { name: 'windmill',       w: 30, h: 110, cost: 30, work: 500 },
  tower:     { name: 'radio tower',    w: 26, h: 150, cost: 60, work: 900 },
  statue:    { name: 'statue',         w: 36, h: 74, cost: 80, work: 1200 },
  tree:      { name: 'tree',           w: 0, h: 0, cost: 1,  work: 30, decor: true },
  lamp:      { name: 'lamp post',      w: 0, h: 0, cost: 3,  work: 60, decor: true },
  robot:     { name: 'new robot' },
};

const NAMES = ('Bolt Pip Cog Nib Tink Rivet Widget Gizmo Ratchet Dot Ping Zip Volt Ohm Flux Byte Chip Spark Gear ' +
  'Bloop Tock Kettle Bobbin Nubs Fuse Plink Doodad Clank Buzz Sprocket Dynamo Pixel Wobble Ticker Socket Bleep ' +
  'Nugget Crank Dial Knob Lug Pebble Scoot Twig Mochi Biscuit Noodle Tofu Pickle Bean Bramble Moss Fern Clover ' +
  'Juniper Hazel Sorrel Wren Robin Finch Lark Puffin Otter Badger Pocket Thimble Button Marble Tuning Echo Hum ' +
  'Whirr Beep Tumble Bumble Jot Fizz Loop Ditto Quill Inky Smudge Orbit Comet Nova Rocket').split(' ');

export const COLORS = ['#F2A65A', '#E8604C', '#6BB8E8', '#F2C14E', '#9ACD7C', '#C59BE0', '#E58C9A', '#8FD3C8', '#D9D4CC', '#F08A5D'];

export const rand = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
export const pick = (a) => a[Math.floor(Math.random() * a.length)];
const center = (b) => b.x + b.w / 2;

export function isNight(t) { const h = new Date(t).getHours() + new Date(t).getMinutes() / 60; return h >= 22 || h < 6; }
export function wakeHour(r) { return 6 + (r.id * 37 % 60) / 60; } // robots wake one by one after 6am

/* ---------- making a world ---------- */
export function newWorld(now) {
  const W = { v: 1, started: now, last: now, nextId: 1, stock: 4, buildings: [], projects: [], robots: [], events: [], used: [] };
  addBuilding(W, 'pod', -23, now, []);
  addBuilding(W, 'heap', -170, now, []);
  const r = makeRobot(W, now, []);
  r.first = true; r.x = 30;
  r.home = W.buildings[0].id;
  event(W, now, `${r.name} climbed out of the escape pod and looked around.`);
  return W;
}

function addBuilding(W, k, x, at, by) {
  const K = KIND[k];
  const b = { id: W.nextId++, k, x, w: K.w, at, by };
  if (K.decor) b.w = 0;
  W.buildings.push(b);
  return b;
}

function newName(W) {
  const free = NAMES.filter(n => !W.used.includes(n));
  let n = free.length ? pick(free) : pick(NAMES) + ' ' + ['II', 'III', 'IV', 'V', 'VI'][Math.floor(rand(5))];
  while (W.used.includes(n)) n = pick(NAMES) + ' ' + Math.floor(rand(2, 99));
  W.used.push(n);
  return n;
}

export const newLook = () => ({ c: pick(COLORS), head: Math.floor(rand(3)), loco: Math.floor(rand(3)), ant: Math.floor(rand(4)), eyes: Math.floor(rand(3)) });

function makeRobot(W, now, parents, name, look) {
  const r = {
    id: W.nextId++, name: name || newName(W), born: now, parents,
    look: look || newLook(),
    x: 0, bat: 1, home: null, built: 0, gathered: 0,
  };
  W.robots.push(r);
  return r;
}

export function event(W, t, txt) { W.events.push({ t, txt }); if (W.events.length > 300) W.events.shift(); }

/* ---------- lookups ---------- */
export const done = (W, k) => W.buildings.filter(b => b.k === k);
const active = (W, k) => W.projects.some(p => p.k === k);
const sum = (W, prop) => W.buildings.reduce((s, b) => s + (KIND[b.k][prop] || 0), 0);
export const homes = (W) => sum(W, 'home');
export const chargers = (W) => W.buildings.filter(b => KIND[b.k].charge);
export const stores = (W) => W.buildings.filter(b => KIND[b.k].store);
export const sources = (W) => W.buildings.filter(b => KIND[b.k].source);
export function nearest(list, x) { let best = null, d = 1e9; for (const b of list) { const e = Math.abs(center(b) - x); if (e < d) { d = e; best = b; } } return best; }
export function span(W) {
  let a = 1e9, b = -1e9;
  for (const o of [...W.buildings, ...W.projects]) { if (KIND[o.k].decor) continue; a = Math.min(a, o.x); b = Math.max(b, o.x + o.w); }
  return [a, b];
}
export function robotCost(n) { return { cost: 20 + 6 * n, work: Math.round(600 * Math.pow(n, 1.3)) }; } // n = robots so far; at most 2 can work on one

/* ---------- planning: what to build next ---------- */
function siteFor(W, k) {
  const K = KIND[k];
  const solid = [...W.buildings, ...W.projects].filter(o => !KIND[o.k].decor && o.k !== 'robot');
  if (K.decor) {
    const [a, b] = span(W);
    for (let tries = 0; tries < 40; tries++) {
      const x = rand(a - 40, b + 30);
      const near = [...W.buildings, ...W.projects].some(o => o.k === k && Math.abs(o.x - x) < (k === 'lamp' ? 130 : 14));
      // lamps stand in the gaps between buildings, never in front of one
      const blocked = k === 'lamp' && solid.some(o => x > o.x - 8 && x < o.x + o.w + 4);
      if (!near && !blocked) return x;
    }
    return k === 'lamp' ? Math.max(...solid.map(o => o.x + o.w)) + 6 : rand(a, b);
  }
  if (K.left) return Math.min(...solid.map(o => o.x)) - 26 - rand(0, 12) - K.w;
  return Math.max(...solid.map(o => o.x + o.w)) + 14 + rand(0, 14);
}

function want(W) {
  const pop = W.robots.length, has = (k) => done(W, k).length > 0, n = (k) => done(W, k).length;
  const c = [];
  if (!has('workbench')) c.push('workbench');
  else if (!has('assembler')) c.push('assembler');
  else {
    if (pop < CAP && pop < homes(W)) c.push('robot');
    if (pop < CAP && homes(W) < pop + 2) c.push('dock');
    if (chargers(W).reduce((s, b) => s + KIND[b.k].charge, 0) * 3 < pop) c.push('solar');
    if (n('shed') < Math.floor(pop / 5)) c.push('shed');
    if (pop >= 5 && n('mine') < (pop >= 14 ? 2 : 1)) c.push('mine');
    const extras = [];
    if (pop >= 3 && n('tree') < pop * 1.5) extras.push('tree', 'tree');
    const [a, b] = span(W);
    if (pop >= 3 && n('lamp') < (b - a) / 170) extras.push('lamp');
    if (pop >= 4 && n('garden') < 1 + Math.floor(pop / 9)) extras.push('garden');
    if (pop >= 7 && n('windmill') < 1 + Math.floor(pop / 12)) extras.push('windmill');
    if (pop >= 10 && !has('tower')) extras.push('tower');
    if (pop >= 14 && !has('statue')) extras.push('statue');
    if (extras.length) c.push(pick(extras));
  }
  return c;
}

export function plan(W, now) {
  for (const p of [...W.projects]) if (ready(p)) finish(W, p, now);
  const pop = W.robots.length;
  const max = 1 + Math.floor(pop / 6);
  for (const k of want(W)) {
    if (W.projects.length >= max) return;
    if (active(W, k) && !KIND[k].decor) continue;
    startProject(W, k, now);
  }
}

function startProject(W, k, now) {
  let p;
  if (k === 'robot') {
    const a = done(W, 'assembler')[0];
    p = { id: W.nextId++, k, x: a.x, w: a.w, ...robotCost(W.robots.length), name: newName(W), look: newLook() };
  } else {
    const K = KIND[k];
    p = { id: W.nextId++, k, x: siteFor(W, k), w: K.decor ? 0 : K.w, cost: K.cost, work: K.work };
  }
  Object.assign(p, { delivered: 0, incoming: 0, done: 0, by: [], start: now });
  W.projects.push(p);
  return p;
}

export function workAllowed(p) { return p.done < p.work * (p.delivered / p.cost); }
export const ready = (p) => p.delivered >= p.cost - 1e-6 && p.done >= p.work - 0.05;

export function finish(W, p, now) {
  W.projects = W.projects.filter(q => q !== p);
  const crew = p.by.length ? p.by : [pick(W.robots).name];
  for (const name of crew) { const r = W.robots.find(x => x.name === name); if (r) r.built++; }
  const who = crew.length === 1 ? crew[0] : crew.slice(0, -1).join(', ') + ' and ' + crew[crew.length - 1];
  if (p.k === 'robot') {
    const r = makeRobot(W, now, crew.slice(), p.name, p.look);
    r.x = p.x + p.w / 2;
    const h = W.buildings.find(b => KIND[b.k].home && W.robots.filter(q => q.home === b.id).length < KIND[b.k].home);
    r.home = h ? h.id : W.buildings[0].id;
    event(W, now, `${r.name} was assembled by ${who}. There are ${W.robots.length} robots now.`);
    return { robot: r };
  }
  const b = addBuilding(W, p.k, p.x, now, crew.slice());
  if (KIND[p.k].home) rehome(W);
  const a = 'aeiou'.includes(KIND[p.k].name[0]) ? 'an' : 'a';
  if (!KIND[p.k].decor || Math.random() < 0.3) event(W, now, KIND[p.k].decor ? `${who} ${p.k === 'tree' ? 'planted a tree' : 'put up a lamp post'}.` : `${who} finished ${a} ${KIND[p.k].name}.`);
  return { building: b };
}

function rehome(W) {
  const cap = (b) => KIND[b.k].home || 0;
  const count = (id) => W.robots.filter(q => q.home === id).length;
  for (const r of W.robots) {
    const h = W.buildings.find(b => b.id === r.home);
    if (h && count(h.id) <= cap(h)) continue;
    const free = W.buildings.find(b => cap(b) && count(b.id) < cap(b));
    if (free) r.home = free.id;
  }
}

/* ---------- catching up while nobody was watching ---------- */
export function fastForward(W, from, to) {
  const before = { n: W.robots.length, b: W.buildings.length, ev: W.events.length };
  to = Math.min(to, from + MAX_AWAY);
  let t = from;
  while (t < to) { const dt = Math.min(30, (to - t) / 1000); macroStep(W, t, dt); t += dt * 1000; }
  W.last = to;
  return { robots: W.robots.length - before.n, buildings: W.buildings.length - before.b, events: W.events.slice(before.ev) };
}

function macroStep(W, t, dt) {
  plan(W, t);
  const pop = W.robots.length;
  let avail = W.robots.filter(r => !isNight(t) || r.id % 5 === 0).length * 0.85;
  const st = stores(W);
  let room = avail * 0.6;              // the rest keep gathering
  for (const p of W.projects) {
    const b = Math.min(room, p.k === 'robot' ? 2 : 3);
    room -= b; avail -= b; p._b = b;
  }
  // gathering
  let best = 0;
  for (const s of sources(W)) {
    const d = Math.abs(center(s) - center(nearest(st, center(s))));
    best = Math.max(best, KIND[s.k].source / (2 * d / SPEED + DIG + 3));
  }
  const got = Math.max(0, avail) * best * dt;
  W.stock += got;
  const per = pop ? got / pop : 0;
  for (const r of W.robots) r.gathered += per;
  // building
  for (const p of [...W.projects]) {
    if (!p._b) continue;
    const d = Math.abs(center(p) - center(nearest(st, center(p))));
    const haul = p._b * CARRY / (2 * d / SPEED + 4) * dt * 0.5;
    const take = Math.min(p.cost - p.delivered, W.stock, haul);
    p.delivered += take; W.stock -= take;
    p.done = Math.min(p.work * (p.delivered / p.cost), p.done + p._b * dt * 0.5);
    if (p.by.length < 3 && Math.random() < 0.02 * dt) { const n = pick(W.robots).name; if (!p.by.includes(n)) p.by.push(n); }
    if (ready(p)) finish(W, p, t);
  }
  for (const r of W.robots) r.bat = 1;
}

/* ---------- live robots: one small step at a time ---------- */
// Live-only fields (plan, anim...) are rebuilt on load, never saved.
export function step(W, r, dt, now) {
  if (!r.plan) Object.assign(r, { plan: [], anim: 'idle', face: 1, carry: 0, res: 0, doing: 'looking around', bubble: null, bt: 0 });
  if (r.bt > 0) r.bt -= dt;
  const s = r.plan[0];
  const resting = s && (s.t === 'charge' || s.t === 'sleep');
  if (!resting) r.bat = Math.max(0, r.bat - dt / 1000);
  if (!s) { think(W, r, now); return; }
  const P = s.p && W.projects.find(p => p.id === s.p);
  switch (s.t) {
    case 'go': {
      const d = s.x - r.x;
      if (Math.abs(d) < 1) { r.x = s.x; r.plan.shift(); r.anim = 'idle'; break; }
      r.face = Math.sign(d); r.anim = 'walk';
      r.x += Math.sign(d) * Math.min(Math.abs(d), SPEED * dt * (r.bat < 0.15 ? 0.6 : 1));
      break;
    }
    case 'dig': r.anim = 'dig'; s.left -= dt; if (s.left <= 0) { r.carry = s.n; r.plan.shift(); } break;
    case 'drop': W.stock += r.carry; r.gathered += r.carry; r.carry = 0; r.plan.shift(); break;
    case 'take': r.carry = r.res; r.plan.shift(); break;
    case 'give':
      if (P) { P.delivered += r.carry; P.incoming -= r.res; } else W.stock += r.carry;
      r.carry = 0; r.res = 0; r.plan.shift(); break;
    case 'build':
      if (!P) { r.plan.shift(); break; }
      if (ready(P)) { r.plan.shift(); return finish(W, P, now); }
      if (!workAllowed(P)) { r.anim = 'idle'; r.plan.shift(); break; }
      r.anim = 'hammer'; s.left -= dt;
      P.done += dt;
      if (!P.by.includes(r.name) && P.by.length < 6) P.by.push(r.name);
      if (ready(P)) { r.plan.shift(); return finish(W, P, now); }
      if (s.left <= 0) r.plan.shift();
      break;
    case 'charge': r.anim = 'charge'; r.bat = Math.min(1, r.bat + dt / 150); if (r.bat >= 1) { r.plan.shift(); r.chargeAt = null; } break;
    case 'sleep': r.anim = 'sleep'; r.bat = Math.min(1, r.bat + dt / 400);
      if (!isNight(now) && new Date(now).getHours() + new Date(now).getMinutes() / 60 >= wakeHour(r)) { r.plan.shift(); r.anim = 'idle'; } break;
    case 'wait': r.anim = s.a || 'idle'; s.left -= dt; if (s.left <= 0) r.plan.shift(); break;
  }
}

function say(r, icon, sec = 3) { r.bubble = icon; r.bt = sec; }

function think(W, r, now) {
  const home = W.buildings.find(b => b.id === r.home) || W.buildings[0];
  // bedtime (one in five robots is a night owl)
  if (isNight(now) && r.id % 5 !== 0) {
    r.doing = 'sleeping at the ' + KIND[home.k].name;
    r.plan = [{ t: 'go', x: center(home) + rand(-home.w / 4, home.w / 4) }, { t: 'sleep' }];
    say(r, 'zz', 4); return;
  }
  // low battery
  if (r.bat < 0.25) {
    const free = chargers(W).filter(c => W.robots.filter(q => q.chargeAt === c.id).length < KIND[c.k].charge);
    const c = nearest(free.length ? free : chargers(W), r.x);
    if (free.includes(c)) { r.chargeAt = c.id; r.doing = 'recharging at the ' + KIND[c.k].name; r.plan = [{ t: 'go', x: center(c) + rand(-4, 4) }, { t: 'charge' }]; say(r, 'bolt'); return; }
    r.doing = 'waiting for a free charger'; r.plan = [{ t: 'go', x: center(c) + rand(14, 30) }, { t: 'wait', left: 20 }]; return;
  }
  // a little downtime now and then
  if (Math.random() < (W.stock > 150 && !W.projects.some(p => p.delivered < p.cost) ? 0.3 : 0.05)) {
    const near = W.robots.find(q => q !== r && Math.abs(q.x - r.x) < 30 && q.plan && q.plan.length === 0);
    if (near) { r.doing = 'chatting with ' + near.name; r.face = Math.sign(near.x - r.x) || 1; r.plan = [{ t: 'wait', left: 5 }]; say(r, pick(['heart', 'note', 'gear', 'q']), 4); return; }
    r.doing = 'admiring the view'; r.plan = [{ t: 'wait', left: rand(4, 9), a: 'look' }]; say(r, pick(['sun', 'note']), 3); return;
  }
  const st = stores(W);
  // help a project: haul parts or hammer
  const ps = [...W.projects].sort((a, b) => a.start - b.start);
  for (const p of ps) {
    const haulers = W.robots.filter(q => q.plan && q.plan.some(s => s.t === 'give' && s.p === p.id)).length;
    const builders = W.robots.filter(q => q.plan && q.plan.some(s => s.t === 'build' && s.p === p.id)).length;
    const need = p.cost - p.delivered - p.incoming;
    if (need > 0 && W.stock >= 1 && haulers < 2) {
      const n = Math.min(CARRY, Math.floor(need + 0.999), Math.floor(W.stock));
      if (n >= 1) {
        W.stock -= n; p.incoming += n; r.res = n;
        const s = nearest(st, center(p));
        r.doing = `bringing parts for the ${p.k === 'robot' ? 'new robot' : KIND[p.k].name}`;
        r.plan = [{ t: 'go', x: center(s) + rand(-6, 6) }, { t: 'take' }, { t: 'go', x: center(p) + rand(-p.w / 3, p.w / 3) - 8 }, { t: 'give', p: p.id }];
        return;
      }
    }
    if (workAllowed(p) && builders < (p.k === 'robot' ? 2 : 3)) {
      r.doing = p.k === 'robot' ? `assembling a new robot` : `building ${'aeiou'.includes(KIND[p.k].name[0]) ? 'an' : 'a'} ${KIND[p.k].name}`;
      r.plan = [{ t: 'go', x: center(p) + rand(-p.w / 2.5, p.w / 2.5) }, { t: 'build', p: p.id, left: SWING + rand(0, 6) }];
      if (Math.random() < 0.3) say(r, 'gear');
      return;
    }
  }
  // otherwise, gather parts
  let best = null, score = 0;
  for (const s of sources(W)) {
    const d = Math.abs(center(s) - r.x) + Math.abs(center(s) - center(nearest(st, center(s))));
    const v = KIND[s.k].source / (d / SPEED + DIG);
    if (v > score) { score = v; best = s; }
  }
  const drop = nearest(st, center(best));
  r.doing = `collecting parts from the ${KIND[best.k].name}`;
  r.plan = [{ t: 'go', x: center(best) + rand(-best.w / 3, best.w / 3) }, { t: 'dig', left: DIG + rand(0, 6), n: KIND[best.k].source }, { t: 'go', x: center(drop) + rand(-8, 8) }, { t: 'drop' }];
}

/* ---------- saving ---------- */
export function serialize(W) {
  const copy = JSON.parse(JSON.stringify(W, (k, v) => (['plan', 'anim', 'face', 'carry', 'res', 'doing', 'bubble', 'bt', 'chargeAt', '_b'].includes(k) ? undefined : v)));
  // parts that were mid-haul go back on the pile
  copy.stock += W.robots.reduce((s, r) => s + (r.res || 0) + (r.carry && !r.res ? r.carry : 0), 0);
  for (const p of copy.projects) p.incoming = 0;
  return JSON.stringify(copy);
}
