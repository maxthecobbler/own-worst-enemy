// Hunter mode: the rules of a multiplayer match. Runs only on the host's computer. No graphics or networking in here.
import * as S from './sim.js';
const { DT, T, P, mid, pick } = S;
export const NIGHTS = 5, USES = 3, SMOKE_REST = 3, GOGGLES_REST = 5, GOGGLES_TIME = 10, GOGGLES_NIGHT = 3, MAX_THIEVES = 3;
const INTRO = 6, BETWEEN = 5, SHORT = 22; // Seconds, seconds, and the shortest route worth patrolling (metres)
const num = v => typeof v === 'number' && Number.isFinite(v), near = (a, b, d) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) < d && (a[4] || 0) === (b[4] || 0);
const shuffled = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

export class Match {
  // people: [{ id, name }], hunter: the id of one of them. emit(event) reaches every player. The map must already be open.
  constructor(people, hunter, loots, emit) {
    this.emit = emit; this.phase = 'wait'; this.night = 0; this.stolen = 0; this.total = 0; this.guards = []; this.timer = 0; this.time = 0;
    this.loots = shuffled([...Array(loots).keys()]); this.next = 0;
    this.thieves = people.filter(p => p.id !== hunter).map(p => ({ id: p.id, name: p.name, stole: 0, caught: 0 }));
    this.hunter = { id: hunter, view: 'cam', i: 0, catches: 0 }; this.cams = S.camSpots().map(c => ({ ...c, blind: 0 }));
  }

  startNight() {
    this.night++;
    // Last night's thieves are tonight's guards. Anything older is dropped
    const guards = this.night === 1 ? [] : this.thieves.filter(t => t.rec).map(t => Object.assign(S.makeGuard(routeOf(t), this.night - 1), { name: t.name, from: t.id }));
    const plans = this.plan(guards); this.guards = guards;
    this.thieves.forEach((t, i) => {
      const n = plans[i], [c, r] = n.ent, p = S.settle({ x: mid(c), z: mid(r), l: n.ent[4] });
      Object.assign(t, p, n, { yaw: Math.atan2(n.ent[2], n.ent[3]), pitch: 0, torch: true, run: false, speed: 0, state: 'in', has: false, meter: 0, by: -1, left: S.FIND_TIME, smoke: USES, smokeRest: 0, goggles: this.night >= GOGGLES_NIGHT ? USES : 0, gogRest: 0, reveal: 0, rec: [p], grabAt: 0, budget: 1, loot: this.loots[this.next++ % this.loots.length],
        block: { x: mid(n.tre[0]), y: n.tre[4] * P, z: mid(n.tre[1]), l: n.tre[4], r: .36 } });
    });
    this.total += this.thieves.length; for (const c of this.cams) c.blind = 0;
    Object.assign(this.hunter, { view: this.guards.length ? 'guard' : 'cam', i: 0 }); this.phase = 'intro'; this.timer = INTRO; this.grace = S.GRACE;
    const door = d => S.DOORS.indexOf(d);
    this.emit({ k: 'night', night: this.night, stolen: this.stolen, total: this.total, secs: INTRO,
      thieves: this.thieves.map(t => ({ id: t.id, name: t.name, ent: door(t.ent), exit: door(t.exit), tre: t.tre, loot: t.loot })),
      guards: this.guards.map(g => ({ name: g.name, from: g.from, s: g.s, dir: g.dir, route: g.route.map(q => [+q.x.toFixed(2), +q.z.toFixed(2), q.l]) })) });
  }

  // A separate way in, way out and treasure for each thief, that can be done if the guards just patrol
  plan(guards) {
    const far = 32 + 8 * (S.LEVELS - 1), d = tre => S.bfs(S.node(tre[4], tre[0], tre[1])); let best = null;
    const until = performance.now() + 700; // Never keep people waiting for a perfect night
    for (let go = 0; go < 60 && (!best || performance.now() < until); go++) {
      guards.forEach(g => S.placeGuard(g, Math.random() * g.len, Math.random() < .5 ? 1 : -1));
      const out = []; let score = 0;
      for (const t of this.thieves) {
        let found = null;
        for (let i = 0; i < 160 && !found; i++) {
          const strict = i < 110, ent = pick(S.DOORS), exit = pick(S.DOORS), tre = pick(S.SPOTS);
          if (ent === exit || out.some(o => o.ent === ent || near(o.tre, tre, 3))) continue;
          const w = d(tre), a = w[S.node(ent[4], ent[0], ent[1])], b = w[S.node(exit[4], exit[0], exit[1])];
          if (a < 6 || b < 6 || a + b > far) continue;
          const q = S.spotOf(S.node(tre[4], tre[0], tre[1]));
          if (S.posts.some(p => p.l === q.l && Math.hypot(p.x - q.x, p.z - q.z) < 1.3)) continue;
          if (strict && guards.some(g => g.route.some(p => S.dist(p, q) < .8))) continue;
          if (strict && guards.length && S.openDistance(ent, guards, this.night) < 8) continue;
          found = { ent, exit, tre }; score += strict ? 2 : 0;
        }
        if (!found) break; out.push(found);
      }
      if (out.length < this.thieves.length) continue;
      for (const o of out) if (score >= 2 * out.length && S.beatable(o.ent, o.tre, o.exit, guards, this.night)) score++;
      if (!best || score > best.score) best = { score, out, at: guards.map(g => [g.s, g.dir]) };
      if (score === 3 * out.length) break;
    }
    best.at.forEach(([s, dir], i) => S.placeGuard(guards[i], s, dir));
    return best.out;
  }

  // Everything a player's computer may ask for. Nothing it sends is trusted
  receive(id, m) {
    if (!m || typeof m !== 'object' || (this.phase !== 'play' && m.k !== 'view')) return;
    const t = this.thieves.find(x => x.id === id);
    if (t) {
      if (t.state !== 'in') return;
      if (m.k === 'pos') {
        if (![m.x, m.z, m.l, m.yaw, m.pitch].every(num) || !Number.isInteger(m.l) || m.l < 0 || m.l >= S.LEVELS) return;
        const to = S.settle({ x: m.x, z: m.z, l: m.l }), d = Math.hypot(to.x - t.x, to.z - t.z); t.yaw = m.yaw; t.pitch = Math.max(-1.35, Math.min(1.35, m.pitch)); t.torch = !!m.torch;
        // Too far, too fast, another floor without the stairs, or through a wall: send them back
        const wall = S.solid(to.l, Math.floor(to.x / T), Math.floor(to.z / T)) || (d > .01 && (S.castRay(t.l, t.x, t.z, (to.x - t.x) / d, (to.z - t.z) / d, d) < d || S.rayFloor !== to.l) && d > .6);
        if (d > t.budget + .3 || wall || Math.abs(to.y - t.y) > 2.5) { this.emit({ k: 'fix', id, x: t.x, z: t.z, l: t.l }); return; }
        t.budget -= d; t.run = !!m.run && d > .01; t.moved = (t.moved || 0) + d; Object.assign(t, to);
        const last = t.rec[t.rec.length - 1]; if (Math.hypot(t.x - last.x, t.z - last.z) >= .3) t.rec.push(to);
      } else if (m.k === 'smoke') this.smoke(t);
      else if (m.k === 'goggles' && t.goggles && t.reveal <= 0 && t.gogRest <= 0) { t.goggles--; t.reveal = GOGGLES_TIME; }
    } else if (id === this.hunter.id) {
      const h = this.hunter, list = m.view === 'cam' ? this.cams : this.guards;
      if (m.k === 'view' && (m.view === 'cam' || m.view === 'guard') && Number.isInteger(m.i) && list[m.i]) { this.release(); h.view = m.view; h.i = m.i; h.goal = null; if (h.view === 'guard') this.guards[h.i].check = null; }
      if (m.k === 'drive' && h.view === 'guard' && [m.x, m.z, m.ang].every(num) && m.i === h.i) { h.goal = { x: m.x, z: m.z }; h.ang = Math.atan2(Math.sin(m.ang), Math.cos(m.ang)); }
    }
  }
  release() { const g = this.hunter.view === 'guard' && this.guards[this.hunter.i]; if (g) { g.wait = 0; if (this.hunter.goal) S.backToRoute(g); } }

  smoke(t) {
    if (!t.smoke || t.smokeRest > 0) return; t.smoke--; t.smokeRest = SMOKE_REST; t.meter = 0;
    const hit = []; this.guards.forEach((g, i) => { if (S.dist(g, t) < 9 && S.clear(g, t)) { g.stun = 5; hit.push(i); } });
    for (const c of this.cams) if (c.l === t.l && Math.hypot(c.x - t.x, c.z - t.z) < 9) c.blind = 5;
    this.emit({ k: 'smoke', id: t.id, x: t.x, y: t.y, z: t.z, hit });
  }

  drive(g) { // The hunter's guard goes wherever they walk it, a small step at a time so it can never pass through a wall
    const h = this.hunter; g.moving = 0; if (g.stun > 0) { g.stun -= DT; return; }
    if (!h.goal) return; g.ang = h.ang;
    const dx = h.goal.x - g.x, dz = h.goal.z - g.z, d = Math.hypot(dx, dz), step = Math.min(d, S.WALK * 1.3 * DT); if (step < 1e-4) return;
    const q = S.settle({ x: g.x + dx / d * step, z: g.z + dz / d * step, l: g.l });
    if (S.solid(q.l, Math.floor(q.x / T), Math.floor(q.z / T))) return;
    Object.assign(g, q); g.moving = S.WALK;
  }

  step() {
    this.time += DT;
    if (this.phase === 'intro') { if ((this.timer -= DT) <= 0) this.phase = 'play'; return; }
    if (this.phase === 'between') { if ((this.timer -= DT) <= 0) this.night >= NIGHTS ? this.finish('') : this.startNight(); return; }
    if (this.phase !== 'play') return;
    const speed = S.guardSpeed(this.night), h = this.hunter; this.grace -= DT;
    this.guards.forEach((g, i) => h.view === 'guard' && h.i === i ? this.drive(g) : S.stepGuard(g, speed));
    for (const c of this.cams) if (c.blind > 0) c.blind -= DT;
    for (const t of this.thieves) if (t.state === 'in') this.stepThief(t);
    if (this.phase === 'play' && this.thieves.every(t => t.state !== 'in')) this.endNight();
  }
  stepThief(t) {
    t.budget = Math.min(2.6, t.budget + S.RUN * 1.15 * DT); // How far they may have moved, allowing for a hiccup in the connection
    t.speed += ((t.moved || 0) / DT - t.speed) * .12; t.moved = 0;
    t.smokeRest = Math.max(0, t.smokeRest - DT); t.gogRest = Math.max(0, t.gogRest - DT); if (t.reveal > 0 && (t.reveal -= DT) <= 0) { t.reveal = 0; t.gogRest = GOGGLES_REST; }
    let rise = 0, by = -1;
    if (this.grace <= 0) for (let i = 0; i < this.guards.length; i++) {
      const g = this.guards[i]; if (g.stun > 0) continue; const d = S.dist(g, t);
      if (d < S.TOUCH && S.clear(g, t)) return this.lose(t, i, 'touch');
      if (S.sees(g, t, t.torch ? S.RANGE_LIT : S.RANGE_DARK)) { const r = 1 / (.45 + d / 10); if (r > rise) { rise = r; by = i; } }
    }
    if (rise) { t.meter += rise * DT; t.by = by; if (t.meter >= 1) return this.lose(t, by, 'light'); } else if (!(t.meter = Math.max(0, t.meter - DT * .7))) t.by = -1;
    if ((t.left -= DT) <= 0) return this.lose(t, -1, 'time');
    if (!t.has && t.l === t.block.l && Math.hypot(t.x - t.block.x, t.z - t.block.z) < S.GRAB) { t.has = true; t.rec.push(S.settle({ x: t.x, z: t.z, l: t.l })); t.grabAt = t.rec.length - 1; t.left = S.EXIT_TIME; this.emit({ k: 'grab', id: t.id }); }
    const e = t.exit; if (t.has && t.l === e[4] && Math.hypot(t.x - mid(e[0]) - e[2] * .6, t.z - mid(e[1]) - e[3] * .6) < 1.15) { t.state = 'away'; t.stole++; t.meter = 0; t.reveal = 0; this.stolen++; this.emit({ k: 'away', id: t.id, stolen: this.stolen }); }
  }
  lose(t, by, why) { t.state = why === 'time' ? 'late' : 'caught'; t.meter = 0; t.reveal = 0; if (by >= 0) { this.hunter.catches++; t.caught++; } this.emit({ k: 'caught', id: t.id, by, why }); }
  endNight() { this.phase = 'between'; this.timer = BETWEEN; this.emit({ k: 'dawn', night: this.night, stolen: this.stolen, total: this.total }); }
  finish(why) {
    if (this.phase === 'done') return; this.phase = 'done';
    this.emit({ k: 'end', why, stolen: this.stolen, total: this.total, thievesWin: this.stolen * 2 > this.total, catches: this.hunter.catches, thieves: this.thieves.map(t => ({ name: t.name, stole: t.stole })) });
  }
  leave(id) {
    if (id === this.hunter.id) return this.finish('The hunter left.');
    this.thieves = this.thieves.filter(t => t.id !== id); if (!this.thieves.length) this.finish('Every thief left.');
  }

  snapshot() {
    const f = v => Math.round(v * 1000) / 1000;
    return { k: 's', ph: this.phase, v: [this.hunter.view === 'cam' ? 1 : 0, this.hunter.i], b: this.cams.map(c => c.blind > 0 ? 1 : 0),
      g: this.guards.map(g => [f(g.x), f(g.z), g.l, f(g.ang), f(g.moving), f(Math.max(0, g.stun)), f(g.s), g.dir]),
      t: this.thieves.map(t => ({ id: t.id, p: [f(t.x), f(t.z), t.l, f(t.yaw), f(t.pitch), f(t.speed)], o: t.torch ? 1 : 0, r: t.run ? 1 : 0, st: t.state, h: t.has ? 1 : 0, m: f(t.meter), by: t.by, left: f(t.left), a: [t.smoke, f(t.smokeRest), t.goggles, f(t.gogRest), f(t.reveal)] })) };
  }
}
// The route a thief took, tidied. If they were caught almost at once, it carries on to the treasure they were after
export function routeOf(t) {
  let route = S.cleanRoute(t.rec, t.has ? t.grabAt : t.rec.length - 1); const last = route[route.length - 1];
  const len = route.reduce((n, q, i) => i ? n + Math.hypot(q.x - route[i - 1].x, q.z - route[i - 1].z) : 0, 0);
  if (len < SHORT) { const c = Math.floor(last.x / T), r = Math.floor(last.z / T), more = S.walkPath([c, r, 0, 0, last.l], t.has ? t.exit : t.tre); route = S.cleanRoute([...route, ...more], route.length + more.length - 1); }
  return route.length > 1 ? route : S.walkPath(t.ent, t.tre);
}
