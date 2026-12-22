import {
  DataTexture,
  FrontSide,
  LinearFilter,
  LinearMipmapLinearFilter,
  MeshStandardMaterial,
  RepeatWrapping,
  RGBAFormat,
  ShaderChunk,
  type Texture,
  UnsignedByteType,
  Vector3,
} from 'three';
import { mirrorUniforms } from '../../engine/mirror.ts';
import type { Tier } from '../../shared/ids.ts';
import { MOON_DIR } from '../../shared/layout.ts';
import { applyReveal, type RevealMode } from '../../shared/reveal.ts';
import { DETAIL_SIZE, detailPixels } from './detail.ts';

let detail: Texture | null = null;
export const detailTexture = (): Texture => {
  if (detail) return detail;
  const t = new DataTexture(detailPixels(), DETAIL_SIZE, DETAIL_SIZE, RGBAFormat, UnsignedByteType);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.magFilter = LinearFilter;
  t.minFilter = LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  detail = t;
  return t;
};

export const LAMP_GAIN = 1.65;
/** Shared by every town material. */
export const townUniforms = {
  tDetail: { value: null as Texture | null },
  /** Lamps south of this z are on. */
  uLampFront: { value: -200 },
  uLampGain: { value: LAMP_GAIN },
  uMoonDir: { value: new Vector3(...MOON_DIR) },
  /** Seconds since the chain was found, below 0 = quiet. */
  uRattle: { value: -1 },
  /** Extra warm light at the last house while its door opens. */
  uDoorLight: { value: 0 },
  /** 1 while the reflection is drawn. It is blurred anyway, so it skips the fine detail. */
  uPlain: mirrorUniforms.uPlain,
  /** Strength of the wave of lines. */
  uPulsePower: { value: 1 },
};

export const ROOM_LIGHT = /* glsl */ `
// Light that falls out of the last room once its door opens. One point behind the door, cut by the shape of the opening.
uniform float uDoorLight;
uniform float uPulsePower;
vec3 roomLight(vec3 p, vec3 n) {
  if (uDoorLight <= 0. || p.z < -96. || p.z > -80.) return vec3(0.);
  vec3 L = vec3(0., 1.85, -98.4) - p;
  float d = length(L);
  vec3 q = p + L * ((-96. - p.z) / L.z);
  float soft = .04 + (p.z + 96.) * .035;
  float wide = .75 * uDoorLight;
  float in1 = smoothstep(wide + soft, wide - soft, abs(q.x)) * smoothstep(.45 - soft, .45 + soft, q.y) * smoothstep(2.95 + soft, 2.95 - soft, q.y);
  return vec3(1., .66, .34) * in1 * max(dot(n, L / d), 0.) * 85. / (d * d + 2.);
}
// Nothing burns and nothing shows through near the last door.
// Outside the gate the edge would hang in the air as loose arcs around the sign.
float honest(float z) { return smoothstep(-90., -87., z) * (1. - smoothstep(-8., -6., z)); }
`;

/** Reads the packed vertex data. Everything arrives in the fragment shader under names that start with v. */
export const TOWN_VERTEX_PARS = /* glsl */ `
attribute float aDir;
attribute float aExtra;
attribute vec4 aColor;
attribute vec4 aLight;
uniform float uTime;
uniform float uLampFront;
uniform float uRattle;
varying vec3 vCol;
varying vec4 vLit;
varying vec3 vLampDir;
varying vec3 vWN;
flat varying float vMatId;
flat varying float vAxis;
flat varying float vCare;
vec3 townDir(float packed) {
  float n = packed + 32768.;
  float hi = floor(n / 256.);
  vec2 e = vec2(hi, n - hi * 256.) / 255. * 2. - 1.;
  float y = 1. - abs(e.x) - abs(e.y);
  if (y < 0.) e = (1. - abs(e.yx)) * vec2(e.x < 0. ? -1. : 1., e.y < 0. ? -1. : 1.);
  return normalize(vec3(e.x, y, e.y));
}
`;
export const TOWN_VERTEX = /* glsl */ `
{
  float code = floor(aExtra * 127. + .5);
  vAxis = mod(code, 3.);
  float sway = floor(code / 3.) / 41.;
  vec3 home = (modelMatrix * vec4(position, 1.)).xyz;
  // Plaster does not move in the wind. There the same number says how well the house is kept.
  vCare = sway;
  if (aColor.a < .02) sway = 0.;
#ifdef TOWN_RATTLE
  // One short jolt that runs along the chain
  float jolt = uRattle < 0. ? 0. : exp(-pow((uRattle - sway * .4) * 9., 2.));
  transformed += vec3(sin(uRattle * 90.) * .4, sin(uRattle * 71. + sway * 40.), .2) * jolt * .05 / modelMatrix[0][0];
#else
  if (sway > 0.) {
    float s = uTime * 1.1 + home.x * 1.7 + home.z * 2.3;
    vec3 push = vec3(sin(s) + .5 * sin(s * 2.3 + 1.), .15 * sin(s * 1.9), cos(s * .8 + home.y * 2.)) * sway * .07;
    transformed += push / modelMatrix[0][0];
  }
#endif
  vCol = aColor.rgb * aColor.rgb;
  vMatId = floor(aColor.a * 255. / 20. + .5);
  // The sweep of the intro lights the street, not the room behind the last door
  float on = home.z < -96.05 ? 1. : clamp((home.z - uLampFront) / 4., 0., 1.);
  vLit = vec4(aLight.rgb * aLight.rgb * 4. * on, aLight.a);
  vLampDir = townDir(aDir);
  vWN = normalize(mat3(modelMatrix) * normal);
}
`;

export const TOWN_FRAGMENT_PARS = /* glsl */ `
uniform sampler2D tDetail;
uniform float uLampGain;
uniform vec3 uMoonDir;
varying vec3 vCol;
varying vec4 vLit;
varying vec3 vLampDir;
varying vec3 vWN;
flat varying float vMatId;
flat varying float vAxis;
flat varying float vCare;
float tRough, tMetal, tHeight, tGlow, tBump;
${ROOM_LIGHT}

vec2 townPlane(vec3 p, vec3 n) {
  vec3 a = abs(n);
  return a.y > .62 ? p.xz : (a.x > a.z ? p.zy : p.xy);
}
// Along the grain, and around it. Works on round columns because both other axes are used.
vec2 townGrain(vec3 p) {
  return vAxis < .5 ? vec2(p.x, p.y + p.z) : vAxis < 1.5 ? vec2(p.y, p.x + p.z) : vec2(p.z, p.x + p.y);
}
vec3 townBump(vec3 pos, vec3 n, float h, float amount) {
  vec3 sx = dFdx(pos), sy = dFdy(pos);
  float px = max(length(sx), 1e-5), py = max(length(sy), 1e-5);
  sx /= px; sy /= py;
  vec3 r1 = cross(sy, n), r2 = cross(n, sx);
  float det = dot(sx, r1);
  // Relief finer than a pixel turns into glitter, so it fades out first.
  amount *= 1. - smoothstep(.006, .02, max(px, py));
  vec2 dh = clamp(vec2(dFdx(h) / px, dFdy(h) / py) * amount, -.9, .9);
  vec3 bent = abs(det) * n - sign(det) * (dh.x * r1 + dh.y * r2);
  float l = length(bent);
  return l > 1e-4 ? bent / l : n;
}
uniform float uPlain;
// Averages of what townSurface does, for reflections and for walls far away
void plainSurface(vec3 p, inout vec3 col) {
  int m = int(vMatId + .5);
  float up = smoothstep(.45, .8, vWN.y);
  float stain = texture2D(tDetail, townPlane(p, vWN) * .137 + .31).a;
  tMetal = m == 5 ? 1. : 0.; tGlow = m == 8 ? .8 : 0.; tBump = 0.; tHeight = 0.;
  tRough = m == 0 ? .85 : m == 5 ? .35 : m == 1 || m == 2 ? .5 : m == 11 ? .28 : .75;
  col *= m == 8 ? 1. : m == 1 ? .85 * mix(.8, 1.1, stain) : m == 0 ? mix(.7, 1.05, stain) * mix(mix(.55, 1., vCare), 1., smoothstep(.1, 1., p.y)) : mix(.75, 1.05, stain);
  if (m == 3) { col *= mix(1., .62, up); tRough = mix(.7, .3, up); }
}
void townSurface(vec3 p, inout vec3 col) {
  int m = int(vMatId + .5);
  if (uPlain > .5 || dot(vViewPosition, vViewPosition) > 484.) { plainSurface(p, col); return; }
  vec2 q = townPlane(p, vWN);
  vec4 d = texture2D(tDetail, q * .83);
  float stain = texture2D(tDetail, q * .137 + .31).a;
#if TOWN_DETAIL > 1
  float mid = texture2D(tDetail, q * .37 + .17).a;
#else
  float mid = stain;
#endif
  float up = smoothstep(.45, .8, vWN.y);
  tMetal = 0.; tGlow = 0.; tBump = 1.;
  if (m == 0) {
    // Lime plaster: washed out patches, dirt from below, old brick where it fell off
    col *= mix(.62, 1.12, stain * .55 + mid * .45) * mix(.93, 1.05, d.r);
#if TOWN_DETAIL > 2
    float run = texture2D(tDetail, vec2(q.x * .9, q.y * .045 + .4)).r;
    col *= mix(1., .72, smoothstep(.55, .9, run) * smoothstep(.5, 3.5, p.y) * smoothstep(.35, .75, stain) * mix(.9, .3, vCare));
#endif
#if TOWN_DETAIL > 1
    // Old lime wash: each coat a little different, damp climbing out of the ground with a pale line of salt on top
    float coat = texture2D(tDetail, q * vec2(.043, .057) + .13).a;
    float patchy = smoothstep(.42, .56, texture2D(tDetail, q * .071 + .57).a);
    col *= mix(1., mix(.62, 1.16, coat) * mix(.86, 1.04, patchy), 1. - vCare);
    float damp = p.y - .35 - coat * 1.5 - mid * .5;
    float wetWall = (1. - smoothstep(-.12, .12, damp)) * (1. - vCare);
    col *= mix(vec3(1.), vec3(.56, .52, .5), wetWall);
    col += col * .55 * smoothstep(.13, .02, abs(damp - .05)) * d.r * (1. - vCare);
    // Fine sand in the wash, rust and soot that ran down
    float sand = texture2D(tDetail, q * 3.1).r;
    col *= mix(.9, 1.08, sand);
    float ran = texture2D(tDetail, vec2(q.x * 1.7 + .3, q.y * .06)).r;
    col = mix(col, col * vec3(.66, .5, .38), smoothstep(.62, .86, ran) * smoothstep(.4, .7, coat) * .7 * (1. - vCare));
    // Hairline cracks, only here and there
    float hair = 1. - smoothstep(.0, .22, texture2D(tDetail, q * .19 + .41).b);
    col *= 1. - hair * .6 * smoothstep(.5, .75, coat) * (1. - vCare);
#endif
    // The wall right of the gate has had the hardest life
    float hard = step(2.3, p.x) * step(-4.45, p.z) * (1. - vCare);
    float worn = smoothstep(.95 + hard * .75, .25 + hard * .5, p.y + (mid - .5) * 1.5 + (d.r - .5) * .35);
    float where = texture2D(tDetail, q * .061 + .7).a;
    float chip = smoothstep(.8, .85, mid * .6 + d.b * .12 + where * .34 - smoothstep(1.2, 5., p.y) * .05 + hard * (.1 + .09 * smoothstep(3.6, .8, p.y))) * .9;
    float bare = max(worn * .85, chip) * (1. - vCare);
    // The broken edge shows how thick the plaster is
    float broken = smoothstep(.05, .4, bare) * (1. - smoothstep(.45, .8, bare));
    col *= 1. + broken * .7;
    vec2 brick = vec2(q.x / .23 + step(.5, fract(q.y / .15)) * .5, q.y / .075);
    vec2 bf = abs(fract(brick) - .5);
    float joint = max(smoothstep(.42, .47, bf.x), smoothstep(.36, .46, bf.y));
    vec3 under = mix(vec3(.17, .075, .045) * mix(.7, 1.25, rvHash(vec3(floor(brick), 1.))), vec3(.1, .085, .07), joint);
    col = mix(col, under, bare);
    col *= mix(1., .55, smoothstep(.55, .0, p.y));
    tRough = mix(.88, .5, smoothstep(.9, .1, p.y));
    // Trowel marks
    float trowel = texture2D(tDetail, q * vec2(.21, .33) + mid * .05).r;
    col *= mix(.88, 1.06, trowel);
    tHeight = mid * .011 + trowel * mix(.015, .009, vCare) + d.r * .0055 - bare * (.012 + joint * .008);
  } else if (m == 1 || m == 2) {
    vec2 g = townGrain(p);
    float grain = texture2D(tDetail, g * vec2(.9, 2.1)).g;
    float crack = texture2D(tDetail, g * vec2(.25, 1.9) + .2).b;
    if (m == 1) {
      col *= mix(.5, 1.35, grain) * mix(.8, 1.1, stain) * mix(.55, 1., crack);
      tRough = mix(.62, .4, grain);
    } else {
      // Shoes and carts take the paint off near the ground. Higher up only a corner here and there
      float chip = smoothstep(.66, .72, mid * .5 + (1. - crack) * .2 + d.r * .24 + smoothstep(.55, .08, p.y) * .16);
      col = mix(col * mix(.92, 1.04, grain), vec3(.055, .028, .015) * mix(.6, 1.6, grain), chip);
      tRough = mix(.4, .7, chip);
      tHeight = -chip * .003;
    }
    // Raw wood has deep grain. Paint fills it: only a hint is left
    tHeight += m == 1 ? grain * .0045 + crack * .003 : grain * .0007 + crack * .0006;
  } else if (m == 3) {
    col *= mix(.6, 1.2, mid) * mix(.85, 1.1, d.r) * mix(.7, 1., d.b);
    tRough = mix(.72, .24, max(up * .8, smoothstep(.4, .05, p.y)));
    col *= mix(1., .62, up);
    tHeight = d.r * .004 + d.b * .003 + mid * .006;
  } else if (m == 4) {
    col *= mix(.55, 1.2, mid) * mix(.85, 1.1, d.r);
    tRough = mix(.75, .33, up);
    tHeight = d.r * .004;
  } else if (m == 5) {
    float dirt = smoothstep(.35, .75, mid) * .5 + (1. - d.b) * .5;
    col *= mix(1.1, .35, dirt);
    tRough = mix(.24, .6, dirt); tMetal = 1.; tHeight = d.r * .001;
  } else if (m == 6) {
    float rust = smoothstep(.42, .66, mid * .6 + d.r * .4);
    col = mix(col, vec3(.21, .075, .028) * mix(.6, 1.3, d.r), rust * .8);
    tRough = mix(.42, .85, rust); tMetal = 1. - rust * .85; tHeight = d.r * .004 * rust;
  } else if (m == 7) {
    vec2 w = q * 340.;
    float fade = 1. - smoothstep(.25, .9, max(fwidth(w.x), fwidth(w.y)));
    float weave = sin(w.x) * sin(w.y) * .5 * fade;
    // Coarser threads that still show from a few steps away
    vec2 w2 = q * 95.;
    float coarse = sin(w2.x + sin(w2.y * .13)) * sin(w2.y) * (1. - smoothstep(.3, 1.2, max(fwidth(w2.x), fwidth(w2.y))));
    col *= mix(.78, 1.1, mid) * (1. + weave * .25 + coarse * .13) * mix(.86, 1.06, d.r);
    tRough = .95; tHeight = weave * .0009;
  } else if (m == 8) {
    // A curtain in front of a lit room: folds, brighter below, darker where they overlap
    float fold = sin(q.x * 31. + sin(q.x * 9.) * 2. + sin(q.y * 3.) * .4);
    tGlow = mix(.5, 1.1, stain) * (.8 + .2 * fold) * mix(.9, 1.06, d.r);
    tRough = .4; tBump = 0.;
  } else if (m == 9) {
    col *= mix(.86, 1.04, mid) * mix(.95, 1.03, d.r);
    tRough = .92; tHeight = d.r * .0012 + mid * .004;
  } else if (m == 11) {
    col *= mix(.86, 1.05, stain);
    tRough = mix(.2, .34, d.r); tBump = 0.;
  } else {
    col *= mix(.55, 1.25, d.r) * mix(.8, 1.1, mid);
    tRough = .9; tHeight = d.r * .004;
  }
}
`;

/** At the last door the lantern shines like any other lamp. The same door, up or down: that is the point of it. */
export const PLAIN_LIGHT = /* glsl */ `
{
  float plain = 1. - smoothstep(-91., -87.5, vRevealPos.z);
  if (plain > 0.) {
    const vec3 lum = vec3(.2126, .7152, .0722);
    reflectedLight.directDiffuse = mix(reflectedLight.directDiffuse, dot(reflectedLight.directDiffuse, lum) * vec3(.52, .325, .16), plain);
    reflectedLight.directSpecular = mix(reflectedLight.directSpecular, dot(reflectedLight.directSpecular, lum) * vec3(.52, .325, .16), plain);
  }
}
`;

/** The lantern does not reach the wall over the gate: past the snapped beam its light came through in hard steps. */
const OVER_GATE = /* glsl */ `
if (vRevealPos.z > -6. && vRevealPos.z < -4.1 && abs(vWN.z) > .5) {
  float over = smoothstep(4.25, 4.75, vRevealPos.y);
  reflectedLight.directDiffuse *= 1. - over;
  reflectedLight.directSpecular *= 1. - over;
}
`;

/** Light from the bake, with relief and shine from the direction of the strongest lamp, and the moon as a cold edge. */
export const TOWN_LIGHT = /* glsl */ `
{
  float shade = saturate(vLit.a);
  // Between two corners lit from opposite sides the direction can shrink to nothing
  vec3 lampV = normalize((viewMatrix * vec4(vLampDir + vWN * .001, 0.)).xyz + vec3(1e-5));
  vec3 flatV = normalize((viewMatrix * vec4(vWN, 0.)).xyz + vec3(1e-5));
  float flatNL = max(dot(flatV, lampV), .12);
  float relief = clamp(dot(normal, lampV) / flatNL, 0., 1.8);
  // At the edge of a triangle the value between corners can overshoot below zero: black specks next to every lamp
  vec3 lamp = max(vLit.rgb, 0.) * uLampGain;
  // Soft limit: a wall next to a bulb gets bright, not white
  lamp /= 1. + max(lamp.r, max(lamp.g, lamp.b)) * .3;
  reflectedLight.indirectDiffuse *= shade * shade;
  reflectedLight.indirectDiffuse += material.diffuseContribution * roomLight(vRevealPos, vWN);
  reflectedLight.indirectDiffuse += material.diffuseContribution * lamp * mix(1., relief, .75);
  reflectedLight.indirectSpecular += lamp / flatNL * saturate(dot(normal, lampV)) * BRDF_GGX(lampV, geometryViewDir, normal, material) * 2.2;
  // Metal has nothing around it to mirror here, so it gets a soft share of the light instead of black.
  reflectedLight.indirectSpecular += diffuseColor.rgb * tMetal * (lamp * .45 + vec3(.012, .017, .03)) * shade;
  vec3 moonV = normalize((viewMatrix * vec4(uMoonDir, 0.)).xyz);
  float moonNL = saturate(dot(flatV, moonV)) * shade * shade;
  vec3 moon = vec3(.15, .2, .34) * moonNL;
  reflectedLight.indirectDiffuse += material.diffuseContribution * moon * .35;
  reflectedLight.indirectSpecular += moon * min(BRDF_GGX(moonV, geometryViewDir, flatV, material), vec3(1.2));
}
`;

/** One broken pixel would spread over the whole picture through the bloom. */
export const SAFE_OUT = `if (!(dot(outgoingLight, vec3(1.)) < 1e4)) outgoingLight = vec3(0.);
outgoingLight = max(outgoingLight, 0.);
#include <opaque_fragment>`;

/** three.js calculates every light everywhere. A light that does not reach this pixel can be skipped: about a millisecond a frame. */
export const REACHING_LIGHTS = ShaderChunk.lights_fragment_begin.replaceAll('RE_Direct(', 'if (directLight.visible) RE_Direct(');

const DETAIL: Readonly<Record<Tier, number>> = { low: 1, medium: 2, high: 3 };

/** Takes the burning edge away around the last door, where the light changes nothing. */
export const quietDoor = <T extends MeshStandardMaterial>(m: T): T => {
  const before = m.onBeforeCompile;
  m.onBeforeCompile = (s, renderer) => {
    before.call(m, s, renderer);
    s.fragmentShader = s.fragmentShader
      .replace('uLime * (revealEdge(rvMask)', 'uLime * (honest(vRevealPos.z) * revealEdge(rvMask)')
      .replace('revealPulse(vRevealPos) *', 'uPulsePower * revealPulse(vRevealPos) *');
  };
  return m;
};

/** The one material of the street. One draw call per piece of street and mode. */
export const townMaterial = (mode: RevealMode, tier: Tier, rattle = false): MeshStandardMaterial => {
  townUniforms.tDetail.value = detailTexture();
  const m = new MeshStandardMaterial({ color: '#ffffff', roughness: 1, metalness: 0 });
  // Faces that nobody can see are not in the files, so the faces towards the lantern must cast the shadow.
  m.shadowSide = FrontSide;
  m.defines = { ...m.defines, TOWN_DETAIL: DETAIL[tier], GLOW: (1.25 / LAMP_GAIN).toFixed(4), ...(rattle ? { TOWN_RATTLE: 1 } : {}) };
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, townUniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${TOWN_VERTEX_PARS}`)
      .replace('#include <project_vertex>', `${TOWN_VERTEX}\n#include <project_vertex>`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>\n${TOWN_FRAGMENT_PARS}`)
      .replace('#include <color_fragment>', 'vec3 tCol = max(vCol, 0.);\ntownSurface(vRevealPos, tCol);\ndiffuseColor.rgb = tCol;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = tRough;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = tMetal;')
      .replace(
        '#include <normal_fragment_maps>',
        `#if TOWN_DETAIL > 1
          normal = townBump(-vViewPosition, normal, tHeight, tBump * (1. - smoothstep(5., 22., length(vViewPosition))));
        #endif`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        'totalEmissiveRadiance += vCol * tGlow * step(7.5, vMatId) * step(vMatId, 8.5) * uLampGain * GLOW;\n#include <emissivemap_fragment>',
      )
      .replace('#include <lights_fragment_end>', `${PLAIN_LIGHT}\n${OVER_GATE}\n#include <lights_fragment_end>\n${TOWN_LIGHT}`)
      .replace('#include <lights_fragment_begin>', REACHING_LIGHTS)
      .replace('#include <opaque_fragment>', SAFE_OUT);
  };
  m.customProgramCacheKey = () => 'town';
  return quietDoor(applyReveal(m, mode, mode === 'neutral' ? 0 : 4.5));
};
