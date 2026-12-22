import { AdditiveBlending, BufferAttribute, BufferGeometry, Points, ShaderMaterial } from 'three';
import { NO_MIRROR_LAYER } from '../../engine/mirror.ts';
import type { Tier } from '../../shared/ids.ts';
import { mulberry32 } from '../../shared/math.ts';
import { REVEAL_GLSL, revealUniforms } from '../../shared/reveal.ts';

const COUNT: Readonly<Record<Tier, number>> = { low: 60, medium: 200, high: 400 };

/** Slow specks that nobody sees until the beam finds them. */
export const createDust = (tier: Tier): Points => {
  const random = mulberry32(77);
  const n = COUNT[tier];
  const seeds = new Float32Array(n * 3).map(() => random());
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(seeds, 3));
  const points = new Points(
    g,
    new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      uniforms: revealUniforms,
      vertexShader: `varying float vGlow; ${REVEAL_GLSL.replace('fwidth(q)', 'vec3(.01)')}
        void main() {
          vec3 box = vec3(9., 4.2, 9.);
          vec3 drift = vec3(uTime * .06, uTime * -.03 + sin(uTime * .3 + position.x * 40.) * .02, uTime * .045);
          vec3 p = position * box + drift + vec3(sin(uTime * .5 + position.y * 50.), 0., cos(uTime * .4 + position.z * 50.)) * .12;
          vec3 mid = uLanternPos + uBeamDir * 4.;
          p = mid + mod(p - mid + box * .5, box) - box * .5;
          p.y = mod(p.y, box.y);
          float m = revealMask(p);
          float d = distance(p, uLanternPos);
          float tw = .55 + .45 * sin(uTime * 2. + position.x * 90.);
          vGlow = m * tw * smoothstep(.4, 1.2, d) * (1. - smoothstep(5., 9., d));
          vec4 v = viewMatrix * vec4(p, 1.);
          gl_Position = projectionMatrix * v;
          gl_PointSize = vGlow > .01 ? clamp((9. + 8. * position.z) / -v.z, 1.2, 9.) * (projectionMatrix[1][1] * .42) : 0.;
        }`,
      fragmentShader: `uniform vec3 uLime; varying float vGlow;
        void main() {
          float r = length(gl_PointCoord - .5) * 2.;
          gl_FragColor = vec4(mix(uLime, vec3(1.), .35) * smoothstep(1., .1, r) * vGlow * .8, 1.);
        }`,
    }),
  );
  points.frustumCulled = false;
  points.layers.set(NO_MIRROR_LAYER);
  points.renderOrder = 30;
  return points;
};
