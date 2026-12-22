import { InstancedBufferAttribute, InstancedBufferGeometry, Mesh, PlaneGeometry, ShaderMaterial } from 'three';
import { NO_MIRROR_LAYER } from '../../engine/mirror.ts';
import type { V3 } from '../../shared/layout.ts';
import { revealUniforms } from '../../shared/reveal.ts';

/** Soft sheets that rise, turn and vanish: steam over a kettle, or low mist when they lie wide. */
export const createSteam = (at: V3, count = 5, size = 0.16, rise = 0.75): Mesh => {
  const quad = new InstancedBufferGeometry();
  const plane = new PlaneGeometry(1, 1);
  quad.index = plane.index;
  quad.setAttribute('position', plane.getAttribute('position'));
  quad.setAttribute('aSeed', new InstancedBufferAttribute(new Float32Array(Array.from({ length: count }, (_, i) => i / count)), 1));
  quad.instanceCount = count;
  const mesh = new Mesh(
    quad,
    new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uTime: revealUniforms.uTime },
      vertexShader: `attribute float aSeed; uniform float uTime; varying vec2 vQ; varying float vA; varying float vS;
        void main() {
          float t = fract(uTime * .23 + aSeed);
          vec4 c = viewMatrix * vec4(${at.map((n) => n.toFixed(3)).join(',')}, 1.);
          vec3 up = (viewMatrix * vec4(0., 1., 0., 0.)).xyz;
          c.xyz += up * t * ${rise.toFixed(2)};
          float a = aSeed * 20. + uTime * .3, s = ${size.toFixed(2)} * (.6 + t * 1.9);
          c.x += sin(t * 4. + aSeed * 9.) * .05 * t;
          c.xy += mat2(cos(a), sin(a), -sin(a), cos(a)) * position.xy * s * vec2(1., 1.4);
          vQ = position.xy * 2.; vA = smoothstep(0., .15, t) * (1. - t) * (1. - t); vS = aSeed;
          gl_Position = projectionMatrix * c;
        }`,
      fragmentShader: `varying vec2 vQ; varying float vA; varying float vS; uniform float uTime;
        float h(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
        float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
        void main() {
          float r = length(vQ);
          float a = smoothstep(1., .1, r) * (.35 + .65 * n(vQ * 2.4 + vS * 30. + uTime * .2)) * vA;
          gl_FragColor = vec4(vec3(.85, .62, .4), a * .42);
        }`,
    }),
  );
  mesh.frustumCulled = false;
  mesh.layers.set(NO_MIRROR_LAYER);
  mesh.renderOrder = 22;
  return mesh;
};
