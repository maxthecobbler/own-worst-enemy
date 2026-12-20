// Plays the recordings in assets/sounds.js. Guards, clocks and creaks are positioned in 3D.
let ac = null, master, verb, dry, muted = false, rain, pane, hum, tune;
const bank = {}, last = {};
// Unpacked while the game loads, before the browser allows any sound
export async function load() {
  const O = window.OfflineAudioContext || window.webkitOfflineAudioContext, src = window.OWE_SOUNDS || {}; if (!O) return;
  const oc = new O(2, 44100, 44100);
  await Promise.all(Object.keys(src).map(async name => {
    try {
      const s = atob(src[name]), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
      bank[name] = await new Promise((ok, no) => { const p = oc.decodeAudioData(u.buffer, ok, no); if (p && p.catch) p.catch(no); });
    } catch (e) { console.warn('Sound skipped: ' + name); }
  }));
  window.OWE_SOUNDS = null;
}
export function start() {
  try {
    if (!ac) {
      ac = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 0.06 }); // A slightly bigger buffer, so a busy computer doesn't cause gaps
      const comp = ac.createDynamicsCompressor(); comp.threshold.value = -9; comp.knee.value = 8; comp.ratio.value = 10; comp.attack.value = .004; comp.release.value = .18; comp.connect(ac.destination); // Only catches the loudest peaks
      master = ac.createGain(); master.gain.value = muted ? 0 : 0.9; master.connect(comp);
      dry = ac.createGain(); dry.connect(master);
      verb = ac.createConvolver(); const wet = ac.createGain(); wet.gain.value = 0.5; verb.connect(wet); wet.connect(master); // The echo of a big stone room
      const len = Math.floor(ac.sampleRate * 2.2), ir = ac.createBuffer(2, len, ac.sampleRate);
      for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let lp = 0; for (let i = 0; i < len; i++) { const t = i / len; lp += ((Math.random() * 2 - 1) - lp) * (0.7 - t * 0.6); d[i] = lp * Math.pow(1 - t, 3.4); } }
      verb.buffer = ir;
      rain = bed('rain', .16); pane = bed('pane', 0); hum = bed('hum', .05); tune = bed('music', 0, true);
    }
    if (ac.state !== 'running') ac.resume();
  } catch (e) { ac = null; }
}
export const wake = () => { if (ac && ac.state !== 'running') ac.resume(); };
export const suspend = () => ac && ac.suspend();
export function mute(v) { muted = v; if (ac) master.gain.setTargetAtTime(v ? 0 : 0.9, ac.currentTime, 0.03); }
export const isMuted = () => muted;
const live = () => ac && ac.state === 'running';
function bed(name, vol, whole) { // A sound that loops for ever. The recording repeats its first moments at the end, so the join is silent
  const g = ac.createGain(); g.gain.value = vol; g.connect(master); if (!bank[name]) return g;
  const s = ac.createBufferSource(); s.buffer = bank[name]; s.loop = true; if (!whole) { s.loopStart = .15; s.loopEnd = .15 + { rain: 22, pane: 16, hum: 24 }[name]; } s.connect(g); s.start(0, whole ? 0 : .15 + Math.random() * 10); return g;
}
let ambientAt = -1, music_ = null;
export function ambient(nearWindow, tension) {
  if (!live() || ac.currentTime - ambientAt < .1) return; ambientAt = ac.currentTime; const t = ac.currentTime;
  rain.gain.setTargetAtTime(.13 + .1 * nearWindow, t, .4); pane.gain.setTargetAtTime(.13 * nearWindow * nearWindow, t, .4); hum.gain.setTargetAtTime(.05 + .13 * tension, t, .7);
}
export function music(on) { if (!live() || music_ === on) return; music_ = on; tune.gain.cancelScheduledValues(ac.currentTime); tune.gain.setTargetAtTime(on ? .3 : 0, ac.currentTime, on ? .6 : .35); }
let heardAt = -1, heard = [9e9, 0, 0, 0, 0];
export function listener(x, y, z, fx, fz) {
  if (!ac) return;
  const l = ac.listener, t = ac.currentTime, now = [x, y, z, fx, fz];
  if (t - heardAt < .05 || now.every((v, i) => Math.abs(v - heard[i]) < .004)) return; heardAt = t; heard = now;
  if (l.positionX) { for (const [p, v] of [[l.positionX, x], [l.positionY, y], [l.positionZ, z], [l.forwardX, fx], [l.forwardY, 0], [l.forwardZ, fz]]) { p.cancelScheduledValues(t); p.setTargetAtTime(v, t, 0.03); } }
  else { l.setPosition(x, y, z); l.setOrientation(fx, 0, fz, 0, 1, 0); }
}
// name: one recording, or the start of a numbered set, which never plays the same one twice in a row
function play(name, vol, { pos = null, cutoff = 0, wet = .4, rate = 1, vary = 0, delay = 0, fade = 0 } = {}) {
  if (!live()) return;
  if (!bank[name]) { let n = 0; while (bank[name + n]) n++; if (!n) return; let k = Math.floor(Math.random() * n); if (n > 1 && k === last[name]) k = (k + 1) % n; last[name] = k; name += k; }
  const s = ac.createBufferSource(), g = ac.createGain(), w = ac.createGain(), t = ac.currentTime + delay; s.buffer = bank[name]; s.playbackRate.value = rate * (1 + (Math.random() * 2 - 1) * vary); g.gain.value = vol; w.gain.value = wet; s.connect(g); let end = g;
  if (cutoff) { const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cutoff; f.Q.value = .5; end.connect(f); end = f; }
  if (pos) { const p = ac.createPanner(); p.panningModel = 'HRTF'; p.refDistance = 1.6; p.rolloffFactor = 1.1; p.setPosition(pos.x, pos.y ?? 1, pos.z); end.connect(p); end = p; }
  if (fade) { g.gain.setValueAtTime(vol, t); g.gain.linearRampToValueAtTime(0, t + fade); s.start(t); s.stop(t + fade); } else s.start(t);
  end.connect(dry); end.connect(w); w.connect(verb);
  s.onended = () => setTimeout(() => { end.disconnect(); w.disconnect(); g.disconnect(); }, 300);
}
export function step(pos, muffled, loud) {
  if (pos) play('guard', 1.15 * loud, { pos, cutoff: muffled ? 650 : 0, wet: .55, vary: .06 }); // Leather shoes on marble
  else play('step', loud * .9, { cutoff: loud > .2 ? 0 : 3200, wet: .22, vary: .07 }); // Your own sneakers
}
export const tick = (pos, muffled, tock) => play(tock ? 'tick1' : 'tick0', .4, { pos, cutoff: muffled ? 800 : 0, wet: .4 });
export const creak = pos => play('creak', .75, { pos, wet: .9, rate: .85, vary: .12 });
export function thunder(power, delay) { // power .45 (far) to 1 (right overhead). Heard through the walls and the roof
  const close = power > .74; play(close ? 'near' : 'far', close ? .5 + .45 * (power - .7) / .3 : .08 + .3 * power, { cutoff: close ? 2500 + (power - .74) * 36000 : 1800, wet: .2, vary: .06, delay });
}
export const heart = v => play('heart', v * .42, { wet: .05, vary: .02 });
export const spotted = () => play('dread', .3, { wet: .4, fade: 1.6 });
export const click = () => { play('click0', .5, { wet: .12 }); play('click1', .3, { wet: .12, delay: .09 }); };
export const grab = () => { play('cloth', .45, { wet: .15 }); play('win', .4, { wet: .6, delay: .12 }); };
export const door = () => play('door', .45, { wet: .8 });
export const escape = () => door();
export const smoke = () => play('smoke', .6, { wet: .35 });
export const goggles = on => on ? play('goggles', .3, { wet: .1, cutoff: 6000 }) : play('click1', .5, { wet: .1, rate: .8 });
export const cough = pos => play('cough', 1.1, { pos, wet: .4, vary: .05 });
export function sting(soft) {
  if (soft) { play('lose', .4, { wet: .6, rate: .84 }); return; }
  play('piano', .95, { wet: .6 }); play('dread', .6, { wet: .6, rate: .7 }); play('gasp', .5, { wet: .2, delay: .06 });
}

export const beep = (pos, muffled) => { for (const delay of [0, .16]) play('tick1', .9, { pos, cutoff: muffled ? 900 : 0, wet: .3, rate: 2.6, delay }); }; // A camera noticing you
