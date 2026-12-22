import { InstancedBufferAttribute, InstancedBufferGeometry, Mesh, PlaneGeometry, ShaderMaterial } from 'three';
import { NO_MIRROR_LAYER } from '../../engine/mirror.ts';
import { revealUniforms } from '../../shared/reveal.ts';
import { LAMPS } from '../lamps.ts';
import { townUniforms } from '../materials/town.ts';

const AT = ['gateR', 'w1', 'teaCorner', 'bench', 'post', 'c1', 'door'];
const EACH = 3;

/** Moths around some lamps. One draw call, all movement happens on the graphics card. */
export const createMoths = (): Mesh => {
  const lamps = LAMPS.filter((l) => AT.includes(l.id));
  const quad = new InstancedBufferGeometry();
  const plane = new PlaneGeometry(1, 1, 2, 1);
  quad.index = plane.index;
  quad.setAttribute('position', plane.getAttribute('position'));
  quad.setAttribute(
    'aAt',
    new InstancedBufferAttribute(new Float32Array(lamps.flatMap((l) => Array.from({ length: EACH }, (_, i) => [...l.pos, i]).flat())), 4),
  );
  quad.instanceCount = lamps.length * EACH;
  const mesh = new Mesh(
    quad,
    new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uTime: revealUniforms.uTime, uLampFront: townUniforms.uLampFront },
      vertexShader: `attribute vec4 aAt; uniform float uTime; uniform float uLampFront; varying vec2 vQ; varying float vA;
        void main() {
          float k = aAt.w + aAt.z;
          float t = uTime * (1.5 + fract(k * .37)) + k * 7.;
          vec3 off = vec3(sin(t * 1.3) + .4 * sin(t * 3.1), .5 * sin(t * 1.9 + k) - .5, cos(t * 1.1 + k) + .3 * cos(t * 2.7)) * (.16 + .1 * sin(t * .7));
          vec4 c = viewMatrix * vec4(aAt.xyz + off, 1.);
          float flap = abs(sin(uTime * 31. + k * 5.));
          c.xy += vec2(position.x * mix(.35, 1., flap), position.y + abs(position.x) * (1. - flap) * .8) * .042;
          vQ = position.xy * 2.; vA = step(uLampFront + 2., aAt.z) * smoothstep(20., 9., -c.z);
          gl_Position = projectionMatrix * c;
        }`,
      fragmentShader: `varying vec2 vQ; varying float vA;
        void main() {
          float wing = smoothstep(1., .7, length(vec2(abs(vQ.x) - .5, vQ.y * .8) * vec2(1.9, 1.1)));
          gl_FragColor = vec4(vec3(.95, .8, .58), wing * vA * .8);
        }`,
    }),
  );
  mesh.frustumCulled = false;
  mesh.layers.set(NO_MIRROR_LAYER);
  mesh.renderOrder = 24;
  return mesh;
};
