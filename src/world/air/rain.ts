import {
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  NormalBlending,
  PlaneGeometry,
  ShaderMaterial,
  type Vector4,
} from 'three';
import { NO_MIRROR_LAYER } from '../../engine/mirror.ts';
import { mulberry32 } from '../../shared/math.ts';
import { revealUniforms } from '../../shared/reveal.ts';
import { groundUniforms, RINGS } from '../ground/material.ts';
import { wetness } from '../ground/puddles.ts';
import { LOTS } from '../lots.ts';

const G = 9.8;

/** The rain is over, but the roofs are not dry yet. Drops fall from the eaves and make rings where they land. */
export const createDrips = () => {
  const random = mulberry32(31);
  // x, z, eave height, period, phase
  const drops: number[][] = [];
  for (const l of LOTS) {
    if (l.side === 'end' || l.height < 3) continue;
    const s = l.side === 'left' ? 1 : -1;
    const n = l.id === 'HOUSE' ? 7 : 4;
    for (let i = 0; i < n; i++) {
      const x = l.front + s * (0.78 + random() * 0.25);
      drops.push([x, l.from + (l.to - l.from) * random(), l.height - 0.1, 1.7 + random() * 3.2, random() * 5]);
    }
  }
  const quad = new InstancedBufferGeometry();
  const plane = new PlaneGeometry(1, 1);
  quad.index = plane.index;
  quad.setAttribute('position', plane.getAttribute('position'));
  quad.setAttribute(
    'aDrop',
    new InstancedBufferAttribute(
      new Float32Array(drops.flatMap((d) => [d[0] as number, d[1] as number, d[2] as number, d[3] as number])),
      4,
    ),
  );
  quad.setAttribute('aPhase', new InstancedBufferAttribute(new Float32Array(drops.map((d) => d[4] as number)), 1));
  quad.instanceCount = drops.length;
  const mesh = new Mesh(
    quad,
    new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: NormalBlending,
      uniforms: { uTime: revealUniforms.uTime },
      vertexShader: `attribute vec4 aDrop; attribute float aPhase; uniform float uTime; varying float vA; varying vec2 vQ;
        void main() {
          float age = mod(uTime + aPhase, aDrop.w);
          float y = aDrop.z - .5 * ${G.toFixed(1)} * age * age;
          float speed = ${G.toFixed(1)} * age;
          vec4 c = viewMatrix * vec4(aDrop.x, max(y, 0.), aDrop.y, 1.);
          float len = clamp(speed * .022, .012, .2);
          c.xy += vec2(position.x * .008, position.y * len);
          vQ = position.xy * 2.;
          vA = step(0., y) * smoothstep(22., 8., -c.z);
          gl_Position = projectionMatrix * c;
        }`,
      fragmentShader: `varying float vA; varying vec2 vQ;
        void main() { gl_FragColor = vec4(vec3(.62, .66, .74), vA * .5 * (1. - vQ.x * vQ.x) * (1. - vQ.y * vQ.y)); }`,
    }),
  );
  mesh.frustumCulled = false;
  mesh.layers.set(NO_MIRROR_LAYER);
  mesh.renderOrder = 25;

  let slot = 0;
  const ring = (x: number, z: number, t: number, power: number): void => {
    const r = groundUniforms.uRings.value[slot] as Vector4;
    r.set(x, z, t, power);
    slot = (slot + 1) % RINGS;
  };
  const landed = drops.map(() => -1);
  return {
    mesh,
    ring,
    /** Starts a ring for every drop that landed near the visitor since the last frame. */
    update(t: number, x: number, z: number): void {
      for (let i = 0; i < drops.length; i++) {
        const d = drops[i] as number[];
        const dz = (d[1] as number) - z;
        if (dz > 6 || dz < -14 || Math.abs((d[0] as number) - x) > 9) continue;
        const period = d[3] as number;
        const fall = Math.sqrt((2 * (d[2] as number)) / G);
        const count = Math.floor((t + (d[4] as number) - fall) / period);
        if (count === landed[i]) continue;
        if (landed[i] !== -1 && wetness(d[0] as number, d[1] as number) > 0.2) ring(d[0] as number, d[1] as number, t, 0.8);
        landed[i] = count;
      }
    },
  };
};
