// Assets are embedded as base64 in assets/*.js so the game opens from a double-click, with no server.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
const raw = window.OWE_ASSETS || {};
function bytes(name) {
  const s = atob(raw[name]), b = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
  delete raw[name];
  return b;
}
export const paintingsInfo = window.OWE_PAINTINGS || [];
export const models = {}, textures = {}, clips = {};
let aniso = 4;
function image(name) {
  return new Promise((ok, bad) => {
    const u = URL.createObjectURL(new Blob([bytes(name)], { type: 'image/webp' })), i = new Image();
    i.onload = () => { URL.revokeObjectURL(u); ok(i); };
    i.onerror = () => bad(new Error('Could not load ' + name));
    i.src = u;
  });
}
async function texture(name) {
  const t = new THREE.Texture(await image(name + '.webp'));
  t.colorSpace = /_col$|^p_/.test(name) ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = aniso; t.needsUpdate = true;
  if (name.startsWith('t_')) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (name.startsWith('g_')) t.flipY = true;
  textures[name] = t;
}
export async function loadAll(maxAniso, progress) {
  aniso = Math.min(8, maxAniso);
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), names = Object.keys(raw);
  let done = 0, next = 0;
  await Promise.all(Array.from({ length: 4 }, async () => {
    while (next < names.length) {
      const n = names[next++];
      if (n.endsWith('.webp')) await texture(n.slice(0, -5));
      else {
        const g = await loader.parseAsync(bytes(n).buffer, '');
        models[n.slice(0, -4)] = g.scene;
        for (const c of g.animations) clips[c.name] = c;
      }
      progress(++done / names.length);
      await new Promise(r => setTimeout(r));
    }
  }));
}
// A copy of a scanned model, scaled to a target size, standing on y = 0 and centred
export function prop(name, size, axis = 'y') {
  const src = models[name], g = new THREE.Group(), m = src.clone(true);
  m.updateMatrixWorld(true);
  const b = new THREE.Box3().setFromObject(m), s = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3());
  const k = size / (axis === 'max' ? Math.max(s.x, s.y, s.z) : s[axis]);
  const inner = new THREE.Group();
  inner.add(m); inner.scale.setScalar(k); inner.position.set(-c.x * k, -b.min.y * k, -c.z * k);
  g.add(inner);
  g.userData.size = s.multiplyScalar(k);
  g.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; } });
  return g;
}
