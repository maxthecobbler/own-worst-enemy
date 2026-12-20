// Rules and map. No graphics in here, so it can be tested on its own. Units are metres and seconds.
export const MAP = [
  "########################",
  "#......#........#......#",
  "#..o......oo.......oo..#",
  "#..o......oo...........#",
  "#......#........#..o...#",
  "##..#####..##..#####..##",
  "#......................#",
  "#....oo....##....oo....#",
  "#......................#",
  "###..####..##..####..###",
  "#......#........#......#",
  "#.oo......o..o.........#",
  "#.........o..o.....oo..#",
  "#......#........#......#",
  "########################"
];
export const COLS = 24, ROWS = 15, T = 2.5;
// Doors: column, row, and the direction of the wall they sit in. North is -z (row 0).
export const DOORS = [[3,1,0,-1],[11,1,0,-1],[20,1,0,-1],[3,13,0,1],[12,13,0,1],[20,13,0,1],[1,7,-1,0],[22,7,1,0]];
export const tile = (c, r) => (c < 0 || r < 0 || c >= COLS || r >= ROWS) ? "#" : MAP[r][c];
export const solid = (c, r) => tile(c, r) !== ".";
export const mid = n => n * T + T / 2;
export const DIRS = [[1,0],[-1,0],[0,1],[0,-1]];
export const DT = 1 / 60, PR = 0.34, WALK = 3.1, RUN = 5.2, HALF = 0.42, RANGE_LIT = 22, RANGE_DARK = 13, TOUCH = 0.95, HEAR = 10 * 0.3048 /* 10 feet */, LOOK = 2.5, MAXG = 8, GRACE = 2.5, GRAB = 1.5;
export const FEET = 3.28084;
export const pick = a => a[Math.floor(Math.random() * a.length)];

// Round obstacles such as pedestals and columns. They block walking but not light. world.js fills this in.
export const posts = [];

export function bfs(c, r) {
  const d = new Int16Array(COLS * ROWS).fill(-1), q = [[c, r]];
  d[r * COLS + c] = 0;
  for (let i = 0; i < q.length; i++) {
    const [x, y] = q[i];
    for (const [dx, dy] of DIRS) {
      const k = (y + dy) * COLS + x + dx;
      if (!solid(x + dx, y + dy) && d[k] < 0) { d[k] = d[y * COLS + x] + 1; q.push([x + dx, y + dy]); }
    }
  }
  return d;
}
export function walkPath(a, b) {
  const d = bfs(b[0], b[1]), out = [{ x: mid(a[0]), z: mid(a[1]) }];
  let [c, r] = a;
  while (d[r * COLS + c] > 0) {
    const s = DIRS.find(([dx, dy]) => !solid(c + dx, r + dy) && d[(r + dy) * COLS + c + dx] === d[r * COLS + c] - 1);
    c += s[0]; r += s[1];
    out.push({ x: mid(c), z: mid(r) });
  }
  return out;
}
// Distance from (x,z) to the first wall in a direction
export function castRay(x, z, dx, dz, max) {
  let c = Math.floor(x / T), r = Math.floor(z / T);
  const sc = dx > 0 ? 1 : -1, sr = dz > 0 ? 1 : -1;
  const tdx = dx ? Math.abs(T / dx) : Infinity, tdz = dz ? Math.abs(T / dz) : Infinity;
  let tx = dx ? ((dx > 0 ? (c + 1) * T : c * T) - x) / dx : Infinity;
  let tz = dz ? ((dz > 0 ? (r + 1) * T : r * T) - z) / dz : Infinity;
  for (;;) {
    let t;
    if (tx < tz) { t = tx; tx += tdx; c += sc; } else { t = tz; tz += tdz; r += sr; }
    if (t >= max) return max;
    if (solid(c, r)) return t;
  }
}
export function clear(ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, d = Math.hypot(dx, dz);
  return d < 0.01 || castRay(ax, az, dx / d, dz / d, d) >= d;
}

/* Turning the player's recorded steps into a route worth walking */
const LOCAL = 4; // Wandering that stays within this many metres of one spot is dropped
const away = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
function fits(a, b) { // Room for a body to walk straight from a to b
  const n = Math.ceil(away(a, b) / 0.15) || 1, m = 0.3;
  for (let i = 0; i <= n; i++) {
    const x = a.x + (b.x - a.x) * i / n, z = a.z + (b.z - a.z) * i / n;
    for (const [dx, dz] of [[-m, -m], [m, -m], [-m, m], [m, m]]) if (solid(Math.floor((x + dx) / T), Math.floor((z + dz) / T))) return false;
    for (const p of posts) if (Math.hypot(p.x - x, p.z - z) < p.r + m) return false;
  }
  return true;
}
function tidy(p) {
  // 1. Skip pacing, circling and fidgeting: far more steps than ground covered, all around one spot
  const kept = [p[0]];
  for (let i = 0; i < p.length - 1;) {
    let next = i + 1, walked = 0;
    for (let j = i + 1; j < p.length && away(p[i], p[j]) < LOCAL; j++) {
      walked += away(p[j - 1], p[j]);
      if (walked > 2 * away(p[i], p[j]) + 1 && fits(p[i], p[j])) next = j;
    }
    kept.push(p[next]); i = next;
  }
  // 2. Even spacing, then round off wobbles and sharp corners without brushing a wall
  const even = [kept[0]];
  for (let i = 1; i < kept.length; i++) {
    const a = kept[i - 1], b = kept[i], n = Math.max(1, Math.round(away(a, b) / 0.3));
    for (let k = 1; k <= n; k++) even.push({ x: a.x + (b.x - a.x) * k / n, z: a.z + (b.z - a.z) * k / n });
  }
  for (let pass = 0; pass < 24; pass++) for (let i = 1; i < even.length - 1; i++) {
    const a = even[i - 1], b = even[i + 1], q = { x: (a.x + b.x) / 4 + even[i].x / 2, z: (a.z + b.z) / 4 + even[i].z / 2 };
    if (fits(a, q) && fits(q, b)) even[i] = q;
  }
  return even.filter((q, i) => !i || away(q, even[i - 1]) > 0.02);
}
// The trip in and the trip out are tidied separately, so the guard still visits the treasure
export function cleanRoute(steps, grabbed) {
  return tidy(steps.slice(0, grabbed + 1)).concat(tidy(steps.slice(grabbed)).slice(1));
}

/* Guards */
export function makeGuard(route, night) {
  const cum = [0];
  for (let i = 1; i < route.length; i++) cum.push(cum[i - 1] + Math.hypot(route[i].x - route[i - 1].x, route[i].z - route[i - 1].z));
  const g = { route, cum, len: cum[cum.length - 1], night, s: 0, dir: 1, wait: 0, stun: 0, check: null, trail: [], ang: 0, x: 0, z: 0, moving: 0 };
  placeGuard(g, 0, 1);
  return g;
}
export function at(g, s) {
  s = Math.max(0, Math.min(g.len, s));
  let lo = 0, hi = g.cum.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (g.cum[m] <= s) lo = m; else hi = m; }
  const a = g.route[lo], b = g.route[hi], k = (s - g.cum[lo]) / ((g.cum[hi] - g.cum[lo]) || 1);
  return { x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k };
}
function aim(g) { // Near the end of a route nothing is ahead, so use the direction of the last stretch
  let s = g.s;
  if (g.dir > 0) s = Math.min(s, g.len - 1.4); else s = Math.max(s, 1.4);
  const a = at(g, s), b = at(g, s + 1.4 * g.dir);
  return Math.atan2(b.z - a.z, b.x - a.x);
}
export function placeGuard(g, s, dir) {
  Object.assign(g, { s, dir, wait: 0, stun: 0, check: null, trail: [], moving: 0 });
  g.ang = aim(g);
  Object.assign(g, at(g, s));
}
export const guardSpeed = night => Math.min(2.3, 1.5 + Math.max(0, night - MAXG - 1) * 0.08);
const turnLeft = (g, want) => { const d = want - g.ang; return Math.atan2(Math.sin(d), Math.cos(d)); };
// A noise at (x,z): leave the route and go and look. Returns true when the guard has only just noticed.
export function hear(g, x, z) {
  const c = g.check;
  if (c && c.stage === 'go' && Math.hypot(c.x - x, c.z - z) < 0.4) return false;
  g.trail.push({ x: g.x, z: g.z }); // Every stretch walked is remembered, so the way back never crosses a wall
  g.check = { stage: 'go', x, z, t: LOOK, base: 0 };
  return !c || c.stage !== 'go';
}
function investigate(g, speed) { // Go to the noise, look left and right, walk back. Returns the direction to face.
  const c = g.check;
  if (c.stage === 'look') {
    c.t -= DT;
    if (c.t <= 0) c.stage = 'back';
    return c.base + Math.sin((1 - c.t / LOOK) * Math.PI * 2) * 1.1;
  }
  const to = c.stage === 'go' ? c : g.trail[g.trail.length - 1], dx = to.x - g.x, dz = to.z - g.z, d = Math.hypot(dx, dz), move = speed * 1.2 * DT;
  if (d <= move) {
    g.x = to.x; g.z = to.z;
    if (c.stage === 'go') { c.stage = 'look'; c.base = g.ang; }
    else { g.trail.pop(); if (!g.trail.length) g.check = null; }
    return g.ang;
  }
  const want = Math.atan2(dz, dx);
  if (Math.abs(turnLeft(g, want)) < 0.7) { g.x += dx / d * move; g.z += dz / d * move; g.moving = speed * 1.2; }
  return want;
}
export function stepGuard(g, speed) {
  g.moving = 0;
  if (g.stun > 0) { g.stun -= DT; return; }
  let want;
  if (g.check) want = investigate(g, speed);
  else if (g.wait > 0) { g.wait -= DT; want = aim(g); }
  else {
    g.s += speed * DT * g.dir; g.moving = speed;
    if (g.s >= g.len || g.s <= 0) { g.s = Math.max(0, Math.min(g.len, g.s)); g.dir = -g.dir; g.wait = 1.1; }
    Object.assign(g, at(g, g.s));
    want = aim(g);
  }
  const d = turnLeft(g, want);
  const turn = 2.6 * DT;
  g.ang += Math.max(-turn, Math.min(turn, d));
}
export function sees(g, x, z, range) {
  const dx = x - g.x, dz = z - g.z, d = Math.hypot(dx, dz);
  if (g.stun > 0 || d > range) return false;
  if (d < 0.05) return true;
  if ((dx * Math.cos(g.ang) + dz * Math.sin(g.ang)) / d < Math.cos(HALF)) return false;
  return castRay(g.x, g.z, dx / d, dz / d, d) >= d;
}

/* Building a night */
const SLOT = Math.round(T / WALK * 60); // Simulation steps for the player to walk one tile
// Plays the guards forward and checks that a route exists that never enters a beam, even with the flashlight on.
export function beatable(ent, tre, exit, guards, night) {
  const sim = guards.map(g => ({ ...g })), speed = guardSpeed(night), n = COLS * ROWS, id = a => a[1] * COLS + a[0];
  let cur = [new Uint8Array(n), new Uint8Array(n)];
  cur[0][id(ent)] = 1;
  for (let slot = 1; slot < 240; slot++) {
    for (let i = 0; i < SLOT; i++) sim.forEach(g => stepGuard(g, speed));
    const next = [new Uint8Array(n), new Uint8Array(n)], safe = new Int8Array(n);
    const free = k => {
      if (!safe[k]) {
        const x = mid(k % COLS), z = mid(Math.floor(k / COLS));
        safe[k] = slot * SLOT * DT > GRACE && sim.some(g => Math.hypot(g.x - x, g.z - z) < 1.5 || sees(g, x, z, RANGE_LIT)) ? -1 : 1;
      }
      return safe[k] > 0;
    };
    let any = false;
    for (let f = 0; f < 2; f++) for (let k = 0; k < n; k++) if (cur[f][k]) {
      const c = k % COLS, r = (k - c) / COLS;
      for (const [dx, dy] of [[0, 0], ...DIRS]) {
        const to = (r + dy) * COLS + c + dx;
        if (solid(c + dx, r + dy) || !free(to)) continue;
        const has = f || to === id(tre) ? 1 : 0;
        if (has && to === id(exit)) return true;
        next[has][to] = 1; any = true;
      }
    }
    if (!any) return false;
    cur = next;
  }
  return false;
}
function openDistance(ent, guards, night) { // How close any guard gets to the door in the first 4 seconds
  const sim = guards.map(g => ({ ...g })), x = mid(ent[0]), z = mid(ent[1]);
  let best = Infinity;
  for (let i = 0; i < 240; i++) for (const g of sim) { stepGuard(g, guardSpeed(night)); best = Math.min(best, Math.hypot(g.x - x, g.z - z)); }
  return best;
}
export const SPOTS = [];
for (let r = 1; r < ROWS - 1; r++) for (let c = 1; c < COLS - 1; c++)
  if (!solid(c, r) && !DOORS.some(d => Math.abs(d[0] - c) + Math.abs(d[1] - r) < 3) && r !== 5 && r !== 9 && c !== 7 && c !== 16) SPOTS.push([c, r]);

export function buildNight(guards, night) {
  let fallback = null;
  for (let i = 0; i < 300; i++) {
    const ent = pick(DOORS), exit = pick(DOORS), tre = pick(SPOTS);
    const dt = bfs(tre[0], tre[1]), a = dt[ent[1] * COLS + ent[0]], b = dt[exit[1] * COLS + exit[0]];
    if (ent === exit || a < 7 || b < 7 || a + b > 32) continue;
    const tx = mid(tre[0]), tz = mid(tre[1]);
    if (i < 150 && guards.some(g => g.route.some(p => Math.hypot(p.x - tx, p.z - tz) < 0.8))) continue; // Keep the pedestal off guard routes
    if (i < 250 && posts.some(p => Math.hypot(p.x - tx, p.z - tz) < 1.3)) continue; // Leave room to walk round the treasure
    guards.forEach(g => placeGuard(g, Math.random() * g.len, Math.random() < 0.5 ? 1 : -1));
    const open = openDistance(ent, guards, night);
    if (open < 8) continue;
    const plan = { ent, exit, tre, open, at: guards.map(g => [g.s, g.dir]) };
    if (!beatable(ent, tre, exit, guards, night)) { if (!fallback || open > fallback.open) fallback = plan; continue; }
    plan.ok = true;
    return plan;
  }
  if (!fallback) { guards.shift(); return buildNight(guards, night); }
  fallback.at.forEach((s, i) => placeGuard(guards[i], s[0], s[1]));
  return fallback;
}

/* Player */
export function movePlayer(p, vx, vz, extra) {
  p.x += vx * DT; p.z += vz * DT;
  const push = (px, pz, rad) => { const dx = p.x - px, dz = p.z - pz, d = Math.hypot(dx, dz); if (d > 1e-5 && d < rad) { p.x += dx / d * (rad - d); p.z += dz / d * (rad - d); } };
  for (let pass = 0; pass < 2; pass++) {
    for (const q of posts) push(q.x, q.z, q.r + PR);
    if (extra) push(extra.x, extra.z, extra.r + PR);
    const c0 = Math.floor((p.x - PR) / T), c1 = Math.floor((p.x + PR) / T), r0 = Math.floor((p.z - PR) / T), r1 = Math.floor((p.z + PR) / T);
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++)
      if (solid(c, r)) push(Math.max(c * T, Math.min(p.x, (c + 1) * T)), Math.max(r * T, Math.min(p.z, (r + 1) * T)), PR);
  }
}
// Compass bearing in degrees, 0 = north (-z), 90 = east (+x)
export const bearing = (dx, dz) => (Math.atan2(dx, -dz) * 180 / Math.PI + 360) % 360;
export const compass = deg => ["N", "NE", "E", "SE", "S", "SW", "W", "NW"][Math.round(deg / 45) % 8];
