// Hunter mode, as each player sees it: the lobby, the hunter's views, the other players, and what the host says is happening.
import * as THREE from 'three';
import * as S from './sim.js';
import * as A from './audio.js';
import * as N from './net.js';
import { Match, NIGHTS } from './match.js';
import { prop } from './assets.js';
import { floorShown, world } from './world.js';
const { DT, T, P, mid } = S, $ = id => document.getElementById(id), LAG = 100; // Others are drawn a tenth of a second late, so they move smoothly
const mix = (a, b, k) => a + (b - a) * k, swing = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;

export function makeMulti(X) { // X: what this needs from main.js
  const { G, store, touch, LOOT } = X;
  let net = null, hosting = false, me = '', room = { code: '', people: [], hunter: '', map: -1 }, match = null, clock = 0, last = 0, bank = 0, tick = 0, waiting = null;
  let snaps = [], others = new Map(), extras = [], view = { cam: true, i: 0 }, role = '', ticker = 0, saidLeft = 0, watch = 0, shownFor = '', final = false;
  const M = { active: false, menu: false, out: false, cam: null, get hunter() { return role === 'hunter'; } };
  const latest = () => snaps.length ? snaps[snaps.length - 1].s : null, myRow = () => latest()?.t.find(t => t.id === me), nameOf = id => room.people.find(p => p.id === id)?.name || 'A thief';
  const tell = m => hosting ? match && match.receive(me, m) : net && net.send(m); // To the host
  const all = m => { if (net) net.send(m); hear(m); }; // From the host, to everyone

  /* ---------- Lobby ---------- */
  const note = (id, t) => { $(id).textContent = t; };
  function busy(on) { for (const b of ['mpHost', 'mpJoin']) $(b).disabled = on; }
  function open() { $('mpName').value = store.get('name', ''); note('mpNote', ''); busy(false); X.show('mp'); if (!touch) $('mpName').focus(); }
  function myName() { const n = N.cleanName($('mpName').value); if (n) store.set('name', n); return n; }
  function startHost() {
    A.start(); const name = myName() || 'Host'; busy(true); note('mpNote', 'Opening a room.'); hosting = true; me = 'host';
    net = N.host({
      open(code) { if (room.code) return; Object.assign(room, { code, people: [{ id: me, name }], hunter: me, map: -1 }); share(); },
      join(id, n) { let name = n, i = 2; while (room.people.some(p => p.name === name)) name = `${n} ${i++}`; room.people.push({ id, name }); share(); },
      leave(id) { const p = room.people.find(p => p.id === id); room.people = room.people.filter(p => p.id !== id); if (waiting) waiting.delete(id); if (match && p) { all({ k: 'left', name: p.name }); match.leave(id); } if (room.hunter === id) room.hunter = me; share(); },
      message(id, m) { if (m.k === 'ready') { if (waiting) waiting.delete(id); } else if (match) match.receive(id, m); },
      fail(t) { net = null; hosting = false; busy(false); note('mpNote', t); }
    }, () => match || waiting ? 'That game has already started. Ask the host to let you in after it.' : '');
  }
  function startJoin() {
    const code = N.cleanCode($('mpCode').value); if (code.length < 5) return note('mpNote', 'The code is 5 letters. The host can see it on their screen.');
    A.start(); busy(true); note('mpNote', 'Looking for the game.'); hosting = false;
    net = N.join(code, myName(), {
      open(id) { me = id; }, message(m) { try { hear(m); } catch (e) { console.error(e); } },
      fail(t) { net = null; busy(false); note('mpNote', t); }, lost() { net = null; ended('The host left, or the connection dropped.'); }
    });
  }
  const share = () => all({ k: 'lobby', ...room, playing: !!(match || waiting) });
  function drawLobby() {
    $('lCode').textContent = room.code; $('lCount').textContent = `${room.people.length} of ${N.MAX} players`;
    $('lPeople').replaceChildren(...room.people.map(p => {
      const li = document.createElement('li'), n = document.createElement('span'), b = document.createElement('button'), hunter = p.id === room.hunter; n.textContent = p.name + (p.id === me ? ' (you)' : '');
      b.type = 'button'; b.className = 'pill' + (hunter ? ' picked' : ''); b.textContent = hunter ? 'Hunter' : 'Thief'; b.disabled = !hosting; b.setAttribute('aria-pressed', hunter); if (hosting) b.onclick = () => { room.hunter = p.id; share(); }; li.append(n, b); return li;
    }));
    $('lMap').value = room.map; $('lMap').disabled = !hosting; $('lStart').hidden = !hosting; $('lStart').disabled = room.people.length < 2;
    note('lNote', room.people.length < 2 ? 'Waiting for someone to join. They press Play with friends and type this code.' : hosting ? 'Press Thief beside a name to make that player the hunter.' : 'Waiting for the host to start.');
  }
  function begin() { // Host only
    if (room.people.length < 2 || waiting || match) return; const map = room.map < 0 ? Math.floor(Math.random() * S.MAPS.length) : room.map;
    waiting = new Set(room.people.map(p => p.id)); waiting.until = performance.now() + 40000;
    all({ k: 'start', map, hunter: room.hunter, people: room.people });
    last = performance.now(); bank = 0; clearInterval(clock); clock = setInterval(run, 15);
  }
  function run() { // The host's clock. A timer, so the match keeps going for everyone if the host looks away for a moment
    const now = performance.now(); bank += Math.min(2, (now - last) / 1000); last = now;
    if (waiting) { bank = 0; if (waiting.size && now < waiting.until) return; if (waiting.size && waiting.has(me)) return; waiting = null; if (room.people.length < 2) { all({ k: 'end', why: 'Everyone else left.' }); clearInterval(clock); return; } match = new Match(room.people, room.hunter, LOOT.length, all); match.startNight(); }
    if (!match) return;
    while (bank >= DT && match) { bank -= DT; match.step(); tick++; if (match && match.phase === 'done') return stop(); if (match && tick % 3 === 0 && bank < DT * 3) all(match.snapshot()); }
  }
  function stop() { clearInterval(clock); match = null; waiting = null; }

  /* ---------- What the host says ---------- */
  function hear(m) {
    if (m.k === 's') { if (!Array.isArray(m.g) || !Array.isArray(m.t)) return; snaps.push({ at: performance.now(), s: m }); if (snaps.length > 12) snaps.shift(); return; }
    const mine = m.id === me, g = G.guards[m.by];
    if (m.k === 'lobby') { room = { code: String(m.code), people: m.people, hunter: m.hunter, map: Number(m.map) }; if (!m.playing && !(final && !m.again)) { M.active = false; final = false; if (G.mode !== 'title') G.mode = 'over'; X.show('lobby'); } drawLobby(); }
    else if (m.k === 'start') prepare(m);
    else if (m.k === 'night') night(m);
    else if (m.k === 'fix' && mine) S.settle(Object.assign(G.p, { x: m.x, z: m.z, l: m.l }));
    else if (m.k === 'left') X.say(`${String(m.name)} left.`);
    else if (m.k === 'smoke') { X.puff(m); if (!mine) A.smoke(); for (const i of m.hit) { const q = G.guards[i]; if (q) A.cough({ x: q.x, y: q.y + 1.6, z: q.z }); } if (M.hunter) X.say(!view.cam && m.hit.includes(view.i) ? 'Cough! You walked into a smoke bomb.' : `${nameOf(m.id)} dropped a smoke bomb.`); }
    else if (m.k === 'grab') {
      const e = extras.find(e => e.id === m.id); if (e) e.loot.visible = false;
      if (mine) { G.has = true; X.lootObj().visible = false; world.setExit(G.exit, true); A.grab(); X.say('Got it! One minute to get out.'); X.hud(); } else X.say(`${nameOf(m.id)} took their treasure.`);
    }
    else if (m.k === 'away') { M.stolen = m.stolen; A.escape(); if (mine) { M.out = true; G.meter = 0; G.seenBy = null; G.reveal = 0; X.say('You got out with the treasure!'); } else X.say(`${nameOf(m.id)} got away.`); X.hud(); }
    else if (m.k === 'caught') {
      if (mine) { M.out = true; G.reveal = 0; M.close(); if (m.why === 'time') X.timeUp(); else if (g) X.caught(g, m.why); }
      else { if (M.hunter) A.grab(); X.say(m.why === 'time' ? `${nameOf(m.id)} ran out of time.` : M.hunter ? `You caught ${nameOf(m.id)}!` : `${nameOf(m.id)} was caught.`); }
    }
    else if (m.k === 'dawn') { M.stolen = m.stolen; M.dawn = `Night ${m.night} is over. The thieves have ${m.stolen} of ${m.total} treasures.`; X.hud(); }
    else if (m.k === 'end') ended(m.why, m);
  }
  function prepare(m) {
    room.people = m.people; room.hunter = m.hunter; role = m.hunter === me ? 'hunter' : 'thief'; snaps = []; final = false; Object.assign(M, { active: true, menu: false, out: false, cam: null, stolen: 0, total: 0, dawn: '' }); G.multi = M; clear();
    G.panel = null; document.body.classList.toggle('hunter', M.hunter); document.body.classList.add('multi');
    X.openMap(m.map, () => tell2ready());
  }
  const tell2ready = () => { if (hosting) { if (waiting) waiting.delete(me); } else net && net.send({ k: 'ready' }); };
  function clear() { for (const o of others.values()) X.dropBody(o); others.clear(); for (const e of extras) X.scene().remove(e.root); extras = []; }
  function tag(name) { // A name to float above someone's head
    const c = document.createElement('canvas'); c.width = 256; c.height = 64; const x = c.getContext('2d'); x.font = '600 36px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineWidth = 8; x.strokeStyle = '#05070c'; x.strokeText(name, 128, 32, 246); x.fillStyle = '#eef0f5'; x.fillText(name, 128, 32, 246);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, opacity: .85 })); s.scale.set(.9, .225, 1); s.position.y = 2.05; return s;
  }
  function night(m) {
    clear(); snaps = []; M.out = false; M.dawn = ''; M.stolen = m.stolen; M.total = m.total; watch = 0; ticker = 0; saidLeft = 0; shownFor = '';
    for (const g of G.guards) X.dropBody(g);
    G.guards = m.guards.map(g => { const q = S.makeGuard(g.route.map(([x, z, l]) => S.settle({ x, z, l })), m.night - 1); q.name = String(g.name); S.placeGuard(q, g.s, g.dir); X.addBody(q); return q; });
    for (const t of m.thieves) if (t.id !== me) { const o = { id: t.id, name: t.name, thief: true, x: mid(t.tre[0]), y: 0, z: 0, l: 0, ang: 0, stun: 0, moving: 0, torch: true, pitch: 0 }; X.addBody(o, true); if (!M.hunter) o.body.root.add(tag(String(t.name))); others.set(t.id, o); }
    const my = m.thieves.find(t => t.id === me), nowhere = { x: -99, y: 0, z: -99, l: 0, r: 0 };
    X.night({ night: m.night, secs: m.secs, my: my && { ent: S.DOORS[my.ent], exit: S.DOORS[my.exit], tre: my.tre, loot: LOOT[my.loot], goggles: m.night >= 3 ? 3 : 0 }, nowhere });
    for (const t of m.thieves) if (t.id !== me) { // Everyone else's treasure
      const root = new THREE.Group(), ped = new THREE.Mesh(world.pedestalGeo, world.marble), o = prop(LOOT[t.loot][0], LOOT[t.loot][2], 'max'), b = { x: mid(t.tre[0]), y: t.tre[4] * P, z: mid(t.tre[1]), l: t.tre[4], r: .36 }; ped.castShadow = ped.receiveShadow = true; o.position.y = 1.06; root.position.set(b.x, b.y, b.z); root.add(ped, o); X.scene().add(root); extras.push({ id: t.id, root, loot: o, block: b });
    }
    M.blocks = [G.block, ...extras.map(e => e.block)];
    if (M.hunter) { buildMap(); requestAnimationFrame(place); } $('hmap').hidden = !M.hunter;
    if (M.hunter) { pickView(m.guards.length ? false : true, 0, true); if (!m.guards.length) $('iJoke').textContent = 'No guards tonight. Watch the cameras: where the thieves walk is where your guards will walk tomorrow.'; }
    const names = m.thieves.filter(t => t.id !== me).map(t => t.name); $('iJoke').textContent = M.hunter ? (m.night === 1 ? 'You are the hunter. There are no guards yet, so watch the cameras and learn where they go.' : `You are the hunter. ${m.guards.length === 1 ? 'Your guard walks' : 'Your guards walk'} the way the thieves went last night.`)
      : m.night === 1 ? `${nameOf(room.hunter)} is watching the cameras. No guards tonight, but tomorrow they walk the way you walk now.` : m.night === 3 ? 'New gadget: guard goggles. They show every guard, even through walls.' : `The guards walk where ${names.length ? 'you all' : 'you'} went last night, and ${nameOf(room.hunter)} controls them.`;
    X.hud();
  }
  function ended(why, m) {
    if (hosting) stop(); final = true; M.active = false; M.cam = null; M.menu = false; G.panel = null; G.mode = 'over'; G.seenBy = null; G.meter = 0; G.reveal = 0; if (document.pointerLockElement) document.exitPointerLock();
    const done = m && m.total > 0; $('eHead').textContent = done ? (m.thievesWin ? 'The thieves win' : 'The hunter wins') : 'Match over';
    $('eWhy').textContent = [why, done ? `They stole ${m.stolen} of ${m.total} treasures.${m.thievesWin ? '' : ' They needed more than half.'}` : ''].filter(Boolean).join(' ');
    $('eList').replaceChildren(...(done ? [...m.thieves.map(t => `${t.name}: ${t.stole} stolen`), `${nameOf(room.hunter)}, the hunter: ${m.catches} caught`] : []).map(t => { const li = document.createElement('li'); li.textContent = t; return li; }));
    $('eAgain').hidden = !(hosting && net); note('eNote', !hosting && net ? 'The host can start another match.' : ''); X.show('mend'); X.hud();
  }

  /* ---------- The hunter's map: one small plan for each floor, with the cameras, what they see, and the guards ---------- */
  const PX = 9, GAP = 14, LABEL = 16; let plan = null, plans = [];
  function buildMap() {
    const L = S.LEVELS, w = S.COLS * PX, h = S.ROWS * PX, c = document.createElement('canvas'); c.width = L * w + (L - 1) * GAP; c.height = h + LABEL; const x = c.getContext('2d');
    plans = []; x.font = '600 12px system-ui, sans-serif'; x.textAlign = 'center';
    for (let l = 0; l < L; l++) {
      const ox = l * (w + GAP); plans.push(ox);
      for (let r = 0; r < S.ROWS; r++) for (let q = 0; q < S.COLS; q++) { const t = S.tile(l, q, r); x.fillStyle = t === '#' ? 'rgba(0,0,0,0)' : t === 'o' ? '#3a4150' : S.stairAt(l, q, r) ? '#55607a' : '#1b2130'; x.fillRect(ox + q * PX, r * PX, PX, PX); }
      x.strokeStyle = '#8c95a8'; x.lineWidth = 1.2; x.beginPath(); // Walls, as lines along the edges of the floor
      for (let r = 0; r < S.ROWS; r++) for (let q = 0; q < S.COLS; q++) { if (S.solid(l, q, r)) continue; for (const [dx, dz] of S.DIRS) if (S.tile(l, q + dx, r + dz) === '#') { const ax = ox + (q + (dx > 0 ? 1 : 0)) * PX, az = (r + (dz > 0 ? 1 : 0)) * PX; x.moveTo(ax, az); x.lineTo(ax + (dx ? 0 : PX), az + (dz ? 0 : PX)); } }
      x.stroke(); x.fillStyle = '#c9cfdb'; x.fillText(`Floor ${l + 1}`, ox + w / 2, h + 13);
    }
    for (const cam of G.cams) { // Each camera's red area, cut off by walls
      const pts = [], n = 40; for (let i = 0; i <= n; i++) { const a = cam.face - cam.turn + 2 * cam.turn * i / n, d = S.castRay(cam.l, cam.x, cam.z, Math.cos(a), Math.sin(a), S.CAM_REACH); pts.push([cam.x + Math.cos(a) * d, cam.z + Math.sin(a) * d]); }
      cam.fan = pts;
    }
    plan = c; $('hmap').width = c.width; $('hmap').height = c.height;
  }
  const mx = (l, x) => plans[l] + x / T * PX, mz = z => z / T * PX;
  function drawMap() {
    const c = $('hmap'); if (!plan || !c.width) return; const x = c.getContext('2d'), t = performance.now() / 1000; x.clearRect(0, 0, c.width, c.height); x.drawImage(plan, 0, 0);
    const here = view.cam ? G.cams[view.i]?.l : G.guards[view.i]?.l; if (here !== undefined) { x.strokeStyle = 'rgba(255,210,122,.7)'; x.lineWidth = 2; x.strokeRect(plans[here] - 3, -1, S.COLS * PX + 6, S.ROWS * PX + 2); }
    G.cams.forEach((cam, i) => {
      const on = view.cam && view.i === i, dead = cam.blind > 0; x.beginPath(); x.moveTo(mx(cam.l, cam.x), mz(cam.z)); for (const [a, b] of cam.fan) x.lineTo(mx(cam.l, a), mz(b)); x.closePath();
      x.fillStyle = dead ? 'rgba(140,140,150,.18)' : on ? `rgba(255,40,30,${.42 + .08 * Math.sin(t * 6)})` : 'rgba(255,40,30,.2)'; x.fill();
      x.fillStyle = dead ? '#777' : on ? '#ff5546' : '#d33'; x.beginPath(); x.arc(mx(cam.l, cam.x), mz(cam.z), on ? 4 : 3, 0, 7); x.fill(); if (on) { x.strokeStyle = '#fff'; x.lineWidth = 1.5; x.stroke(); }
    });
    G.guards.forEach((g, i) => {
      const on = !view.cam && view.i === i, gx = mx(g.l, g.x), gz = mz(g.z), r = on ? 5 : 3.6, st = S.stairOf(g);
      for (const l of st ? [st.l, st.l + 1] : [g.l]) { // On a staircase, shown on both floors
        const px = mx(l, g.x); x.strokeStyle = g.stun > 0 ? '#999' : on ? '#ffd27a' : '#bcd3ff'; x.lineWidth = 2; x.beginPath(); x.moveTo(px, gz); x.lineTo(px + Math.cos(g.ang) * (r + 5), gz + Math.sin(g.ang) * (r + 5)); x.stroke();
        x.fillStyle = g.stun > 0 ? '#999' : on ? '#ffd27a' : '#bcd3ff'; x.beginPath(); x.arc(px, gz, r, 0, 7); x.fill(); x.fillStyle = '#05070c'; x.font = '700 8px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(i + 1, px, gz + .5);
      }
    });
    if (tick2 % 20 === 0) place();
  }
  function place() { // The words go under the map, wherever it ends
    const b = $('hmap').getBoundingClientRect(); $('who').style.top = b.bottom + 4 + 'px'; $('roster').style.top = innerWidth <= 640 ? b.bottom + 34 + 'px' : '';
  }
  M.mapClick = e => { // Clicking a camera or guard on the map switches to it
    const c = $('hmap'), b = c.getBoundingClientRect(), k = c.width / b.width, px = (e.clientX - b.left) * k, pz = (e.clientY - b.top) * k; let best = null, bd = 12;
    const near = (l, wx, wz) => Math.hypot(mx(l, wx) - px, mz(wz) - pz);
    G.cams.forEach((c, i) => { const d = near(c.l, c.x, c.z); if (d < bd) { bd = d; best = [true, i]; } }); G.guards.forEach((g, i) => { const d = near(g.l, g.x, g.z); if (d < bd) { bd = d; best = [false, i]; } });
    if (best) pickView(...best);
  };

  /* ---------- The hunter ---------- */
  function pickView(cam, i, quiet) {
    const list = cam ? G.cams : G.guards; if (!list.length) return; i = (i + list.length) % list.length; view = { cam, i, s: 0 }; M.cam = cam ? G.cams[i] : null; tell({ k: 'view', view: cam ? 'cam' : 'guard', i });
    if (!cam) { const g = G.guards[i]; view.s = latest()?.g[i]?.[6] ?? g.s; G.p.yaw = Math.atan2(-Math.cos(g.ang), -Math.sin(g.ang)); G.p.pitch = 0; } if (!quiet) A.click(); X.hud();
  }
  M.swap = () => { if (!M.hunter) return; if (view.cam && !G.guards.length) return X.say('There are no guards on the first night.'); view.cam ? pickView(false, view.lastGuard ?? M.lastGuard ?? 0) : pickView(true, M.lastCam ?? 0); };
  M.cycle = by => { if (M.hunter) pickView(view.cam, view.i + by); };
  function drive() { // Walk the guard along its path. Forward is whichever way along it you are facing
    const g = G.guards[view.i], row = latest()?.g[view.i]; if (!g || !row) return; M.lastGuard = view.i;
    if (Math.abs(row[6] - view.s) > 1.5 || row[5] > 0) view.s = row[6];
    const ang = Math.atan2(-Math.cos(G.p.yaw), -Math.sin(G.p.yaw)), w = M.menu || row[5] > 0 ? { x: 0, y: 0 } : X.wish(), a = S.at(g, view.s - .5), b = S.at(g, view.s + .5), along = (b.x - a.x) * Math.cos(ang) + (b.z - a.z) * Math.sin(ang);
    if (Math.abs(along) > .25 || !view.way) view.way = along < 0 ? -1 : 1;
    const sp = S.guardSpeed(G.night), was = view.s; view.s = Math.max(0, Math.min(g.len, view.s - w.y * view.way * sp * DT)); const moved = Math.abs(view.s - was), before = Math.floor(G.p.walk); G.walked += moved; G.p.walk += moved / .82; if (Math.floor(G.p.walk) !== before) A.step(null, false, .3);
    G.p.speed = moved / DT; Object.assign(g, S.at(g, view.s), { s: view.s, ang, moving: moved > 0 ? sp : 0, stun: row[5] });
    if (tick2 % 3 === 0) tell({ k: 'drive', i: view.i, s: view.s, ang });
  }
  let tick2 = 0;

  /* ---------- Sixty times a second ---------- */
  M.step = () => {
    tick2++; const s = latest();
    if (G.mode === 'caught') return X.stepCaught();
    if (G.mode === 'intro') { G.timer = Math.max(.02, G.timer - DT); if (s && s.ph === 'play') { G.mode = 'play'; G.clock = 0; X.show(M.menu ? 'paused' : null); X.hud(); } return; }
    if (G.mode !== 'play' || !s) return; G.clock += DT;
    if (M.hunter) { if (!view.cam) drive(); else M.lastCam = view.i; }
    else if (!M.out) {
      X.move(M.menu ? { x: 0, y: 0, run: false } : X.wish(), M.blocks);
      if (tick2 % 3 === 0) { const p = G.p; tell({ k: 'pos', x: p.x, z: p.z, l: p.l, yaw: p.yaw, pitch: p.pitch, torch: G.torch, run: p.speed > 3.6 }); }
      const r = myRow(); if (r) {
        if (r.m > 0 && G.meter === 0) A.spotted(); G.meter = r.m; G.seenBy = r.m > 0 ? G.guards[r.by] || null : null; G.left = r.left; const on = G.reveal > 0; [G.smoke, G.smokeRest, G.goggles, G.gogRest, G.reveal] = r.a; if (on !== G.reveal > 0) { A.goggles(!on); X.hud(); }
        const n = Math.ceil(r.left); if (n !== saidLeft) { saidLeft = n; if (n === 30) X.say('30 seconds left!'); if (n <= 10) A.tick(null, false, n % 2 === 0); }
      }
    }
    for (const g of [...G.guards, ...others.values()]) if (g.moving && g.body && !(M.hunter && g === G.guards[view.i] && !view.cam)) { g.body.step += g.moving * DT; if (g.body.step > (g.run ? 1.15 : .75)) { g.body.step = 0; if (S.dist(g, G.p) < 26) A.step({ x: g.x, y: g.y + .1, z: g.z }, !S.clear(g, G.p), g.thief ? (g.run ? .7 : .12) : 1); } }
    X.coach();
  };
  M.smoke = () => { const r = myRow(); if (!M.out && !M.menu && r && r.a[0] && r.a[1] <= 0) { A.smoke(); G.meter = 0; tell({ k: 'smoke' }); } };
  M.goggles = () => { if (!M.out && !M.menu) tell({ k: 'goggles' }); };
  M.caughtDone = () => { G.mode = 'play'; G.caughtBy = null; G.seenBy = null; G.grabbed = false; G.meter = 0; X.show(null); X.hud(); };

  /* ---------- Each frame ---------- */
  M.frame = () => {
    if (!snaps.length || !['play', 'intro', 'caught'].includes(G.mode)) return; const now = performance.now() - LAG; let i = snaps.length - 1; while (i > 0 && snaps[i].at > now) i--;
    const a = snaps[i], b = snaps[Math.min(i + 1, snaps.length - 1)], k = a === b ? 1 : Math.max(0, Math.min(1, (now - a.at) / (b.at - a.at || 1))), new_ = b.s;
    const drive = M.hunter && !view.cam ? view.i : -1;
    G.guards.forEach((g, i) => { const p = a.s.g[i], q = new_.g[i]; if (!p || !q || i === drive && G.mode === 'play' || (G.mode === 'caught' && g === G.caughtBy)) return; S.settle(Object.assign(g, { x: mix(p[0], q[0], k), z: mix(p[1], q[1], k), l: k < .5 ? p[2] : q[2], ang: swing(p[3], q[3], k), moving: q[4], stun: q[5], s: q[6], dir: q[7] })); });
    for (const o of others.values()) {
      const q = new_.t.find(t => t.id === o.id), p = a.s.t.find(t => t.id === o.id) || q; o.in = !!q && q.st === 'in'; o.row = q; if (!q) continue;
      S.settle(Object.assign(o, { x: mix(p.p[0], q.p[0], k), z: mix(p.p[1], q.p[1], k), l: k < .5 ? p.p[2] : q.p[2], yaw: swing(p.p[3], q.p[3], k), pitch: mix(p.p[4], q.p[4], k), moving: q.p[5] > .4 ? q.p[5] : 0, torch: !!q.o, run: !!q.r })); o.ang = Math.atan2(-Math.cos(o.yaw), -Math.sin(o.yaw));
    }
    G.cams.forEach((c, i) => { c.blind = new_.b[i] ? 1 : 0; });
    // Whose eyes to look through
    let hide = null; M.watching = null;
    if (M.hunter) {
      G.torch = !view.cam; if (!view.cam) { hide = G.guards[view.i]; G.p.pitch = Math.max(-.6, Math.min(.6, G.p.pitch)); if (hide) { Object.assign(G.p, { x: hide.x, y: hide.y, z: hide.z, l: hide.l }); if (hide.stun > 0) G.torch = false; } }
      else if (M.cam) Object.assign(G.p, { x: M.cam.x, y: M.cam.l * P, z: M.cam.z, l: M.cam.l, walk: 0 });
    } else if (M.out && G.mode === 'play') { const list = [...others.values()].filter(o => o.in); hide = list[watch % (list.length || 1)] || null; M.watching = hide; if (hide) Object.assign(G.p, { x: hide.x, y: hide.y, z: hide.z, l: hide.l, yaw: hide.yaw, pitch: hide.pitch, walk: 0 }), G.torch = hide.torch; }
    const seen = o => o.in && (!M.cam || S.camCovers(M.cam, o)); // The hunter's footage shows thieves only where the red area is
    for (const g of [...G.guards, ...others.values()]) if (g === hide || (g.thief && !seen(g))) X.hideBody(g);
    G.active = [...G.guards.filter(g => g !== hide), ...[...others.values()].filter(o => o !== hide && seen(o))];
    for (const e of extras) e.root.visible = floorShown(e.block.l); for (const e of extras) e.loot.rotation.y += .01;
    // Words on screen
    if (M.hunter) drawMap();
    const f = M.hunter ? (view.cam ? `Camera ${view.i + 1} of ${G.cams.length}${S.LEVELS > 1 ? `, floor ${G.cams[view.i].l + 1}` : ''}${G.cams[view.i].blind ? ': smoke, no picture' : ''}` : `Guard ${view.i + 1} of ${G.guards.length}: ${G.guards[view.i]?.name}'s route`) : M.watching ? `Watching ${M.watching.name}` : ''; X.set('who', f);
    const line = new_.t.map(t => `${t.id === me ? 'You' : nameOf(t.id)}: ${{ in: M.hunter && t.m > 0 ? `in your light, ${Math.min(99, Math.round(t.m * 100))}%` : t.h ? 'has the treasure' : 'inside', away: 'got away', caught: 'caught', late: 'out of time' }[t.st]}`).join('\n'); if (line !== shownFor) { shownFor = line; X.set('roster', line); }
  };
  M.watchedCam = i => { const v = latest()?.v; return !!v && v[0] === 1 && v[1] === i; };
  M.camPower = i => M.hunter ? 0 : M.watchedCam(i) ? 2 : .3;
  M.next = () => { if (M.out) { watch++; X.hud(); } };
  M.score = () => `Stolen ${M.stolen} of ${NIGHTS * (room.people.length - 1)}`;
  M.hint = () => {
    if (M.dawn) return M.dawn; const K = X.keyName, looked = touch || document.pointerLockElement || G.looked >= .3;
    if (M.hunter) {
      if (view.cam) return G.guards.length ? (G.clock < 20 ? (touch ? 'Tap Guards to control a guard. Tap Next for another camera.' : `${K('smoke')} switches to your guards. ${K('goggles')} and ${K('next')} change camera.`) : '') : (touch ? 'Tap Next for another camera.' : `${K('goggles')} and ${K('next')} change camera.`);
      if (!looked) return 'Click the screen, then move the mouse to look around.'; const r = latest()?.t.find(t => t.m > 0); if (r) return `Keep your light on ${nameOf(r.id)}!`;
      return G.clock < 25 ? (touch ? 'Walk along the route. Hold your light on a thief, or touch them, to catch them.' : `${K('forward')} and ${K('back')} walk along the route. Hold your light on a thief, or touch them, to catch them.`) : '';
    }
    if (M.out) return M.watching ? (others.size > 1 ? (touch ? 'You are out until tomorrow night. Tap Next to watch someone else.' : `You are out until tomorrow night. ${K('next')} watches someone else.`) : 'You are out until tomorrow night.') : '';
    if (!looked) return 'Click the screen, then move the mouse to look around.'; if (G.meter > 0) return 'A flashlight is on you. Get out of the light!';
    const cam = G.cams.findIndex((c, i) => M.watchedCam(i) && S.camCovers(c, G.p)); if (cam >= 0) return 'The hunter can see you on this camera.';
    if (G.has) return 'Follow the green arrow to the exit.'; return G.clock < 12 ? 'Follow the gold arrow to your treasure.' : G.night === 1 && G.clock < 24 ? 'Red floor means a camera. It turns bright when the hunter is watching it.' : '';
  };
  M.toggleMenu = () => { if (M.menu) return M.close(true); if (G.mode === 'caught') return; M.menu = true; X.freeze(); X.show('paused'); $('resume').focus(); };
  M.close = again => { if (!M.menu) return; M.menu = false; G.panel = null; X.show(G.mode === 'intro' ? 'intro' : null); X.hud(); if (again) X.lock(); };
  M.leave = () => { if (net) net.close(); location.reload(); };

  $('hmap').addEventListener('pointerdown', e => { e.stopPropagation(); M.mapClick(e); });
  $('mpOpen').onclick = open; $('mpBack').onclick = () => { if (net) return M.leave(); X.show('title'); }; $('mpHost').onclick = startHost; $('mpJoin').onclick = startJoin;
  $('mpCode').onkeydown = e => { if (e.key === 'Enter') startJoin(); }; $('mpCode').oninput = e => { e.target.value = N.cleanCode(e.target.value); };
  $('lMap').replaceChildren(...[[-1, 'Surprise us'], ...S.MAPS.map((m, i) => [i, `${m.name}, ${m.floors.length} ${m.floors.length > 1 ? 'floors' : 'floor'}`])].map(([v, t]) => { const o = document.createElement('option'); o.value = v; o.textContent = t; return o; })); $('lMap').onchange = e => { room.map = Number(e.target.value); share(); };
  $('lStart').onclick = () => { X.lock(); begin(); }; for (const b of ['lLeave', 'eLeave']) $(b).onclick = M.leave;
  $('eAgain').onclick = () => { final = false; all({ k: 'lobby', ...room, playing: false, again: true }); };
  addEventListener('pagehide', () => net && net.close());
  M.debug = { room: () => room, view: () => view, latest, match: () => match, me: () => me, others, pickView };
  return M;
}
