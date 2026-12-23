import { type Material, Vector3 } from 'three';
import type { LampLight, World } from '../../shared/api.ts';

/** The strongest lamp near a person. People move and are not baked, so the lamp light reaches them this way. */
export interface LampUniforms {
  uLampColor: { value: Vector3 };
  uLampDir: { value: Vector3 };
}
export const lampUniforms = (): LampUniforms => ({
  uLampColor: { value: new Vector3(0.6, 0.27, 0.07) },
  uLampDir: { value: new Vector3(0.5, 0.8, 0.3).normalize() },
});

const d = new Vector3();
/** Samples the street lamps at a point. ease 1 = at once. */
/** Changes to the lamp light itself. Never change the uniforms afterwards: they carry over to the next frame, so it would add up. */
export interface LampChange {
  gain?: number;
  /** Bends the light towards this direction, by this much. */
  front?: Vector3;
  mix?: number;
}

export const sampleLamps = (
  u: LampUniforms,
  world: Pick<World, 'lightAt'>,
  x: number,
  y: number,
  z: number,
  ease = 1,
  change: LampChange = {},
): void => {
  const l: LampLight = world.lightAt(x, y, z);
  // Right under a lamp the light would burn out everything. Eyes get used to it, so do we.
  const top = Math.max(l.color[0], l.color[1], l.color[2]);
  const k = top > 0.7 ? (0.7 + (1 - Math.exp(-(top - 0.7) * 0.8)) * 0.45) / top : 1;
  const g = k * (change.gain ?? 1);
  u.uLampColor.value.lerp(d.set(l.color[0] * g, l.color[1] * g, l.color[2] * g), ease);
  d.set(l.dir[0], l.dir[1], l.dir[2]);
  if (change.front) d.lerp(change.front, change.mix ?? 0);
  u.uLampDir.value.lerp(d, ease).normalize();
};

export interface LitOptions {
  /** Extra GLSL. Colour runs after the base colour is known, may change diffuseColor. */
  uniforms?: Record<string, { value: unknown }>;
  vertexHead?: string;
  /** Runs after begin_vertex, may move "transformed". */
  vertex?: string;
  head?: string;
  color?: string;
  /** May change roughnessFactor. */
  rough?: string;
  /** May change "normal" (view space). */
  normal?: string;
  emissive?: string;
  /** Light that comes through from the other side. 0 for wood, .4 for cloth. */
  wrap?: number;
  /** Never brighter than this, and the colour stays. Edges right beside the lantern would sparkle and bloom in dots. */
  cap?: number;
}

/** Gives a MeshStandardMaterial the lamp of its place, plus small pieces of GLSL. Call applyReveal after this. */
export const lit = <T extends Material>(material: T, lamp: LampUniforms, o: LitOptions = {}): T => {
  const wrap = (o.wrap ?? 0.12).toFixed(3);
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, lamp, o.uniforms);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vObj;\nvarying vec2 vSkin;\n${o.vertexHead ?? ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvObj = position;\nvSkin = uv;\n${o.vertex ?? ''}`);
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\nvarying vec3 vObj;\nvarying vec2 vSkin;\nuniform vec3 uLampColor;\nuniform vec3 uLampDir;\n${o.head ?? ''}`,
      )
      .replace('#include <color_fragment>', `#include <color_fragment>\n${o.color ?? ''}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${o.rough ?? ''}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${o.normal ?? ''}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${o.emissive ?? ''}`)
      .replace(
        '#include <opaque_fragment>',
        `outgoingLight *= min(1., ${(o.cap ?? 4).toFixed(2)} / max(max(outgoingLight.r, outgoingLight.g), max(outgoingLight.b, 1e-4)));\n#include <opaque_fragment>`,
      )
      .replace(
        '#include <lights_fragment_end>',
        `{
          IncidentLight lamp;
          lamp.color = uLampColor * 2.4;
          lamp.direction = normalize((viewMatrix * vec4(uLampDir, 0.)).xyz);
          lamp.visible = true;
          RE_Direct(lamp, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
          vec3 upView = (viewMatrix * vec4(0., 1., 0., 0.)).xyz;
          float sky = dot(geometryNormal, upView) * .5 + .5;
          irradiance += uLampColor * (${wrap} + .1 * (1. - sky)) * PI + vec3(.028, .042, .085) * sky * PI;
        }
        #include <lights_fragment_end>`,
      );
  };
  const key = [o.vertexHead, o.vertex, o.head, o.color, o.rough, o.normal, o.emissive, wrap, o.cap].join('|');
  material.customProgramCacheKey = () => `lit:${key}`;
  return material;
};

export const NOISE = /* glsl */ `
float ltHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float ltNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(ltHash(i), ltHash(i + vec2(1, 0)), f.x), mix(ltHash(i + vec2(0, 1)), ltHash(i + vec2(1, 1)), f.x), f.y);
}
`;
