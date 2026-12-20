// Builds the museum: rooms, panelling, mouldings, windows with rain, paintings and exhibits.
import * as THREE from 'three';
import { COLS, ROWS, T, DOORS, tile, solid, mid, posts, castRay } from './sim.js';
import { textures, prop, paintingsInfo } from './assets.js';

export const H = 5.2, HP = 3.5, HPIER = 3.1;
const DADO = 1.15;
const gap = (c, r) => !solid(c, r) && (r === 5 || r === 9 || c === 7 || c === 16) && !(r >= 6 && r <= 8);
export const roomOf = (c, r) => r >= 5 && r <= 9 ? 6 : (r < 5 ? 0 : 3) + (c <= 7 ? 0 : c < 16 ? 1 : 2);
export const uniforms = { time: { value: 0 }, flash: { value: 0 }, gaze: { value: new THREE.Vector2() } };
const rnd = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();

/* Geometry gathered per material, so the whole building is only a few draw calls */
class Bucket {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.i = []; }
  quad(a, b, c, d, n, ua, ub, uc, ud, col = [1, 1, 1, 1]) {
    const k = this.p.length / 3;
    this.p.push(...a, ...b, ...c, ...d);
    for (let j = 0; j < 4; j++) { this.n.push(...n); this.c.push(col[j], col[j], col[j]); }
    this.u.push(...ua, ...ub, ...uc, ...ud);
    this.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  mesh(mat) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setIndex(this.i);
    const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true;
    return m;
  }
}
const B = {};
const bucket = n => B[n] || (B[n] = new Bucket());

/* An edge is one tile-wide stretch of wall seen from a floor tile.
   s runs left to right, y up, k out of the wall into the room. */
function edge(c, r, d) {
  const rx = -d[1], rz = d[0], ox = mid(c) + d[0] * T / 2 - rx * T / 2, oz = mid(r) + d[1] * T / 2 - rz * T / 2;
  return {
    c, r, d, right: [rx, rz], n: [-d[0], 0, -d[1]],
    along: ox * rx + oz * rz,
    at: (s, y, k = 0) => [ox + rx * s - d[0] * k, y, oz + rz * s - d[1] * k],
    face: Math.atan2(-d[0], -d[1])
  };
}
function vec(E, s, y, k) { return [E.right[0] * s - E.d[0] * k, y, E.right[1] * s - E.d[1] * k]; }
function corner(E, side, test) { // +1: wall turns away, -1: wall turns towards us, 0: wall carries on
  const c = E.c + E.right[0] * side, r = E.r + E.right[1] * side;
  if (test(c, r)) return -1;
  return test(c + E.d[0], r + E.d[1]) ? 0 : 1;
}
// Sweeps a moulding profile [[k, y], ...] (top to bottom) along an edge with mitred corners
function strip(mat, E, profile, test, uv = 1) {
  const L = corner(E, -1, test), R = corner(E, 1, test), b = bucket(mat);
  for (let i = 0; i < profile.length - 1; i++) {
    const [k1, y1] = profile[i], [k0, y0] = profile[i + 1], dy = y1 - y0, dk = k1 - k0, len = Math.hypot(dy, dk) || 1;
    const n = vec(E, 0, -dk / len, dy / len);
    const s = (k, e) => e < 0 ? -L * k : T + R * k, u = k => E.along + k;
    b.quad(E.at(s(k0, -1), y0, k0), E.at(s(k0, 1), y0, k0), E.at(s(k1, 1), y1, k1), E.at(s(k1, -1), y1, k1), n,
      [u(s(k0, -1)) * uv, y0 * uv], [u(s(k0, 1)) * uv, y0 * uv], [u(s(k1, 1)) * uv, y1 * uv], [u(s(k1, -1)) * uv, y1 * uv]);
  }
}
// Flat wall area, split up so corners and ceilings can be shaded darker
function wall(mat, E, s0, s1, y0, y1, k, uv, top, test) {
  const L = corner(E, -1, test), R = corner(E, 1, test), b = bucket(mat);
  const nx = Math.max(1, Math.ceil((s1 - s0) / 0.5)), ny = Math.max(1, Math.ceil((y1 - y0) / 0.7));
  const ao = (s, y) => (1 - 0.5 * Math.exp(-Math.max(0, top - y) * 1.7)) * (L < 0 ? 1 - 0.45 * Math.exp(-s * 2.6) : 1) * (R < 0 ? 1 - 0.45 * Math.exp(-(T - s) * 2.6) : 1);
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
    const a = s0 + (s1 - s0) * i / nx, c = s0 + (s1 - s0) * (i + 1) / nx, e = y0 + (y1 - y0) * j / ny, f = y0 + (y1 - y0) * (j + 1) / ny;
    b.quad(E.at(a, e, k), E.at(c, e, k), E.at(c, f, k), E.at(a, f, k), E.n, uv(E.along + a, e), uv(E.along + c, e), uv(E.along + c, f), uv(E.along + a, f), [ao(a, e), ao(c, e), ao(c, f), ao(a, f)]);
  }
}
function box(mat, E, s0, s1, y0, y1, k0, k1, uv = 1, shade = 1) {
  const b = bucket(mat), P = E.at, c = [shade, shade, shade, shade], U = (x, y) => [x * uv, y * uv], a = E.along;
  b.quad(P(s0, y0, k1), P(s1, y0, k1), P(s1, y1, k1), P(s0, y1, k1), E.n, U(a + s0, y0), U(a + s1, y0), U(a + s1, y1), U(a + s0, y1), c);
  b.quad(P(s0, y0, k0), P(s0, y0, k1), P(s0, y1, k1), P(s0, y1, k0), vec(E, -1, 0, 0), U(k0, y0), U(k1, y0), U(k1, y1), U(k0, y1), c);
  b.quad(P(s1, y0, k1), P(s1, y0, k0), P(s1, y1, k0), P(s1, y1, k1), vec(E, 1, 0, 0), U(k1, y0), U(k0, y0), U(k0, y1), U(k1, y1), c);
  b.quad(P(s0, y1, k1), P(s1, y1, k1), P(s1, y1, k0), P(s0, y1, k0), [0, 1, 0], U(a + s0, k1), U(a + s1, k1), U(a + s1, k0), U(a + s0, k0), c);
  b.quad(P(s0, y0, k0), P(s1, y0, k0), P(s1, y0, k1), P(s0, y0, k1), [0, -1, 0], U(a + s0, k0), U(a + s1, k0), U(a + s1, k1), U(a + s0, k1), c);
}
const plain = (w, h = w) => (s, y) => [s / w, y / h];
const panelUV = (s, y) => [0.5 + (DADO - y) / DADO * 0.5, s / T]; // Panels standing upright, five to a tile
const tallPanelUV = (s, y) => [y / 2.4, s / T];

/* Where things go: [column, row, direction] of the floor tile and the wall it faces */
const N = [0, -1], S = [0, 1], Wd = [-1, 0], Ed = [1, 0];
const WINDOWS = [[1,1,N],[5,1,N],[9,1,N],[14,1,N],[18,1,N],[22,1,N],[1,13,S],[5,13,S],[9,13,S],[15,13,S],[18,13,S],[22,13,S],[1,3,Wd],[1,11,Wd],[22,3,Ed],[22,11,Ed]];
const NICHES = [ // Floor tile facing a pier, then the exhibit and its height
  [2,3,Ed,'antique_ceramic_vase_01',1.05],[4,2,Wd,'marble_bust_01',1.1],[10,4,N,'horse_statue_01',1.35],[9,2,Ed,'concrete_cat_statue',1.1],[12,2,Wd,'lion_head',1.0],
  [19,3,N,'brass_vase_01',1.0],[20,1,S,'carved_wooden_elephant',0.95],[5,8,N,'bronze_whale_statue',0.75],[6,6,S,'marble_bust_01',1.1],[17,6,S,'lion_head',1.0],[18,8,N,'ceramic_vase_02',1.0],
  [2,12,N,'bull_head',1.0],[3,10,S,'horse_statue_01',1.3],[11,11,Wd,'concrete_cat_statue',1.1],[12,12,Ed,'antique_ceramic_vase_01',1.05],[19,11,S,'mantel_clock_01',0.95],[20,13,N,'marble_bust_01',1.1]];
const PEDESTALS = [[6,1,Ed,'marble_bust_01',0.72],[6,4,Ed,'antique_ceramic_vase_01',0.7],[8,4,Wd,'brass_vase_01',0.7],[15,1,Ed,'lion_head',0.62],[17,4,Wd,'marble_bust_01',0.72],[1,6,N,'ceramic_vase_02',0.7],[22,6,N,'antique_ceramic_vase_01',0.72],
  [1,8,S,'lion_head',0.62],[22,8,S,'marble_bust_01',0.72],[6,10,Ed,'concrete_cat_statue',0.66],[8,13,Wd,'horse_statue_01',0.72],[15,13,Ed,'carved_wooden_elephant',0.6],[17,10,Wd,'bull_head',0.66],[17,13,Wd,'brass_vase_01',0.7]];
const FLOORSTANDING = [[12,6,N,'gothic_statue',2.5,0.42],[11,8,S,'gothic_statue',2.5,0.42],[8,1,Wd,'vintage_grandfather_clock_01',2.35,0.34],[17,1,Wd,'vintage_grandfather_clock_01',2.35,0.34]];
const SKYLIGHTS = [3, 9, 14, 20];
const COLUMNS = [[6,6,-1],[8,6,-1],[16,6,-1],[18,6,-1],[7,9,1],[17,9,1],[5,9,1],[19,9,1]];
export const clocks = FLOORSTANDING.slice(2).map(f => ({ x: mid(f[0]), z: mid(f[1]) }));
export const windowsAt = [];
// Scanned models are detailed, so anything without a line of sight from the camera is hidden
const culled = [];
function cullable(o, E, k = 1) { const r = E ? E.right : [1, 0]; culled.push({ o, pts: [0, -1, 1].map(i => { const p = E ? E.at(T / 2 + i, 0, k) : [o.position.x + i, 0, o.position.z]; return [p[0], p[2]]; }) }); }
export function cull(x, z) {
  for (const c of culled) c.o.visible = c.pts.some(p => { const dx = p[0] - x, dz = p[1] - z, d = Math.hypot(dx, dz); return d < 2.5 || (d < 30 && castRay(x, z, dx / d, dz / d, d) >= d); });
}

const std = o => new THREE.MeshStandardMaterial({ vertexColors: true, ...o });
function tex(name, normalScale = 1) {
  return { map: textures['t_' + name + '_col'], normalMap: textures['t_' + name + '_nor'], roughnessMap: textures['t_' + name + '_rough'], normalScale: new THREE.Vector2(normalScale, normalScale) };
}

const RAIN_GLSL = `
  uniform float time, flash; varying vec2 vUv2; varying vec3 vW;
  float h21(vec2 p){ p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
  float ns(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
  float fbm(vec2 p){ return ns(p)*.5 + ns(p*2.1)*.25 + ns(p*4.3)*.125 + ns(p*8.7)*.06; }
  // Night outside: clouds, black trees, blurred street lamps and falling rain
  vec3 outside(vec3 d, float blur){
    float az = atan(d.x, d.z), el = d.y;
    float cl = fbm(vec2(az * 3. + time * .02, el * 5.));
    vec3 c = mix(vec3(.030,.042,.066), vec3(.010,.015,.028), clamp(el * 1.6, 0., 1.)) * (.55 + cl);
    c += flash * vec3(.75,.85,1.2) * (.25 + cl * 1.1) * .8;
    float tree = .10 + .22 * fbm(vec2(az * 7., 1.)) + .10 * ns(vec2(az * 40., el * 30.));
    c = mix(c * .10, c, smoothstep(-.03 - blur, .03 + blur, el - tree));
    for (int i = 0; i < 7; i++) { float f = float(i); vec2 q = vec2(mod(az - f * .9 - .35 + 3.14159, 6.28318) - 3.14159, el + .01 - .07 * h21(vec2(f, 3.)));
      c += vec3(1., .62, .28) * exp(-dot(q, q) / (.0006 + blur * .02)) * (.9 - blur * 5.); }
    float rain = smoothstep(.72, 1., ns(vec2(az * 95. + el * 9., el * 5. + time * 17.))) + .6 * smoothstep(.75, 1., ns(vec2(az * 190. + el * 16., el * 9. + time * 23.)));
    return c + rain * (vec3(.020,.026,.036) + flash * .35);
  }
  vec3 drop(vec2 p, float t){ // Returns a refraction offset and a trail mask
    vec2 cell = vec2(7., 1.6), q = p * cell; float col = floor(q.x); q.y += t * (.22 + .3 * h21(vec2(col, 7.))) + h21(vec2(col, 1.)) * 9.;
    vec2 id = floor(q), f = fract(q) - .5; float r = h21(id + 3.7);
    float x = (r - .5) * .5 + sin(p.y * 22. + r * 40.) * .05; float y = -.3 + .18 * sin(t * (1. + r) + r * 6.28);
    vec2 a = (f - vec2(x, y)) / cell * 7.; float on = step(.35, r);
    float m = smoothstep(.17, .10, length(a * vec2(1., .8))) * on;
    float tr = smoothstep(.07, .02, abs(f.x - x)) * smoothstep(y, y + .1, f.y) * smoothstep(.5, .0, f.y) * on;
    return vec3(a * m * 4., tr);
  }
  vec2 beads(vec2 p, float t){ vec2 q = p * 26., id = floor(q), f = fract(q) - .5; float r = h21(id); vec2 o = (vec2(h21(id + 1.3), h21(id + 2.1)) - .5) * .5;
    float life = fract(t * .07 + r * 10.); vec2 a = f - o; return a * smoothstep(.26 * r, .12 * r, length(a)) * step(.45, r) * smoothstep(0., .08, life) * smoothstep(1., .6, life) * 4.; }`;
function rainGlass() {
  return new THREE.ShaderMaterial({
    uniforms: { time: uniforms.time, flash: uniforms.flash },
    vertexShader: 'varying vec2 vUv2; varying vec3 vW; void main(){ vUv2 = uv; vW = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }',
    fragmentShader: RAIN_GLSL + `
    void main(){
      vec3 d = normalize(vW - cameraPosition); vec3 a = drop(vUv2, time), b = drop(vUv2 * 1.7 + 4.3, time * 1.2); vec2 s = beads(vUv2, time);
      vec2 o = a.xy + b.xy + s; float wet = clamp(length(o) * 3. + a.z * .7 + b.z * .7, 0., 1.);
      vec3 c = outside(normalize(d + vec3(o.x, -o.y, o.x) * .55), mix(.045, .004, wet));
      c += wet * vec3(.012,.016,.024) + max(0., o.y) * vec3(.05,.07,.1) * (1. + flash * 8.);
      gl_FragColor = vec4(c * 1.5, 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` });
}
// Moonlight through a wet window, laid over the floor
function moonPool() {
  return new THREE.ShaderMaterial({
    uniforms: { time: uniforms.time, flash: uniforms.flash }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    vertexShader: 'varying vec2 vUv2; varying vec3 vW; void main(){ vUv2 = uv; vW = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: RAIN_GLSL + `
    void main(){
      vec2 u = vUv2; float soft = .02 + u.y * .05;
      float e = smoothstep(0., soft * 2., u.x) * smoothstep(1., 1. - soft * 2., u.x) * smoothstep(0., .05, u.y) * smoothstep(1., .75, u.y);
      float m = smoothstep(.0, soft, abs(u.x - .5) - .012); float g = fract(u.y * 4.); m *= smoothstep(0., soft * 2., min(g, 1. - g) - .02);
      float w = fbm(vec2(u.x * 9., u.y * 5. + time * .55)) + .5 * fbm(vec2(u.x * 22., u.y * 9. + time * 1.1)); w = .35 + 1.5 * smoothstep(.35, .85, w);
      gl_FragColor = vec4(vec3(.16,.24,.42) * e * m * w * (.10 + flash * 2.6), 1.);
    }` });
}

function labelAtlas() {
  const c = document.createElement('canvas'); c.width = 2048; c.height = 1280;
  const x = c.getContext('2d');
  x.fillStyle = '#e9e4d6'; x.fillRect(0, 0, 2048, 1280); x.fillStyle = '#1c1813';
  paintingsInfo.forEach((p, i) => {
    const X = (i % 4) * 512 + 24, Y = Math.floor(i / 4) * 160;
    const fit = (t, f, n) => { x.font = f; while (x.measureText(t).width > 462 && t.length > 4) t = t.slice(0, -2).trimEnd().replace(/…$/, '') + '…'; x.fillText(t, X, Y + n); };
    fit(p.artist || 'Unknown artist', 'bold 34px Georgia, serif', 50); fit(p.title, 'italic 30px Georgia, serif', 92); fit(p.date || '', '26px Georgia, serif', 130);
  });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
function rugTexture() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 768;
  const x = c.getContext('2d'), R = (a, f) => { x.fillStyle = f; x.fillRect(a, a, 512 - 2 * a, 768 - 2 * a); };
  R(0, '#1b1420'); R(14, '#b08d4c'); R(20, '#4a0f16'); R(72, '#b08d4c'); R(77, '#16213a'); R(104, '#b08d4c'); R(108, '#5c1019');
  const flower = (px, py, s, a, b) => { for (let k = 0; k < 8; k++) { x.save(); x.translate(px, py); x.rotate(k * Math.PI / 4); x.fillStyle = k % 2 ? a : b; x.beginPath(); x.ellipse(0, -s * .6, s * .22, s * .5, 0, 0, 7); x.fill(); x.restore(); } x.fillStyle = '#d9c48c'; x.beginPath(); x.arc(px, py, s * .18, 0, 7); x.fill(); };
  for (let i = 0; i < 9; i++) { flower(46 + i * 52.5, 46, 20, '#b08d4c', '#274063'); flower(46 + i * 52.5, 722, 20, '#b08d4c', '#274063'); }
  for (let i = 1; i < 13; i++) { flower(46, 46 + i * 52, 20, '#b08d4c', '#274063'); flower(466, 46 + i * 52, 20, '#b08d4c', '#274063'); }
  for (let j = 0; j < 9; j++) for (let i = 0; i < 5; i++) flower(140 + i * 58 + (j % 2) * 0, 152 + j * 58, 17, '#8a3a2c', '#31466b');
  x.save(); x.translate(256, 384); x.scale(1, 1.45); for (const [r, f] of [[112, '#b08d4c'], [107, '#16213a'], [84, '#b08d4c'], [80, '#6d1520']]) { x.fillStyle = f; x.beginPath(); for (let k = 0; k <= 64; k++) { const a = k / 64 * Math.PI * 2, q = r * (1 + .06 * Math.cos(a * 8)); x.lineTo(Math.cos(a) * q, Math.sin(a) * q); } x.fill(); } x.restore();
  flower(256, 384, 70, '#b08d4c', '#31466b');
  const d = x.getImageData(0, 0, 512, 768); for (let i = 0; i < d.data.length; i += 4) { const n = .82 + Math.random() * .3; d.data[i] *= n; d.data[i + 1] *= n; d.data[i + 2] *= n; } x.putImageData(d, 0, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
function signTexture(on) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 96; const x = c.getContext('2d');
  x.fillStyle = on ? '#07351d' : '#0a100d'; x.fillRect(0, 0, 256, 96); x.strokeStyle = x.fillStyle = on ? '#8dffc0' : '#25362d'; x.lineWidth = 5; x.strokeRect(6, 6, 244, 84);
  x.font = 'bold 62px Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('EXIT', 128, 51);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function buildWorld(scene) {
  const M = {
    brassy: std({ color: 0xa8823f, metalness: 0.95, roughness: 0.3 }),
    gold: std({ color: 0xc08a3c, metalness: 0.85, roughness: 0.38, normalMap: textures.t_painted_plaster_wall_nor, normalScale: new THREE.Vector2(1.6, 1.6) }),
    stone: std({ ...tex('painted_plaster_wall', 0.5), color: 0xd8d0c0, roughness: 0.75 }),
    wood: std({ ...tex('wooden_panels'), color: 0xb0a090, roughness: 0.9 }),
    trim: std({ map: textures.t_rectangular_parquet_col, color: 0x6b4130, roughness: 0.45, normalMap: textures.t_rectangular_parquet_nor, normalScale: new THREE.Vector2(0.4, 0.4) }),
    ceil: std({ ...tex('dark_paneled_wood', 1.4), color: 0xffffff }),
    plasterHall: std({ ...tex('painted_plaster_wall', 0.8), color: 0xcdbd9c }),
    frameWhite: std({ color: 0x8f8b82, roughness: 0.55 }),
    velvet: std({ color: 0x2a0d14, roughness: 1, normalMap: textures.t_velour_velvet_nor }),
    door: std({ ...tex('wooden_panels', 1.3), color: 0xffffff, roughness: 0.7 })
  };
  const tints = [[2.6, .42, .40], [.62, 1.25, 2.4], [1.9, .75, 1.9], [.65, 1.7, .85], [2.7, 1.65, .55], [.45, 1.6, 1.7]];
  tints.forEach((c, i) => { M['damask' + i] = std({ map: textures.t_floral_jacquard_col, normalMap: textures.t_floral_jacquard_nor, roughness: 0.82 }); M['damask' + i].color.setRGB(...c); });
  const fl = (n, color, rough, ns = 0.6) => std({ ...tex(n, ns), color, roughness: rough });
  const FM = [['herringbone_parquet', 0xd8b090, .55, 2.2], ['rectangular_parquet', 0xc09a78, .5, 2.4], ['marble_01', 0xe8e0d4, .42, 2.5], ['rectangular_parquet', 0xa07858, .5, 2.4], ['marble_01', 0xcfc4b4, .42, 2.5], ['herringbone_parquet', 0xb08a70, .5, 2.2], ['floor_tiles_06', 0xffffff, .36, 2.5]];
  FM.forEach((f, i) => { M['floor' + i] = fl(f[0], f[1], f[2]); });
  M.sill = fl('marble_01', 0xbab4aa, .5); M.floorGap = fl('marble_01', 0x8f8a84, .4);

  const high = (c, r) => tile(c, r) === '#' || gap(c, r), low = (c, r) => solid(c, r), pier = (c, r) => solid(c, r);
  const taken = new Set(), key = (c, r, d) => c + ',' + r + ',' + d, find = (L, c, r, d) => L.find(w => w[0] === c && w[1] === r && w[2][0] === d[0] && w[2][1] === d[1]);
  const glass = new Bucket(), pool = new Bucket(), free = [];
  const CROWN = [[0.30, H], [0.30, H - .07], [0.24, H - .10], [0.16, H - .20], [0.10, H - .26], [0.06, H - .36], [0.035, H - .38], [0.035, H - .42], [0, H - .44]];
  const CROWNP = CROWN.map(([k, y]) => [k * .8, y - H + HPIER]);
  const BASE = [[0.03, .24], [0.055, .20], [0.065, .03], [0.065, 0]], RAIL = [[0, DADO + .05], [0.075, DADO + .035], [0.08, DADO], [0.045, DADO - .03], [0.03, DADO - .05]];

  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    if (solid(c, r)) continue;
    const g = gap(c, r), room = roomOf(c, r), x0 = c * T, z0 = r * T, top = g ? HP : H;
    // Floor and ceiling, shaded towards the walls
    const near = (x, z, test) => { let d = 9; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) if (test(c + a, r + b)) { const px = Math.max((c + a) * T, Math.min(x, (c + a + 1) * T)), pz = Math.max((r + b) * T, Math.min(z, (r + b + 1) * T)); d = Math.min(d, Math.hypot(x - px, z - pz)); } return d; };
    const sky = r === 7 && SKYLIGHTS.includes(c), q = 5, f = FM[room], fb = bucket(g ? 'floorGap' : 'floor' + room), cb = bucket(g ? 'wood' : 'ceil');
    for (let i = 0; i < q; i++) for (let j = 0; j < q; j++) {
      const a = x0 + T * i / q, b = x0 + T * (i + 1) / q, u = z0 + T * j / q, v = z0 + T * (j + 1) / q, s = f[3];
      const ao = (x, z) => 1 - 0.55 * Math.exp(-near(x, z, low) * 3), ac = (x, z) => 1 - 0.6 * Math.exp(-near(x, z, g ? low : high) * 1.6);
      fb.quad([a, 0, v], [b, 0, v], [b, 0, u], [a, 0, u], [0, 1, 0], [a / s, -v / s], [b / s, -v / s], [b / s, -u / s], [a / s, -u / s], [ao(a, v), ao(b, v), ao(b, u), ao(a, u)]);
      if (!sky) cb.quad([a, top, u], [b, top, u], [b, top, v], [a, top, v], [0, -1, 0], [a / 2.5, u / 2.5], [b / 2.5, u / 2.5], [b / 2.5, v / 2.5], [a / 2.5, v / 2.5], [ac(a, u), ac(b, u), ac(b, v), ac(a, v)]);
    }
    if (sky) {
      const y = H + .7, i = .25;
      for (const d of [N, S, Wd, Ed]) { const E = edge(c, r, d); wall('stone', E, 0, T, H, y, 0, plain(2), y + 1, () => false); box('frameWhite', E, 0, T, H - .05, H + .06, 0, i * .6); }
      glass.quad([x0, y, z0], [x0 + T, y, z0], [x0 + T, y, z0 + T], [x0, y, z0 + T], [0, -1, 0], [x0, z0], [x0 + T, z0], [x0 + T, z0 + T], [x0, z0 + T]);
      const E = edge(c, r, N); for (let k = 1; k < 4; k++) { box('frameWhite', E, k * T / 4 - .03, k * T / 4 + .03, y - .08, y - .01, 0, T); }
      box('frameWhite', E, 0, T, y - .08, y - .01, T / 2 - .03, T / 2 + .03);
      pool.quad([x0, .012, z0 + T], [x0 + T, .012, z0 + T], [x0 + T, .012, z0], [x0, .012, z0], [0, 1, 0], [0, .72], [1, .72], [1, .03], [0, .03]);
    }
    for (const d of [N, S, Wd, Ed]) {
      const c2 = c + d[0], r2 = r + d[1], E = edge(c, r, d);
      if (!solid(c2, r2)) {
        if (g || !gap(c2, r2)) continue;
        // Wall above an archway, with a stone surround
        wall(room === 6 ? 'plasterHall' : 'damask' + room, E, 0, T, HP, H, 0, room === 6 ? plain(3) : plain(1.1, 1.65), H, high);
        strip('stone', E, CROWN, high, .5);
        const L = !gap(c2 - E.right[0], r2 - E.right[1]), R = !gap(c2 + E.right[0], r2 + E.right[1]);
        box('stone', E, L ? -.26 : 0, R ? T + .26 : T, HP - .02, HP + .30, 0, .10, .5); box('stone', E, L ? -.32 : 0, R ? T + .32 : T, HP + .30, HP + .38, 0, .15, .5);
        for (const [yes, a] of [[L, -.26], [R, T]]) if (yes) { box('stone', E, a, a + .26, 0, HP, 0, .09, .5); box('stone', E, a - .03, a + .29, 0, .34, 0, .13, .5); }
        continue;
      }
      const isPier = tile(c2, r2) === 'o';
      if (g) { wall('wood', E, 0, T, 0, HP, 0, tallPanelUV, HP, low); strip('trim', E, BASE, low); strip('stone', E, [[.12, HP], [.10, HP - .08], [0, HP - .14]], low, .5); continue; }
      const t = isPier ? HPIER : H, test = isPier ? pier : high;
      const mat = isPier ? 'damask' + (room === 6 ? 0 : (room + 2) % 6) : room === 6 ? 'plasterHall' : 'damask' + room, uv = mat === 'plasterHall' ? plain(3) : plain(1.1, 1.65);
      const dado = [corner(E, -1, low) * -.03, T + corner(E, 1, low) * .03]; // Panelling meets at the corners
      const win = find(WINDOWS, c, r, d), niche = find(NICHES, c, r, d);
      strip('stone', E, isPier ? CROWNP : CROWN, test, .5);
      strip('trim', E, BASE, low);
      if (niche) {
        const a = .5, b = T - .5, y0 = .95, y1 = 2.6, dep = .85;
        wall('wood', E, ...dado, 0, y0 - .1, .03, panelUV, t, low); box('sill', E, a - .12, b + .12, y0 - .1, y0, 0, .10, .5);
        wall(mat, E, 0, a, y0 - .1, t, 0, uv, t, test); wall(mat, E, b, T, y0 - .1, t, 0, uv, t, test); wall(mat, E, a, b, y1, t, 0, uv, t, test);
        const V = bucket('velvet'), P = E.at, sh = [.35, .35, 1, 1];
        V.quad(P(a, y0, -dep), P(b, y0, -dep), P(b, y1, -dep), P(a, y1, -dep), E.n, [0, 0], [1, 0], [1, 1], [0, 1], [.5, .5, .7, .7]);
        V.quad(P(a, y0, 0), P(a, y0, -dep), P(a, y1, -dep), P(a, y1, 0), vec(E, 1, 0, 0), [0, 0], [1, 0], [1, 1], [0, 1], sh);
        V.quad(P(b, y0, -dep), P(b, y0, 0), P(b, y1, 0), P(b, y1, -dep), vec(E, -1, 0, 0), [0, 0], [1, 0], [1, 1], [0, 1], sh);
        V.quad(P(a, y1, -dep), P(b, y1, -dep), P(b, y1, 0), P(a, y1, 0), [0, -1, 0], [0, 0], [1, 0], [1, 1], [0, 1], sh);
        bucket('sill').quad(P(a, y0, 0), P(b, y0, 0), P(b, y0, -dep), P(a, y0, -dep), [0, 1, 0], [0, 0], [.6, 0], [.6, .4], [0, .4]);
        for (const [s0, s1, q0, q1] of [[a - .1, a, y0, y1 + .1], [b, b + .1, y0, y1 + .1], [a, b, y1, y1 + .1]]) box('brassy', E, s0, s1, q0, q1, 0, .05);
        bucket('pane').quad(P(a, y0, -.02), P(b, y0, -.02), P(b, y1, -.02), P(a, y1, -.02), E.n, [0, 0], [1, 0], [1, 1], [0, 1]);
        const o = prop(niche[3], niche[4], 'y'), w = Math.max(o.userData.size.x, o.userData.size.z * 1.5); if (w > 1.2) o.scale.setScalar(1.2 / w);
        o.position.set(...P(T / 2, y0, -.44)); o.rotation.y = E.face + (rnd() - .5) * .4; scene.add(o); cullable(o, E);
        taken.add(key(c, r, d)); continue;
      }
      wall('wood', E, ...dado, 0, DADO, .03, panelUV, t, low); strip('trim', E, RAIL, low);
      if (win) {
        const a = .5, b = 2, y0 = 1.35, y1 = 4.35, dep = .34, P = E.at;
        wall(mat, E, 0, T, DADO, y0, 0, uv, t, test); wall(mat, E, 0, a, y0, t, 0, uv, t, test); wall(mat, E, b, T, y0, t, 0, uv, t, test); wall(mat, E, a, b, y1, t, 0, uv, t, test);
        const V = bucket('stone');
        V.quad(P(a, y0, 0), P(a, y0, -dep), P(a, y1, -dep), P(a, y1, 0), vec(E, 1, 0, 0), [0, 0], [.2, 0], [.2, 1.5], [0, 1.5]); V.quad(P(b, y0, -dep), P(b, y0, 0), P(b, y1, 0), P(b, y1, -dep), vec(E, -1, 0, 0), [0, 0], [.2, 0], [.2, 1.5], [0, 1.5]);
        V.quad(P(a, y1, -dep), P(b, y1, -dep), P(b, y1, 0), P(a, y1, 0), [0, -1, 0], [0, 0], [1, 0], [1, .2], [0, .2]); box('sill', E, a - .14, b + .14, y0 - .07, y0, -dep, .16, .5);
        for (const [s0, s1, q0, q1] of [[a - .13, a, y0, y1 + .13], [b, b + .13, y0, y1 + .13], [a, b, y1, y1 + .13]]) box('trim', E, s0, s1, q0, q1, 0, .06);
        box('trim', E, a - .2, b + .2, y1 + .13, y1 + .2, 0, .12);
        for (const s of [a, T / 2 - .03, b - .06]) box('frameWhite', E, s, s + .06, y0, y1, -dep, -dep + .07);
        for (let k = 0; k <= 4; k++) { const y = y0 + (y1 - y0 - .05) * k / 4; box('frameWhite', E, a, b, y, y + .05, -dep, -dep + .06); }
        glass.quad(P(a, y0, -dep + .01), P(b, y0, -dep + .01), P(b, y1, -dep + .01), P(a, y1, -dep + .01), E.n, [a + c + r, y0], [b + c + r, y0], [b + c + r, y1], [a + c + r, y1]);
        const m = E.at(T / 2, 0, .1), far = Math.min(4.2, castRay(m[0], m[2], -d[0], -d[1], 4.2)) - .1;
        pool.quad(P(a - .1, .012, .25), P(b + .1, .012, .25), P(b + .45, .012, far), P(a - .45, .012, far), [0, 1, 0], [0, 0], [1, 0], [1, 1], [0, 1]);
        const wp = E.at(T / 2, 2.6, .3); windowsAt.push({ x: wp[0], y: wp[1], z: wp[2] });
        taken.add(key(c, r, d));
      } else {
        wall(mat, E, 0, T, DADO, t, 0, uv, t, test);
        if (!DOORS.some(D => D[0] === c && D[1] === r && D[2] === d[0] && D[3] === d[1])) free.push({ E, t, isPier, k: key(c, r, d) });
      }
    }
  }

  /* Doors */
  const signOff = new THREE.MeshBasicMaterial({ map: signTexture(false) }), signOn = new THREE.MeshBasicMaterial({ map: signTexture(true) });
  signOn.color.setScalar(1.6);
  const doors = DOORS.map(D => {
    const E = edge(D[0], D[1], [D[2], D[3]]), a = .2, b = T - .2, h = 2.75;
    for (const [s0, s1, y0, y1, k] of [[a - .2, a, 0, h, .14], [b, b + .2, 0, h, .14], [a - .24, b + .24, h, h + .28, .16], [a - .3, b + .3, h + .28, h + .36, .22]]) box('stone', E, s0, s1, y0, y1, 0, k, .5);
    const V = bucket('door');
    for (const [s0, s1] of [[a, T / 2 - .006], [T / 2 + .006, b]]) {
      box('trim', E, s0, s1, 0, h, 0, .09);
      V.quad(E.at(s0 + .03, .03, .094), E.at(s1 - .03, .03, .094), E.at(s1 - .03, h - .03, .094), E.at(s0 + .03, h - .03, .094), E.n, [0, 0], [0, .4], [1, .4], [1, 0]);
      const hx = s0 === a ? T / 2 - .12 : T / 2 + .08; box('brassy', E, hx, hx + .04, .95, 1.35, .10, .17); box('brassy', E, s0 + .08, s1 - .08, .08, .30, .09, .10);
    }
    const sign = new THREE.Mesh(new THREE.BoxGeometry(.62, .235, .06), [M.brassy, M.brassy, M.brassy, M.brassy, signOff, M.brassy].map(m => m));
    sign.position.set(...E.at(T / 2, h + .62, .05)); sign.rotation.y = E.face; scene.add(sign);
    return { D, sign, x: sign.position.x, z: sign.position.z, n: E.n };
  });

  /* Exhibits on pedestals and large pieces on the floor */
  const lathe = pts => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), 28);
  const marble = new THREE.MeshStandardMaterial({ map: textures.t_painted_plaster_wall_col, normalMap: textures.t_painted_plaster_wall_nor, color: 0xa8a297, roughness: .42 });
  const pedGeo = lathe([[0, 0], [.36, 0], [.36, .08], [.33, .11], [.30, .16], [.27, .22], [.26, .85], [.28, .90], [.33, .94], [.34, 1.0], [.34, 1.06], [0, 1.06]]);
  const inst = (geo, mat, list) => { const m = new THREE.InstancedMesh(geo, mat, list.length), o = new THREE.Object3D(); list.forEach((p, i) => { o.position.set(p[0], p[1], p[2]); o.rotation.y = p[3] || 0; o.scale.setScalar(p[4] || 1); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; scene.add(m); return m; };
  inst(pedGeo, marble, PEDESTALS.map(p => edge(p[0], p[1], p[2]).at(T / 2, 0, .42)));
  for (const p of PEDESTALS) {
    const E = edge(p[0], p[1], p[2]), o = prop(p[3], p[4]), q = E.at(T / 2, 1.06, .42), w = Math.max(o.userData.size.x, o.userData.size.z); if (w > .75) o.scale.setScalar(.75 / w);
    o.position.set(...q); o.rotation.y = E.face + (rnd() - .5) * .5; scene.add(o); cullable(o, E); posts.push({ x: q[0], z: q[2], r: .36 }); taken.add(key(p[0], p[1], p[2]));
  }
  for (const p of FLOORSTANDING) {
    const E = edge(p[0], p[1], p[2]), o = prop(p[3], p[4]), q = E.at(T / 2, 0, p[5] + .04);
    o.position.set(...q); o.rotation.y = E.face; scene.add(o); cullable(o, E); posts.push({ x: q[0], z: q[2], r: p[5] }); taken.add(key(p[0], p[1], p[2]));
  }
  const ch = H - .0, colGeo = lathe([[.36, 0], [.36, .12], [.33, .15], [.34, .20], [.31, .25], [.27, .30], [.265, .9], [.26, 2], [.235, ch - 1.0], [.235, ch - .92], [.27, ch - .88], [.245, ch - .82], [.29, ch - .72], [.36, ch - .58], [.37, ch - .5], [.37, ch - .44]]);
  inst(colGeo, marble, COLUMNS.map(([c, r, s]) => { const z = r * T - s * .24; posts.push({ x: c * T, z, r: .34 }); return [c * T, 0, z]; }));
  for (const [x, z] of [[4.6, 2.6], [14.2, 2.6], [5, 12.4], [12, 12.2]]) { const o = prop('Chandelier_03', 1.15, 'x'); o.position.set(x * T, H - o.userData.size.y, z * T); scene.add(o); cullable(o); }

  /* Rugs */
  const rugMat = new THREE.MeshStandardMaterial({ map: rugTexture(), normalMap: textures.t_velour_velvet_nor, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  for (const [x, z, w, l, turn] of [[5.5, 3, 2.6, 4.2, 0], [14, 3, 2.8, 4.4, 0], [5.4, 12.4, 2.6, 4.2, 1], [12, 12.2, 2.2, 5, 0], [18, 11, 2.6, 4, 1], [8.9, 7.5, 2.8, 4.6, 1], [15, 7.5, 2.8, 4.6, 1]]) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, l), rugMat); m.rotation.set(-Math.PI / 2, 0, turn ? Math.PI / 2 : 0); m.position.set(x * T, .006, z * T); m.receiveShadow = true; scene.add(m);
  }

  /* Paintings with carved gold frames and real labels */
  const walls = free.filter(f => !taken.has(f.k)), atlas = new THREE.MeshStandardMaterial({ map: labelAtlas(), roughness: .8 }), labels = new Bucket(), gold = bucket('gold');
  const PROFILE = [[0, .012], [.012, .045], [.035, .05], [.05, .035], [.085, .085], [.115, .09], [.135, .06], [.15, .055], [.155, 0]];
  const order = walls.map((w, i) => [w, (i * 37) % walls.length]).sort((a, b) => a[1] - b[1]).map(x => x[0]), used = [], spots = [];
  for (const w of order) { // Spread them out, skipping stretches right beside another painting
    if (spots.length >= paintingsInfo.length) break;
    const p = w.E.at(T / 2, 0, 0); if (used.some(q => Math.hypot(q[0] - p[0], q[2] - p[2]) < 2.2)) continue;
    used.push(p); spots.push(w);
  }
  const ropes = [];
  spots.forEach((w, i) => {
    const info = paintingsInfo[i], E = w.E, ratio = info.w / info.h, maxW = 1.75, maxH = w.isPier ? 1.25 : 1.75;
    const h = Math.min(maxH, maxW / ratio), pw = h * ratio, cy = w.isPier ? 1.98 : 2.4, s0 = T / 2 - pw / 2, s1 = T / 2 + pw / 2, y0 = cy - h / 2, y1 = cy + h / 2;
    const mat = new THREE.MeshStandardMaterial({ map: textures['p_' + info.id], roughness: .8 });
    if (info.id === 864) { // The eyes in this portrait follow you
      mat.onBeforeCompile = s => {
        s.uniforms.gaze = uniforms.gaze;
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec2 gaze;').replace('#include <map_fragment>', `
          vec2 eu = vMapUv; for (int i = 0; i < 2; i++) { vec2 e = i == 0 ? vec2(.3645, .6516) : vec2(.5105, .6531); vec2 q = (eu - e) / vec2(.026, .0115); eu -= gaze * vec2(.0135, .0025) * smoothstep(1., .35, length(q)); }
          diffuseColor *= texture2D(map, eu);`);
      };
      const p = E.at(T / 2, cy, 0); world.watcher = { x: p[0], y: p[1], z: p[2], right: E.right, n: E.n };
    }
    const m = new THREE.Mesh(new THREE.PlaneGeometry(pw, h), mat); m.position.set(...E.at(T / 2, cy, .03)); m.rotation.y = E.face; m.receiveShadow = true; scene.add(m);
    for (let j = 0; j < PROFILE.length - 1; j++) {
      const [o0, k0] = PROFILE[j], [o1, k1] = PROFILE[j + 1], L = Math.hypot(o1 - o0, k1 - k0), no = -(k1 - k0) / L, nk = (o1 - o0) / L, A = (o, k) => [[s0 - o, y0 - o, k], [s1 + o, y0 - o, k], [s1 + o, y1 + o, k], [s0 - o, y1 + o, k]], I = A(o0, k0), O = A(o1, k1);
      [[0, 1, 0, -1], [1, 2, 1, 0], [2, 3, 0, 1], [3, 0, -1, 0]].forEach(([a, b, ds, dy]) => {
        const la = Math.abs(I[b][0] - I[a][0]) + Math.abs(I[b][1] - I[a][1]);
        gold.quad(E.at(...O[a]), E.at(...O[b]), E.at(...I[b]), E.at(...I[a]), vec(E, ds * no, dy * no, nk), [0, j * .1], [la, j * .1], [la, j * .1 + .1], [0, j * .1 + .1]);
      });
    }
    const lx = Math.min(T - .34, s1 + .22), ly = DADO + .16, u = (i % 4) / 4, v = 1 - Math.floor(i / 4) * .125;
    labels.quad(E.at(lx, ly, .012), E.at(lx + .32, ly, .012), E.at(lx + .32, ly + .1, .012), E.at(lx, ly + .1, .012), E.n, [u, v - .125], [u + .25, v - .125], [u + .25, v], [u, v]);
    if (!w.isPier && i % 3 === 0 && ratio > .9) ropes.push(E);
  });
  scene.add(labels.mesh(atlas));

  /* Velvet ropes */
  const ropeMat = new THREE.MeshStandardMaterial({ color: 0x5e0c18, roughness: .9, normalMap: textures.t_velour_velvet_nor }), brass = new THREE.MeshStandardMaterial({ color: 0xb48a45, metalness: 1, roughness: .25 });
  const stands = [];
  for (const E of ropes) {
    const a = E.at(.3, 0, .72), b = E.at(T - .3, 0, .72); stands.push(a, b);
    for (let i = 0; i <= 4; i++) { const p = E.at(.3 + (T - .6) * i / 4, 0, .72); posts.push({ x: p[0], z: p[2], r: .12 }); }
    const cv = new THREE.CatmullRomCurve3([0, .2, .4, .6, .8, 1].map(t => new THREE.Vector3(a[0] + (b[0] - a[0]) * t, .9 - .28 * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t)));
    const m = new THREE.Mesh(new THREE.TubeGeometry(cv, 24, .022, 8), ropeMat); m.castShadow = true; scene.add(m);
  }
  if (stands.length) inst(lathe([[0, 0], [.17, 0], [.17, .02], [.12, .045], [.03, .07], [.022, .1], [.022, .88], [.035, .9], [.035, .94], [.022, .96], [.045, .99], [.05, 1.02], [.035, 1.06], [0, 1.07]]), brass, stands);

  for (const n in B) {
    if (n === 'pane') continue;
    const m = B[n].mesh(M[n]); m.castShadow = false; scene.add(m);
  }
  // Depth first: hidden surfaces are then skipped before the costly lighting. Also the building's only shadow caster.
  const pos = [], idx = []; for (const n in B) if (n !== 'pane') { const k = pos.length / 3; for (const v of B[n].p) pos.push(v); for (const i of B[n].i) idx.push(i + k); }
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); pg.setIndex(idx);
  const pre = new THREE.Mesh(pg, new THREE.MeshBasicMaterial({ colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 })); pre.castShadow = true; pre.renderOrder = -10; pre.frustumCulled = false; scene.add(pre);
  const pane = B.pane.mesh(new THREE.MeshStandardMaterial({ color: 0x9fb4c0, transparent: true, opacity: .05, roughness: .06, metalness: 0, depthWrite: false })); pane.castShadow = false; scene.add(pane);
  const gm = glass.mesh(rainGlass()); gm.castShadow = false; scene.add(gm);
  const pm = pool.mesh(moonPool()); pm.castShadow = pm.receiveShadow = false; pm.renderOrder = 1; scene.add(pm);
  world.doors = doors;
  world.setExit = (D, on) => doors.forEach(d => { d.sign.material[4] = on && d.D === D ? signOn : signOff; });
  world.pedestalGeo = pedGeo; world.marble = marble;
  return world;
}
export const world = {};
// A tiny dark scene with window-shaped lights, used for reflections on polished surfaces
export function reflections(renderer) {
  const s = new THREE.Scene(), add = (x, y, z, w, h, c) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(...c), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
  s.add(new THREE.Mesh(new THREE.SphereGeometry(20), new THREE.MeshBasicMaterial({ color: 0x0b0e14, side: THREE.BackSide })));
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; add(Math.sin(a) * 9, 2, Math.cos(a) * 9, 2, 5, [.5, .7, 1.2]); }
  add(0, 9, 0, 3, 8, [.35, .5, .85]);
  const g = new THREE.PMREMGenerator(renderer), t = g.fromScene(s, .03).texture; g.dispose();
  return t;
}
