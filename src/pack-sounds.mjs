// Cuts the recordings into game sounds. usage: node pack-sounds.mjs <folder of 44.1 kHz stereo 16-bit <freesound id>.wav> <assets folder>
// Uses macOS afconvert for AAC. Sources are listed in CREDITS.txt.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
const [, , IN, OUT] = process.argv, SR = 44100, tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'owe-')), all = {};
function read(id) { const b = fs.readFileSync(path.join(IN, id + '.wav')); let o = 12, n; for (;;) { n = b.readUInt32LE(o + 4); if (b.toString('latin1', o, o + 4) === 'data') break; o += 8 + n + (n & 1); } o += 8; const N = Math.min(n, b.length - o) >> 2, c = [new Float32Array(N), new Float32Array(N)]; for (let i = 0; i < N; i++) for (let k = 0; k < 2; k++) c[k][i] = b.readInt16LE(o + i * 4 + k * 2) / 32768; return c; }
const mono = c => [c[0].map((v, i) => (v + c[1][i]) / 2)];
function highpass(c, f) { // Two passes of a Butterworth filter, to remove hum and handling noise
  const w = 2 * Math.PI * f / SR, a = Math.sin(w) / 1.414, cs = Math.cos(w), a0 = 1 + a, b0 = (1 + cs) / 2 / a0, b1 = -(1 + cs) / a0, a1 = -2 * cs / a0, a2 = (1 - a) / a0;
  return c.map(d => { for (let p = 0; p < 2; p++) { const o = new Float32Array(d.length); let x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let i = 0; i < d.length; i++) { const x = d[i], y = b0 * x + b1 * x1 + b0 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; o[i] = y; } d = o; } return d; });
}
const cut = (c, a, b, fi = .004, fo = .15) => { const s = Math.max(0, Math.round(a * SR)), e = Math.min(c[0].length, Math.round(b * SR)), n = e - s; return c.map(d => d.slice(s, e).map((v, i) => v * Math.min(1, i / (fi * SR)) * Math.min(1, (n - i) / (fo * SR)) ** 1.5)); };
const gain = (c, g) => c.map(d => d.map(v => v * g)), peak = c => Math.max(...c.map(d => d.reduce((m, v) => Math.max(m, Math.abs(v)), 0))), rms = c => Math.sqrt(c[0].reduce((s, v) => s + v * v, 0) / c[0].length);
const level = (c, p = .9) => gain(c, p / peak(c));
function loop(c, a, len, fade = 2) { // Crossfades the end into the start, then repeats a little so encoder padding can't cause a gap
  const s = Math.round(a * SR), n = Math.round(len * SR), f = Math.round(fade * SR), x = Math.round(.4 * SR);
  return c.map(d => { const o = new Float32Array(n + x); for (let i = 0; i < n + x; i++) { const j = i % n; let v = d[s + j]; if (j < f) { const t = j / f; v = v * Math.sqrt(t) + d[s + n + j] * Math.sqrt(1 - t); } o[i] = v; } return o; });
}
function hits(c, count, gap, len, pre = .012) { // Finds the clearest separate hits, such as single footsteps
  const d = c[0], w = Math.round(.005 * SR), e = []; for (let i = 0; i + w < d.length; i += w) { let m = 0; for (let k = 0; k < w; k++) m = Math.max(m, Math.abs(d[i + k])); e.push(m); }
  const on = []; for (let i = 4; i < e.length; i++) { const before = Math.max(e[i - 2], e[i - 3], e[i - 4]); if (e[i] > before * 3 && e[i] > .02 * peak(c)) { const t = i * w / SR; if (!on.length || t - on[on.length - 1].t > .14) on.push({ t, p: Math.max(...e.slice(i, i + 12)) }); } }
  const good = on.filter((o, i) => (!on[i + 1] || on[i + 1].t - o.t > gap) && o.t + len < d.length / SR).sort((a, b) => b.p - a.p), mid = good[Math.floor(Math.min(good.length, count * 2) / 2)]?.p || 1;
  const pick = good.filter(o => o.p < mid * 2.6).slice(0, count); console.log('  hits found', on.length, 'used', pick.map(o => o.t.toFixed(2)).join(' ')); return pick.map(o => level(cut(c, o.t - pre, o.t + len, .004, len * .6)));
}
function save(name, c, kbps = 96) {
  const n = c[0].length, ch = c.length, h = Buffer.alloc(44 + n * ch * 2); h.write('RIFF', 0); h.writeUInt32LE(36 + n * ch * 2, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(ch, 22); h.writeUInt32LE(SR, 24); h.writeUInt32LE(SR * ch * 2, 28); h.writeUInt16LE(ch * 2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(n * ch * 2, 40);
  for (let i = 0; i < n; i++) for (let k = 0; k < ch; k++) h.writeInt16LE(Math.max(-1, Math.min(1, c[k][i])) * 32767, 44 + (i * ch + k) * 2);
  const w = path.join(tmp, name + '.wav'), m = path.join(tmp, name + '.m4a'); fs.writeFileSync(w, h); execFileSync('afconvert', ['-f', 'm4af', '-d', 'aac', '-b', String(kbps * 1000), w, m]); all[name] = fs.readFileSync(m).toString('base64'); if (process.env.KEEP) { fs.copyFileSync(w, path.join(process.env.KEEP, name + '.wav')); }
}
const many = (name, list, k) => list.forEach((c, i) => save(name + i, c, k));
many('guard', hits(highpass(mono(read(118985)), 110), 6, .4, .42), 80);
many('step', hits(highpass(mono(read(170506)), 70), 8, .3, .26), 80);
many('near', [[840628, .5, 13.8], [264826, 7.3, 21], [87963, .3, 13.5]].map(([i, a, b]) => level(cut(highpass(read(i), 24), a, b, .01, 4))), 128);
many('far', [[581125, 3.6, 13.5], [486557, 4, 17], [577315, 1, 16]].map(([i, a, b]) => level(cut(highpass(read(i), 24), a, b, .6, 5))), 96);
const steady = c => gain(c, .1 / rms(c));
save('rain', steady(loop(highpass(read(242889), 60), 1, 22)), 112); save('pane', steady(loop(highpass(read(243781), 260), 12, 16)), 112); save('hum', steady(loop(highpass(read(803970), 30), 27, 24, 4)), 80);
many('tick', hits(highpass(mono(read(125968)), 180), 4, .3, .3), 80);
many('creak', [level(cut(highpass(mono(read(502505)), 90), 0, .95)), level(cut(highpass(mono(read(502504)), 90), .03, .85)), level(cut(highpass(mono(read(502511)), 90), .05, 1.1)), level(cut(highpass(mono(read(680116)), 90), 4.4, 5.5))], 80);
many('cough', [[804885, .42, 2], [852787, 1.9, 3.4], [743358, .05, 1.6]].map(([i, a, b]) => level(cut(highpass(mono(read(i)), 80), a, b))), 80);
{ const c = mono(read(688735)); save('heart', level(cut(c, 1.2, 2.1, .01, .2)), 80); }
{ const c = highpass(mono(read(410360)), 90); save('click0', level(cut(c, 0, .12, .0005, .05)), 80); save('click1', level(cut(highpass(mono(read(770346)), 90), .17, .33, .002, .08)), 80); }
{ const a = level(cut(highpass(read(332602), 35), .05, 1.35, .002, .5)), b = level(cut(highpass(read(676004), 120), 1.05, 4.2, .01, 2.4), .5), n = Math.round(.12 * SR), o = [0, 1].map(k => { const d = new Float32Array(b[0].length + n); a[k].forEach((v, i) => { d[i] += v; }); b[k].forEach((v, i) => { d[i + n] += v; }); return d; }); save('smoke', level(o), 112); }
save('door', level(cut(highpass(read(473797), 40), 3.88, 5.25, .01, .3)), 112); save('cloth', level(cut(highpass(read(789038), 80), 0, .47, .005, .1)), 80);
{ const c = highpass(read(625234), 180); save('win', level(cut(c, .04, 2.6, .002, 1.2)), 112); save('lose', level(cut(c, 5.7, 9.5, .01, 1.2)), 112); }
save('goggles', level(cut(highpass(mono(read(818509)), 120), 0, 1.9, .002, 1.2)), 80);
save('dread', level(cut(highpass(read(540213), 50), 0, 3.6, .002, 2)), 112); save('piano', level(cut(highpass(read(578362), 35), .08, 2.3, .001, .8)), 112); save('gasp', level(cut(highpass(mono(read(271245)), 120), 0, .57, .005, .1)), 80);
save('music', level(cut(highpass(read(171046), 170), 1.4, 35.5, .02, 1.5), .8), 112);
const js = 'window.OWE_SOUNDS=' + JSON.stringify(all) + ';'; fs.writeFileSync(path.join(OUT, 'sounds.js'), js); fs.rmSync(tmp, { recursive: true }); console.log(Object.keys(all).length, 'sounds', (js.length / 1e6).toFixed(1) + ' MB');
