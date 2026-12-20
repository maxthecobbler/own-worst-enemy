import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
export function makePost(renderer, scene, camera, high) {
  const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: high ? 4 : 0 });
  const c = new EffectComposer(renderer, rt);
  c.addPass(new RenderPass(scene, camera));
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
  return { composer: c, look: look.uniforms, bloom };
}
