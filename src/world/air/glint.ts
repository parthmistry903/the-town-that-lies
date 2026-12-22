import { AdditiveBlending, Mesh, PlaneGeometry, ShaderMaterial, Vector3 } from 'three';
import { NO_MIRROR_LAYER } from '../../engine/mirror.ts';
import type { V3 } from '../../shared/layout.ts';
import { REVEAL_GLSL, revealUniforms } from '../../shared/reveal.ts';

/** The one real coin answers the light: a warm star and a thin shaft, only inside the beam. */
export const createGlint = (at: V3): Mesh => {
  const mesh = new Mesh(
    new PlaneGeometry(2, 2),
    new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: AdditiveBlending,
      uniforms: { ...revealUniforms, uAt: { value: new Vector3(...at).add(new Vector3(0, 0.03, 0)) } },
      vertexShader: `uniform vec3 uAt; varying vec2 vQ; varying float vOn; ${REVEAL_GLSL.replace('fwidth(q)', 'vec3(.01)')}
        void main() {
          vOn = smoothstep(.5, .9, revealMask(uAt));
          vec4 c = viewMatrix * vec4(uAt, 1.);
          vQ = position.xy;
          c.xy += position.xy * .42;
          gl_Position = projectionMatrix * c;
        }`,
      fragmentShader: `uniform float uTime; varying vec2 vQ; varying float vOn;
        void main() {
          if (vOn < .01) discard;
          float beat = .85 + .15 * sin(uTime * 3.);
          float star = .012 / (abs(vQ.x) * 1.0 + .012) * exp(-abs(vQ.y) * 5.) + .012 / (abs(vQ.y) + .012) * exp(-abs(vQ.x) * 5.);
          float shaft = exp(-abs(vQ.x) * 38.) * smoothstep(-.02, .06, vQ.y) * (1. - smoothstep(.2, 1., vQ.y));
          float glow = exp(-dot(vQ, vQ) * 34.);
          float edge = 1. - smoothstep(.7, 1., length(vQ));
          gl_FragColor = vec4(vec3(1., .72, .3) * (star * .45 + shaft * .55 + glow * .28) * edge * vOn * beat, 1.);
        }`,
    }),
  );
  mesh.frustumCulled = false;
  mesh.layers.set(NO_MIRROR_LAYER);
  mesh.renderOrder = 40;
  return mesh;
};
