// Connecting players. Browsers talk straight to the host's; PeerJS's free matchmaking service only introduces them.
// Nothing here runs, and nothing is contacted, until someone presses Host or Join.
import { Peer } from 'peerjs';
const VERSION = 1, PREFIX = 'own-worst-enemy-room-', LETTERS = 'BCDFGHJKLMNPQRSTVWXZ', QUIET = 15000 /* ms of silence before someone counts as gone */;
export const MAX = 4;
export const cleanName = s => String(typeof s === 'string' ? s : '').replace(/[^\p{L}\p{N} '._-]/gu, '').trim().slice(0, 14);
export const cleanCode = s => String(s || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 5);
const words = e => ({ 'peer-unavailable': 'No game has that code. Check it with the host.', network: "Can't reach the matchmaking service. Check your internet.", 'server-error': "The matchmaking service isn't answering. Try again in a minute.", 'browser-incompatible': "This browser can't play with friends. Try Chrome or Safari." })[e && e.type] || "Couldn't connect. Some school and work Wi-Fi blocks this. Try another network.";

// on: { open(code), join(id, name), leave(id), message(id, m), fail(text) }. allow() returns '' or the reason nobody can join now
export function host(on, allow) {
  const people = new Map(); let peer, tries = 0, count = 0, closed = false;
  const drop = id => { const p = people.get(id); if (!p) return; people.delete(id); try { p.c.close(); } catch (e) {} on.leave(id); };
  const open = () => {
    const code = Array.from(crypto.getRandomValues(new Uint32Array(5)), v => LETTERS[v % LETTERS.length]).join(''); let ready = false;
    peer = new Peer(PREFIX + code);
    peer.on('open', () => { ready = true; on.open(code); });
    peer.on('error', e => { if (closed) return; if (e.type === 'unavailable-id' && tries++ < 5) { peer.destroy(); return open(); } if (!ready) { closed = true; peer.destroy(); on.fail(words(e)); } });
    peer.on('disconnected', () => { if (!closed && ready && !peer.destroyed) setTimeout(() => { try { if (!closed && peer.disconnected && !peer.destroyed) peer.reconnect(); } catch (e) {} }, 3000); }); // So latecomers can still find the room
    peer.on('connection', c => {
      let id = null; const no = why => { try { c.send({ k: 'no', why }); } catch (e) {} setTimeout(() => c.close(), 800); }, early = setTimeout(() => { if (!id) c.close(); }, 15000);
      c.on('data', m => {
        if (!m || typeof m !== 'object') return;
        if (!id) {
          if (m.k !== 'hello') return; if (m.v !== VERSION) return no('Your games are different versions. Both of you should refresh the page.');
          const why = people.size >= MAX - 1 ? 'That game is full.' : allow(); if (why) return no(why);
          clearTimeout(early); id = 'p' + ++count; people.set(id, { c, heard: performance.now(), n: 0 }); c.send({ k: 'hi', id }); on.join(id, cleanName(m.name) || 'Player ' + (count + 1)); return;
        }
        const p = people.get(id); if (!p) return; p.heard = performance.now(); if (++p.n > 150) return; // Far more than the game ever sends in a second
        if (m.k !== 'ping') on.message(id, m);
      });
      c.on('close', () => id && drop(id)); c.on('error', () => id && drop(id));
    });
  };
  open();
  const beat = setInterval(() => { const now = performance.now(); for (const [id, p] of people) { p.n = 0; if (now - p.heard > QUIET) drop(id); } send({ k: 'ping' }); }, 1000);
  const send = m => { for (const p of people.values()) if (p.c.open && !(m.k === 's' && p.c.dataChannel && p.c.dataChannel.bufferedAmount > 2e5)) p.c.send(m); }; // A slow connection skips updates instead of falling behind
  return { send, close() { closed = true; clearInterval(beat); peer.destroy(); } };
}
// on: { open(id), message(m), fail(text), lost() }
export function join(code, name, on) {
  let id = null, over = false, heard = performance.now(), c; const peer = new Peer();
  const end = (f, ...a) => { if (over) return; over = true; clearInterval(beat); clearTimeout(limit); peer.destroy(); f(...a); };
  const limit = setTimeout(() => end(on.fail, words()), 20000);
  const beat = setInterval(() => { if (!id) return; if (performance.now() - heard > QUIET) return end(on.lost); c.send({ k: 'ping' }); }, 1000);
  peer.on('error', e => { if (!id) end(on.fail, words(e)); });
  peer.on('open', () => {
    c = peer.connect(PREFIX + code, { reliable: true });
    c.on('open', () => c.send({ k: 'hello', v: VERSION, name }));
    c.on('data', m => { heard = performance.now(); if (!m || typeof m !== 'object') return; if (m.k === 'no') return end(on.fail, String(m.why).slice(0, 120)); if (m.k === 'hi') { id = m.id; clearTimeout(limit); return on.open(id); } if (id && m.k !== 'ping') on.message(m); });
    c.on('close', () => id ? end(on.lost) : end(on.fail, words()));
  });
  return { send(m) { if (c && c.open) c.send(m); }, close() { end(() => {}); } };
}
