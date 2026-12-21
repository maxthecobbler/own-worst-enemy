import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
// One wide security picture, made of upright strips side by side so that up to 170 degrees fit without stretching
class WidePass {
  constructor(scene) {
    Object.assign(this, { scene, on: false, enabled: true, needsSwap: false, clear: false, renderToScreen: false, eye: new THREE.Vector3(), face: 0, half: 1, w: 4, h: 4 });
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType }); this.cams = [0, 1, 2].map(() => { const c = new THREE.PerspectiveCamera(); c.rotation.order = 'YXZ'; return c; });
    this.quad = new FullScreenQuad(new THREE.ShaderMaterial({ uniforms: { pic: { value: this.rt.texture }, fit: { value: new THREE.Vector2(1, 1) }, time: { value: 0 }, dead: { value: 0 } }, depthTest: false, depthWrite: false,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: `uniform sampler2D pic; uniform vec2 fit; uniform float time, dead; varying vec2 vUv; float h(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
        void main(){ vec2 u = (vUv - .5) / fit + .5; if (u.x < 0. || u.x > 1. || u.y < 0. || u.y > 1.) { gl_FragColor = vec4(0., 0., 0., 1.); return; }
          vec3 c = texture2D(pic, u).rgb; float l = dot(c, vec3(.3, .59, .11)), n = h(gl_FragCoord.xy + fract(time) * 713.); c = mix(c, vec3(l), .75) * vec3(.82, 1., .88); c *= .92 + .08 * sin(u.y * 700.); c += (n - .5) * .02; c = mix(c, vec3(n * .22), dead); gl_FragColor = vec4(c, 1.); }` }));
  }
  setSize(w, h) { this.w = w; this.h = h; }
  render(renderer, write, read) {
    const n = this.half > 1 ? 3 : 2, slice = this.half / n, wide = Math.tan(slice), low = -1.62, high = .22, shape = 2 * wide * n / (high - low), h = Math.floor(Math.min(this.h, this.w / shape)), strip = Math.max(1, Math.floor(h * shape / n)), W = strip * n;
    if (this.rt.width !== W || this.rt.height !== h) this.rt.setSize(W, h);
    const near = .05, auto = renderer.shadowMap.autoUpdate; this.rt.scissorTest = true;
    for (let i = 0; i < n; i++) {
      const c = this.cams[i], turn = (i * 2 - n + 1) * slice; c.position.copy(this.eye); c.rotation.set(0, -(this.face + turn) - Math.PI / 2, 0); c.updateMatrixWorld();
      c.projectionMatrix.makePerspective(-wide * near, wide * near, high * near, low * near, near, 90, c.coordinateSystem); c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
      this.rt.viewport.set(i * strip, 0, strip, h); this.rt.scissor.set(i * strip, 0, strip, h); renderer.setRenderTarget(this.rt); renderer.clear(); renderer.shadowMap.autoUpdate = auto && i === 0; renderer.render(this.scene, c);
    }
    renderer.shadowMap.autoUpdate = auto; this.quad.material.uniforms.fit.value.set(W / this.w, h / this.h); renderer.setRenderTarget(read); this.quad.render(renderer);
  }
}
export function makePost(renderer, scene, camera, high) {
  const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: high ? 4 : 0 });
  const c = new EffectComposer(renderer, rt);
  const plain = new RenderPass(scene, camera), wide = new WidePass(scene); wide.enabled = false; c.addPass(plain); c.addPass(wide);
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.32, 0.65, 0.9); c.addPass(bloom);
  c.addPass(new OutputPass());
  const look = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, time: { value: 0 }, danger: { value: 0 }, fade: { value: 1 }, aspect: { value: 1 }, shock: { value: 0 }, scan: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform sampler2D tDiffuse; uniform float time, danger, fade, aspect, shock, scan; varying vec2 vUv;
      float h(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      void main(){
        vec2 p = vUv - .5; float r = dot(p, p); vec2 o = p * r * (.010 + danger * .02 + shock * .12);
        vec3 c = vec3(texture2D(tDiffuse, vUv - o).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv + o).b);
        float l = dot(c, vec3(.3, .6, .1)); c = mix(c, c * vec3(.90, 1.0, 1.10), (1. - smoothstep(0., .35, l)) * .6);
        c += (h(gl_FragCoord.xy + fract(time) * 917.) - .5) * (.045 - .02 * l);
        float v = smoothstep(.75, .12, r * 1.25); c *= mix(.55, 1., v);
        c = mix(c, vec3(.42, .02, .02) * (.3 + l), danger * smoothstep(.06, .42, r) * .85);
        c = mix(c, (c * .75 + .25 * dot(c, vec3(.33))) * vec3(.72, 1.0, 1.12) * (.96 + .04 * sin(gl_FragCoord.y * 1.6)), scan * .8);
        gl_FragColor = vec4(c * fade, 1.);
      }` });
  c.addPass(look);
  return { composer: c, setWide(on) { wide.enabled = !!on; plain.enabled = !on; }, wide, look: look.uniforms, bloom };
}
