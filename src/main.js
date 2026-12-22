// Own Worst Enemy: first-person museum heist. Every guard walks a route you took on an earlier night.
import * as THREE from 'three';
import { clone as cloneRig } from 'three/examples/jsm/utils/SkeletonUtils.js';
import * as S from './sim.js';
import { loadAll, models, textures, clips, prop } from './assets.js';
import { buildWorld, cull, floorShown, world, uniforms, reflections, windowsAt, clocks } from './world.js';
import { makePost } from './post.js';
import * as A from './audio.js';
import { makeMulti } from './multi.js';
import { CHANGES, VERSION } from './changes.js';
const { DT, T, H, P, mid, pick } = S, $ = id => document.getElementById(id);

const LOOT = [['rubber_duck_toy', 'The Rubber Duck of Destiny', .30], ['garden_gnome', 'Gerald, Lord of the Gnomes', .46], ['croissant', 'The 400-Year-Old Croissant', .30], ['carrot_cake', 'A Birthday Cake From 1806', .34], ['plunger', 'The Royal Plunger', .46],
  ['rubber_boots', "Napoleon's Rain Boots", .38], ['alarm_clock_01', 'The Clock That Is Always Late', .28], ['boombox', "Beethoven's Boombox", .46], ['wooden_spoon', 'The Spoon That Saw Everything', .40], ['lemon', 'The Cursed Lemon', .18],
  ['fishermans_hat', "Grandpa's Lucky Hat", .36], ['WetFloorSign_01', 'The Ancient Wet Floor Sign', .48], ['Ukulele_01', "The World's Saddest Ukulele", .52], ['baseball_01', 'A Ball Nobody Caught', .15], ['yellow_onion', 'The Onion That Made a King Cry', .18]];
const MUTTER = ["I'd never go that way.", 'This hat is too big.', 'This route feels familiar.', 'Who hired me? Oh. Me.', 'I know how I think.', 'Past me was sloppy.', 'Nothing gets past me. Except me.', 'My feet remember this.', 'Stripes were so last night.', 'Did that painting just look at me?'];
const JOKES = ["The museum's new guard looks oddly familiar.", 'They hired the only applicant. It was you.', 'Your references were excellent. You wrote them.', 'The new guard knows all your tricks.', 'You should have read that job contract.', 'Another night, another you.'];
const LATE = ['Thief Runs Out of Time', 'Museum Alarm Wins Again', 'Burglar Late for Own Burglary'];
const HEADS = ['Local Thief Arrests Self', 'Burglar Outsmarted by Burglar', '“I Saw Me Coming,” Says Guard', 'Guard and Thief Share Birthday, Face', 'Thief Caught Red-Handed by Own Hands', 'Suspect Looks “Very Handsome,” Says Identical Guard'];

const G = { mode: 'load', night: 1, score: 0, best: 0, guards: [], haul: [], time: 0, p: { x: 0, y: 0, z: 0, l: 0, yaw: 0, pitch: 0, walk: 0 }, torch: true, meter: 0, flash: 0, fade: 0, clouds: [], cams: [], multi: null }; // multi: set while playing hunter mode
const store = { get(k, d) { try { const v = localStorage.getItem('owe3d-' + k); return v === null ? d : v; } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem('owe3d-' + k, v); } catch (e) {} } };
G.best = Number(store.get('best', 0)) || 0;
const touch = matchMedia('(pointer: coarse)').matches;
const opts = { scares: store.get('scares', '1') === '1', bright: Number(store.get('bright', 1)) || 1, high: store.get('high', touch ? '0' : '1') === '1' };

/* ---------- Renderer ---------- */
const cam = { x: 0, y: 0, z: 0, l: 0 }; // Where the camera stands, for the rules: floor and height of its feet
let renderer, scene, camera, post, torch, bounce, hemi, exitLight, lootLight, viewTorch, dust, smokeTex, ratio = 1, lootObj, pedestal;
const pool = []; // Real lights shared by the nearest guards
const CAM_H = 1.64, USES = 3, SMOKE_REST = 3, GOGGLES_REST = 5; // Gadgets: uses a night, and seconds before the next use
function cookie() { // The uneven ring pattern of a real flashlight
  const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d'), g = x.createRadialGradient(256, 256, 0, 256, 256, 250);
  for (const [s, v] of [[0, 255], [.14, 250], [.25, 212], [.32, 218], [.42, 168], [.6, 142], [.78, 118], [.87, 126], [.94, 50], [1, 0]]) g.addColorStop(s, `rgb(${v},${v},${v})`);
  x.fillStyle = '#000'; x.fillRect(0, 0, 512, 512); x.fillStyle = g; x.fillRect(0, 0, 512, 512);
  x.globalAlpha = .05; for (let i = 0; i < 40; i++) { x.fillStyle = i % 2 ? '#fff' : '#000'; x.beginPath(); x.arc(256 + (Math.random() - .5) * 360, 256 + (Math.random() - .5) * 360, 8 + Math.random() * 40, 0, 7); x.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function softDot(inner) { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, `rgba(255,255,255,${inner})`); g.addColorStop(.35, `rgba(255,255,255,${inner * .42})`); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); }
let flareTex;
function flare() { if (flareTex) return flareTex; const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64); for (let i = 0; i <= 20; i++) { const r = i / 20; g.addColorStop(r, `rgba(255,255,255,${Math.pow(1 - r, 2) * (.10 + .9 * Math.exp(-r * 13))})`); } x.fillStyle = g; x.fillRect(0, 0, 128, 128); return flareTex = new THREE.CanvasTexture(c); }
function spot(color, angle, size, cast, map) {
  const l = new THREE.SpotLight(color, 0, 30, angle, .55, 1.7); l.castShadow = cast; l.map = cast ? map : null;
  if (cast) { l.shadow.mapSize.set(size, size); l.shadow.camera.near = .25; l.shadow.camera.far = 26; l.shadow.bias = -.0006; l.shadow.normalBias = .03; l.shadow.radius = 3; l.shadow.autoUpdate = false; }
  scene.add(l, l.target); return l;
}
let torchParts;
function flashlight() { // A metal torch with a knurled grip, pointing along +z
  if (!torchParts) {
    const V2 = (a, b) => new THREE.Vector2(a, b), body = new THREE.LatheGeometry([V2(0, -.13), V2(.013, -.13), V2(.017, -.125), V2(.017, -.10), V2(.0155, -.098), V2(.0155, .02), V2(.017, .022), V2(.017, .035), V2(.019, .04), V2(.027, .068), V2(.0285, .075), V2(.0285, .10), V2(.026, .103), V2(.025, .096)], 28); body.rotateX(Math.PI / 2);
    const lens = new THREE.CircleGeometry(.0252, 24); lens.translate(0, 0, .0965); const btn = new THREE.CylinderGeometry(.005, .005, .006, 12); btn.translate(0, .0165, .01);
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); x.fillStyle = '#8080ff'; x.fillRect(0, 0, 64, 64); for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { x.fillStyle = (i + j) % 2 ? '#b080d8' : '#5080d8'; x.fillRect(i * 8, j * 8, 8, 8); }
    const n = new THREE.CanvasTexture(c); n.wrapS = n.wrapT = THREE.RepeatWrapping; n.repeat.set(8, 14);
    torchParts = [[body, new THREE.MeshStandardMaterial({ color: 0x24262b, metalness: .75, roughness: .42, normalMap: n, normalScale: V2(.35, .35) })], [lens, new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.5, 1.3) })], [btn, new THREE.MeshStandardMaterial({ color: 0x8a1a1a, roughness: .5 })]];
  }
  const g = new THREE.Group(); for (const [a, m] of torchParts) g.add(new THREE.Mesh(a, m)); return g;
}
function setup() {
  renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: false, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  scene = new THREE.Scene(); scene.background = new THREE.Color(0x020307); scene.fog = new THREE.FogExp2(0x03050a, .022);
  camera = new THREE.PerspectiveCamera(72, 1, .04, 90); camera.rotation.order = 'YXZ'; scene.add(camera);
}
function buildScene() {
  S.useMap(nextMap()); buildWorld(scene);
  scene.environment = reflections(renderer);
  hemi = new THREE.HemisphereLight(0x8fb0e8, 0x2a2a38, .1); scene.add(hemi);
  const ck = cookie();
  torch = spot(0xffecd0, .60, opts.high ? 2048 : 1024, true, ck);
  bounce = new THREE.PointLight(0xffe2bd, 0, 7, 1.8); scene.add(bounce);
  exitLight = new THREE.PointLight(0x49ff9c, 0, 9, 1.8); scene.add(exitLight);
  lootLight = new THREE.PointLight(0xffc878, 0, 5, 1.8); scene.add(lootLight);
  for (let i = 0; i < (opts.high ? 3 : 1); i++) pool.push({ light: spot(0xdfe9ff, S.HALF + .05, 1024, opts.high, ck), g: null });
  viewTorch = flashlight(); viewTorch.traverse(o => { o.castShadow = false; }); camera.add(viewTorch);
  // Dust in your own beam
  const n = opts.high ? 420 : 160, pos = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) pos[i] = Math.random() * 8;
  const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  dust = new THREE.Points(dg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { time: uniforms.time, on: { value: 1 }, dir: { value: new THREE.Vector3() }, px: { value: 1 } },
    vertexShader: `uniform float time, px; uniform vec3 dir; varying float b; void main(){ vec3 p = position + vec3(sin(time * .13 + position.y), time * -.03, cos(time * .11 + position.x)) ; p = mod(p - cameraPosition, 8.) - 4. ; float d = length(p); float c = dot(p / d, dir);
      b = smoothstep(.86, .97, c) * smoothstep(4., 2.6, d) * smoothstep(.3, .9, d) * (.35 + .65 * fract(position.x * 7.7)); gl_Position = projectionMatrix * viewMatrix * vec4(p + cameraPosition, 1.); gl_PointSize = px * (1. + fract(position.y * 5.3) * 1.6) / d; }`,
    fragmentShader: 'uniform float on; varying float b; void main(){ float a = smoothstep(.5, .1, length(gl_PointCoord - .5)); gl_FragColor = vec4(vec3(1., .9, .74) * a * b * on * .34, 1.); }' }));
  dust.frustumCulled = false; scene.add(dust);
  smokeTex = softDot(.55);
  pedestal = new THREE.Mesh(world.pedestalGeo, world.marble); pedestal.castShadow = pedestal.receiveShadow = true; pedestal.visible = false; scene.add(pedestal);
  lootObj = new THREE.Group(); scene.add(lootObj);
  post = makePost(renderer, scene, camera, opts.high);
  resize();
}
function resize() {
  const w = innerWidth, h = innerHeight; camera.aspect = w / h; camera.fov = w > h ? 70 : 84; camera.updateProjectionMatrix();
  const top = Math.min(devicePixelRatio || 1, Math.sqrt((opts.high ? 1.9e6 : .75e6) / (w * h))), k = top * ratio;
  renderer.setPixelRatio(k); renderer.setSize(w, h, false);
  if (post) { post.composer.setPixelRatio(k); post.composer.setSize(w, h); dust.material.uniforms.px.value = 14 * k; }
}

/* ---------- Guards you can see ---------- */
const guardMats = {};
function guardMaterial(n, thief) {
  if (thief && !n.includes('head')) return guardMats['thief ' + n] || (guardMats['thief ' + n] = Object.assign(guardMaterial(n).clone(), { color: new THREE.Color(.24, .27, .36) })); // Thieves wear black
  if (guardMats[n]) return guardMats[n];
  const t = textures, k = n.replace('m171_', ''), m = new THREE.MeshStandardMaterial({ map: t['g_' + k + '_col'], normalMap: t['g_' + k + '_nor'], roughness: k === 'head' ? .58 : .78, metalness: 0 });
  return guardMats[n] = m;
}
const beamGeo = (() => { const L = S.RANGE_LIT, g = new THREE.ConeGeometry(Math.tan(S.HALF) * L, L, 40, 14, true); g.translate(0, -L / 2, 0); g.rotateX(-Math.PI / 2); return g; })(); // Opens along +z
function beamMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { time: uniforms.time, reach: { value: new Float32Array(16).fill(S.RANGE_LIT) }, power: { value: 1 }, tint: { value: new THREE.Color(.75, .85, 1) }, low: { value: 0 }, high: { value: H } },
    vertexShader: 'varying vec3 vL, vW, vN; void main(){ vL = position; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform float time, power, low, high, reach[16]; uniform vec3 tint; varying vec3 vL, vW, vN;
      float h(vec3 p){ p = fract(p * .3183 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      float ns(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.-2.*f); return mix(mix(mix(h(i), h(i+vec3(1,0,0)), f.x), mix(h(i+vec3(0,1,0)), h(i+vec3(1,1,0)), f.x), f.y), mix(mix(h(i+vec3(0,0,1)), h(i+vec3(1,0,1)), f.x), mix(h(i+vec3(0,1,1)), h(i+vec3(1,1,1)), f.x), f.y), f.z); }
      void main(){
        float a = atan(vL.x, max(vL.z, .001)), d = length(vL.xz); float q = clamp((a / ${S.HALF.toFixed(3)} * .5 + .5) * 15., 0., 15.); int i = int(q); float lim = i < 15 ? mix(reach[i], reach[i + 1], fract(q)) : reach[15];
        float edge = pow(abs(dot(normalize(vN), normalize(cameraPosition - vW))), 1.6);
        float f = smoothstep(lim, lim - .5, d) * exp(-d * .15) * smoothstep(${S.RANGE_LIT.toFixed(1)}, ${(S.RANGE_LIT * .78).toFixed(1)}, d) * smoothstep(low + .02, low + .5, vW.y) * smoothstep(high, high - 1., vW.y);
        f *= .55 + .7 * ns(vW * 1.4 + vec3(time * .12, -time * .05, 0.)); f *= smoothstep(.0, .6, distance(cameraPosition, vW));
        gl_FragColor = vec4(tint * edge * f * power * .17, 1.);
      }` });
}
// The goggles' glow: bright at the edges of the body, faint inside, and drawn over walls
const xray = new THREE.ShaderMaterial({
  transparent: true, depthTest: false, depthWrite: false, uniforms: { power: { value: 0 }, time: uniforms.time },
  vertexShader: `#include <common>
    #include <skinning_pars_vertex>
    varying vec3 vN, vP; void main(){
    #include <beginnormal_vertex>
    #include <skinbase_vertex>
    #include <skinnormal_vertex>
    #include <begin_vertex>
    #include <skinning_vertex>
    vec4 mv = modelViewMatrix * vec4(transformed, 1.); vN = normalMatrix * objectNormal; vP = mv.xyz; gl_Position = projectionMatrix * mv; }`,
  fragmentShader: `uniform float power, time; varying vec3 vN, vP; void main(){ float e = 1. - abs(dot(normalize(vN), normalize(vP))); float far = smoothstep(6., 40., length(vP));
    float rim = smoothstep(.35, .75, e); float a = max(mix(.30, .65, far), rim); gl_FragColor = vec4(mix(vec3(.75, .03, .02), vec3(2.6, .34, .22), max(rim, far * .6)), a * power * (.94 + .06 * sin(time * 9.))); }`
});
const V = () => new THREE.Vector3(), v1 = V(), v2 = V(), v3 = V(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);
function addBody(g, thief) {
  const rig = cloneRig(models.guard), root = new THREE.Group(), b = {}, skin = []; root.add(rig); rig.scale.setScalar(.01 * 1.0);
  rig.traverse(o => {
    if (o.isBone) b[o.name] = o;
    if (o.isMesh) { o.material = guardMaterial(o.material.name, thief); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; skin.push(o); }
  });
  const ghost = skin.map(o => { const m = new THREE.SkinnedMesh(o.geometry, xray); m.position.copy(o.position); m.quaternion.copy(o.quaternion); m.scale.copy(o.scale); o.parent.add(m); m.bind(o.skeleton, o.bindMatrix); m.frustumCulled = false; m.visible = false; m.renderOrder = 20; return m; });
  const mixer = new THREE.AnimationMixer(rig), act = {};
  for (const n of ['walk', 'look', 'cough']) { act[n] = mixer.clipAction(clips[n]); act[n].play(); act[n].setEffectiveWeight(n === 'walk' ? 1 : 0); }
  mixer.setTime(Math.random() * 3);
  const beam = new THREE.Mesh(beamGeo, beamMaterial()); beam.frustumCulled = false; beam.renderOrder = 3; if (thief) beam.material.uniforms.tint.value.set(1, .86, .66);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: flare(), color: 0xdfe9ff, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  const lamp = flashlight();
  scene.add(root, beam, glow, lamp);
  g.body = { root, b, skin, ghost, mixer, act, w: { walk: 1, look: 0, cough: 0 }, beam, glow, lamp, step: 0, pos: new THREE.Vector3(), dir: new THREE.Vector3(0, 0, 1) };
}
function dropBody(g) { const b = g.body; if (!b) return; scene.remove(b.root, b.beam, b.glow, b.lamp); b.beam.material.dispose(); b.glow.material.dispose(); g.body = null; }
function hideBody(g) { const b = g.body; if (b) b.root.visible = b.beam.visible = b.glow.visible = b.lamp.visible = false; }
function pointBone(bone, child, dir) { // Turns a bone so it points a given way in the world
  bone.getWorldPosition(v1); child.getWorldPosition(v2); v2.sub(v1).normalize();
  q1.setFromUnitVectors(v2, v3.copy(dir).normalize()); bone.getWorldQuaternion(q2); q1.multiply(q2);
  bone.parent.getWorldQuaternion(q2); bone.quaternion.copy(q2.invert().multiply(q1)); bone.updateMatrixWorld(true);
}
const arm = V();
function drawGuard(g, dt, close) {
  const b = g.body, fx = Math.cos(g.ang), fz = Math.sin(g.ang), far = S.dist(g, cam), tip = S.tilt(g), fy = Math.sin(tip), stunned = g.stun > 0;
  b.root.position.set(g.x, g.y, g.z); b.root.rotation.y = Math.atan2(fx, fz);
  const state = stunned ? 'cough' : g.moving ? 'walk' : 'look';
  for (const n in b.w) { b.w[n] = close ? (n === 'walk' ? 1 : 0) : b.w[n] + ((n === state ? 1 : 0) - b.w[n]) * Math.min(1, dt * 7); b.act[n].setEffectiveWeight(b.w[n]); }
  b.act.walk.timeScale = close ? 0 : (g.moving || 1.4) / 1.4; if (close) b.act.walk.time = .27;
  const show = close || (far < 3 && g.l === cam.l) || (far < 34 && floorShown(g.l) && [0, -.9, .9].some(o => S.clear(cam, o ? S.settle({ x: g.x - fz * o, z: g.z + fx * o, l: g.l }) : g))); const seen = G.reveal > 0 && !g.thief; b.root.visible = show || seen; b.lamp.visible = show; for (const m of b.skin) m.visible = show; for (const m of b.ghost) m.visible = seen;
  b.dir.set(fx * Math.cos(tip), close ? .0 : fy - .06, fz * Math.cos(tip)).normalize();
  if (show || seen) {
    b.mixer.update(dt); b.root.updateMatrixWorld(true);
    const rx = -fz, rz = fx; // The guard's right-hand side
    if (!stunned) {
      pointBone(b.b.Bip01_R_UpperArm, b.b.Bip01_R_Forearm, arm.set(fx * .42 + rx * .28, -.86, fz * .42 + rz * .28));
      pointBone(b.b.Bip01_R_Forearm, b.b.Bip01_R_Hand, arm.set(fx - rx * .12, close ? .35 : .16 + fy, fz - rz * .12));
    }
    b.b.Bip01_R_Hand.getWorldPosition(b.pos); b.pos.addScaledVector(b.dir, .12); b.pos.y += .02;
    b.lamp.position.copy(b.pos); b.lamp.position.y -= .03; b.lamp.rotation.set(-tip, Math.atan2(b.dir.x, b.dir.z), 0, 'YXZ'); b.pos.addScaledVector(b.dir, .12);
  } else b.pos.set(g.x + fx * .4, g.y + 1.25, g.z + fz * .4);
  const lit = floorShown(g.l), shine = !stunned && g.torch !== false, on = shine && !close && lit;
  b.beam.visible = on; b.glow.visible = shine && lit;
  if (on) {
    b.beam.position.copy(b.pos); b.beam.lookAt(v1.copy(b.pos).add(b.dir));
    const u = b.beam.material.uniforms, st = S.stairOf(g); u.low.value = (st ? st.l : g.l) * P; u.high.value = (st ? st.l + 1 : g.l) * P + H; for (let i = 0; i < 16; i++) { const a = g.ang - (i / 15 * 2 - 1) * S.HALF; u.reach.value[i] = S.castRay(g.l, g.x, g.z, Math.cos(a), Math.sin(a), S.RANGE_LIT); }
    u.power.value = g === G.seenBy ? 1.6 : 1;
  }
  v1.copy(camera.position).sub(b.pos); const dist = v1.length(); const facing = Math.max(0, v1.normalize().dot(b.dir));
  b.glow.position.copy(b.pos); const gl = .18 + Math.pow(facing, 14) * Math.min(3.2, .5 + dist * .22); b.glow.scale.setScalar(close ? .25 : gl); b.glow.material.opacity = .25 + .75 * Math.pow(facing, 5);
}
function assignLights() { // The closest guards get real, shadow-casting light
  const list = G.active.filter(g => g.stun <= 0 && g.torch !== false && floorShown(g.l)).map(g => { const d = S.dist(g, cam), along = Math.max(0, Math.min(S.RANGE_LIT * .8, (camera.position.x - g.x) * Math.cos(g.ang) + (camera.position.z - g.z) * Math.sin(g.ang))), mx = g.x + Math.cos(g.ang) * along, mz = g.z + Math.sin(g.ang) * along; return [g, Math.min(d, Math.hypot(mx - camera.position.x, mz - camera.position.z)) - (pool.some(p => p.g === g) ? 1.2 : 0)]; }).sort((a, b) => a[1] - b[1]).slice(0, pool.length).map(x => x[0]);
  for (const p of pool) if (!list.includes(p.g)) p.g = null;
  for (const g of list) if (!pool.some(p => p.g === g)) pool.find(p => !p.g).g = g;
  for (const p of pool) {
    const l = p.light, g = p.g; if (!g) { l.intensity = 0; l.shadow.autoUpdate = false; continue; }
    l.shadow.autoUpdate = true;
    if (G.mode === 'caught' && g === G.caughtBy && G.grabbed) { l.position.set(g.x + Math.cos(g.ang) * .42, g.y + 1.05, g.z + Math.sin(g.ang) * .42); l.target.position.set(g.x, g.y + 1.66, g.z); l.intensity = 3.4; l.distance = 6; }
    else { l.color.set(g.thief ? 0xffecd0 : 0xdfe9ff); l.position.copy(g.body.pos); l.target.position.copy(g.body.pos).add(g.body.dir); l.intensity = 260; l.distance = opts.high ? 26 : S.castRay(g.l, g.x, g.z, Math.cos(g.ang), Math.sin(g.ang), 20) + 1; }
  }
}

/* ---------- Security cameras ---------- */
// The same red light twice: on the floor, exactly where the camera sees, and as a faint cone in the air
const camShader = flat => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  uniforms: { eye: { value: new THREE.Vector3() }, axis: { value: new THREE.Vector3() }, reach: { value: null }, wide: { value: 0 }, face: { value: 0 }, power: { value: 1 }, base: { value: 0 }, time: uniforms.time },
  vertexShader: 'varying vec3 vW, vN; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }',
  fragmentShader: `uniform vec3 eye, axis; uniform sampler2D reach; uniform float wide, face, power, base; varying vec3 vW, vN;
    void main(){ vec3 v = vW - eye; float d = length(v.xz), az = atan(v.z, v.x), q = fract(az / 6.2831853 + 1.) * 2048.; int i = int(q) % 2048; float lim = min(texelFetch(reach, ivec2(i, 0), 0).r, texelFetch(reach, ivec2((i + 1) % 2048, 0), 0).r) + .02;
      if (d > lim || vW.y < base) discard;
      ${flat ? `if (wide > 0.) { float w = wide - abs(atan(sin(az - face), cos(az - face))); if (w < 0.) discard; float rim = max(1. - smoothstep(0., .14, w * d), smoothstep(11.6, 11.85, d)); gl_FragColor = vec4(vec3(1., .05, .03) * (.16 + .4 * rim) * power, 1.); return; }
      float a = acos(clamp(dot(normalize(v), axis), -1., 1.)); if (a > ${S.CAM_VIEW.toFixed(4)}) discard; float edge = smoothstep(${(S.CAM_VIEW - .035).toFixed(4)}, ${S.CAM_VIEW.toFixed(4)}, a);
      gl_FragColor = vec4(vec3(1., .05, .03) * (.16 + .55 * edge) * power, 1.);` : `float e = pow(abs(dot(normalize(vN), normalize(cameraPosition - vW))), 1.5); gl_FragColor = vec4(vec3(1., .06, .04) * e * .07 * power * exp(-length(v) * .12), 1.);`}
    }` });
const camParts = {}, camAim = new THREE.Vector3();
function dropCams() { for (const c of G.cams) { scene.remove(c.head, c.arm, c.floor, c.cone); c.reach.dispose(); c.floor.material.dispose(); c.cone.material.dispose(); c.lens.material.dispose(); } G.cams = []; }
function placeCams() { // None on the first night, then one on each floor, then two
  dropCams(); const per = G.multi ? 2 : G.night < 2 ? 0 : G.night < 5 ? 1 : 2, count = {}; if (!per) return;
  if (!camParts.body) {
    const L = S.CAM_REACH * 1.1; camParts.body = new THREE.BoxGeometry(.15, .13, .34); camParts.hood = new THREE.BoxGeometry(.19, .02, .42); camParts.hood.translate(0, .08, .04); camParts.lens = new THREE.SphereGeometry(.045, 14, 10); camParts.lens.translate(0, 0, .18); camParts.arm = new THREE.CylinderGeometry(.025, .025, .5, 10); camParts.arm.translate(0, .25, 0); camParts.arm.rotateX(-Math.PI / 2);
    camParts.cone = new THREE.ConeGeometry(Math.tan(S.CAM_VIEW) * L, L, 36, 1, true); camParts.cone.translate(0, -L / 2, 0); camParts.cone.rotateX(-Math.PI / 2); camParts.floor = new THREE.CircleGeometry(S.CAM_REACH, 48); camParts.floor.rotateX(-Math.PI / 2); camParts.shell = new THREE.MeshStandardMaterial({ color: 0x9a9da3, roughness: .5, metalness: .3 });
  }
  for (const spot of S.camSpots()) {
    count[spot.l] = (count[spot.l] || 0) + 1; if (count[spot.l] > per) continue;
    const c = S.makeCam(spot), M = camParts; c.head = new THREE.Group(); c.lens = new THREE.Mesh(M.lens, new THREE.MeshBasicMaterial({ color: 0xff2010 })); c.head.add(new THREE.Mesh(M.body, M.shell), new THREE.Mesh(M.hood, M.shell), c.lens); c.arm = new THREE.Mesh(M.arm, M.shell);
    c.floor = new THREE.Mesh(M.floor, camShader(true)); c.cone = new THREE.Mesh(M.cone, camShader(false)); c.floor.renderOrder = 2; c.cone.renderOrder = 3; c.cone.frustumCulled = false;
    c.head.position.set(c.x, c.y, c.z); c.arm.position.copy(c.head.position); c.arm.rotation.y = Math.atan2(Math.cos(c.face), Math.sin(c.face)); c.cone.position.copy(c.head.position); c.floor.position.set(c.x, c.l * P + .03, c.z);
    const far = new Float32Array(2048); for (let i = 0; i < 2048; i++) { const a = i / 2048 * Math.PI * 2; far[i] = S.castRay(c.l, c.x, c.z, Math.cos(a), Math.sin(a), S.CAM_REACH - .12); }
    c.reach = new THREE.DataTexture(far, 2048, 1, THREE.RedFormat, THREE.FloatType); c.reach.needsUpdate = true; // How far it sees in every direction
    for (const m of [c.floor, c.cone]) { const u = m.material.uniforms; u.eye.value.set(c.x, c.y, c.z); u.base.value = c.l * P + .01; u.reach.value = c.reach; u.face.value = c.face; u.wide.value = G.multi ? c.turn : 0; }
    scene.add(c.head, c.arm, c.floor, c.cone); G.cams.push(c);
  }
}
function drawCams() {
  const M = G.multi;
  for (const [i, c] of G.cams.entries()) {
    const on = floorShown(c.l) && !(M && M.cam === c), a = c.face + c.side, k = Math.cos(c.down); c.head.visible = c.arm.visible = on; c.floor.visible = on && c.blind <= 0 && !(M && M.hunter); c.cone.visible = c.floor.visible && !M; if (!on) continue;
    camAim.set(Math.cos(a) * k, -Math.sin(c.down), Math.sin(a) * k); c.head.rotation.set(c.down, Math.atan2(camAim.x, camAim.z), 0, 'YXZ'); c.cone.rotation.copy(c.head.rotation);
    for (const m of [c.floor, c.cone]) { m.material.uniforms.axis.value.copy(camAim); m.material.uniforms.power.value = M ? M.camPower(i) : c.seen ? 1.7 + .5 * Math.sin(uniforms.time.value * 14) : 1; }
    c.lens.material.color.setRGB(c.blind > 0 ? .05 : c.seen || (M && M.watchedCam(i)) ? 4 : 1.6, .05, .03);
  }
}
let nextAlert = 0;
function stepCams() { // While a camera sees you, the guards on its floor are told where you are
  const p = G.p; nextAlert -= DT; let told = false;
  for (const c of G.cams) {
    const before = c.hold; S.stepCam(c, p); if (c.seen && G.grace > 0) c.hold = 0;
    if (c.hold >= .5 && before < .5) { A.beep({ x: c.x, y: c.y, z: c.z }, false); say(G.guards.some(g => g.l === c.l) ? 'A camera sees you! The guards are coming.' : 'A camera sees you!'); nextAlert = 0; }
    if (c.hold >= .5 && nextAlert <= 0) { told = true; for (const g of G.guards) if (g.l === c.l && g.stun <= 0) S.alertTo(g, p); }
  }
  if (told) nextAlert = .5;
}

/* ---------- A night ---------- */
const here = () => ({ x: G.p.x, y: G.p.y, z: G.p.z, l: G.p.l });
// A different map each run. Newcomers start on one floor; after that all four come up, shuffled, before any repeats
function nextMap() {
  const n = S.MAPS.length, last = Number(store.get('map', -1)); let bag = String(store.get('bag', '')).split('').map(Number).filter(i => i < n);
  if (last < 0 && !bag.length) { G.bag = [1, 2, 3].sort(() => Math.random() - .5).join(''); return G.map = 0; }
  if (!bag.length) { bag = [...Array(n).keys()]; for (let i = n - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [bag[i], bag[j]] = [bag[j], bag[i]]; } if (bag[0] === (G.map ?? last)) bag.push(bag.shift()); }
  G.map = bag.shift(); G.bag = bag.join(''); return G.map;
}
function startNight() {
  const n = S.buildNight(G.guards, G.night);
  Object.assign(G, { mode: 'intro', timer: G.night === 1 ? 4.2 : G.night === 2 ? 6 : 4.4, introLen: G.night === 1 ? 4.2 : G.night === 2 ? 6 : 4.4, looked: 0, walked: 0, ran: 0, clock: 0, why: '', ent: n.ent, exit: n.exit, tre: n.tre, beatable: !!n.ok, has: false, left: S.FIND_TIME, smoke: USES, smokeRest: 0, goggles: G.night >= 3 ? USES : 0, gogRest: 0, reveal: 0, meter: 0, grace: S.GRACE, seenBy: null, caughtBy: null, grabbed: false, nextTalk: 6, caption: 0, clouds: G.clouds, pulse: 0, shock: 0, torch: true });
  G.loot = LOOT[G.order[(G.night - 1) % LOOT.length]];
  const p = G.p; Object.assign(p, { x: mid(n.ent[0]), y: n.ent[4] * P, z: mid(n.ent[1]), l: n.ent[4], pitch: 0, walk: 0, speed: 0 }); p.yaw = Math.atan2(n.ent[2], n.ent[3]); // Back to the door
  G.rec = [here()]; G.grabAt = 0; stairsTo = null;
  G.block = { x: mid(n.tre[0]), y: n.tre[4] * P, z: mid(n.tre[1]), l: n.tre[4], r: .36 };
  pedestal.visible = true; pedestal.position.set(G.block.x, G.block.y, G.block.z);
  lootObj.clear(); const o = prop(G.loot[0], G.loot[2], 'max'); o.position.y = 1.06; lootObj.add(o); lootObj.position.set(G.block.x, G.block.y, G.block.z); lootObj.visible = true;
  for (const g of G.demo || []) dropBody(g); G.demo = null;
  for (const g of G.guards) if (!g.body) addBody(g);
  G.active = G.guards; world.setExit(n.exit, false); placeCams();
  $('iMap').hidden = G.night > 1; $('iMap').textContent = `${S.MAP.name}, ${S.LEVELS} ${S.LEVELS === 1 ? 'floor' : 'floors'}`; $('iNight').textContent = 'Night ' + G.night; $('iName').textContent = G.loot[1];
  $('iJoke').textContent = G.night === 1 ? 'No guards yet, but the alarm is set: two minutes to take it, one more to get out.' : G.night === 2 ? 'The museum hired a guard. It is you, from last night.' : G.night === 3 ? 'New gadget: guard goggles. They show every guard, even through walls.' : pick(JOKES);
  hireCard(G.night > 1); say(''); show('intro'); hud(); if (G.night > 1) A.door();
}
let built = true, opening = false; // Whether the map on show is fresh: the one behind the title screen is used for the first run
function newGame() {
  if (opening) return;
  for (const g of G.guards) dropBody(g);
  Object.assign(G, { night: 1, score: 0, guards: [], haul: [], newBest: false });
  G.order = LOOT.map((_, i) => i); for (let i = G.order.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [G.order[i], G.order[j]] = [G.order[j], G.order[i]]; }
  keys.clear(); A.start(); lock();
  if (built) return run();
  // Let the loading screen appear before the building work, which takes a moment
  opening = true; G.mode = 'load'; G.active = []; dropCams(); G.seenBy = null; G.reveal = 0; const n = nextMap(); $('bar').style.width = '60%'; $('loadText').textContent = `Opening ${S.MAPS[n].name}`; show('loading');
  setTimeout(() => { try { S.useMap(n); buildWorld(scene); run(); } catch (e) { console.error(e); $('loadText').textContent = 'Something went wrong while loading: ' + e.message; $('crash').hidden = false; } opening = false; }, 60);
}
function run() { built = false; store.set('map', G.map); store.set('bag', G.bag); startNight(); if (document.hidden) pause(); }
function win() {
  G.rec.push(here()); const me = S.makeGuard(S.cleanRoute(G.rec, G.grabAt), G.night); me.note = remark(G.ran / (G.walked || 1), G.clock, Math.round(me.len * S.FEET)); G.guards.push(me);
  if (G.guards.length > S.MAXG) dropBody(G.guards.shift());
  G.active = G.guards.filter(g => g.body);
  G.score++; G.haul.push(G.loot[1]);
  if (G.score > G.best) { G.best = G.score; G.newBest = true; store.set('best', G.best); }
  G.mode = 'won'; G.timer = 1.5; G.meter = 0; G.reveal = 0; G.seenBy = null; A.escape(); hud(); say('You slip out into the rain.');
}
function caught(g, why) {
  Object.assign(G, { why, mode: 'caught', timer: opts.scares ? 2.2 : 1.7, caughtBy: g, seenBy: g, meter: 1, reveal: 0, grabbed: false, photo: false });
  G.turn = Math.atan2(-(g.x - G.p.x), -(g.z - G.p.z)); if (!opts.scares) A.sting(true); hud(); say('');
}
function timeUp() { // The alarm goes off and the doors lock
  Object.assign(G, { why: 'time', mode: 'caught', timer: 1.7, caughtBy: null, seenBy: null, meter: 0, reveal: 0, grabbed: false, photo: false }); A.sting(true); hud(); say('');
}
function over() {
  if (G.multi) return G.multi.caughtDone();
  G.mode = 'over'; if (document.pointerLockElement) document.exitPointerLock();
  const late = G.why === 'time'; $('headline').textContent = late ? pick(LATE) : pick(HEADS);
  $('story').textContent = late ? `The alarm went off on night ${G.night} ${G.has ? 'with the treasure already in the bag. The thief was still looking for the door' : 'before the thief even found the treasure'}. “I thought I had ages,” says the thief.` : `The thief was caught on night ${G.night} by the guard from night ${G.caughtBy.night}, ${G.why === 'touch' ? 'after walking right into them' : 'after standing in their flashlight beam'}. “I just had a feeling,” says the guard.`;
  $('tip').textContent = 'Tip: ' + (late ? (G.has ? 'you have one minute to get out once you take the treasure. Head straight for the green arrow.' : touch ? `you have two minutes to reach the treasure. Push your ${thumb('walk')} thumb further to run when no guards are near.` : `you have two minutes to reach the treasure. Hold ${keyName('run')} to run when no guards are near.`) : G.why === 'touch' ? (G.torch ? 'listen for footsteps, and let the guard walk past before you move.' : 'with your light off, listen for footsteps. They get louder as a guard comes closer.') : G.smoke && !G.smokeRest ? (touch ? 'tap Smoke when a light hits you. It blinds every guard nearby.' : `press ${keyName('smoke')} when a light hits you. The smoke blinds every guard nearby.`) : G.goggles && !G.gogRest ? (touch ? 'tap Goggles to see every guard through the walls.' : `press ${keyName('goggles')} to see every guard through the walls.`) : G.torch ? (touch ? 'turn your light off near guards. They notice you from much closer.' : `press ${keyName('light')} near guards. With your light off, they have to be much closer to see you.`) : 'step behind a wall or column corner as soon as the red mark appears.');
  $('haul').textContent = G.haul.length ? 'Still missing: ' + G.haul.slice(-4).join(', ') + (G.haul.length > 4 ? `, and ${G.haul.length - 4} more` : '') + '.' : 'Nothing was stolen. The museum is a little insulted.';
  $('result').textContent = `${G.score} ${G.score === 1 ? 'treasure' : 'treasures'} stolen. ${G.newBest ? 'New best!' : 'Best: ' + G.best + '.'}`;
  show('over'); $('again').disabled = true; setTimeout(() => { $('again').disabled = false; if (G.mode === 'over') $('again').focus({ preventScroll: true }); }, 500); hud();
}

/* ---------- Simulation ---------- */
function move(w, block) { // One step of walking. Returns whether you were running
  const p = G.p, run = w.run && (w.x || w.y), sp = run ? S.RUN : S.WALK, sn = Math.sin(p.yaw), cs = Math.cos(p.yaw);
  const ox = p.x, oz = p.z, floor = p.l;
  S.movePlayer(p, (w.x * cs + w.y * sn) * sp, (-w.x * sn + w.y * cs) * sp, block);
  const moved = Math.hypot(p.x - ox, p.z - oz); G.walked += moved; if (run) G.ran += moved; G.clock += DT; p.speed = moved / DT;
  const before = Math.floor(p.walk); p.walk += moved / (run ? 1.15 : .82);
  if (Math.floor(p.walk) !== before) A.step(null, false, run ? .30 : .11);
  const last = G.rec[G.rec.length - 1]; if (Math.hypot(p.x - last.x, p.z - last.z) >= .3) G.rec.push(here()); if (p.l !== floor) hud();
  return run;
}
function step() {
  G.time += DT; if (G.multi && G.multi.active) return G.multi.step();
  if (G.mode === 'title') { G.demo.forEach(g => S.stepGuard(g, 1.4)); return; }
  if (G.mode === 'intro') { if ((G.timer -= DT) <= 0) begin(); return; }
  if (G.mode === 'won') { if ((G.timer -= DT) <= 0) { G.night++; startNight(); } return; }
  if (G.mode === 'caught') { stepCaught(); return; }
  if (G.mode !== 'play') return;
  const p = G.p, run = move(wish(), G.block);
  const speed = S.guardSpeed(G.night), range = G.torch ? S.RANGE_LIT : S.RANGE_DARK; G.grace -= DT;
  let rise = 0, by = null;
  for (const g of G.guards) {
    S.stepGuard(g, speed);
    if (g.moving) { g.body.step += g.moving * DT; if (g.body.step > .75) { g.body.step = 0; const open = S.clear(g, p); if (S.dist(g, p) < 26) A.step({ x: g.x, y: g.y + .1, z: g.z }, !open, 1); } }
    if (G.grace > 0 || g.stun > 0) continue;
    const d = S.dist(g, p), open = d < 12 && S.clear(g, p);
    if (d < S.TOUCH && open) return caught(g, 'touch');
    if (S.sees(g, p, range)) { const r = 1 / (.45 + d / 10); if (r > rise) { rise = r; by = g; } }
    if (run && p.speed > 3.6 && d <= S.HEAR && open && S.hear(g, p)) say(`Guard from night ${g.night}: “Who's there?”`);
  }
  stepCams();
  if (rise) { if (G.meter === 0) A.spotted(); G.meter += rise * DT; G.seenBy = by; if (G.meter >= 1) return caught(by, 'light'); }
  else { G.meter = Math.max(0, G.meter - DT * .7); if (!G.meter) G.seenBy = null; }
  G.smokeRest = Math.max(0, G.smokeRest - DT); G.gogRest = Math.max(0, G.gogRest - DT);
  if (G.reveal > 0 && (G.reveal -= DT) <= 0) { G.reveal = 0; G.gogRest = GOGGLES_REST; A.goggles(false); hud(); }
  const was = Math.ceil(G.left); G.left -= DT; const now = Math.ceil(G.left);
  if (G.left <= 0) return timeUp();
  if (now !== was) { if (now === 30) say('30 seconds left!'); if (now <= 10) A.tick(null, false, now % 2 === 0); }
  if ((G.nextTalk -= DT) <= 0) { const near = G.guards.filter(g => g.stun <= 0 && g.l === p.l && S.dist(g, p) < 14); if (near.length) { const g = pick(near); say(`Guard from night ${g.night}: “${pick(MUTTER)}”`); } G.nextTalk = 9 + Math.random() * 7; }
  if (!G.has && p.l === G.block.l && Math.hypot(p.x - G.block.x, p.z - G.block.z) < S.GRAB) { G.has = true; G.rec.push(here()); G.grabAt = G.rec.length - 1; lootObj.visible = false; world.setExit(G.exit, true); G.left = S.EXIT_TIME; A.grab(); say('Got it! One minute to get out.'); hud(); }
  if (G.has && p.l === G.exit[4] && Math.hypot(p.x - mid(G.exit[0]) - G.exit[2] * .6, p.z - mid(G.exit[1]) - G.exit[3] * .6) < 1.05) return win();
  coach();
}
function stepCaught() {
  G.timer -= DT; const p = G.p, g = G.caughtBy; if (!g) { if (G.timer <= 0) over(); return; } let d = G.turn - p.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); p.yaw += d * Math.min(1, DT * 16); p.pitch += ((opts.scares ? .035 : 0) - p.pitch) * DT * 12;
  if (!G.grabbed && G.timer < (opts.scares ? 1.78 : 1.3)) { // Suddenly right in front of you
    G.grabbed = true; const a = Math.atan2(g.z - p.z, g.x - p.x), r = opts.scares ? .78 : 1.35; g.x = p.x + Math.cos(a) * r; g.z = p.z + Math.sin(a) * r; g.y = p.y; g.l = p.l; g.ang = a + Math.PI; g.moving = 0; p.yaw = G.turn; if (opts.scares) { G.shock = 1; A.sting(false); }
  }
  if (G.timer <= 0) over();
}
function begin() { if (G.mode !== 'intro' || G.multi) return; G.mode = 'play'; show(null); hud(); }
function useSmoke() {
  if (G.multi) return G.multi.hunter ? G.multi.swap() : G.mode === 'play' && G.multi.smoke();
  if (G.mode !== 'play' || !G.smoke || G.smokeRest > 0) return; G.smoke--; G.smokeRest = SMOKE_REST; G.meter = 0; G.seenBy = null; A.smoke(); hud();
  G.guards.forEach(g => { if (S.dist(g, G.p) < 9 && S.clear(g, G.p)) { g.stun = 5; A.cough({ x: g.x, y: g.y + 1.6, z: g.z }); say(`Guard from night ${g.night}: “Cough! Not my own smoke bomb!”`); } });
  for (const c of G.cams) if (c.l === G.p.l && Math.hypot(c.x - G.p.x, c.z - G.p.z) < 9) c.blind = 5;
  puff(G.p);
}
function puff(at) {
  for (let i = 0; i < 26; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTex, color: 0x7d8490, transparent: true, depthWrite: false, rotation: Math.random() * 6 })), a = Math.random() * 7, r = Math.random(); s.position.set(at.x, at.y + .4, at.z); s.userData = { vx: Math.cos(a) * r * 3.4, vy: .3 + Math.random() * 1.1, vz: Math.sin(a) * r * 3.4, t: 0, life: 3.6 + Math.random() * 1.6 }; s.renderOrder = 4; scene.add(s); G.clouds.push(s); }
}
function useGoggles() { if (G.multi) return G.multi.hunter ? G.multi.cycle(-1) : G.mode === 'play' && G.multi.goggles(); if (G.mode !== 'play' || !G.goggles || G.reveal > 0 || G.gogRest > 0) return; G.goggles--; G.reveal = 10; A.goggles(true); hud(); }
function next() { if (G.multi) G.multi.hunter ? G.multi.cycle(1) : G.multi.next(); }
function toggleTorch() { if (G.mode !== 'play' || (G.multi && (G.multi.hunter || G.multi.out || G.multi.menu))) return; G.torch = !G.torch; A.click(); hud(); }

/* ---------- Controls that can be changed ---------- */
const ACTIONS = [['forward', 'Walk forward', 'KeyW'], ['back', 'Walk back', 'KeyS'], ['left', 'Step left', 'KeyA'], ['right', 'Step right', 'KeyD'], ['run', 'Run', 'ShiftLeft'], ['light', 'Flashlight', 'KeyF'], ['smoke', 'Smoke (hunter: guards or cameras)', 'Space'], ['goggles', 'Goggles (hunter: previous)', 'KeyQ'], ['next', 'Next (hunter mode)', 'KeyE'], ['pause', 'Pause', 'KeyP'], ['mute', 'Sound on or off', 'KeyM'], ['full', 'Full screen', 'Enter']];
const ARROWS = { ArrowUp: 'forward', ArrowDown: 'back', ArrowLeft: 'left', ArrowRight: 'right' }, same = c => c === 'ShiftRight' ? 'ShiftLeft' : c; // Either Shift key works
const standard = () => Object.fromEntries(ACTIONS.map(a => [a[0], a[2]])); let binds = standard(), rebinding = null;
try { const b = JSON.parse(store.get('keys', '{}')); for (const a in binds) if (typeof b[a] === 'string') binds[a] = b[a]; if (!b.next) binds.next = ['KeyE', 'KeyR', 'KeyT', 'KeyG', 'KeyB', 'KeyV', 'KeyC', 'KeyX', 'KeyZ', 'KeyY', 'KeyU', 'KeyH'].find(k => !Object.entries(binds).some(([a, c]) => a !== 'next' && c === k)); if (new Set(Object.values(binds)).size < ACTIONS.length) binds = standard(); } catch (e) {}
const action = code => Object.keys(binds).find(a => binds[a] === same(code)) || ARROWS[code];
const keyName = a => { const c = binds[a]; return c.startsWith('Key') ? c.slice(3) : c.startsWith('Digit') ? c.slice(5) : ({ ShiftLeft: 'Shift', ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Backslash: '\\', BracketLeft: '[', BracketRight: ']', Minus: '-', Equal: '=', Backquote: '`' })[c] || c.replace(/([a-z])([A-Z0-9])/g, '$1 $2'); };
const walkKeys = () => ['forward', 'left', 'back', 'right'].map(keyName), thumb = n => (n === 'walk') !== opts.swap ? 'left' : 'right';
const look_ = { speed: Number(store.get('look', 1)) || 1 };
Object.assign(opts, { swap: store.get('swap', '0') === '1', invert: store.get('invert', '0') === '1' });
function takeKey(e) { // The next key pressed belongs to the action being changed. A key already in use swaps over
  e.preventDefault(); e.stopPropagation(); const a = rebinding, code = same(e.code); if (e.repeat) return;
  if (code === 'Escape') { rebinding = null; $('keyNote').textContent = ''; return drawKeys(); }
  if (!code || /^(Control|Alt|Meta|OS|Caps|Tab|F\d)/.test(code)) { $('keyNote').textContent = "That key can't be used. Try another one."; return; }
  const other = Object.keys(binds).find(b => b !== a && binds[b] === code), name = b => ACTIONS.find(x => x[0] === b)[1]; if (other) binds[other] = binds[a];
  binds[a] = code; rebinding = null; keys.clear(); store.set('keys', JSON.stringify(binds)); $('keyNote').textContent = other ? `${name(other)} is now ${keyName(other)}.` : ''; drawKeys();
}
function drawKeys() {
  $('keyList').replaceChildren(...ACTIONS.map(([a, label]) => { const b = document.createElement('button'), n = document.createElement('span'), k = document.createElement('kbd'); b.type = 'button'; n.textContent = label; k.textContent = rebinding === a ? 'Press a key' : keyName(a); b.className = rebinding === a ? 'wait' : ''; b.append(n, k); b.onclick = () => { rebinding = a; $('keyNote').textContent = 'Press the new key, or Esc to cancel.'; b.blur(); drawKeys(); }; return b; }));
  for (const k of document.querySelectorAll('[data-key]')) k.textContent = keyName(k.dataset.key);
  for (const t of document.querySelectorAll('[data-thumb]')) t.textContent = thumb(t.dataset.thumb);
  document.body.classList.toggle('swap', opts.swap); G.lastHint = null;
}
function openPanel(id) { G.panel = id; rebinding = null; $('keyNote').textContent = ''; drawKeys(); show(id); $(id).scrollTop = 0; $(id).querySelector('.back').focus({ preventScroll: true }); }
function closePanel() { G.panel = null; rebinding = null; show(G.mode === 'pause' || (G.multi && G.multi.menu) ? 'paused' : 'title'); }

/* ---------- Input ---------- */
const keys = new Set(), MOVE = { forward: [0, -1], back: [0, 1], left: [-1, 0], right: [1, 0] }; // Held actions, not held keys
let stick = null, look = null, lockOK = !touch;
function lock(again) { if (touch || document.pointerLockElement) return; try { const r = $('view').requestPointerLock(); if (r && r.catch) r.catch(() => { if (!again) setTimeout(() => { if (G.mode === 'play' || G.mode === 'intro') lock(true); }, 1400); }); } catch (e) {} }
function turn(dx, dy, k) { if (!['play', 'intro', 'won'].includes(G.mode)) return; k *= look_.speed; if (opts.invert) dy = -dy; G.looked += (Math.abs(dx) + Math.abs(dy)) * k; G.p.yaw -= dx * k; G.p.pitch = Math.max(-1.35, Math.min(1.35, G.p.pitch - dy * k)); }
function wish() {
  let x = 0, y = 0; keys.forEach(k => { if (MOVE[k]) { x += MOVE[k][0]; y += MOVE[k][1]; } }); x = Math.sign(x); y = Math.sign(y);
  const d = Math.hypot(x, y); if (d) return { x: x / d, y: y / d, run: keys.has('run') };
  if (stick) { const sx = stick.x - stick.ox, sy = stick.y - stick.oy, m = Math.hypot(sx, sy); if (m > 8) { const k = Math.min(1, (m - 4) / 40) / m; return { x: sx * k, y: sy * k, run: m > 74 }; } }
  return { x: 0, y: 0, run: false };
}
addEventListener('keydown', e => {
  if (rebinding) return takeKey(e);
  if (e.metaKey || e.ctrlKey || e.altKey || /^(INPUT|SELECT)$/.test(e.target.tagName) && ['mp', 'lobby'].some(i => !$(i).hidden)) return;
  if (G.panel) { if (e.code === 'Escape') closePanel(); return; }
  const playing = ['play', 'intro', 'won', 'caught'].includes(G.mode), a = action(e.code);
  if (MOVE[a] || a === 'run') { keys.add(a); if (playing) e.preventDefault(); if (G.mode === 'intro' && MOVE[a] && !e.repeat && G.timer < G.introLen - .7) begin(); }
  if (playing && (a || e.code === 'Space')) e.preventDefault();
  if (e.repeat) return;
  if (G.mode === 'intro' && !G.multi && (e.code === 'Space' || a === 'smoke')) begin(); else if (a === 'smoke') useSmoke();
  if (a === 'full' && playing) fullscreen();
  if (a === 'light') toggleTorch(); if (a === 'goggles') useGoggles(); if (a === 'next') next(); if (a === 'mute') setMute(!A.isMuted());
  if (a === 'pause' || e.code === 'Escape') G.mode === 'pause' ? resume() : pause();
});
addEventListener('keyup', e => { const a = action(e.code); if (a) keys.delete(a); });
addEventListener('blur', () => { keys.clear(); stick = look = null; });
document.addEventListener('mousemove', e => { if (document.pointerLockElement) turn(e.movementX, e.movementY, .0021); });
let heldAt = 0; // When the mouse was captured. Losing it without really having had it is the browser being slow, not Esc
document.addEventListener('pointerlockchange', () => { if (document.pointerLockElement) { heldAt = performance.now(); return; } const held = heldAt && performance.now() - heldAt > 400; heldAt = 0; if (!held || document.hidden) return; if (performance.now() - fsAt < 1500 && ['play', 'intro', 'won'].includes(G.mode)) lock(); else pause(); });
// Full screen, on computers. Switching can briefly let go of the mouse, which shouldn't pause the game
let fsAt = -1e9; const doc = document, root = doc.documentElement, isFull = () => !!(doc.fullscreenElement || doc.webkitFullscreenElement);
function fullscreen() {
  if (touch) return; fsAt = performance.now();
  try { const r = isFull() ? (doc.exitFullscreen || doc.webkitExitFullscreen).call(doc) : (root.requestFullscreen || root.webkitRequestFullscreen).call(root); if (r && r.catch) r.catch(() => {}); } catch (e) {}
}
for (const e of ['fullscreenchange', 'webkitfullscreenchange']) doc.addEventListener(e, () => { doc.body.classList.toggle('full', isFull()); $('fsText').textContent = isFull() ? 'Exit full screen' : 'Full screen'; if (renderer) resize(); });
if (!touch && (doc.fullscreenEnabled || doc.webkitFullscreenEnabled)) for (const b of doc.querySelectorAll('.fs')) { b.hidden = false; if (b.tagName === 'BUTTON') b.onclick = () => { b.blur(); fullscreen(); }; }
$('view').addEventListener('pointerdown', e => {
  if (G.mode === 'intro') begin(); if (e.pointerType === 'mouse') { if (document.pointerLockElement) return; lock(); look = { id: e.pointerId, x: e.clientX, y: e.clientY, k: .005 }; return; }
  if ((opts.swap ? e.clientX > innerWidth * .55 : e.clientX < innerWidth * .45) && !stick) stick = { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: e.clientX, y: e.clientY }; else if (!look) look = { id: e.pointerId, x: e.clientX, y: e.clientY, k: .0062 };
  drawStick();
});
addEventListener('pointermove', e => {
  if (stick && e.pointerId === stick.id) { stick.x = e.clientX; stick.y = e.clientY; drawStick(); }
  if (look && e.pointerId === look.id && !document.pointerLockElement) { turn(e.clientX - look.x, e.clientY - look.y, look.k); look.x = e.clientX; look.y = e.clientY; }
});
for (const t of ['pointerup', 'pointercancel']) addEventListener(t, e => { if (stick && e.pointerId === stick.id) { stick = null; drawStick(); } if (look && e.pointerId === look.id) look = null; });
for (const t of ['gesturestart', 'contextmenu']) document.addEventListener(t, e => e.preventDefault());
$('view').addEventListener('touchmove', e => e.preventDefault(), { passive: false });
function drawStick() { const s = $('stick'); s.hidden = !stick; if (!stick) return; s.style.left = stick.ox + 'px'; s.style.top = stick.oy + 'px'; const dx = stick.x - stick.ox, dy = stick.y - stick.oy, m = Math.hypot(dx, dy), k = m > 78 ? 78 / m : 1; s.firstElementChild.style.transform = `translate(${dx * k}px,${dy * k}px)`; s.classList.toggle('run', m > 74); }

/* ---------- Screens and heading ---------- */
function show(id) { for (const s of ['loading', 'title', 'intro', 'paused', 'over', 'options', 'help', 'mp', 'lobby', 'mend', 'changes']) $(s).hidden = s !== id; $('menu').hidden = id !== 'title' && id !== 'paused'; if (!$('menu').hidden) $(id).querySelector('.slot').append($('menu')); document.body.dataset.mode = G.mode; }
function pause() { if (G.multi) { if (G.multi.active && !G.multi.menu) G.multi.toggleMenu(); return; } if (!['play', 'intro', 'won', 'caught'].includes(G.mode)) return; if (G.mode === 'caught') return; G.was = G.mode; G.mode = 'pause'; keys.clear(); stick = look = null; drawStick(); if (document.pointerLockElement) document.exitPointerLock(); show('paused'); $('resume').focus(); }
function resume() { if (G.multi) { G.multi.close(true); A.start(); return; } if (G.mode !== 'pause') return; G.panel = null; G.mode = G.was; show(G.mode === 'intro' ? 'intro' : null); A.start(); lock(); hud(); }
function say(t) { $('caption').textContent = t; $('caption').classList.toggle('on', !!t); G.caption = t ? 3.6 : 0; }
function hud() {
  document.body.dataset.mode = G.mode; $('night').textContent = 'Night ' + G.night; $('floor').textContent = S.LEVELS > 1 ? `Floor ${G.p.l + 1} of ${S.LEVELS}` : ''; $('score').textContent = G.multi ? G.multi.score() : `Stolen ${G.score}   Best ${G.best}`; $('mNext').hidden = !G.multi || !(G.multi.hunter || G.multi.out); document.body.classList.toggle('out', !!G.multi && G.multi.out); if (G.multi) $('mSwapText').textContent = G.multi.cam ? 'Guards' : 'Cameras';
  $('goggles').hidden = G.night < 3; gear(); $('torch').classList.toggle('off', !G.torch); coach();
}
const climbHint = up => `The treasure is ${up > 0 ? 'upstairs' : 'downstairs'}. Follow the white stairs mark at the top.`;
// The clock, and how many of each gadget are left or how long until the next
const set = (id, t) => { if ($(id).textContent !== t) $(id).textContent = t; };
function gear() {
  const s = Math.max(0, Math.ceil(G.left || 0)), on = G.reveal > 0, left = (n, rest, name) => rest > 0 && n ? `Wait ${Math.ceil(rest)}` : `${name} ${n}`;
  set('clock', `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`); $('clock').classList.toggle('low', s <= 20);
  set('smokeText', left(G.smoke, G.smokeRest, 'Smoke')); $('smoke').disabled = !G.smoke || G.smokeRest > 0;
  set('gogText', on ? Math.ceil(G.reveal) + ' s' : left(G.goggles, G.gogRest, 'Goggles')); $('goggles').disabled = !on && (!G.goggles || G.gogRest > 0); $('goggles').classList.toggle('on', on);
}
// One short instruction at a time, based on what the player has and hasn't done yet
function goal() { return G.has ? { x: mid(G.exit[0]), y: G.exit[4] * P, z: mid(G.exit[1]), l: G.exit[4] } : G.block; }
let stairsTo = null, stairsAt = 0; // The staircase to take next, when the goal is on another floor
function coach() {
  let h = ''; const p = G.p;
  if (G.multi) { stairsAt = G.time; const to = goal(); stairsTo = !G.multi.hunter && to.l !== p.l ? S.nextStairs(p, G.has ? G.exit : G.tre) : null; if (G.mode === 'play') h = G.multi.hint(); }
  else if (G.mode === 'play') {
    const to = goal(), up = to.l - p.l; if (!up || G.time - stairsAt > .2 || G.time < stairsAt) { stairsAt = G.time; stairsTo = up ? S.nextStairs(p, G.has ? G.exit : G.tre) : null; }
    const tx = to.x, tz = to.z, off = Math.abs((S.bearing(tx - p.x, tz - p.z) + p.yaw * 180 / Math.PI + 900) % 360 - 180), near = !up && Math.hypot(tx - p.x, tz - p.z) < 5;
    if (!touch && !document.pointerLockElement && G.looked < .3) h = 'Click the screen, then move the mouse to look around.';
    else if (G.meter > 0 && G.night < 6) h = 'A flashlight is on you. Get out of the light!';
    else if (G.night === 1) {
      if (G.looked < .5) h = touch ? `Drag your ${thumb('look')} thumb to look around.` : 'Move the mouse to look around.';
      else if (G.walked < 2) h = touch ? `Drag your ${thumb('walk')} thumb to walk.` : `Hold ${keyName('forward')} to walk. ${keyName('left')}, ${keyName('back')} and ${keyName('right')} work too.`;
      else if (G.has) h = near ? 'Walk out through the door.' : up ? `You got it! The exit is ${up > 0 ? 'upstairs' : 'downstairs'}. Follow the white stairs mark.` : 'You got it! Now follow the green arrow to the exit.';
      else if (near) h = 'Walk right up to the treasure to take it.';
      else if (up) h = climbHint(up);
      else if (off > 40) h = 'The gold arrow at the top points to the treasure. Turn until it is in the middle.';
      else h = 'Head for the treasure. If a wall is in the way, walk around it.';
    } else if (G.has && G.night < 4) h = up ? `The exit is ${up > 0 ? 'upstairs' : 'downstairs'}. Follow the white stairs mark.` : 'Follow the green arrow to the exit.';
    else if (G.night === 2) h = G.clock < 8 ? 'One guard tonight, walking the way you walked last night. Stay out of the light.' : G.clock < 16 ? 'Stay out of the red areas too. Security cameras follow you and call the guards.' : G.clock < 25 ? (touch ? 'In trouble? Smoke blinds guards who are close. You get three a night.' : `In trouble? ${keyName('smoke')} drops smoke that blinds guards who are close. You get three a night.`) : (touch ? 'Tap Light to turn yours off. Guards notice you less in the dark.' : `Press ${keyName('light')} to turn your light off. Guards notice you less in the dark.`);
    else if (G.night === 3 && (G.goggles === USES || G.reveal > 0)) h = touch ? 'Tap Goggles to see every guard for 10 seconds. You get three a night.' : `Press ${keyName('goggles')} for goggles that show every guard for 10 seconds. You get three a night.`;
  }
  if (G.lastHint !== h) { G.lastHint = h; $('hint').textContent = h; }
}
// The staff card of the guard you have just become
function hireCard(show) {
  const g = G.guards[G.guards.length - 1]; $('card').hidden = !show || !g; if (!show || !g) return;
  $('cNight').textContent = 'You, from night ' + g.night; $('cNote').textContent = g.note; const f = $('cFace').getContext('2d'); if (G.mug) f.drawImage(G.mug, 0, 0, 240, 280);
}
function drawRoute() {
  const g = G.guards[G.guards.length - 1], c = $('cRoute'); if (!g || $('card').hidden) return; const x = c.getContext('2d'), r = g.route, many = S.LEVELS > 1, flat = q => many ? q.z * .5 - q.y * 2.2 : q.z, xs = r.map(q => q.x), zs = r.map(flat), x0 = Math.min(...xs), z0 = Math.min(...zs), w = Math.max(...xs) - x0, h = Math.max(...zs) - z0, k = Math.min((c.width - 48) / (w || 1), (c.height - 48) / (h || 1)), ox = (c.width - w * k) / 2, oz = (c.height - h * k) / 2;
  const upto = Math.max(0, Math.min(1, (G.introLen - G.timer - .5) / 1.6)) * g.len, pt = q => [ox + (q.x - x0) * k, oz + (flat(q) - z0) * k]; x.clearRect(0, 0, c.width, c.height); x.lineWidth = 6; x.lineCap = x.lineJoin = 'round'; x.strokeStyle = '#a3261c'; x.beginPath(); x.moveTo(...pt(r[0])); for (let i = 1; i < r.length && g.cum[i] <= upto; i++) x.lineTo(...pt(r[i])); const e = pt(S.at(g, upto)); x.lineTo(...e); x.stroke(); x.fillStyle = '#1d1811'; x.beginPath(); x.arc(...e, 9, 0, 7); x.fill();
}
function remark(share, secs, feet) { return share > .6 ? `Ran almost everywhere. Please don't run in the museum.` : G.grabAt < 2 ? 'Very direct.' : secs > 90 ? `Took ${Math.round(secs / 60 * 2) / 2} minutes. Thorough, or lost.` : G.smoke < USES ? `Set off ${USES - G.smoke === 1 ? 'a smoke bomb' : USES - G.smoke + ' smoke bombs'}. Says it was the toast.` : G.torch ? `Walks ${feet} ft a shift and never looks behind.` : 'Works in the dark. Saves on electricity.'; }
const cctx = $('compass').getContext('2d');
function drawCompass() {
  const c = $('compass'), w = c.clientWidth, h = c.clientHeight, k = Math.min(2, devicePixelRatio || 1); if (!w) return; if (c.width !== Math.round(w * k)) { c.width = Math.round(w * k); c.height = Math.round(h * k); }
  const x = cctx, p = G.p, to = goal(), tx = to.x, tz = to.z, up = to.l - p.l, head = (-p.yaw * 180 / Math.PI % 360 + 360) % 360, brg = S.bearing(tx - p.x, tz - p.z), feet = Math.max(0, Math.round((up ? S.dist(to, p) : Math.hypot(tx - p.x, tz - p.z)) * S.FEET)), col = G.has ? '#7dffb8' : '#ffd27a';
  x.setTransform(k, 0, 0, k, 0, 0); x.clearRect(0, 0, w, h); const ppd = w / 130; x.textAlign = 'center'; x.textBaseline = 'middle';
  const off = a => ((a - head + 540) % 360) - 180;
  for (let a = 0; a < 360; a += 15) { const d = off(a); if (Math.abs(d) > 65) continue; const X = w / 2 + d * ppd, al = 1 - Math.pow(Math.abs(d) / 65, 3); x.globalAlpha = al * .9; x.fillStyle = '#e8ecf4'; if (a % 45 === 0) { x.font = (a % 90 ? '600 13px' : '700 17px') + ' system-ui, sans-serif'; x.fillText(S.compass(a), X, 13); x.fillRect(X - 1, 25, 2, 8); } else x.fillRect(X - .5, 27, 1, 5); }
  if (G.reveal > 0) for (const g of G.guards) { const q = Math.max(-62, Math.min(62, off(S.bearing(g.x - p.x, g.z - p.z)))), X = w / 2 + q * ppd; x.globalAlpha = Math.min(1, G.reveal) * (g.l === p.l ? 1 : .4); x.fillStyle = '#ff4a3c'; x.beginPath(); x.moveTo(X, 22); x.lineTo(X + 5, 28); x.lineTo(X, 34); x.lineTo(X - 5, 28); x.fill(); }
  x.globalAlpha = 1; const d = off(brg), e = Math.max(-61, Math.min(61, d)), X = w / 2 + e * ppd; x.fillStyle = col; x.beginPath();
  if (Math.abs(d) <= 61) { x.moveTo(X, 34); x.lineTo(X - 8, 46); x.lineTo(X + 8, 46); } else { const s = Math.sign(d); x.moveTo(X + s * 9, 38); x.lineTo(X - s * 4, 31); x.lineTo(X - s * 4, 45); } x.fill();
  if (up && stairsTo) { // A little flight of white stairs
    const q = Math.max(-58, Math.min(58, off(S.bearing(stairsTo.x - p.x, stairsTo.z - p.z)))), X = w / 2 + q * ppd, m = up > 0 ? 1 : -1; x.beginPath(); x.moveTo(X - 10 * m, 46); for (let i = 0; i < 4; i++) { x.lineTo(X + (-10 + i * 5) * m, 42 - i * 4); x.lineTo(X + (-5 + i * 5) * m, 42 - i * 4); } x.lineTo(X + 10 * m, 46); x.closePath(); x.strokeStyle = '#05070c'; x.lineWidth = 4; x.stroke(); x.fillStyle = '#fff'; x.fill();
  }
  const t = `${feet} ft ${S.compass(brg)}` + (up ? `, ${Math.abs(up)} ${Math.abs(up) === 1 ? 'floor' : 'floors'} ${up > 0 ? 'up' : 'down'}` : ''); if (G.lastDist !== t) { G.lastDist = t; $('dist').textContent = t; } const n = G.has ? 'Exit' : G.loot[1]; if (G.lastName !== n) { G.lastName = n; $('what').textContent = n; } $('where').style.color = col;
}
function setMute(v) { A.mute(v); $('mute').classList.toggle('off', v); $('mute').setAttribute('aria-label', v ? 'Turn sound on' : 'Mute sound'); }
$('start').onclick = newGame; $('again').onclick = newGame; $('restart').onclick = () => G.multi ? G.multi.leave() : newGame(); $('resume').onclick = resume;
for (const b of document.querySelectorAll('.faster')) b.onclick = () => { store.set('high', 0); location.reload(); };
$('pauseBtn').onclick = () => { $('pauseBtn').blur(); pause(); }; $('mute').onclick = () => { $('mute').blur(); setMute(!A.isMuted()); };
$('smoke').onclick = () => { $('smoke').blur(); useSmoke(); }; $('goggles').onclick = () => { $('goggles').blur(); useGoggles(); }; $('mNext').onclick = () => { $('mNext').blur(); next(); }; $('mSwap').onclick = () => { $('mSwap').blur(); useSmoke(); }; $('mPrev').onclick = () => { $('mPrev').blur(); useGoggles(); }; $('torch').onclick = () => { $('torch').blur(); toggleTorch(); };
$('scares').checked = opts.scares; $('scares').onchange = e => { opts.scares = e.target.checked; store.set('scares', opts.scares ? 1 : 0); };
$('bright').value = opts.bright; $('bright').oninput = e => { opts.bright = Number(e.target.value); store.set('bright', opts.bright); };
$('high').checked = opts.high; $('high').onchange = e => { store.set('high', e.target.checked ? 1 : 0); $('reload').hidden = e.target.checked === opts.high; };
$('reload').onclick = () => location.reload();
for (const b of document.querySelectorAll('[data-open]')) b.onclick = () => openPanel(b.dataset.open); for (const b of document.querySelectorAll('.back')) b.onclick = closePanel;
$('look').value = look_.speed; $('look').oninput = e => { look_.speed = Number(e.target.value); store.set('look', look_.speed); };
for (const o of ['swap', 'invert']) { $(o).checked = opts[o]; $(o).onchange = e => { opts[o] = e.target.checked; store.set(o, opts[o] ? 1 : 0); drawKeys(); }; }
$('resetKeys').onclick = () => { binds = standard(); rebinding = null; keys.clear(); store.set('keys', '{}'); $('keyNote').textContent = 'Keys are back to normal.'; drawKeys(); }; drawKeys();
for (const e of ['pointerdown', 'keydown', 'touchend']) addEventListener(e, () => { if (document.hidden || G.mode === 'load') return; if (G.mode === 'title') A.start(); else A.wake(); }, { passive: true }); // Phones and headphone changes can stop the sound
document.addEventListener('visibilitychange', () => { if (document.hidden) { pause(); A.suspend(); } else if (G.mode !== 'load' && G.mode !== 'title') A.start(); });
addEventListener('resize', () => renderer && resize());
$('view').addEventListener('webglcontextlost', e => { e.preventDefault(); pause(); G.mode = 'load'; show('loading'); if (document.pointerLockElement) document.exitPointerLock(); $('loadText').textContent = 'The graphics stopped. Your best score is saved.'; $('crash').hidden = false; });
$('crash').onclick = () => location.reload();
$('version').textContent = 'Version ' + VERSION; // The changelog
$('changeList').replaceChildren(...CHANGES.map(([v, day, notes]) => { const s = document.createElement('section'), h = document.createElement('h3'), ul = document.createElement('ul'); h.textContent = `Version ${v}, ${day}`; ul.append(...notes.map(n => { const li = document.createElement('li'); li.textContent = n; return li; })); s.append(h, ul); return s; }));

/* ---------- Hunter mode ---------- */
const multi = makeMulti({
  G, store, touch, LOOT, show, say, hud, coach, set, keyName, wish, lock, move, puff, caught, timeUp, stepCaught, addBody, dropBody, hideBody, scene: () => scene, lootObj: () => lootObj,
  freeze() { keys.clear(); stick = look = null; drawStick(); if (document.pointerLockElement) document.exitPointerLock(); },
  openMap(n, done) { // Everyone builds the same museum from its number
    G.mode = 'load'; G.active = []; dropCams(); Object.assign(G, { seenBy: null, reveal: 0, meter: 0 }); for (const g of [...G.guards, ...(G.demo || [])]) dropBody(g); G.guards = []; G.demo = null; built = false;
    $('bar').style.width = '60%'; $('loadText').textContent = `Opening ${S.MAPS[n].name}`; show('loading'); $('restart').textContent = 'Leave the match'; $('pauseText').textContent = 'The match keeps going while this is open.';
    setTimeout(() => { try { S.useMap(n); buildWorld(scene); done(); $('loadText').textContent = 'Waiting for the others'; } catch (e) { console.error(e); $('loadText').textContent = 'Something went wrong while loading: ' + e.message; $('crash').hidden = false; } }, 60);
  },
  night({ night, secs, my, nowhere }) {
    Object.assign(G, { mode: 'intro', night, timer: secs, introLen: secs, looked: 0, walked: 0, ran: 0, clock: 0, why: '', ent: my ? my.ent : S.DOORS[0], exit: my ? my.exit : S.DOORS[0], tre: my ? my.tre : [1, 1, 0, 0, 0], loot: my ? my.loot : LOOT[0], has: false, left: S.FIND_TIME, smoke: USES, smokeRest: 0, goggles: my ? my.goggles : 0, gogRest: 0, reveal: 0, meter: 0, seenBy: null, caughtBy: null, grabbed: false, pulse: 0, shock: 0, torch: true, rec: [], grabAt: 0 });
    const p = G.p; if (my) { Object.assign(p, { x: mid(my.ent[0]), y: my.ent[4] * P, z: mid(my.ent[1]), l: my.ent[4], pitch: 0, walk: 0, speed: 0, yaw: Math.atan2(my.ent[2], my.ent[3]) }); } G.rec = [here()];
    G.block = my ? { x: mid(my.tre[0]), y: my.tre[4] * P, z: mid(my.tre[1]), l: my.tre[4], r: .36 } : nowhere; pedestal.position.set(G.block.x, G.block.y, G.block.z);
    lootObj.clear(); if (my) { const o = prop(G.loot[0], G.loot[2], 'max'); o.position.y = 1.06; lootObj.add(o); } lootObj.position.copy(pedestal.position);
    G.active = G.guards; world.setExit(G.exit, false); placeCams(); $('card').hidden = true; $('iMap').hidden = night > 1; $('iMap').textContent = `${S.MAP.name}, ${S.LEVELS} ${S.LEVELS === 1 ? 'floor' : 'floors'}`;
    $('iNight').textContent = `Night ${night} of 5`; $('iName').textContent = G.loot[1]; $('iSteal').hidden = !my; say(''); if (!multi.menu) show('intro'); else document.body.dataset.mode = G.mode; lock(); if (night > 1) A.door();
  }
});

/* ---------- Each frame ---------- */
const torchDir = new THREE.Vector3(0, 0, -1), fwd = V();
let storm = { next: 5, t: 9, power: 0 }, beat = 0, tickT = 0, tock = false, nextCreak = 12, flick = 0, nextFlick = 20, hemiBase = .42;
function frameWorld(dt) {
  const mode = G.mode === 'pause' ? G.was : G.mode, p = G.p, title = mode === 'title' || mode === 'load';
  uniforms.time.value += dt; if (G.multi) G.multi.frame(); const W = G.multi && G.mode !== 'over' ? G.multi.cam : null; // W: the security camera being watched
  // Lightning and thunder
  storm.t += dt; if ((storm.next -= dt) < 0) { storm = { next: 9 + Math.random() * 17, t: 0, power: .45 + Math.random() * .55 }; A.thunder(storm.power, 2.6 - storm.power * 2.3); }
  const s = storm.t; G.flash = storm.power * (Math.exp(-s * 16) + (s > .13 ? .85 * Math.exp(-(s - .13) * 7) : 0) + (s > .42 ? .4 * Math.exp(-(s - .42) * 9) : 0)) * (s < 3 ? 1 : 0); uniforms.flash.value = G.flash;
  hemi.intensity = hemiBase + G.flash * 2.2; scene.environmentIntensity = .5 + G.flash * 1.8;
  renderer.toneMappingExposure = 1.15 * opts.bright;
  if (title) { const t = G.time * .05; const [l, r, c0, c1] = S.MAP.view; Object.assign(cam, { l, y: l * P }); camera.position.set(((c0 + c1 + 1) / 2 + Math.sin(t) * (c1 - c0) / 2) * T, cam.y + 1.9, mid(r) + Math.sin(t * 2.3) * .5); camera.rotation.set(.02, Math.cos(t) > 0 ? -Math.PI / 2 + Math.sin(t * 3.1) * .5 : Math.PI / 2 + Math.sin(t * 3.1) * .5, 0); G.camYaw = G.camYaw ?? camera.rotation.y; let d = camera.rotation.y - G.camYaw; G.camYaw += d * Math.min(1, dt * .6); camera.rotation.y = G.camYaw; }
  else {
    const bob = Math.sin(p.walk * Math.PI * 2 * .5) * .022, up = Math.abs(Math.cos(p.walk * Math.PI)) * .03; G.shock = Math.max(0, (G.shock || 0) - dt * 1.1);
    const j = G.shock * .035; camera.position.set(p.x + Math.cos(p.yaw) * bob + (Math.random() - .5) * j, p.y + CAM_H + up - .015 + (Math.random() - .5) * j, p.z - Math.sin(p.yaw) * bob); camera.rotation.set(p.pitch + (Math.random() - .5) * j, p.yaw + (Math.random() - .5) * j, bob * .12);
  }
  if (W) { camera.position.set(W.x, W.y, W.z); camera.rotation.set(-.4, -W.face - Math.PI / 2, 0); post.wide.eye.copy(camera.position); post.wide.face = W.face; post.wide.half = W.turn; post.wide.quad.material.uniforms.time.value = uniforms.time.value; post.wide.quad.material.uniforms.dead.value = W.blind > 0 ? 1 : 0; hemi.intensity += 1.5; }
  post.setWide(W); scene.fog.density = W ? .008 : .022; torch.angle = G.multi && G.multi.hunter ? S.HALF + .05 : .60;
  cam.x = camera.position.x; cam.z = camera.position.z; if (!title) { cam.l = p.l; cam.y = p.y; } cull(cam);
  camera.updateMatrixWorld(); camera.getWorldDirection(fwd); torchDir.lerp(fwd, Math.min(1, dt * 14)).normalize();
  // Your flashlight
  if (opts.scares && mode === 'play' && (nextFlick -= dt) < 0) { nextFlick = 25 + Math.random() * 35; flick = .7; } flick = Math.max(0, flick - dt);
  const dim = flick > 0 ? (Math.sin(flick * 60) > -.2 ? .25 : 1) : 1, on = title ? 1 : G.torch && !G.grabbed ? 1 : 0;
  torch.position.copy(camera.position).addScaledVector(v1.set(1, 0, 0).applyQuaternion(camera.quaternion), .2); torch.position.y -= .17; torch.position.addScaledVector(torchDir, Math.min(.42, Math.max(0, S.castRay(cam.l, cam.x, cam.z, fwd.x, fwd.z, 1) - .3))); torch.target.position.copy(torch.position).addScaledVector(torchDir, 5).addScaledVector(v1, -.12);
  
  const hl = Math.hypot(torchDir.x, torchDir.z) || 1, stair = S.stairOf(cam), down = (stair ? (torchDir.x * stair.dx + torchDir.z * stair.dz) * P / (S.STEPS * T) : 0) - torchDir.y, // How steeply the beam meets the floor or the steps
     hit = Math.min(S.castRay(cam.l, cam.x, cam.z, torchDir.x / hl, torchDir.z / hl, 14) / hl, down > .02 ? CAM_H / down : 14);
  let lit = hit; for (const g of [...(G.active || []), ...S.posts, ...(title ? [] : [G.block])]) { if (g.l !== cam.l) continue; const dx = g.x - camera.position.x, dz = g.z - camera.position.z, d = Math.hypot(dx, dz); const near = d * (g.route ? .6 : 1); if (near < lit && (dx * torchDir.x + dz * torchDir.z) / d > .86 && S.clear(cam, { x: g.x, z: g.z, l: g.l, y: g.y ?? cam.y })) lit = near; }
  G.eye = (G.eye || 1) + (Math.max(.07, Math.min(1, Math.pow(lit / 6, 1.5))) - (G.eye || 1)) * Math.min(1, dt * 5); // Eyes adjust to bright, close surfaces
  torch.intensity = 300 * on * dim * G.eye; torch.shadow.autoUpdate = on > 0;
  bounce.position.copy(camera.position).addScaledVector(torchDir, Math.max(.3, Math.min(hit * .5, hit - .9))); { let room = 1; for (let i = 0; i < 8; i++) room = Math.min(room, S.castRay(cam.l, bounce.position.x, bounce.position.z, Math.cos(i * .785), Math.sin(i * .785), 1)); bounce.intensity = on * dim * Math.min(3, 12 / (1 + hit * hit * .5)) * room * room; } // Dimmer beside a wall, so it never leaves a hot spot
  dust.material.uniforms.dir.value.copy(torchDir); dust.material.uniforms.on.value = on * dim; viewTorch.visible = !title && !W && !(G.multi && G.multi.out && !G.multi.watching && G.mode !== 'caught') && !G.grabbed && G.mode !== 'over';
  viewTorch.position.set(.17 + Math.sin(p.walk * Math.PI) * .006, -.15 + Math.abs(Math.cos(p.walk * Math.PI)) * .006, -.34); viewTorch.rotation.set(.07, Math.PI + .09, 0);
  if (G.grabbed) { bounce.position.copy(camera.position); bounce.position.y -= .35; bounce.intensity = .9; }
  const rv = G.reveal > 0 ? Math.min(1, G.reveal) * Math.min(1, (10 - G.reveal) * 4 + .05) : 0; xray.uniforms.power.value = rv; post.look.scan.value = rv;
  if (G.mode === 'play') gear();
  // Guards
  for (const g of G.active || []) drawGuard(g, G.mode === 'pause' ? 0 : dt, G.mode === 'caught' && G.grabbed && g === G.caughtBy);
  drawCams(); if (G.active) assignLights();
  // Treasure and exit
  if (!title) {
    lootObj.rotation.y = G.time * .7; lootObj.position.y = G.block.y + Math.sin(G.time * 1.7) * .02 + .05; lootLight.position.set(G.block.x, G.block.y + 2.1, G.block.z); lootLight.intensity = G.has || !floorShown(G.block.l) ? 0 : 3.2; exitLight.intensity = G.has && floorShown(G.exit[4]) ? 5 : 0; pedestal.visible = floorShown(G.block.l); lootObj.visible = pedestal.visible && !G.has; const E = world.doors.find(d => d.D === G.exit); if (E) exitLight.position.set(E.x + E.n[0] * .6, E.y + 3.1, E.z + E.n[2] * .6);
  }
  for (const c of G.clouds) { const u = c.userData; u.t += dt; const k = Math.exp(-u.t * 1.6); c.position.x += u.vx * dt * k; c.position.y += u.vy * dt * k; c.position.z += u.vz * dt * k; c.scale.setScalar(.8 + (1 - Math.exp(-u.t * 1.8)) * 3); c.material.opacity = Math.min(1, u.t * 6) * Math.max(0, 1 - u.t / u.life) * .75 * Math.min(1, .10 + Math.max(0, c.position.distanceTo(camera.position) - 1.2) * .35); c.material.color.setScalar(.16 + G.flash + (on ? .10 : 0)); if (u.t > u.life) { scene.remove(c); c.material.dispose(); } }
  G.clouds = G.clouds.filter(c => c.userData.t <= c.userData.life);
  const w = world.watchers.filter(q => q.l === cam.l).sort((a, b) => Math.hypot(a.x - cam.x, a.z - cam.z) - Math.hypot(b.x - cam.x, b.z - cam.z))[0]; if (w) { const dx = camera.position.x - w.x, dz = camera.position.z - w.z, side = dx * w.right[0] + dz * w.right[1], out = Math.max(.4, dx * w.n[0] + dz * w.n[2]); uniforms.gaze.value.set(Math.max(-1, Math.min(1, side / out * 1.1)) + .25, Math.max(-1, Math.min(1, (camera.position.y - w.y) / out))); }
  // Sound that depends on where you are
  A.listener(camera.position.x, camera.position.y, camera.position.z, fwd.x, fwd.z);
  if (G.mode === 'play' || G.mode === 'title') {
    let nw = 9; for (const w of windowsAt) nw = Math.min(nw, Math.hypot(w.x - p.x, w.y - p.y - 2.6, w.z - p.z)); let ng = 30; for (const g of G.guards) if (g.stun <= 0) ng = Math.min(ng, S.dist(g, p) + (g.l === p.l ? 0 : 4));
    A.ambient(Math.max(0, 1 - nw / 8), Math.min(1, G.meter + Math.max(0, 1 - ng / 12)));
    if ((tickT -= dt) < 0) { tickT = 1; tock = !tock; for (const c of clocks) if (S.dist(c, p) < 16) A.tick({ x: c.x, y: c.y + 1.6, z: c.z }, !S.clear(c, p), tock); }
    if (G.mode === 'play' && opts.scares && (nextCreak -= dt) < 0) { nextCreak = 14 + Math.random() * 22; const a = Math.random() * 7; A.creak({ x: p.x + Math.cos(a) * 7, y: p.y + (p.l < S.LEVELS - 1 && Math.random() < .5 ? P : 1), z: p.z + Math.sin(a) * 7 }); }
    const fear = Math.max(G.meter, ng < 7 ? (1 - ng / 7) * .6 : 0); if (G.mode === 'play' && fear > .05 && (beat -= dt) < 0) { beat = .95 - fear * .5; A.heart(.35 + fear * .6); }
  }
  if (G.caption && (G.caption -= dt) <= 0) say('');
  // Which way the light on you is coming from
  const arc = $('arc'); if (G.seenBy && G.mode === 'play' && G.meter > 0) { const g = G.seenBy, rel = S.bearing(g.x - p.x, g.z - p.z) + p.yaw * 180 / Math.PI; arc.style.opacity = Math.min(1, .35 + G.meter); arc.style.transform = `rotate(${rel}deg)`; } else arc.style.opacity = 0;
  const L = post.look; L.time.value = uniforms.time.value; L.danger.value += ((G.mode === 'over' ? 0 : G.mode === 'caught' && G.grabbed ? .15 : G.meter) - L.danger.value) * Math.min(1, dt * 9); L.shock.value = G.shock || 0;
  let fade = 1; if (G.mode === 'won') fade = Math.max(0, G.timer / 1.5 * 1.4 - .3); if (G.mode === 'intro') { fade = Math.min(1, (G.introLen - G.timer) * .8); drawRoute(); } if (G.mode === 'caught') fade = !G.caughtBy ? Math.min(1, G.timer * 1.4) : opts.scares ? (G.grabbed ? Math.min(1, G.timer * 3) : .05 + Math.max(0, (G.timer - 1.95) * 6)) : G.grabbed ? Math.min(1, (1.3 - G.timer) * 5, G.timer * 3) : Math.max(0, (G.timer - 1.32) * 4); if (G.mode === 'over') fade = .25; L.fade.value = fade;
  if (!title && G.mode !== 'over' && !(G.multi && (G.multi.hunter || G.multi.out))) drawCompass();
}
// The guard's staff photo, taken once while loading
function mugshot() {
  const g = G.demo[0], s = renderer.domElement, keep = [g.s, g.dir], yaw = G.p.yaw, sc = opts.scares, [l, r, c0, c1] = S.MAP.view, at = { x: mid((c0 + c1) / 2 - .5), y: l * P, l }; S.placeGuard(g, 3, 1); Object.assign(g, at, { ang: Math.PI / 2, z: mid(r) - .4 }); Object.assign(G.p, at, { z: mid(r) + .55, yaw: 0, pitch: .0 });
  Object.assign(G, { mode: 'caught', caughtBy: g, grabbed: true, timer: 1, night: 1, exit: S.DOORS[0] }); opts.scares = true;
  try { frameWorld(0); post.look.fade.value = 1; bounce.intensity = 1.5; post.composer.render(0); const c = document.createElement('canvas'); c.width = 240; c.height = 280; const h = s.height * .5, w = h * 240 / 280, x = c.getContext('2d'); x.filter = 'brightness(1.15)'; x.drawImage(s, (s.width - w) / 2, s.height * .3, w, h, 0, 0, 240, 280); G.mug = c; }
  finally { G.active = G.demo; Object.assign(G, { mode: 'title', caughtBy: null, grabbed: false, timer: 0 }); Object.assign(G.p, { x: 0, y: 0, z: 0, l: 0, yaw }); opts.scares = sc; S.placeGuard(g, ...keep); frameWorld(0); post.composer.render(0); }
}
function photograph() {
  const c = $('photo'), x = c.getContext('2d'), s = renderer.domElement, a = c.width / c.height; let w = s.width, h = w / a; if (h > s.height) { h = s.height; w = h * a; }
  x.filter = 'grayscale(1) contrast(1.15) brightness(1.25)'; x.drawImage(s, (s.width - w) / 2, (s.height - h) / 2, w, h, 0, 0, c.width, c.height); x.filter = 'none'; G.photo = true;
}
let refresh = 1 / 60; // Screens, and laptops saving power, refresh at different rates
function measureRefresh() { return new Promise(done => { const d = []; let p = 0; const f = t => { if (p) d.push(t - p); p = t; d.length < 24 ? requestAnimationFrame(f) : done(Math.min(.034, d.sort((a, b) => a - b)[12] / 1000)); }; requestAnimationFrame(f); setTimeout(() => done(1 / 60), 2500); }); }
let prev = 0, bank = 0, slow = 0, quick = 0;
function frame(t) {
  requestAnimationFrame(frame);
  const dt = Math.min(.1, (t - prev) / 1000 || 0); prev = t; if (document.hidden) return;
  bank += dt; while (bank >= DT) { bank -= DT; if (G.mode !== 'pause') step(); }
  // Keep it smooth: lower the resolution when frames take too long
  if (dt > Math.max(.021, refresh * 1.35)) { slow += dt; quick = 0; } else { slow = Math.max(0, slow - dt * .5); quick += dt; }
  if (slow > 4 && ratio <= .6 && opts.high) document.body.classList.add('slow'); // Already at the lowest resolution: offer the lighter version
  if (slow > 1.2 && ratio > .6) { ratio *= .88; slow = 0; resize(); } else if (quick > 12 && ratio < 1 && dt < refresh * 1.15) { ratio = Math.min(1, ratio * 1.1); quick = 0; resize(); }
  frameWorld(dt); post.composer.render(dt); A.music(G.mode === 'title' || G.mode === 'over' || (G.mode === 'intro' && G.night > 1));
  if (G.mode === 'caught' && !G.photo && G.timer < (opts.scares ? 1.2 : .8)) photograph();
}
async function boot() {
  try { setup(); } catch (e) { $('loadText').textContent = 'This browser cannot show 3D graphics. Try Chrome or Safari, or open top-down.html.'; return; }
  try {
    refresh = await measureRefresh();
    await loadAll(renderer.capabilities.getMaxAnisotropy(), v => { $('bar').style.width = v * 92 + '%'; });
    buildScene(); await A.load();
    // Guards to watch behind the title, walking between doors on the floor it shows
    const view = S.MAP.view[0], ways = S.DOORS.filter(d => d[4] === view); G.demo = [0, 1, 2].map(i => { const g = S.makeGuard(S.walkPath(ways[i % ways.length], ways[(i + Math.ceil(ways.length / 2)) % ways.length]), i + 1); S.placeGuard(g, g.len * (.15 + i * .3), 1); addBody(g); return g; });
    G.active = G.demo; G.mode = 'title'; G.block = { x: 0, y: 0, z: 0, l: 0, r: 0 };
    document.body.classList.toggle('touch', touch);
    frameWorld(0); await renderer.compileAsync(scene, camera); post.composer.render(0); try { mugshot(); } catch (e) { console.warn('No staff photo', e); } $('bar').style.width = '100%';
    show('title'); hud(); requestAnimationFrame(frame);
  } catch (e) { console.error(e); $('loadText').textContent = 'Something went wrong while loading: ' + e.message; }
}
window.OWE = { multi, G, S, opts, stepCams, cam, floorShown, openMap(n) { for (const g of G.guards) dropBody(g); G.guards = []; S.useMap(n); buildWorld(scene); G.map = n; G.night = 1; startNight(); }, step, frameWorld, newGame, startNight, begin, win, caught, get renderer() { return renderer; }, get scene() { return scene; }, get camera() { return camera; }, get post() { return post; }, storm: () => storm, world };
boot();
