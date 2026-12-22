import { InstancedBufferAttribute, InstancedBufferGeometry, Mesh, PlaneGeometry, ShaderMaterial } from 'three';
import { NO_MIRROR_LAYER } from '../../engine/mirror.ts';
import { revealUniforms } from '../../shared/reveal.ts';

/** Low sheets of mist in the last lane. They stand across the way, drift, and fade before you touch them. */
export const createMist = (): Mesh => {
  const n = 9;
  const quad = new InstancedBufferGeometry();
  const plane = new PlaneGeometry(1, 1);
  quad.index = plane.index;
  quad.setAttribute('position', plane.getAttribute('position'));
  quad.setAttribute('aZ', new InstancedBufferAttribute(new Float32Array(Array.from({ length: n }, (_, i) => -71.5 - i * 2.35)), 1));
  quad.instanceCount = n;
  const mesh = new Mesh(
    quad,
    new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uTime: revealUniforms.uTime },
      vertexShader: `attribute float aZ; varying vec3 vP; varying vec2 vQ; varying float vA;
        void main() {
          vQ = position.xy + .5;
          vP = vec3(position.x * 5.2, vQ.y * 1.5, aZ);
          vec4 c = viewMatrix * vec4(vP, 1.);
          vA = smoothstep(1.2, 5., -c.z) * (1. - smoothstep(26., 40., -c.z));
          gl_Position = projectionMatrix * c;
        }`,
      fragmentShader: `uniform float uTime; varying vec3 vP; varying vec2 vQ; varying float vA;
        float h(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
        float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
        void main() {
          vec2 p = vec2(vP.x * .7 + uTime * .05 + vP.z * 3.1, vP.y * 1.6 - uTime * .015);
          float m = n(p) * .6 + n(p * 2.3 + 4.) * .3 + n(p * 5.1) * .1;
          float low = pow(clamp(1. - vQ.y, 0., 1.), 1.7) * smoothstep(0., .08, vQ.y);
          float sides = smoothstep(0., .12, vQ.x) * smoothstep(1., .88, vQ.x);
          vec3 c = mix(vec3(.05, .07, .13), vec3(.2, .13, .075), smoothstep(-82., -94., vP.z));
          gl_FragColor = vec4(c, smoothstep(.3, .85, m) * low * sides * vA * .5);
        }`,
    }),
  );
  mesh.frustumCulled = false;
  mesh.layers.set(NO_MIRROR_LAYER);
  mesh.renderOrder = 21;
  return mesh;
};
