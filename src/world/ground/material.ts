import {
  CustomBlending,
  DataTexture,
  LinearFilter,
  MeshStandardMaterial,
  OneFactor,
  OneMinusSrcAlphaFactor,
  RedFormat,
  Vector3,
  Vector4,
} from 'three';
import { mirrorUniforms } from '../../engine/mirror.ts';
import type { Tier } from '../../shared/ids.ts';
import { applyReveal } from '../../shared/reveal.ts';
import {
  detailTexture,
  PLAIN_LIGHT,
  quietDoor,
  REACHING_LIGHTS,
  ROOM_LIGHT,
  SAFE_OUT,
  TOWN_VERTEX,
  TOWN_VERTEX_PARS,
  townUniforms,
} from '../materials/town.ts';
import { WET_GLSL, WET_MAP, wetPixels } from './puddles.ts';

export const RINGS = 16;
export const STREAKS = 6;
let wetMap: DataTexture | null = null;
const wetTexture = (): DataTexture => {
  if (wetMap) return wetMap;
  wetMap = new DataTexture(wetPixels(), WET_MAP.columns, WET_MAP.rows, RedFormat);
  wetMap.minFilter = wetMap.magFilter = LinearFilter;
  wetMap.unpackAlignment = 1;
  wetMap.needsUpdate = true;
  return wetMap;
};

export const groundUniforms = {
  tWet: { value: null as DataTexture | null },
  /** x, z, birth time, strength */
  uRings: { value: Array.from({ length: RINGS }, () => new Vector4(0, 0, -100, 0)) },
  /** The nearest lamps, for the painted streaks of the low level: position, and colour times strength. */
  uStreakPos: { value: Array.from({ length: STREAKS }, () => new Vector3(0, -50, 0)) },
  /** How far the glass has opened, in metres from the middle of the square. */
  uGlass: { value: 0 },
  uStreakColor: { value: Array.from({ length: STREAKS }, () => new Vector3()) },
};

export const GROUND_PARS = /* glsl */ `
uniform sampler2D tDetail;
uniform float uLampGain;
uniform vec3 uMoonDir;
varying vec3 vCol;
varying vec4 vLit;
varying vec3 vLampDir;
varying vec3 vWN;
flat varying float vMatId;
flat varying float vAxis;
uniform vec4 uRings[${RINGS}];
uniform sampler2D tMirror;
uniform mat4 uMirrorMat;
uniform float uMirrorOn;
uniform vec3 uStreakPos[${STREAKS}];
uniform vec3 uStreakColor[${STREAKS}];
${WET_GLSL}
float gHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }

// Old paving: rows across the lane, stones of uneven width. xy = tilt, z = distance to the joint in metres, w = the stone's own number.
vec4 pave(vec2 p) {
  float bend = sin(p.x * 1.1) * .03 + (texture2D(tDetail, p * .11).a - .5) * .06;
  p.x += (texture2D(tDetail, p.yx * .13 + .4).a - .5) * .08;
  float r = (p.y + bend) / .55;
  float row = floor(r);
  float wide = mix(.55, .95, gHash(vec2(row, 3.)));
  float c = p.x / wide + gHash(vec2(row, 7.)) * 5.;
  float cell = floor(c);
  float j = (gHash(vec2(cell, row)) - .5) * .3, k = (gHash(vec2(cell + 1., row)) - .5) * .3;
  float f = fract(c);
  float left = f - j, right = 1. + k - f;
  if (left < 0.) { cell -= 1.; right = -left; left = 1.; }
  else if (right < 0.) { cell += 1.; left = -right; right = 1.; }
  float id = gHash(vec2(cell, row) + 11.);
  float edge = min(min(left, right) * wide, min(fract(r), 1. - fract(r)) * .55);
  return vec4(gHash(vec2(cell, row) + 21.) - .5, gHash(vec2(cell, row) + 31.) - .5, edge, id);
}
float gRough, gWet, gJoint;
vec3 gMirror;
#ifdef SQUARE
uniform float uGlass;
float glassAt(vec3 p) {
  float m = revealMask(p);
  if (uGlass > .05) {
    float d = length(p.xz - vec2(1.4, -59.2)) + (rvNoise(p * 1.4 + uTime * .1) - .5) * .9;
    m = max(m, 1. - smoothstep(uGlass - .55, uGlass, d));
  }
  // Solid ground stays under the crates and the tower
  m *= smoothstep(.85, 1.35, distance(p.xz, vec2(5.1, -55.95))) * smoothstep(1.55, 1.95, distance(p.xz, vec2(-3.6, -61.)));
  return m;
}
#endif
${ROOM_LIGHT}
vec3 gNormal;
vec2 gRipple;

// Rings from drips and steps: slope of the water at p
vec2 rings(vec2 p) {
  vec2 s = vec2(0.);
  for (int i = 0; i < ${RINGS}; i++) {
    vec4 r = uRings[i];
    float age = uTime - r.z;
    if (age < 0. || age > 1.6) continue;
    vec2 d = p - r.xy;
    float l = length(d), front = age * .62;
    if (l > front + .1) continue;
    float wave = sin((l - front) * 52.) * exp(-abs(l - front) * 11.) * (1. - age / 1.6) * r.w;
    s += d / max(l, .01) * wave;
  }
  return s;
}

void groundSurface(vec3 p, inout vec3 col) {
  vec2 q = p.xz;
  vec4 stone = pave(q);
  vec4 d = texture2D(tDetail, q * .9);
  float stain = texture2D(tDetail, q * .11).a;
  float px = max(fwidth(q.x), fwidth(q.y));
  gJoint = 1. - smoothstep(.002, .009 + px, stone.z + (d.r - .5) * .012);
  gJoint *= 1. - smoothstep(.02, .14, px) * .7;
  // Water fills the joints first, then the low slabs. So the edge of a puddle follows the stones, with a dark damp rim
  float depth = groundDepth(q.x, q.y);
  float level = depth + ((stone.w - .5) * -.62 + gJoint * .22 + (d.r - .5) * .1) * (1. - smoothstep(.45, .85, depth));
  // Before the last door a few high slabs stay dry in the middle of the water
  level -= step(.8, stone.w) * 1.4 * (1. - smoothstep(-90., -86., p.z));
  gWet = smoothstep(.2, .2 + .16 + px * 2., level);
  float damp = smoothstep(-.55, .12, level) * (1. - gWet);
  col *= mix(1., .55, damp);
  // No two slabs from the same quarry: light, dark, reddish, bluish, a few much newer than the rest
  float quarry = gHash(vec2(stone.w * 57., 3.));
  col *= mix(.34, 1.62, stone.w) * mix(.6, 1.2, stain) * mix(.72, 1.14, d.r);
  col *= mix(vec3(1.16, .96, .82), vec3(.84, .98, 1.14), quarry);
  col *= 1. + .55 * step(.93, quarry);
  col *= mix(vec3(1.), vec3(1.07, 1., .9), gHash(vec2(stone.w * 91., 1.)));
  col = mix(col, col * .5, gJoint);
  // Water makes stone darker
  // Without a mirror the stones stay visible through the water
  if (uMirrorOn < .5) gWet = smoothstep(.2, .95, gWet) * .5;
  col *= mix(.62, mix(.5, .2, uMirrorOn), gWet);
  gRough = mix(mix(.42, .26, stain) + stone.w * .1 - damp * .12, .02, gWet) + gJoint * .25 * (1. - gWet);
  float calm = 1. - smoothstep(.01, .05, px);
  vec2 slope = stone.xy * .11 * (1. - gWet);
  float bump = (d.r - .5) * .05 * (1. - gWet) * calm;
  gRipple = vec2(0.);
  if (gWet > .02) gRipple = (vec2(rvNoise(vec3(q * 7., uTime * .8)), rvNoise(vec3(q.yx * 7. + 7., uTime * .8))) - .5) * .012 * gWet;
  // Before the last door the water is almost still, and dark enough to be a mirror
  float still = 1. - smoothstep(-90., -86., p.z);
  gRipple *= mix(1., .22, still);
  col *= mix(1., .45, still * gWet);
  if (gWet > .1) gRipple += rings(q) * .09 * gWet;
  float dip = gJoint * .12 * (1. - gWet);
  gNormal = normalize(vec3(slope.x + bump + gRipple.x, 1. - dip, slope.y - bump + gRipple.y));
}
`;

export const GROUND_LIGHT = /* glsl */ `
{
  float shade = vLit.a;
  vec3 lamp = max(vLit.rgb, 0.) * uLampGain;
  vec3 V = normalize(cameraPosition - vRevealPos);
  float relief = clamp(dot(gNormal, vLampDir) / max(vLampDir.y, .15), 0., 1.6);
  reflectedLight.indirectDiffuse *= shade * shade;
  reflectedLight.indirectDiffuse += material.diffuseContribution * (lamp * relief + roomLight(vRevealPos, vec3(0., 1., 0.)));
  float ndv = clamp(dot(gNormal, V), 0., 1.);
  float fresnel = mix(.045, 1., pow(1. - ndv, 5.));
  // Wet stone mirrors more than dry stone, and everything mirrors more at a flat angle
  float strength = mix(fresnel * .95 + .11, fresnel * .95 + .14, gWet) * (1. - gJoint * .8 * (1. - gWet));
  vec3 refl = vec3(0.);
  // A long soft streak below each lamp, bent by the same water
  vec3 streaks = vec3(0.);
  vec3 R = reflect(-V, normalize(mix(vec3(0., 1., 0.), gNormal, .8)));
  if (gWet < .9 || uMirrorOn < .5) for (int i = 0; i < ${STREAKS}; i++) {
    vec3 L = uStreakPos[i] - vRevealPos;
    float dist = length(L);
    L /= dist;
    vec2 a = normalize(R.xz + 1e-4), c = normalize(L.xz + 1e-4);
    float side = 1. - clamp(dot(a, c), 0., 1.);
    float rise = R.y - L.y;
    float tight = mix(260., 1500., gWet);
    streaks += uStreakColor[i] * exp(-side * tight) * exp(-rise * rise * mix(9., 120., gWet)) / (1. + dist * .12);
  }
  if (uMirrorOn > .5) {
  vec4 mp = uMirrorMat * vec4(vRevealPos.x, 0., vRevealPos.z, 1.);
  vec2 muv = mp.xy / mp.w;
  vec2 bend = gNormal.xz * mix(.16, .55, gWet) / max(1., mp.w * .16);
  float lod = mix(3.4 * smoothstep(.05, .5, gRough) + 1.4, .2, gWet);
  // Rough wet stone draws every lamp out into a long streak towards you
  float reach = mix(.034, .001, gWet) * (1. + 2.4 * gRough);
  float total = 0.;
  if (gWet > .85) {
    // Clear water: one look is enough
    refl = textureLod(tMirror, clamp(muv + bend, .002, .998), lod).rgb;
    total = 1.;
  } else {
  for (int i = -2; i <= 2; i++) {
    float w = exp(-float(i * i) * .22);
    refl += textureLod(tMirror, clamp(muv + bend + vec2(0., float(i) * reach), .002, .998), lod).rgb * w;
    total += w;
  }
  }
  refl /= total;
  refl += streaks * .55 * (1. - gWet);
  // White walls make a pale sheet of it. Deeper tones, so that door and lamp stand out
  float still2 = (1. - smoothstep(-90., -86., vRevealPos.z)) * gWet;
  refl = mix(refl, refl * refl * 1.9 + refl * .12, still2);
  } else {
  // No mirror on small machines, so the streaks have to do all of it
  refl += streaks;
  // The street around it, roughly: warm walls low, night sky above
  float roofs = smoothstep(.34, .46, R.y + (rvNoise(vec3(vRevealPos.xz * .5 + R.xz * 3., 4.)) - .5) * .2);
  refl += mix(vec3(.05, .026, .012) + lamp * .12, vec3(.022, .034, .07), roofs);
  }
  // Every stone is tilted a little differently and catches the lamp on its own
  vec3 lampV = normalize((viewMatrix * vec4(vLampDir + vec3(0., .001, 0.), 0.)).xyz);
  float nl = saturate(dot(normal, lampV));
  reflectedLight.indirectSpecular += lamp / max(vLampDir.y, .2) * nl * min(BRDF_GGX(lampV, geometryViewDir, normal, material), vec3(3.)) * 1.7;
  reflectedLight.indirectDiffuse *= 1. - strength * .8;
  gMirror = refl;
  reflectedLight.indirectSpecular += refl * strength * 2.2;
}
`;

/** Thin cables under the stone, as if the paving were ice. Only inside the beam. */
export const GROUND_TRUTH = /* glsl */ `
#ifndef SQUARE
{
  if (rvMask > .4 && vRevealPos.z > -88.) {
    vec3 V = normalize(vRevealPos - cameraPosition);
    vec3 under = vRevealPos + V * (.5 / max(-V.y, .18));
    float glow = 0.;
    for (int i = 0; i < 5; i++) {
      float k = float(i);
      float x = (k - 2.) * .82 + sin(under.z * (.35 + k * .07) + k * 2.) * .35 + sin(under.z * 1.3 + k) * .06;
      float d = abs(under.x - x);
      float w = fwidth(under.x) + .012;
      float run = .45 + .55 * smoothstep(.75, 1., sin(under.z * 1.4 + uTime * (2.2 + k * .3) + k * 1.7));
      glow += (1. - smoothstep(w * .5, w * 1.5, d)) * run + exp(-d * 14.) * .1 * run;
    }
    totalEmissiveRadiance += uLime * glow * .55 * smoothstep(.45, .8, rvMask) * (1. - gJoint * .5);
  }
}
#endif
`;

/** The square turns to glass: clear, thick, with the old joints as thin lines of light. */
const GLASS = /* glsl */ `
#ifdef SQUARE
{
  float open = glassAt(vRevealPos);
  if (open > .01) {
    vec3 V = normalize(cameraPosition - vRevealPos);
    // Look 34 cm deeper along the ray: where that point is still ground, you see the side of the cut
    vec3 down = V * (.34 / max(V.y, .2));
    float below = glassAt(vRevealPos - down);
    float side = smoothstep(.45, .55, open) * (1. - smoothstep(.45, .55, below));
    float rim = smoothstep(.35, .5, open) * (1. - smoothstep(.5, .68, open));
    float fres = pow(1. - clamp(V.y, 0., 1.), 4.);
    vec3 glass = gMirror * (.05 + fres * .5) + uLime * (.0025 + fres * .012);
    // What a mason sees: a slab with its joints, a bed of pale mortar, then earth with pebbles
    if (side > .01) {
      // Where along the ray does the glass end? Only asked on the cut itself
      float from = 0., to = 1., glassy = open, solid = below;
      for (int i = 0; i < 4; i++) {
        float middle = (from + to) * .5, g = glassAt(vRevealPos - down * middle);
        if (g > .5) { from = middle; glassy = g; } else { to = middle; solid = g; }
      }
      float t = mix(from, to, clamp((glassy - .5) / max(glassy - solid, .001), 0., 1.));
      vec3 hit = vRevealPos - down * t;
      vec4 rock = texture2D(tDetail, hit.xz * .9 + vec2(0., t * .3));
      float deep = t + (rock.a - .5) * .12;
      vec4 slab = pave(hit.xz);
      float gap = 1. - smoothstep(.012, .03, slab.z);
      vec3 cut = vec3(.125, .098, .072) * mix(.55, 1.35, slab.w) * mix(.75, 1.15, rock.r) * (1. - gap * .75) * mix(1.35, .8, smoothstep(0., .4, t));
      vec3 bed = vec3(.17, .145, .11) * mix(.7, 1.1, rock.r);
      vec3 earth = mix(vec3(.062, .034, .019), vec3(.12, .09, .064), smoothstep(.6, .72, rock.b * rock.a + rock.r * .35)) * mix(1.1, .45, t);
      cut = mix(cut, bed, smoothstep(.42, .45, deep));
      cut = mix(cut, earth, smoothstep(.54, .6, deep));
      // A dark line under the slab
      cut *= 1. - .6 * smoothstep(.05, .0, abs(deep - .43));
      glass = mix(glass, cut * vec3(1., .86, .66) + uLime * .012 * (1. - t), side);
    }
    float a = mix(.1 + fres * .3, 1., side);
    float k = smoothstep(.48, .52, open);
    outgoingLight = mix(outgoingLight, glass, k) + uLime * rim * 1.1;
    diffuseColor.a = mix(1., a, k);
  }
}
#endif
`;

/**
 * The flame of the lantern lights the wet stone but leaves no glare on it: the mirror already shows the flame itself,
 * and a second, brighter oval next to it looked like a fault. Only the point light, which comes first.
 */
const MATT_FLAME = REACHING_LIGHTS.replace(
  /if \(directLight\.visible\) (RE_Direct\([^;]*;)/,
  'if (directLight.visible) { vec3 before = reflectedLight.directSpecular; $1 reflectedLight.directSpecular = before; }',
);

const DETAIL: Readonly<Record<Tier, number>> = { low: 1, medium: 2, high: 3 };

export const groundMaterial = (tier: Tier, square = false): MeshStandardMaterial => {
  townUniforms.tDetail.value = detailTexture();
  groundUniforms.tWet.value = wetTexture();
  const m = new MeshStandardMaterial({ color: '#ffffff', roughness: 1, metalness: 0 });
  m.defines = { ...m.defines, TOWN_DETAIL: DETAIL[tier], ...(square ? { SQUARE: 1 } : {}) };
  if (square) {
    // Drawn after the machine below it. Reflections add up, the stone covers.
    m.transparent = true;
    m.blending = CustomBlending;
    m.blendSrc = OneFactor;
    m.blendDst = OneMinusSrcAlphaFactor;
  }
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, townUniforms, groundUniforms, mirrorUniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${TOWN_VERTEX_PARS}`)
      .replace('#include <project_vertex>', `${TOWN_VERTEX}\n#include <project_vertex>`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>\n${GROUND_PARS}`)
      .replace('#include <color_fragment>', 'vec3 gCol = vCol;\ngroundSurface(vRevealPos, gCol);\ndiffuseColor.rgb = gCol;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = max(gRough, .3);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = 0.;')
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(gNormal, 0.)).xyz);')
      .replace('#include <emissivemap_fragment>', `${GROUND_TRUTH}\n#include <emissivemap_fragment>`)
      .replace('#include <lights_fragment_end>', `${PLAIN_LIGHT}\n#include <lights_fragment_end>\n${GROUND_LIGHT}`)
      .replace('#include <lights_fragment_begin>', MATT_FLAME)
      .replace('#include <opaque_fragment>', `${GLASS}\n${SAFE_OUT}`);
  };
  m.customProgramCacheKey = () => 'ground';
  // No burning line on the stone: where the cone ends it looked like a stray cable
  return quietDoor(applyReveal(m, 'neutral', 0));
};
