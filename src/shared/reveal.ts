import {
  Color,
  type Material,
  type Mesh,
  MeshDepthMaterial,
  Vector3,
  Vector4,
  type WebGLProgramParametersWithUniforms,
  type WebGLRenderer,
} from 'three';
import { clamp, smoothstep } from './math.ts';
import { COLOR } from './tokens.ts';

/**
 * THE EFFECT. One world, two versions of it, and a cone of light that decides which one you see.
 * Everything here was rendered and checked in PLAN/proof/reveal-proof.html before the project began.
 */
const RAD = Math.PI / 180;
export const BEAM = { outer: 20 * RAD, inner: 14 * RAD, range: 11 } as const;

/** Shared by reference with every material. Chat B writes them once a frame; shaders read them. */
export const revealUniforms = {
  uLanternPos: { value: new Vector3(0, -100, 0) },
  uBeamDir: { value: new Vector3(0, 0, -1) },
  /** x cos(outer), y cos(inner), z range in metres, w how far the lantern is raised 0..1 */
  uBeam: { value: new Vector4(1, 1.0001, BEAM.range, 0) },
  uTime: { value: 0 },
  /** xyz where the wave started, w its radius in metres. Below 0 = off. */
  uPulse: { value: new Vector4(0, 0, 0, -1) },
  uLime: { value: new Color(COLOR.lime) },
};

/** dir must be normalised. The cone opens like an iris while raise goes from 0 to 1. */
export const setBeam = (pos: Vector3, dir: Vector3, raise: number): void => {
  revealUniforms.uLanternPos.value.copy(pos);
  revealUniforms.uBeamDir.value.copy(dir);
  revealUniforms.uBeam.value.set(Math.cos(BEAM.outer * raise), Math.cos(BEAM.inner * raise) + 1e-4, BEAM.range, raise);
};

export const REVEAL_GLSL = /* glsl */ `
uniform vec3 uLanternPos;
uniform vec3 uBeamDir;
uniform vec4 uBeam;
uniform float uTime;
uniform vec4 uPulse;
uniform vec3 uLime;

float rvHash(vec3 p) {
  p = fract(p * .3183099 + .1);
  p *= 17.;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float rvNoise(vec3 x) {
  vec3 i = floor(x), f = fract(x);
  f = f * f * (3. - 2. * f);
  return mix(
    mix(mix(rvHash(i), rvHash(i + vec3(1, 0, 0)), f.x), mix(rvHash(i + vec3(0, 1, 0)), rvHash(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(rvHash(i + vec3(0, 0, 1)), rvHash(i + vec3(1, 0, 1)), f.x), mix(rvHash(i + vec3(0, 1, 1)), rvHash(i + vec3(1, 1, 1)), f.x), f.y),
    f.z);
}

// 0 = the lie, 1 = the truth. The world swaps where this crosses 0.5.
float revealMask(vec3 p) {
  if (uBeam.w < .01) return 0.;
  vec3 d = p - uLanternPos;
  float dist = length(d);
  float m = smoothstep(uBeam.x, uBeam.y, dot(d, uBeamDir) / max(dist, 1e-4));
  m *= 1. - smoothstep(uBeam.z * .8, uBeam.z, dist);
  if (m <= 0. || m >= 1.) return m;
  float n = (rvNoise(p * 2.1 + vec3(0., uTime * .25, 0.)) - .5) * .35;
  return clamp(m + n * smoothstep(0., .25, m) * (1. - smoothstep(.75, 1., m)), 0., 1.);
}

// The burning line between the two worlds.
float revealEdge(float m) {
  return smoothstep(.34, .5, m) * (1. - smoothstep(.5, .66, m));
}

// The wireframe wave that starts at the moon: a half-metre grid lit in a moving shell.
float revealPulse(vec3 p) {
  if (uPulse.w < 0.) return 0.;
  float d = distance(p, uPulse.xyz);
  float shell = smoothstep(uPulse.w - 9., uPulse.w, d) * (1. - smoothstep(uPulse.w, uPulse.w + .4, d));
  if (shell <= 0.) return 0.;
  vec3 q = p * 2., w = fwidth(q);
  vec3 g = abs(fract(q - .5) - .5) / max(w, vec3(1e-4));
  g = mix(g, vec3(1e3), step(w, vec3(1e-3)));
  return shell * (1. - clamp(min(g.x, min(g.y, g.z)), 0., 1.));
}
`;

/** neutral = always there. lie = disappears in the beam. truth = exists only in the beam. */
export type RevealMode = 'neutral' | 'lie' | 'truth';

const CUT: Readonly<Record<RevealMode, string>> = {
  neutral: '',
  lie: 'if (rvMask > .5) discard;',
  truth: 'if (rvMask < .5) discard;',
};

/**
 * Teach any built-in three.js material the effect. Call it LAST, after setting your own onBeforeCompile.
 * It keeps your hook and runs it first. material.clone() loses hooks, so call this again on clones.
 * edge: brightness of the burning line (about .25 for walls, 4 to 5 for lies and truths).
 */
export const applyReveal = <T extends Material>(material: T, mode: RevealMode, edge = mode === 'neutral' ? 0.25 : 4.5): T => {
  const before = material.onBeforeCompile;
  const beforeKey = material.customProgramCacheKey.call(material);
  material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms, renderer: WebGLRenderer) => {
    before.call(material, shader, renderer);
    Object.assign(shader.uniforms, revealUniforms);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRevealPos;').replace(
      '#include <project_vertex>',
      `#include <project_vertex>
        vec4 rvWorld = vec4(transformed, 1.);
        #ifdef USE_INSTANCING
          rvWorld = instanceMatrix * rvWorld;
        #endif
        vRevealPos = (modelMatrix * rvWorld).xyz;`,
    );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vRevealPos;\n${REVEAL_GLSL}`)
      .replace(
        '#include <clipping_planes_fragment>',
        `#include <clipping_planes_fragment>
        float rvMask = revealMask(vRevealPos);
        ${CUT[mode]}`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        totalEmissiveRadiance += uLime * (revealEdge(rvMask) * ${edge.toFixed(2)} + revealPulse(vRevealPos) * 1.6);`,
      );
  };
  material.customProgramCacheKey = () => `${beforeKey}|reveal:${mode}:${edge}`;
  return material;
};

const depth: Partial<Record<RevealMode, MeshDepthMaterial>> = {};

/** Shadows must lie and tell the truth too. Give this to every lie or truth mesh that casts a shadow. */
export const revealDepth = (mode: Exclude<RevealMode, 'neutral'>): MeshDepthMaterial => {
  depth[mode] ??= applyReveal(new MeshDepthMaterial(), mode);
  return depth[mode] as MeshDepthMaterial;
};

/** One call for a mesh that is a lie or a truth: material, shadow and flags. */
export const markMesh = <M extends Mesh>(mesh: M, mode: Exclude<RevealMode, 'neutral'>, castShadow = true): M => {
  mesh.castShadow = castShadow;
  if (castShadow) mesh.customDepthMaterial = revealDepth(mode);
  mesh.userData['reveal'] = mode;
  return mesh;
};

const d = new Vector3();
/** The same mask on the CPU, without the ragged noise edge. Used to decide when a lie is found. */
export const revealAt = (p: Vector3): number => {
  const beam = revealUniforms.uBeam.value;
  if (beam.w < 0.01) return 0;
  d.copy(p).sub(revealUniforms.uLanternPos.value);
  const dist = d.length();
  const cone = smoothstep(beam.x, beam.y, d.dot(revealUniforms.uBeamDir.value) / Math.max(dist, 1e-4));
  return clamp(cone * (1 - smoothstep(beam.z * 0.8, beam.z, dist)), 0, 1);
};
