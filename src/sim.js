// Rules and maps. No graphics in here, so it can be tested on its own. Units are metres and seconds.
export const T = 2.5, H = 5.2 /* ceiling height */, P = 5.8 /* from one floor to the next */;
/* # wall, o low wall, . floor, + archway, = staircase. Floors are listed from the ground up and stack exactly.
   doors: [column, row, direction of the wall they sit in, floor]. North is -z (row 0).
   stairs: [lower floor, column and row of the first step, direction going up]. Each is 4 tiles long.
   cols: columns, by tile corner. sky: skylights. view: floor, row, and first and last column for the title screen. */
export const MAPS = [
  { name: 'The Grand Gallery', clocks: 2, props: 10, niches: 12, floors: [[
    '########################',
    '#.......#......#.......#',
    '#.......#......#.......#',
    '#..o....+......+....o..#',
    '#.......#..oo..#.......#',
    '#.......#......#.......#',
    '###+#####..oo..#####+###',
    '#......+........+......#',
    '#..oo..#........#..oo..#',
    '#......#........#......#',
    '###+########+#######+###',
    '#.........#.....+......#',
    '#...oo....+..o..#..o...#',
    '#.........#.....#......#',
    '########################']],
    doors: [[4,1,0,-1,0],[19,1,0,-1,0],[12,1,0,-1,0],[1,8,-1,0,0],[22,8,1,0,0],[5,13,0,1,0],[12,13,0,1,0],[20,13,0,1,0]],
    stairs: [], cols: [[[10,8],[14,8],[10,3],[14,3]]], sky: [[10,1],[13,1],[10,8],[13,8]], view: [0, 7, 8.5, 15.5] },
  { name: 'The Manor', clocks: 1, props: 6, niches: 8, floors: [[
    '####################',
    '#......#....#......#',
    '#......+....+......#',
    '#..oo..#....#..oo..#',
    '#......#....#......#',
    '#+######....######+#',
    '#.##====....====##.#',
    '#+######....######+#',
    '#......#....#......#',
    '#..oo..+....+..oo..#',
    '#......#....#......#',
    '#......#....#......#',
    '####################'], [
    '####################',
    '#...#..........#...#',
    '#...+..oo..oo..+...#',
    '#...#..........#...#',
    '#...#..........#...#',
    '#...#####++#####...#',
    '#...====#++#====...#',
    '#...#####++#####...#',
    '#...#..........#...#',
    '#...+..oo..oo..+...#',
    '#...#..........#...#',
    '#...#..........#...#',
    '####################']],
    doors: [[9,1,0,-1,0],[3,1,0,-1,0],[16,1,0,-1,0],[3,11,0,1,0],[10,11,0,1,0],[16,11,0,1,0],[1,9,-1,0,1],[18,3,1,0,1]],
    stairs: [[0,7,6,-1,0],[0,12,6,1,0]], cols: [[[9,3],[11,3],[9,10],[11,10]], []], sky: [[6,3],[13,3],[6,10],[13,10]], view: [1, 3, 5.5, 14.5] },
  { name: 'The Old Library', clocks: 1, props: 5, niches: 7, floors: [[
    '##################',
    '#..====##........#',
    '#..#####...oo....#',
    '#......+.........#',
    '#..oo..#...oo....#',
    '#......#.........#',
    '#+##########++####',
    '#......#.........#',
    '#..oo..+.........#',
    '#......#..#####..#',
    '#......#..#====..#',
    '##################'], [
    '##################',
    '###====...#====..#',
    '#######...#####..#',
    '#.....#...#......#',
    '#.....+...+..oo..#',
    '#.....#...#......#',
    '#..oo.#...#......#',
    '#.....+...+......#',
    '#.....#...#......#',
    '#..####...########',
    '#..====#...====###',
    '##################'], [
    '##################',
    '#..........====###',
    '#...oo.....#######',
    '#..........#.....#',
    '#..........+.....#',
    '##+#####+###..o..#',
    '#......#...+.....#',
    '#..oo..+...#.....#',
    '#......#...#.....#',
    '#######....+.....#',
    '###====....#.....#',
    '##################']],
    doors: [[1,4,-1,0,0],[16,4,1,0,0],[10,1,0,-1,0],[15,1,0,-1,0],[4,10,0,1,0],[8,10,0,1,0],[1,5,-1,0,1],[16,6,1,0,1],[1,3,-1,0,2],[16,5,1,0,2],[13,10,0,1,2]],
    stairs: [[0,3,1,1,0],[0,14,10,-1,0],[1,14,1,-1,0],[1,3,10,1,0]], cols: [[[10,8],[14,8]], [], [[3,4],[9,4]]], sky: [[3,3],[8,3],[14,4],[14,8]], view: [2, 4, 1.5, 10.5] },
  { name: 'The Clock Tower', clocks: 3, props: 4, niches: 5, floors: [[
    '###############',
    '#.====#.......#',
    '#.#####...o...#',
    '#.....+.......#',
    '#..o..#...o...#',
    '#.....####+####',
    '#..o..+.......#',
    '#.....#.......#',
    '#.....#.#####.#',
    '#.....#.#====.#',
    '###############'], [
    '###############',
    '##====..#====.#',
    '######..#####.#',
    '#....#..+.....#',
    '#....+..#..o..#',
    '#.o..#..#.....#',
    '#....#..+.....#',
    '#....+..#.....#',
    '#.#####..######',
    '#.====#..====##',
    '###############'], [
    '###############',
    '#.====#..====##',
    '#.#####..######',
    '#.......#.....#',
    '#..o.o..+..o..#',
    '#.......#.....#',
    '###+#######+###',
    '#.......+.....#',
    '######..#####.#',
    '##====..#====.#',
    '###############'], [
    '###############',
    '##====........#',
    '######........#',
    '#....+...oo...#',
    '#....#........#',
    '#.o..##+####+##',
    '#....#........#',
    '#....+..o..o..#',
    '#....#...######',
    '#....#...====##',
    '###############']],
    doors: [[1,4,-1,0,0],[8,1,0,-1,0],[12,1,0,-1,0],[13,3,1,0,0],[13,6,1,0,0],[3,9,0,1,0],[1,5,-1,0,1],[13,5,1,0,1],[1,4,-1,0,2],[13,4,1,0,2],[1,6,-1,0,3],[13,6,1,0,3],[10,1,0,-1,3]],
    stairs: [[0,2,1,1,0],[0,12,9,-1,0],[1,12,1,-1,0],[1,2,9,1,0],[2,2,1,1,0],[2,12,9,-1,0]], cols: [[], [], [], [[8,2],[12,2]]], sky: [[7,4],[12,4],[3,7],[9,6]], view: [3, 4, 6.5, 13.5] }
];
export const STEPS = 4; // Tiles in a staircase
export let MAP = null, MAPNO = -1, LEVELS = 0, COLS = 0, ROWS = 0, DOORS = [], STAIRS = [], SPOTS = [];
let stairGrid = [], near = [], lastFloor = -1;
export const DIRS = [[1,0],[-1,0],[0,1],[0,-1]];
export const tile = (l, c, r) => (c < 0 || r < 0 || c >= COLS || r >= ROWS || l < 0 || l >= LEVELS) ? "#" : MAP.floors[l][r][c];
export const solid = (l, c, r) => { const t = tile(l, c, r); return t === "#" || t === "o"; };
export const mid = n => n * T + T / 2;
export const DT = 1 / 60, PR = 0.34, WALK = 3.1, RUN = 5.2, HALF = 0.42, RANGE_LIT = 22, RANGE_DARK = 13, TOUCH = 0.95, HEAR = 10 * 0.3048 /* 10 feet */, LOOK = 2.5, MAXG = 8, GRACE = 2.5, GRAB = 1.5;
export const FIND_TIME = 120, EXIT_TIME = 60; // Seconds to reach the treasure, then to get out
export const FEET = 3.28084;
export const pick = a => a[Math.floor(Math.random() * a.length)];
// Straight-line distance, up and down included
export const dist = (a, b) => Math.hypot(a.x - b.x, (a.y || 0) - (b.y || 0), a.z - b.z);

// Round obstacles such as pedestals and columns. They block walking but not light. world.js fills this in.
export const posts = [];

/* Staircases belong to both floors they join. You change floor halfway up, where the two floors have the same walls. */
export const stairAt = (l, c, r) => (c < 0 || r < 0 || c >= COLS || r >= ROWS || !stairGrid[l]) ? undefined : stairGrid[l][r * COLS + c];
const onStairs = o => stairAt(o.l, Math.floor(o.x / T), Math.floor(o.z / T));
export const stairOf = o => onStairs(o)?.st;
export const climb = (st, x, z) => Math.max(0, Math.min(1, ((x - st.x) * st.dx + (z - st.z) * st.dz) / (STEPS * T)));
export function settle(o) { // Works out the floor and height of something that has just moved
  const s = onStairs(o);
  if (s) { const k = climb(s.st, o.x, o.z); o.l = s.st.l + (k > 0.5 ? 1 : 0); o.y = (s.st.l + k) * P; } else o.y = o.l * P;
  return o;
}
const canon = (l, c, r) => { const s = stairAt(l, c, r); return s ? s.st.l + (s.i >= STEPS / 2 ? 1 : 0) : l; };
export const node = (l, c, r) => (canon(l, c, r) * ROWS + r) * COLS + c;
export const nodeOf = o => node(o.l, Math.floor(o.x / T), Math.floor(o.z / T));
const cell = a => node(a[4] || 0, a[0], a[1]); // Doors and treasure spots are [column, row, _, _, floor]
export function spotOf(k) { const c = k % COLS, r = Math.floor(k / COLS) % ROWS; return settle({ x: mid(c), z: mid(r), l: Math.floor(k / COLS / ROWS) }); }

export function useMap(n) {
  MAPNO = n; MAP = MAPS[n]; LEVELS = MAP.floors.length; ROWS = MAP.floors[0].length; COLS = MAP.floors[0][0].length; DOORS = MAP.doors; posts.length = 0; lastFloor = -1;
  stairGrid = MAP.floors.map(() => []);
  STAIRS = MAP.stairs.map(([l, c, r, dx, dz]) => {
    const st = { l, c, r, dx, dz, x: mid(c) - dx * T / 2, z: mid(r) - dz * T / 2 };
    for (let i = 0; i < STEPS; i++) for (const f of [l, l + 1]) stairGrid[f][(r + dz * i) * COLS + c + dx * i] = { st, i };
    return st;
  });
  near = Array.from({ length: LEVELS * ROWS * COLS }, () => []);
  SPOTS = [];
  for (let l = 0; l < LEVELS; l++) for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    if (solid(l, c, r) || canon(l, c, r) !== l) continue;
    near[node(l, c, r)] = DIRS.filter(([dx, dz]) => !solid(l, c + dx, r + dz)).map(([dx, dz]) => node(l, c + dx, r + dz));
    if (tile(l, c, r) !== '.' || DOORS.some(d => d[4] === l && Math.abs(d[0] - c) + Math.abs(d[1] - r) < 3)) continue;
    let open = 0, busy = false;
    for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { if (!solid(l, c + a, r + b)) open++; if ((!a || !b) && '+='.includes(tile(l, c + a, r + b))) busy = true; }
    if (open >= 6 && !busy) SPOTS.push([c, r, 0, 0, l]);
  }
}

export function bfs(k) {
  const d = new Int16Array(near.length).fill(-1), q = [k];
  d[k] = 0;
  for (let i = 0; i < q.length; i++) for (const n of near[q[i]]) if (d[n] < 0) { d[n] = d[q[i]] + 1; q.push(n); }
  return d;
}
export function walkPath(a, b) {
  const d = bfs(cell(b)); let k = cell(a); const out = [spotOf(k)];
  while (d[k] > 0) { k = near[k].find(n => d[n] === d[k] - 1); out.push(spotOf(k)); }
  return out;
}
// The next staircase to take from p to reach a spot on another floor, as a point to head for
let way = null, wayKey = -1;
export function nextStairs(p, to) {
  const key = cell(to); if (wayKey !== key + MAPNO * 1e5) { way = bfs(key); wayKey = key + MAPNO * 1e5; }
  let k = nodeOf(p); const here = stairOf(p);
  while (way[k] > 0) {
    k = near[k].find(n => way[n] === way[k] - 1); const s = spotOf(k), st = stairOf(s);
    if (here ? st !== here : st) return s;
  }
  return null;
}
// Distance from (x,z) to the first wall in a direction. Follows staircases from floor to floor; rayFloor is where it ended up.
export let rayFloor = 0;
export function castRay(l, x, z, dx, dz, max) {
  let c = Math.floor(x / T), r = Math.floor(z / T); rayFloor = l;
  const sc = dx > 0 ? 1 : -1, sr = dz > 0 ? 1 : -1;
  const tdx = dx ? Math.abs(T / dx) : Infinity, tdz = dz ? Math.abs(T / dz) : Infinity;
  let tx = dx ? ((dx > 0 ? (c + 1) * T : c * T) - x) / dx : Infinity;
  let tz = dz ? ((dz > 0 ? (r + 1) * T : r * T) - z) / dz : Infinity;
  for (;;) {
    let t;
    if (tx < tz) { t = tx; tx += tdx; c += sc; } else { t = tz; tz += tdz; r += sr; }
    if (t >= max) return max;
    if (solid(rayFloor, c, r)) return t;
    rayFloor = canon(rayFloor, c, r);
  }
}
// Can a be seen from b? Both need a floor (l) and a height (y).
export function clear(a, b) {
  const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz), dy = b.y - a.y;
  if (d < 0.01) return Math.abs(dy) < 1;
  if (castRay(a.l, a.x, a.z, dx / d, dz / d, d) < d || rayFloor !== b.l) return false;
  if (Math.abs(dy) < 0.05 && a.l === b.l && !stairOf(a)) return true;
  // Up or down stairs: the line between their heads must clear the steps and the ceiling
  const n = Math.ceil(d / 0.4), q = { x: a.x, z: a.z, l: a.l };
  for (let i = 1; i < n; i++) {
    q.x = a.x + dx * i / n; q.z = a.z + dz * i / n; settle(q);
    const h = a.y + dy * i / n + 1.4;
    if (h < q.y + 0.05 || (!stairOf(q) && h > q.l * P + H)) return false;
  }
  return true;
}

/* Turning the player's recorded steps into a route worth walking */
const LOCAL = 4; // Wandering that stays within this many metres of one spot is dropped
const away = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
function fits(a, b) { // Room for a body to walk straight from a to b
  const n = Math.ceil(away(a, b) / 0.15) || 1, m = 0.3, q = { x: a.x, z: a.z, l: a.l };
  for (let i = 0; i <= n; i++) {
    const x = q.x = a.x + (b.x - a.x) * i / n, z = q.z = a.z + (b.z - a.z) * i / n; settle(q);
    for (const [dx, dz] of [[-m, -m], [m, -m], [-m, m], [m, m]]) if (solid(q.l, Math.floor((x + dx) / T), Math.floor((z + dz) / T))) return false;
    for (const p of posts) if (p.l === q.l && Math.hypot(p.x - x, p.z - z) < p.r + m) return false;
  }
  return q.l === b.l;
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
    for (let k = 1; k <= n; k++) even.push(settle({ x: a.x + (b.x - a.x) * k / n, z: a.z + (b.z - a.z) * k / n, l: a.l }));
  }
  for (let pass = 0; pass < 24; pass++) for (let i = 1; i < even.length - 1; i++) {
    const a = even[i - 1], b = even[i + 1], q = settle({ x: (a.x + b.x) / 4 + even[i].x / 2, z: (a.z + b.z) / 4 + even[i].z / 2, l: even[i].l });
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
  const g = { route, cum, len: cum[cum.length - 1], night, s: 0, dir: 1, wait: 0, stun: 0, check: null, trail: [], ang: 0, x: 0, y: 0, z: 0, l: 0, moving: 0 };
  placeGuard(g, 0, 1);
  return g;
}
export function at(g, s) {
  s = Math.max(0, Math.min(g.len, s));
  let lo = 0, hi = g.cum.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (g.cum[m] <= s) lo = m; else hi = m; }
  const a = g.route[lo], b = g.route[hi], k = (s - g.cum[lo]) / ((g.cum[hi] - g.cum[lo]) || 1);
  return settle({ x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k, l: a.l });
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
// A noise at p: leave the route and go and look. Returns true when the guard has only just noticed.
export function hear(g, p) {
  const c = g.check;
  if (c && c.stage === 'go' && dist(c, p) < 0.4) return false;
  g.trail.push({ x: g.x, y: g.y, z: g.z, l: g.l }); // Every stretch walked is remembered, so the way back never crosses a wall
  g.check = { stage: 'go', x: p.x, y: p.y, z: p.z, l: p.l, t: LOOK, base: 0, far: c && c.far };
  return !c || c.stage !== 'go';
}
// The tiles to walk through between two points, leaving out the ones they stand on
function between(a, b) {
  const to = nodeOf(b), d = bfs(to), out = []; let k = nodeOf(a);
  while (d[k] > 1) { k = near[k].find(n => d[n] === d[k] - 1); out.push(spotOf(k)); }
  return out;
}
// A camera has seen someone at p: walk there, however many corners it takes
export function alertTo(g, p) {
  if (!g.trail.length) g.trail.push({ x: g.x, y: g.y, z: g.z, l: g.l });
  g.check = { stage: 'go', x: p.x, y: p.y, z: p.z, l: p.l, t: LOOK, base: 0, far: true, path: between(g, p) };
}
// The hunter has let go of a guard somewhere off its route: walk back to the nearest point of it, then carry on
export function backToRoute(g) {
  let best = 0, bd = Infinity; for (let i = 0; i < g.route.length; i += 2) { const q = g.route[i], d = dist(q, g) + (q.l === g.l ? 0 : 20); if (d < bd) { bd = d; best = i; } }
  const home = g.route[best]; g.s = g.cum[best]; if (bd < .3) { Object.assign(g, at(g, g.s)); g.check = null; return; }
  g.trail = [{ ...home }, ...between(g, home).reverse()]; g.check = { stage: 'back', x: g.x, y: g.y, z: g.z, l: g.l, t: 0, base: 0 };
}
function investigate(g, speed) { // Go to the noise, look left and right, walk back. Returns the direction to face.
  const c = g.check;
  if (c.stage === 'look') {
    c.t -= DT;
    if (c.t <= 0) { c.stage = 'back'; if (c.far) { const home = g.trail[0]; g.trail = [home, ...between(g, home).reverse()]; } }
    return c.base + Math.sin((1 - c.t / LOOK) * Math.PI * 2) * 1.1;
  }
  const via = c.stage === 'go' && c.path && c.path.length, to = via ? c.path[0] : c.stage === 'go' ? c : g.trail[g.trail.length - 1], dx = to.x - g.x, dz = to.z - g.z, d = Math.hypot(dx, dz), move = speed * 1.2 * DT;
  if (d <= move) {
    g.x = to.x; g.z = to.z; g.l = to.l; settle(g);
    if (via) c.path.shift(); else if (c.stage === 'go') { c.stage = 'look'; c.base = g.ang; }
    else { g.trail.pop(); if (!g.trail.length) g.check = null; }
    return g.ang;
  }
  const want = Math.atan2(dz, dx);
  if (Math.abs(turnLeft(g, want)) < 0.7) { g.x += dx / d * move; g.z += dz / d * move; settle(g); g.moving = speed * 1.2; }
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
// How far a guard's light tips up or down. They follow the slope of a staircase.
export function tilt(g) { const st = stairOf(g); return st ? Math.atan(P / (STEPS * T) * (Math.cos(g.ang) * st.dx + Math.sin(g.ang) * st.dz)) : 0; }
export function sees(g, o, range) {
  const dx = o.x - g.x, dz = o.z - g.z, d = Math.hypot(dx, dz);
  if (g.stun > 0 || d > range || Math.abs(o.y - g.y) > P * 1.5) return false;
  if (d < 0.05) return Math.abs(o.y - g.y) < 1;
  if ((dx * Math.cos(g.ang) + dz * Math.sin(g.ang)) / d < Math.cos(HALF)) return false;
  if (Math.abs(Math.atan2(o.y - g.y, d) - tilt(g)) > HALF) return false;
  return clear(g, o);
}

/* Security cameras: a 45 degree view, turning 170 degrees side to side on a flat wall, 90 in a corner so it never
   points into the walls beside it, and 90 degrees up and down */
export const CAM_VIEW = Math.PI / 8 /* half of 45 degrees */, CAM_SIDE = 85 * Math.PI / 180, CAM_CORNER = Math.PI / 4, CAM_DOWN = Math.PI / 2, CAM_REACH = 12, CAM_Y = 3.3;
export function camSpots() { // Two on each floor: a corner first, then a flat wall well away from it. The ones that look over the most space
  const out = [], off = T / 2 - 0.32;
  for (let l = 0; l < LEVELS; l++) {
    const corners = [], walls = [];
    const add = (list, x, z, face, turn) => { let area = 0; for (let i = -8; i <= 8; i++) { const a = face + i / 8 * turn; area += castRay(l, x, z, Math.cos(a), Math.sin(a), CAM_REACH); } list.push({ x, z, l, y: l * P + CAM_Y, face, turn, area }); };
    for (let r = 1; r < ROWS - 1; r++) for (let c = 1; c < COLS - 1; c++) {
      if (tile(l, c, r) !== '.') continue;
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) if (tile(l, c + sx, r) === '#' && tile(l, c, r + sz) === '#') add(corners, mid(c) + sx * off, mid(r) + sz * off, Math.atan2(-sz, -sx), CAM_CORNER);
      // Flat walls: where two tiles meet, which is always clear of windows, paintings and doors
      for (const s of [-1, 1]) {
        if (tile(l, c + 1, r) === '.' && tile(l, c, r + s) === '#' && tile(l, c + 1, r + s) === '#') add(walls, (c + 1) * T, mid(r) + s * off, Math.atan2(-s, 0), CAM_SIDE);
        if (tile(l, c, r + 1) === '.' && tile(l, c + s, r) === '#' && tile(l, c + s, r + 1) === '#') add(walls, mid(c) + s * off, (r + 1) * T, Math.atan2(0, -s), CAM_SIDE);
      }
    }
    for (const a of [corners, walls]) a.sort((p, q) => q.area - p.area);
    const first = corners[0] || walls[0]; if (!first) continue; out.push(first);
    const second = [...walls, ...corners].find(a => Math.hypot(a.x - first.x, a.z - first.z) > 5 * T); if (second) out.push(second);
  }
  return out;
}
export const makeCam = s => ({ ...s, side: 0, down: 0.62, phase: Math.random() * 6, blind: 0, hold: 0, lost: 9, seen: false });
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
export function camSees(cam, p) { // Judged by the feet, so it matches the red area on the floor
  if (cam.blind > 0 || p.l !== cam.l || stairOf(p)) return false;
  const dx = p.x - cam.x, dz = p.z - cam.z, d = Math.hypot(dx, dz), dy = p.y - cam.y, a = cam.face + cam.side, n = Math.hypot(d, dy);
  if (d > CAM_REACH) return false;
  if (((dx * Math.cos(a) + dz * Math.sin(a)) * Math.cos(cam.down) - dy * Math.sin(cam.down)) / n < Math.cos(CAM_VIEW)) return false;
  return d < 0.05 || (castRay(cam.l, cam.x, cam.z, dx / d, dz / d, d) >= d && rayFloor === cam.l);
}
// Multiplayer: the hunter sees a camera's whole range at once, so there is no sweeping
export function camCovers(cam, p) {
  if (cam.blind > 0 || p.l !== cam.l || stairOf(p)) return false;
  const dx = p.x - cam.x, dz = p.z - cam.z, d = Math.hypot(dx, dz);
  return d < 0.05 || (d <= CAM_REACH && Math.abs(wrap(Math.atan2(dz, dx) - cam.face)) <= cam.turn && castRay(cam.l, cam.x, cam.z, dx / d, dz / d, d) >= d && rayFloor === cam.l);
}
export function stepCam(cam, p) {
  if (cam.blind > 0) { cam.blind -= DT; cam.seen = false; cam.hold = 0; return false; }
  cam.seen = camSees(cam, p); let side, down = 0.62, speed = 0.6;
  if (cam.seen) {
    cam.hold += DT; cam.lost = 0; speed = 1.7;
    side = wrap(Math.atan2(p.z - cam.z, p.x - cam.x) - cam.face); down = Math.atan2(cam.y - p.y, Math.hypot(p.x - cam.x, p.z - cam.z));
  } else {
    cam.hold = 0; cam.lost += DT; if (cam.lost < 1.5) return false; // Waits a moment where it lost you
    side = cam.turn * Math.sin(cam.phase); if (Math.abs(side - cam.side) < 0.05) cam.phase += DT * 0.28;
  }
  const go = (from, to) => from + Math.max(-speed * DT, Math.min(speed * DT, to - from));
  cam.side = Math.max(-cam.turn, Math.min(cam.turn, go(cam.side, side))); cam.down = Math.max(0, Math.min(CAM_DOWN, go(cam.down, down)));
  return cam.seen;
}

/* Building a night */
const SLOT = Math.round(T / WALK * 60); // Simulation steps for the player to walk one tile
// Plays the guards forward and checks that a route exists that never enters a beam, even with the flashlight on,
// and that leaves time to spare on both clocks.
const FIND_SLOTS = Math.floor((FIND_TIME - 20) / (SLOT * DT)), EXIT_SLOTS = Math.floor((EXIT_TIME - 10) / (SLOT * DT));
export function beatable(ent, tre, exit, guards, night) {
  const sim = guards.map(g => ({ ...g })), speed = guardSpeed(night), n = near.length, spots = [];
  let cur = [new Map([[cell(ent), 0]]), new Map()]; // Tile, and the latest moment the treasure could have been taken
  const goal = cell(tre), out = cell(exit);
  for (let slot = 1; slot < 240; slot++) {
    for (let i = 0; i < SLOT; i++) sim.forEach(g => stepGuard(g, speed));
    const next = [new Map(), new Map()], safe = new Int8Array(n);
    const free = k => {
      if (!safe[k]) {
        const q = spots[k] || (spots[k] = spotOf(k));
        safe[k] = slot * SLOT * DT > GRACE && sim.some(g => dist(g, q) < 1.5 || sees(g, q, RANGE_LIT)) ? -1 : 1;
      }
      return safe[k] > 0;
    };
    for (let f = 0; f < 2; f++) for (const [k, took] of cur[f]) {
      if (f ? slot - took > EXIT_SLOTS : slot > FIND_SLOTS) continue;
      for (const to of [k, ...near[k]]) {
        const has = f || to === goal ? 1 : 0, when = f ? took : has ? slot : 0;
        if (next[has].get(to) >= when || !free(to)) continue;
        if (has && to === out) return true;
        next[has].set(to, when);
      }
    }
    if (!next[0].size && !next[1].size) return false;
    cur = next;
  }
  return false;
}
export function openDistance(ent, guards, night) { // How close any guard gets to the door in the first 4 seconds
  const sim = guards.map(g => ({ ...g })), q = spotOf(cell(ent));
  let best = Infinity;
  for (let i = 0; i < 240; i++) for (const g of sim) { stepGuard(g, guardSpeed(night)); best = Math.min(best, dist(g, q) + (g.l === q.l ? 0 : 5)); }
  return best;
}
export function buildNight(guards, night) {
  let fallback = null; const far = 32 + 8 * (LEVELS - 1), floors = [...new Set(SPOTS.map(s => s[4]))], done = plan => { lastFloor = plan.tre[4]; return plan; };
  for (let i = 0; i < 300; i++) {
    const ent = pick(DOORS), exit = pick(DOORS), up = pick(floors), tre = pick(SPOTS.filter(s => s[4] === up));
    if (LEVELS > 1 && up === lastFloor) continue; // A different floor each night
    const d = bfs(cell(tre)), a = d[cell(ent)], b = d[cell(exit)];
    if (ent === exit || a < 7 || b < 7 || a + b > far) continue;
    const q = spotOf(cell(tre));
    if (i < 150 && guards.some(g => g.route.some(p => dist(p, q) < 0.8))) continue; // Keep the pedestal off guard routes
    if (i < 250 && posts.some(p => p.l === q.l && Math.hypot(p.x - q.x, p.z - q.z) < 1.3)) continue; // Leave room to walk round the treasure
    guards.forEach(g => placeGuard(g, Math.random() * g.len, Math.random() < 0.5 ? 1 : -1));
    const open = openDistance(ent, guards, night);
    if (open < 8) continue;
    const plan = { ent, exit, tre, open, at: guards.map(g => [g.s, g.dir]) };
    if (!beatable(ent, tre, exit, guards, night)) { if (!fallback || open > fallback.open) fallback = plan; continue; }
    plan.ok = true;
    return done(plan);
  }
  if (!fallback) { guards.shift(); return buildNight(guards, night); }
  fallback.at.forEach((s, i) => placeGuard(guards[i], s[0], s[1]));
  return done(fallback);
}

/* Player */
export function movePlayer(p, vx, vz, extra) {
  p.x += vx * DT; p.z += vz * DT;
  const push = (px, pz, rad) => { const dx = p.x - px, dz = p.z - pz, d = Math.hypot(dx, dz); if (d > 1e-5 && d < rad) { p.x += dx / d * (rad - d); p.z += dz / d * (rad - d); } };
  for (let pass = 0; pass < 2; pass++) {
    for (const q of posts) if (q.l === p.l) push(q.x, q.z, q.r + PR);
    for (const e of extra ? [].concat(extra) : []) if (e.l === p.l) push(e.x, e.z, e.r + PR);
    const c0 = Math.floor((p.x - PR) / T), c1 = Math.floor((p.x + PR) / T), r0 = Math.floor((p.z - PR) / T), r1 = Math.floor((p.z + PR) / T);
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++)
      if (solid(p.l, c, r)) push(Math.max(c * T, Math.min(p.x, (c + 1) * T)), Math.max(r * T, Math.min(p.z, (r + 1) * T)), PR);
  }
  settle(p);
}
// Compass bearing in degrees, 0 = north (-z), 90 = east (+x)
export const bearing = (dx, dz) => (Math.atan2(dx, -dz) * 180 / Math.PI + 360) % 360;
export const compass = deg => ["N", "NE", "E", "SE", "S", "SW", "W", "NW"][Math.round(deg / 45) % 8];
