import {
  AdditiveBlending,
  Color,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  ShaderMaterial,
  SphereGeometry,
} from 'three';
import { NO_MIRROR_LAYER } from '../../engine/mirror.ts';
import type { V3 } from '../../shared/layout.ts';
import { COLOR } from '../../shared/tokens.ts';
import { LAMPS } from '../lamps.ts';
import { townUniforms } from '../materials/town.ts';

export interface Bulb {
  pos: V3;
  /** Radius of the glass. */
  r: number;
  /** Size of the halo in metres, 0 = none. */
  halo: number;
  /** Seen through fog: the lamp over the last door. */
  far?: boolean;
}

/** The lamps themselves, plus strings of small ones. */
export const allBulbs = (strings: readonly V3[]): Bulb[] => [
  ...LAMPS.filter((l) => l.kind !== 'glow').map((l) => ({ pos: l.pos, r: 0.048, halo: 0.8 + l.power * 0.1, far: l.id === 'door' })),
  ...strings.map((pos) => ({ pos, r: 0.024, halo: 0.26 })),
];

/** Glass, six times brighter than white, and a soft halo around it. Two draw calls for the whole street. */
export const createGlow = (bulbs: readonly Bulb[]): Mesh[] => {
  const hot = new Color(COLOR.lamp).lerp(new Color('#ffffff'), 0.25).multiplyScalar(6);
  const glassMaterial = new MeshBasicMaterial({ color: hot, fog: false });
  glassMaterial.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uLampFront: townUniforms.uLampFront });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uLampFront; varying float vOn;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvOn = clamp((instanceMatrix[3].z - uLampFront) / 4., 0., 1.);');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vOn;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= mix(.012, 1., vOn * vOn);');
  };
  const glass = new InstancedMesh(new SphereGeometry(1, 10, 8), glassMaterial, bulbs.length);
  const m = new Matrix4();
  bulbs.forEach((b, i) => {
    glass.setMatrixAt(i, m.makeScale(b.r, b.r * 1.2, b.r).setPosition(...b.pos));
  });
  glass.frustumCulled = false;

  const list = bulbs.filter((b) => b.halo > 0);
  const quad = new InstancedBufferGeometry();
  const plane = new PlaneGeometry(2, 2);
  quad.index = plane.index;
  quad.setAttribute('position', plane.getAttribute('position'));
  quad.setAttribute('aAt', new InstancedBufferAttribute(new Float32Array(list.flatMap((b) => [...b.pos, b.halo])), 4));
  quad.setAttribute('aFar', new InstancedBufferAttribute(new Float32Array(list.map((b) => (b.far ? 1 : 0))), 1));
  quad.instanceCount = list.length;
  const halo = new Mesh(
    quad,
    new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      uniforms: { uLampFront: townUniforms.uLampFront, uColor: { value: new Color(1, 0.55, 0.22) } },
      vertexShader: `attribute vec4 aAt; attribute float aFar; uniform float uLampFront; varying vec2 vQ; varying float vPower;
        void main() {
          vec4 c = viewMatrix * vec4(aAt.xyz, 1.);
          float dist = -c.z;
          // A little towards the eye, so the wall behind the lamp does not cut the halo in half
          c.xyz *= 1. - min(.35, aAt.w * .3) / max(dist, .5);
          float grow = 1. + aFar * dist * .02;
          c.xy += position.xy * aAt.w * grow;
          vQ = position.xy;
          float on = clamp((aAt.z - uLampFront) / 4., 0., 1.);
          float fog = exp(-pow(dist * .018, 2.));
          vPower = on * mix(fog, 1., aFar) * smoothstep(.4, 2., dist);
          gl_Position = projectionMatrix * c;
        }`,
      fragmentShader: `uniform vec3 uColor; varying vec2 vQ; varying float vPower;
        void main() {
          float r = length(vQ);
          if (r > 1.) discard;
          float a = pow(1. - r, 3.) * .34 + pow(1. - r, 9.) * .5;
          gl_FragColor = vec4(uColor * a * vPower, 1.);
        }`,
    }),
  );
  halo.frustumCulled = false;
  halo.layers.set(NO_MIRROR_LAYER);
  halo.renderOrder = 20;
  return [glass, halo];
};
