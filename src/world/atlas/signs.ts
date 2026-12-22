import { BufferGeometry, Float32BufferAttribute, type Material, Mesh, MeshStandardMaterial, Object3D, Vector3 } from 'three';
import type { V3 } from '../../shared/layout.ts';
import { applyReveal, markMesh, type RevealMode } from '../../shared/reveal.ts';
import { LAMP_REACH, LAMPS, lampFalloff } from '../lamps.ts';
import { PLAIN_LIGHT, townUniforms } from '../materials/town.ts';
import type { Atlas, Word } from './atlas.ts';

/** A flat piece of the canvas in the street. yaw as in BOARDS: PI looks south, +PI/2 looks west. */
export interface Board {
  word: Word;
  mode: RevealMode;
  pos: V3;
  yaw: number;
  w: number;
  h: number;
  /** Moves in the wind, lower edge first. */
  sway?: number;
  /** Seconds that this one waits after the beam found it. */
  lag?: number;
  tilt?: number;
  /** In the room behind the last door. */
  inside?: boolean;
}

const p = new Vector3();
const n = new Vector3();
const holder = new Object3D();

/** Paint under the street lamps. The truth glows by itself, because lime light on dark letters is hard to read. */
export const signMaterial = (atlas: Atlas, mode: RevealMode, force?: { value: number }, wave = false): MeshStandardMaterial => {
  const m = new MeshStandardMaterial({ map: atlas.texture, roughness: mode === 'truth' ? 0.5 : 0.72 });
  if (mode === 'truth') {
    m.color.set('#555555');
    m.emissive.set('#ffffff');
    m.emissiveMap = atlas.texture;
    m.emissiveIntensity = 0.62;
  }
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uLampFront: townUniforms.uLampFront, uLampGain: townUniforms.uLampGain });
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute vec4 aLamp; attribute float aSway; attribute float aLag; varying float vLag; uniform float uTime; uniform float uLampFront; varying vec3 vLamp;',
      )
      .replace(
        '#include <project_vertex>',
        `vec3 home = (modelMatrix * vec4(position, 1.)).xyz;
        vLamp = aLamp.rgb * (aLamp.a < -96.05 ? 1. : clamp((aLamp.a - uLampFront) / 4., 0., 1.));
        vLag = aLag;
        if (aSway > 0.) {
          float s = uTime * 1.25 + home.x * 1.9 + home.z * 2.7;
          transformed += vec3(sin(s * .7) * .25, 0., 1.) * (sin(s) + .4 * sin(s * 2.7)) * aSway * .055;
        }
        #include <project_vertex>`,
      );
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vLamp; varying float vLag; uniform float uLampGain;')
      .replace(
        '#include <lights_fragment_end>',
        `${PLAIN_LIGHT}\n#include <lights_fragment_end>\nreflectedLight.indirectDiffuse += material.diffuseContribution * vLamp * uLampGain;`,
      );
  };
  m.customProgramCacheKey = () => `sign:${mode}`;
  if (mode === 'neutral') applyReveal(m, mode, 0);
  else applyReveal(m, mode);
  if (!force) return m;
  // This board can also change without the beam on it: it belongs to a lie somewhere else
  const before = m.onBeforeCompile;
  m.onBeforeCompile = (s, renderer) => {
    before.call(m, s, renderer);
    s.uniforms['uForce'] = force;
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uForce;').replace(
      'float rvMask = revealMask(vRevealPos);',
      wave
        ? // uForce counts seconds, every sheet has its own moment
          'float rvMask = max(revealMask(vRevealPos), smoothstep(vLag, vLag + .16, uForce) * step(.001, uForce));'
        : 'float rvMask = max(revealMask(vRevealPos), clamp(uForce * 1.6 - .3 + (rvNoise(vRevealPos * 5.) - .5) * .5 * step(uForce, .99), 0., 1.) * step(.01, uForce));',
    );
  };
  m.customProgramCacheKey = () => `sign:${mode}:force:${wave}`;
  return m;
};

/** Joins boards of one mode into one mesh. */
export const signMesh = (
  atlas: Atlas,
  boards: readonly Board[],
  mode: RevealMode,
  material: Material = signMaterial(atlas, mode),
): Mesh => {
  const position: number[] = [];
  const normal: number[] = [];
  const uv: number[] = [];
  const lamp: number[] = [];
  const sway: number[] = [];
  const lag: number[] = [];
  const index: number[] = [];
  for (const b of boards) {
    const [u0, v0, u1, v1] = atlas.spot(b.word);
    const nx = b.w > 1.5 ? 6 : 2;
    const ny = b.h > 0.5 ? 4 : 2;
    holder.position.set(...b.pos);
    holder.rotation.set(0, b.yaw + Math.PI, b.tilt ?? 0, 'YXZ');
    holder.updateMatrixWorld();
    n.set(0, 0, 1).transformDirection(holder.matrixWorld);
    const start = position.length / 3;
    for (let j = 0; j <= ny; j++)
      for (let i = 0; i <= nx; i++) {
        const u = i / nx;
        const v = j / ny;
        const curl = (b.sway ?? 0) * Math.sin(u * Math.PI * 1.5 + b.pos[0]) * 0.03 * (1 - v);
        p.set((u - 0.5) * b.w, (v - 0.5) * b.h, curl).applyMatrix4(holder.matrixWorld);
        position.push(p.x, p.y, p.z);
        normal.push(n.x, n.y, n.z);
        uv.push(u0 + (u1 - u0) * u, v0 + (v1 - v0) * v);
        sway.push((b.sway ?? 0) * (1 - v));
        lag.push(b.lag ?? 0);
        let r = 0;
        let g = 0;
        let c = 0;
        let zed = b.pos[2];
        let best = 0;
        for (const l of LAMPS) {
          if (!!l.inside !== !!b.inside) continue;
          const dx = l.pos[0] - p.x;
          const dy = l.pos[1] - p.y;
          const dz = l.pos[2] - p.z;
          const d2 = dx * dx + dy * dy + dz * dz;
          if (d2 > LAMP_REACH * LAMP_REACH) continue;
          const d = Math.sqrt(d2);
          // Paper lets some light through from behind
          const facing = (dx * n.x + dy * n.y + dz * n.z) / d;
          const k = l.power * lampFalloff(d2) * Math.max(facing, b.sway ? -facing * 0.45 : 0.06);
          r += l.color[0] * k;
          g += l.color[1] * k;
          c += l.color[2] * k;
          if (k > best) {
            best = k;
            zed = l.pos[2];
          }
        }
        // Paint this close to a bulb would only turn white
        const limit = 0.62 / Math.max(0.62, Math.max(r, g, c));
        lamp.push(r * limit, g * limit, c * limit, zed);
      }
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const a = start + j * (nx + 1) + i;
        index.push(a, a + 1, a + nx + 2, a, a + nx + 2, a + nx + 1);
      }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new Float32BufferAttribute(normal, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setAttribute('aLamp', new Float32BufferAttribute(lamp, 4));
  g.setAttribute('aSway', new Float32BufferAttribute(sway, 1));
  g.setAttribute('aLag', new Float32BufferAttribute(lag, 1));
  g.setIndex(index);
  const mesh = new Mesh(g, material);
  mesh.receiveShadow = true;
  if (mode !== 'neutral') markMesh(mesh, mode, false);
  return mesh;
};
