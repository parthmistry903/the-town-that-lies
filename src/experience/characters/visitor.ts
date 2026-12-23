import {
  BufferGeometry,
  CatmullRomCurve3,
  DoubleSide,
  Float32BufferAttribute,
  FrontSide,
  Group,
  LatheGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  SphereGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { PlayerPose } from '../../shared/api.ts';
import { angleDelta, clamp, damp, lerp, smoothstep } from '../../shared/math.ts';
import { applyReveal } from '../../shared/reveal.ts';
import { blob, glassRings } from './blob.ts';
import { type LampUniforms, lampUniforms, lit, NOISE } from './lit.ts';

/**
 * The visitor: somebody of today in a hoodie, hood up, with a crooked pole and a brass lantern.
 * Faces north (-Z), feet on y = 0. Only darkness inside the hood.
 */
export const HEIGHT = 1.25;
/** Where the legs hang from. */
const HIP = 0.43;

/** Shape of the hoodie from the hem up: height, half width, half depth, how far the middle leans back. */
const ROWS: readonly (readonly [y: number, w: number, d: number, back: number])[] = [
  [0.385, 0.18, 0.15, 0.004],
  [0.393, 0.206, 0.176, 0.004],
  [0.45, 0.208, 0.178, 0.004],
  [0.468, 0.226, 0.196, 0.006],
  [0.52, 0.243, 0.212, 0.008],
  [0.61, 0.238, 0.204, 0.008],
  [0.7, 0.24, 0.186, 0.006],
  [0.77, 0.234, 0.17, 0.006],
  [0.815, 0.2, 0.154, 0.01],
  [0.85, 0.168, 0.15, 0.02],
  [0.895, 0.162, 0.164, 0.03],
  [0.96, 0.17, 0.184, 0.036],
  [1.04, 0.177, 0.198, 0.04],
  [1.12, 0.168, 0.19, 0.048],
  // Round on top, always. Never pointed and never pale.
  [1.18, 0.138, 0.158, 0.058],
  [1.222, 0.097, 0.114, 0.068],
  [1.243, 0.05, 0.06, 0.076],
  // Closed. A hole here shows as a dark star from above.
  [1.25, 0.0004, 0.0004, 0.08],
];
/** Dark on purpose, see DECISIONS.md. */
export const CLOTH_COLOR = '#1b264c';
const TROUSERS = '#3b3a40';
const SHOES = '#8d7f69';
const SIDES = 48;

const rowAt = (v: number, i: 0 | 1 | 2 | 3): number => {
  const f = v * (ROWS.length - 1);
  const k = Math.min(ROWS.length - 2, Math.floor(f));
  const t = f - k;
  const p = (n: number) => (ROWS[clamp(n, 0, ROWS.length - 1)] as readonly number[])[i] as number;
  // Catmull-Rom, so the few rows become one soft line.
  const [a, b, c, d] = [p(k - 1), p(k), p(k + 1), p(k + 2)];
  return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
};
const bump = (x: number, at: number, wide: number): number => Math.exp(-(((x - at) / wide) ** 2));

/** Body and hood in one piece. Open in front of the face, closed below the chin. */
export const hoodieGeometry = (rows = 68, sides = SIDES): BufferGeometry => {
  const pos: number[] = [];
  const uv: number[] = [];
  const shade: number[] = [];
  const index: number[] = [];
  for (let r = 0; r <= rows; r++) {
    const v = r / rows;
    const y = rowAt(v, 0);
    const w = rowAt(v, 1);
    const d = rowAt(v, 2);
    const back = rowAt(v, 3);
    // Half of the opening, as an angle. Widest at the eyes.
    const face = 0.84 * Math.sqrt(Math.max(0, 1 - ((y - 1.03) / 0.12) ** 2));
    for (let s = 0; s <= sides; s++) {
      const u = s / sides;
      // 0 is the front, PI the back.
      const a = lerp(face, Math.PI * 2 - face, u);
      const behind = 0.5 - 0.5 * Math.cos(a);
      const sag = 0.905 - 0.05 * behind + 0.006 * Math.sin(a * 2 + 0.8);
      const belly = smoothstep(0.47, 0.52, y) * smoothstep(0.8, 0.62, y);
      const fold =
        // Soft cloth sinks onto the ribbed hem
        (Math.sin(a * 3 + y * 34) * 0.006 + Math.sin(a * 5 - y * 21 + 1.3) * 0.006 + Math.sin(a * 2 + y * 58 + 0.7) * 0.0035) * belly +
        // The hood lies in a thick fold around the neck. It hangs lowest in the middle of the back and runs up towards the chin.
        (bump(y, sag, 0.032) * 0.052 - bump(y, sag + 0.06, 0.016) * 0.015 - bump(y, sag - 0.045, 0.012) * 0.018) * lerp(0.3, 1, behind) +
        bump(y, sag + 0.1, 0.022) * 0.012 * behind +
        // Creases that pull from the fold up into the hood
        (bump(a - y * 1.6, 0.95, 0.09) +
          bump(a + y * 1.6, 5.33, 0.09) -
          (bump(a - y * 1.2, 1.62, 0.1) + bump(a + y * 1.2, 4.66, 0.1)) * 0.8) *
          0.012 *
          smoothstep(0.88, 0.95, y) *
          smoothstep(1.17, 1.02, y) +
        // Two dents beside the seam, and the seam itself
        (bump(a, 2.45, 0.2) + bump(a, 3.83, 0.2)) * -0.006 * smoothstep(0.95, 1.04, y) * smoothstep(1.24, 1.14, y) +
        bump(a, Math.PI, 0.035) * 0.005 * smoothstep(0.92, 0.97, y) * smoothstep(1.25, 1.2, y);
      // The edge of the hood is a rolled hem.
      const rim = bump(Math.min(u, 1 - u), 0.012, 0.022) * smoothstep(0.92, 0.98, y) * smoothstep(1.2, 1.1, y);
      const k = 1 + fold / w + rim * 0.1;
      pos.push(Math.sin(a) * w * k, y + fold * 0.25, -Math.cos(a) * d * k + back);
      uv.push(u, v);
      // Deep folds keep the dark.
      const deep =
        clamp(1 + fold * 16, 0.4, 1.3) *
        (1 - 0.6 * bump(y, sag - 0.047, 0.012)) *
        (1 - 0.35 * bump(y, sag + 0.058, 0.012) * behind) *
        (1 - 0.4 * bump(y, 0.462, 0.007));
      shade.push(deep, deep, deep);
    }
  }
  const n = sides + 1;
  for (let r = 0; r < rows; r++)
    for (let s = 0; s < sides; s++) {
      const a = r * n + s;
      index.push(a, a + n, a + 1, a + 1, a + n, a + n + 1);
    }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new Float32BufferAttribute(shade, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
};

/** One trouser leg, hanging from the hip at y = 0. */
const legGeometry = (sides = 16): BufferGeometry =>
  new LatheGeometry(
    [
      [0.02, -0.375],
      [0.066, -0.37],
      [0.073, -0.35],
      [0.069, -0.33],
      [0.079, -0.305],
      [0.074, -0.28],
      [0.082, -0.2],
      [0.092, -0.08],
      [0.094, 0.02],
      [0.03, 0.05],
    ].map(([x, y]) => new Vector2(x, y)),
    sides,
  );
const shoeGeometry = (sides = 14): BufferGeometry => {
  // Round toe, flat sole. The heel is what one sees from behind.
  const g = new SphereGeometry(1, sides, 10);
  const at = g.getAttribute('position');
  for (let i = 0; i < at.count; i++) {
    const y = at.getY(i);
    at.setXYZ(i, at.getX(i) * 0.06 * (1 - 0.12 * Math.max(0, y)), Math.max(-0.5, y) * (y > 0 ? 0.058 : 0.07), at.getZ(i) * 0.108 - 0.03);
  }
  g.computeVertexNormals();
  return g.translate(0, -HIP + 0.036, 0);
};

const ARM = { rows: 22, cap: 5, sides: 16, upper: 0.215, fore: 0.225 } as const;
const cA = new Vector3();
const cT = new Vector3();
const cN = new Vector3();
const cB = new Vector3();
const cC = new Vector3();
const elbow = new Vector3();

/**
 * A sleeve from the shoulder to the wrist: one closed piece of cloth, laid along a bent arm again in every frame.
 * It begins inside the shoulder, so it cannot come apart from the body.
 */
export class Sleeve {
  readonly geometry = new BufferGeometry();
  private readonly at: Float32BufferAttribute;
  private readonly to: Float32BufferAttribute;

  constructor() {
    const { rows, sides } = ARM;
    const count = (rows + 1) * (sides + 1);
    this.at = new Float32BufferAttribute(new Float32Array(count * 3), 3);
    this.to = new Float32BufferAttribute(new Float32Array(count * 3), 3);
    const uv: number[] = [];
    const index: number[] = [];
    for (let r = 0; r <= rows; r++)
      for (let s = 0; s <= sides; s++) {
        uv.push(s / sides, Math.max(0, r - ARM.cap) / (rows - ARM.cap));
        if (r === rows || s === sides) continue;
        const a = r * (sides + 1) + s;
        index.push(a, a + 1, a + sides + 1, a + 1, a + sides + 2, a + sides + 1);
      }
    this.geometry.setAttribute('position', this.at);
    this.geometry.setAttribute('normal', this.to);
    this.geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
    this.geometry.setIndex(index);
  }

  /** @param out where the elbow points, roughly */
  lay(shoulder: Vector3, wrist: Vector3, out: Vector3): void {
    const { rows, sides, cap, upper, fore } = ARM;
    cA.copy(wrist).sub(shoulder);
    const long = Math.max(0.05, cA.length());
    cA.divideScalar(long);
    // Two bones: how far the elbow stands off the straight line
    const along = clamp((long * long + upper * upper - fore * fore) / (2 * long), 0, upper);
    const off = Math.sqrt(Math.max(0.0004, upper * upper - along * along));
    cB.copy(out).addScaledVector(cA, -out.dot(cA)).normalize();
    elbow.copy(shoulder).addScaledVector(cA, along).addScaledVector(cB, off);
    // Control point of a curve that passes close to the elbow, softer than a bone
    cC.copy(elbow).multiplyScalar(1.7).addScaledVector(shoulder, -0.35).addScaledVector(wrist, -0.35);
    const side = cN.crossVectors(cA, cB).normalize();
    let n = 0;
    for (let r = 0; r <= rows; r++) {
      const v = Math.max(0, r - cap) / (rows - cap);
      const t = v;
      cT.copy(cC)
        .sub(shoulder)
        .multiplyScalar(2 * (1 - t));
      cA.copy(wrist)
        .sub(cC)
        .multiplyScalar(2 * t);
      cT.add(cA).normalize();
      cA.copy(shoulder)
        .multiplyScalar((1 - t) * (1 - t))
        .addScaledVector(cC, 2 * t * (1 - t))
        .addScaledVector(wrist, t * t);
      let wide =
        v > 0.9
          ? 0.047 + 0.005 * smoothstep(0.9, 0.93, v)
          : lerp(0.092, 0.066, smoothstep(0, 0.75, v)) + 0.007 * bump(v, 0.83, 0.05) + 0.004 * Math.sin(v * 46) * smoothstep(0.3, 0.5, v);
      if (r === rows) wide = 0.02;
      if (r < cap) {
        // Round shoulder
        const c = (1 - r / cap) * Math.PI * 0.5;
        cA.addScaledVector(cT, -Math.sin(c) * wide);
        wide *= Math.max(0.02, Math.cos(c));
      }
      cB.crossVectors(cT, side).normalize();
      for (let s = 0; s <= sides; s++) {
        const a = (s / sides) * Math.PI * 2;
        const x = Math.cos(a);
        const y = Math.sin(a);
        // The inside of the bend is pressed together
        const k = wide * (1 + 0.07 * Math.sin(a * 2 + v * 19) * bump(v, 0.48, 0.2));
        this.to.setXYZ(n, side.x * x + cB.x * y, side.y * x + cB.y * y, side.z * x + cB.z * y);
        this.at.setXYZ(n, cA.x + this.to.getX(n) * k, cA.y + this.to.getY(n) * k, cA.z + this.to.getZ(n) * k);
        n++;
      }
    }
    this.at.needsUpdate = this.to.needsUpdate = true;
  }
}

/** Where things are when somebody only stands there with the lantern low. Also the shape of the other visitors. */
const SHOULDER = [0.185, 0.752, 0.004] as const;
const REST = { left: [-0.278, 0.375, -0.035], right: [0.5, 0.62, -0.02] } as const;

/** Somebody else in the street: the same person in one piece, few triangles, nothing moves. */
export const figureGeometry = (): BufferGeometry => {
  const parts: { g: BufferGeometry; k: number }[] = [{ g: hoodieGeometry(26, 20), k: 1 }];
  for (const x of [-1, 1]) {
    parts.push({ g: legGeometry(8).translate(x * 0.098, HIP, 0), k: 0.5 }, { g: shoeGeometry(8).translate(x * 0.098, HIP, 0), k: 1.7 });
    const sleeve = new Sleeve();
    sleeve.lay(
      new Vector3(x * SHOULDER[0], SHOULDER[1], SHOULDER[2]),
      new Vector3(...(x < 0 ? REST.left : REST.right)),
      new Vector3(x * 0.4, -0.5, 0.8),
    );
    parts.push({ g: sleeve.geometry, k: 1 });
  }
  const pos: number[] = [];
  const nor: number[] = [];
  const shade: number[] = [];
  const index: number[] = [];
  for (const { g, k } of parts) {
    const at = g.getAttribute('position');
    const to = g.getAttribute('normal');
    const own = g.getAttribute('color');
    const from = pos.length / 3;
    for (let i = 0; i < at.count; i++) {
      pos.push(at.getX(i), at.getY(i), at.getZ(i));
      nor.push(to.getX(i), to.getY(i), to.getZ(i));
      const c = (own ? own.getX(i) : 1) * k;
      shade.push(c, c, c);
    }
    const ix = g.getIndex();
    if (ix) for (let i = 0; i < ix.count; i++) index.push(ix.getX(i) + from);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new Float32BufferAttribute(shade, 3));
  g.setIndex(index);
  return g;
};

/** Brushed cotton: fine knit, a little worn. */
const KNIT = /* glsl */ `
  float knit = sin(cloth.x * 640.) * sin(cloth.y * 420.);
  float worn = ltNoise(cloth * 6.) * .6 + ltNoise(cloth * 23.) * .4;
  diffuseColor.rgb *= .78 + worn * .36 + knit * .05;`;

const CLOTH = {
  body: /* glsl */ `
    vec2 cloth = vec2(vSkin.x * 1.4, vObj.y);
    ${KNIT}
    // Ribbed hem
    float hem = step(vObj.y, .458);
    diffuseColor.rgb *= mix(1., .62 + .5 * smoothstep(-.5, .6, sin(vSkin.x * 6.2832 * 58.)), hem);
    float up = smoothstep(.915, .93, vObj.y);
    float dash = .35 + .65 * step(.42, fract(vObj.y * 62.));
    // The seam over the middle of the hood, with a row of stitches on each side
    float mid = abs(vSkin.x - .5);
    float seam = smoothstep(.0035, .001, mid) * up;
    float twin = smoothstep(.0022, .0008, abs(mid - .0115)) * dash * up;
    // The hem of the opening
    float edge = min(vSkin.x, 1. - vSkin.x);
    float open = smoothstep(.93, .97, vObj.y) * smoothstep(1.2, 1.12, vObj.y);
    float rimLine = smoothstep(.0035, .0015, abs(edge - .034)) * open;
    // Shoulder seams and the seam where the hood is sewn on
    float yoke = smoothstep(.004, .0015, abs(vObj.y - .775 - .02 * cos(vSkin.x * 6.2832 * 2.))) * step(vObj.y, .82);
    diffuseColor.rgb *= 1. - .5 * clamp(seam + rimLine * .8 + yoke * .55, 0., 1.);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.17, .22, .4), twin * .7);
    // The one red thing: a small woven label below the neck
    vec2 tag = abs(vec2((vSkin.x - .5) * 1.3, vObj.y - .762)) - vec2(.021, .0115);
    float label = step(max(tag.x, tag.y), 0.);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.42, .03, .022) * (.8 + .3 * step(.5, fract(vObj.y * 260.))), label);
    if (!gl_FrontFacing) diffuseColor.rgb *= .1;`,
  sleeve: /* glsl */ `
    vec2 cloth = vec2(vSkin.x * .5, vSkin.y * .44);
    ${KNIT}
    float cuff = step(.905, vSkin.y);
    diffuseColor.rgb *= mix(1., .62 + .5 * smoothstep(-.5, .6, sin(vSkin.x * 6.2832 * 17.)), cuff);
    diffuseColor.rgb *= 1. - .45 * smoothstep(.014, .006, abs(vSkin.y - .9)) - .3 * smoothstep(.012, .004, abs(vSkin.y - .2));`,
  normal: /* glsl */ `
    {
      vec2 w = vec2(vSkin.x * 1.4, vObj.y);
      float e = .004;
      float h = ltNoise(w * 70.) + ltNoise(w * 170.) * .5;
      float hx = ltNoise((w + vec2(e, 0.)) * 70.) + ltNoise((w + vec2(e, 0.)) * 170.) * .5;
      float hy = ltNoise((w + vec2(0., e)) * 70.) + ltNoise((w + vec2(0., e)) * 170.) * .5;
      // Less relief where the cloth turns away, or the outline sparkles
      float facing = clamp(dot(normal, normalize(vViewPosition)) * 1.6, 0., 1.);
      normal = normalize(normal + (vec3(hx - h, hy - h, 0.)) * .2 * facing);
    }`,
  // Loose fibres catch the light at the outline: moon from above, lamps from their side
  rim: /* glsl */ `
    if (gl_FrontFacing) {
      float edgeLit = pow(clamp(1. - abs(dot(normal, normalize(vViewPosition))), 0., 1.), 2.6);
      vec3 upV = (viewMatrix * vec4(0., 1., 0., 0.)).xyz;
      vec3 lampV = normalize((viewMatrix * vec4(uLampDir, 0.)).xyz);
      totalEmissiveRadiance += min(vec3(.5), edgeLit * (vec3(.08, .12, .21) * (.45 + .55 * max(dot(normal, upV), 0.)) + uLampColor * 1.0 * max(dot(normal, lampV) + .2, 0.)));
    }`,
} as const;

/** The pole bends over towards the body, so it stands clear outside and the lantern hangs where one can see it. */
const CROOK = 0.15;
const POLE = 1.2;
/** Raised, the lantern is held out to the side, clear of the hood. */
export const SIDE = 0.08;

const a3 = new Vector3();
const b3 = new Vector3();
const UP = new Vector3(0, 1, 0);
const out = new Vector3();

export class Visitor {
  private readonly glass = glassRings();
  readonly group = new Group();
  readonly lamp: LampUniforms = lampUniforms();
  /** Tip of the staff in the visitor's own space. The lantern hangs below it. */
  readonly tip = new Vector3();
  private readonly body = new Group();
  private readonly legs: Group[] = [];
  private readonly staff: Mesh;
  private readonly left = new Sleeve();
  private readonly right = new Sleeve();
  private readonly hands: Mesh[] = [];
  private readonly move = { uDrag: { value: new Vector3() }, uHood: { value: 0 }, uBreath: { value: 0 }, uLift: { value: 0 } };
  private lastYaw = 0;
  private hood = 0;
  private walked = 0;
  private idle = 0;
  private glance = 0;

  constructor() {
    const sway = /* glsl */ `
      float low = 1. - smoothstep(.38, .7, position.y);
      transformed += uDrag * low * .3;
      // The raised arm lifts the shoulder with it
      float pull = smoothstep(.08, .2, position.x) * smoothstep(.5, .78, position.y) * (1. - smoothstep(.82, .9, position.y));
      transformed.y += .035 * pull * uLift;
      transformed.xz *= 1. + uBreath * smoothstep(.5, .65, position.y) * (1. - smoothstep(.78, .88, position.y));
      float ha = uHood * smoothstep(.85, .97, position.y);
      float hc = cos(ha), hs = sin(ha);
      transformed.xz = vec2(hc * transformed.x + hs * transformed.z, -hs * transformed.x + hc * transformed.z);`;
    const cloth = (color: string, paint: string, more: { sway?: boolean; both?: boolean } = {}) =>
      applyReveal(
        lit(
          new MeshStandardMaterial({ color, roughness: 0.95, side: more.both ? DoubleSide : FrontSide, vertexColors: more.both ?? false }),
          this.lamp,
          {
            ...(more.sway
              ? {
                  uniforms: this.move,
                  vertexHead: 'uniform float uLift; uniform vec3 uDrag; uniform float uHood; uniform float uBreath;',
                  vertex: sway,
                }
              : {}),
            head: NOISE,
            color: paint,
            normal: CLOTH.normal,
            // Right beside the lantern the cloth still has to look like dark cloth.
            cap: 0.34,
            emissive: CLOTH.rim,
            wrap: 0.2,
          },
        ),
        'neutral',
        0,
      );
    const hoodie = new Mesh(hoodieGeometry(), cloth(CLOTH_COLOR, CLOTH.body, { sway: true, both: true }));
    hoodie.castShadow = true;
    // Darkness under the hood. It hides the inside of the cloth completely.
    const dark = new Mesh(new SphereGeometry(1, 20, 16), new MeshBasicMaterial({ color: '#020203' }));
    dark.position.set(0, 1.03, 0.024);
    dark.scale.set(0.155, 0.15, 0.16);
    this.body.add(hoodie, dark);

    const sleeveCloth = cloth(CLOTH_COLOR, CLOTH.sleeve);
    for (const s of [this.left, this.right]) {
      const arm = new Mesh(s.geometry, sleeveCloth);
      arm.castShadow = true;
      arm.frustumCulled = false;
      this.group.add(arm);
    }

    const trousers = cloth(
      TROUSERS,
      'vec2 cloth = vec2(vSkin.x * .5, vObj.y); diffuseColor.rgb *= .7 + .4 * ltNoise(cloth * 14.) + .06 * sin((cloth.x + cloth.y) * 700.); diffuseColor.rgb *= mix(.75, 1., smoothstep(-.37, -.28, vObj.y));',
    );
    const leather = cloth(
      SHOES,
      'float sole = step(vObj.y, -.411); diffuseColor.rgb = mix(diffuseColor.rgb * (.75 + .3 * ltNoise(vObj.xz * 60.)), vec3(.52, .47, .38), sole); diffuseColor.rgb *= 1. - .5 * smoothstep(.004, .001, abs(vObj.y + .411));',
    );
    for (const x of [-1, 1]) {
      const leg = new Group();
      const cotton = new Mesh(legGeometry(), trousers);
      const shoe = new Mesh(shoeGeometry(), leather);
      cotton.castShadow = shoe.castShadow = true;
      leg.add(cotton, shoe);
      leg.position.set(x * 0.098, HIP, 0);
      // Feet turned out a little, one half a step ahead: nobody stands like a tin soldier.
      shoe.rotation.y = -x * 0.2;
      this.legs.push(leg);
      this.group.add(leg);
    }

    const bare = applyReveal(
      lit(new MeshStandardMaterial({ color: '#6b4c33', roughness: 0.7 }), this.lamp, {
        head: NOISE,
        color: 'diffuseColor.rgb *= .6 + .7 * ltNoise(vec2(vSkin.x * 60., vSkin.y * 9.));',
        cap: 0.85,
      }),
      'neutral',
      0,
    );
    // Straight up from the origin, crooked like a branch. The top bends over to hold the lantern.
    const curve = new CatmullRomCurve3(
      [
        [0, 0, 0],
        [-0.012, 0.28, 0.01],
        [0.012, 0.56, -0.008],
        [-0.014, 0.84, 0.01],
        [-0.004, 1.06, 0.02],
        [-0.012, 1.19, 0.016],
        [-0.065, 1.252, 0.004],
        [-0.12, 1.244, -0.008],
        [-CROOK, POLE, -0.02],
      ].map(([x, y, z]) => new Vector3(x, y, z)),
    );
    this.staff = new Mesh(new TubeGeometry(curve, 40, 0.0155, 7), bare);
    this.staff.castShadow = true;
    this.group.add(this.staff);

    const skin = applyReveal(
      lit(new MeshStandardMaterial({ color: '#9a6542', roughness: 0.6 }), this.lamp, { wrap: 0.3, cap: 0.95 }),
      'neutral',
      0,
    );
    for (const x of [-1, 1]) {
      const part = (px: number, py: number, pz: number, sx: number, sy: number, sz: number) =>
        new SphereGeometry(1, 14, 10).scale(sx, sy, sz).translate(px, py, pz);
      const parts =
        x > 0
          ? [
              // A fist around the pole, which runs along its own Y: four fingers and a thumb across them
              part(0, 0, 0, 0.034, 0.045, 0.034),
              ...[0, 1, 2, 3].map((k) => part(0.006, 0.03 - k * 0.019, -0.012, 0.031, 0.0115, 0.031)),
              part(-0.02, 0.02, 0.018, 0.014, 0.026, 0.017),
            ]
          : [
              part(0, -0.02, 0, 0.026, 0.042, 0.034),
              part(0.012, -0.05, -0.004, 0.018, 0.03, 0.029),
              part(0.016, -0.018, -0.03, 0.012, 0.026, 0.012),
            ];
      // One piece per hand: every separate finger would be drawn again in the mirror.
      const hand = new Mesh(mergeGeometries(parts), skin);
      this.hands.push(hand);
      this.group.add(hand);
    }
    this.group.add(this.body, blob(0.46, 0.44), this.glass.mesh);
  }

  /** 1 while the ground under the feet is open. */
  onGlass(on: number): void {
    this.glass.set(on);
  }

  /** @param flame where the lantern's flame hangs, in the visitor's own space */
  update(dt: number, t: number, pose: Readonly<PlayerPose>, flame: Vector3, hang: number, lift = 0): void {
    const { group, body, move } = this;
    group.position.set(pose.x, lift, pose.z);
    group.rotation.y = pose.yaw;

    const turned = angleDelta(this.lastYaw, pose.yaw);
    this.lastYaw = pose.yaw;
    if (dt > 0) {
      // The hood follows a moment later, the hem hangs back.
      this.hood = clamp(damp(this.hood - turned, 0, 7, dt), -0.7, 0.7);
      this.walked += pose.speed * dt;
      this.idle = pose.speed > 0.1 || pose.raise > 0.05 ? 0 : this.idle + dt;
      // After standing still for a while: a look over the shoulder.
      const look = this.idle > 12 && (this.idle - 12) % 14 < 3.2 ? 1 : 0;
      this.glance = damp(this.glance, look, 2.5, dt);
      const drag = clamp(pose.speed / 5, 0, 1);
      const v = move.uDrag.value;
      v.x = damp(v.x, clamp((turned / dt) * 0.035, -0.12, 0.12), 6, dt);
      v.z = damp(v.z, drag * 0.17, 5, dt);
    }
    const stride = Math.PI / 0.62;
    const amount = smoothstep(0.2, 2.2, pose.speed);
    const beat = this.walked * stride;
    const swing = Math.sin(beat) * amount * 0.62;
    // Both legs open like a pair of compasses, so the hips sink a little and the feet stay on the stones.
    const sink = (HIP - 0.03) * (1 - Math.cos(swing));
    body.position.y = -sink * 0.9;
    body.rotation.z = Math.sin(beat) * 0.022 * amount;
    body.rotation.x = -0.05 * amount;
    this.legs.forEach((leg, i) => {
      const side = i === 0 ? 1 : -1;
      leg.rotation.x = swing * side + (1 - amount) * (i === 0 ? 0.07 : -0.05);
      // The leg that comes forward leaves the ground
      leg.position.y = HIP - sink + Math.max(0, Math.cos(beat) * side) * 0.035 * amount;
    });
    move.uHood.value = this.hood + this.glance * 1.25;
    move.uLift.value = pose.raise;
    move.uBreath.value = Math.sin(t * 1.7) * 0.012;

    // The pole ends right above the flame and stands outside of the body. Low, its foot trails behind; raised, it leaves the ground.
    const tip = this.tip.set(flame.x + SIDE * pose.raise, flame.y + hang, flame.z);
    const foot = a3.set(tip.x + CROOK + lerp(0.02, -0.03, pose.raise), 0, lerp(0.34, 0.02, pose.raise));
    // Keep the length: find the height of the foot.
    const flat = (tip.x + CROOK - foot.x) ** 2 + (tip.z + 0.02 - foot.z) ** 2;
    foot.y = tip.y - Math.sqrt(Math.max(0.2, POLE ** 2 - flat));
    this.staff.position.copy(foot);
    b3.set(tip.x + CROOK, tip.y, tip.z + 0.02)
      .sub(foot)
      .normalize();
    this.staff.quaternion.setFromUnitVectors(UP, b3);

    const [left, right] = this.hands as [Mesh, Mesh];
    right.position.copy(foot).addScaledVector(b3, lerp(0.64, 0.42, pose.raise));
    right.quaternion.copy(this.staff.quaternion);
    left.position.set(REST.left[0], REST.left[1] - sink, REST.left[2] - swing * 0.3);
    left.rotation.set(0.25 - swing * 0.6, 0, -0.1);

    for (const x of [-1, 1]) {
      const hand = x < 0 ? left : right;
      a3.set(x * SHOULDER[0], SHOULDER[1] + (x > 0 ? 0.03 * pose.raise : 0), SHOULDER[2]).applyEuler(body.rotation);
      a3.y += body.position.y;
      // The sleeve ends at the wrist, a little before the hand.
      b3.copy(hand.position);
      if (x > 0) b3.lerp(a3, 0.05);
      out.set(x * 0.35, -0.75, x > 0 ? 0.55 - 0.35 * pose.raise : 0.7);
      (x < 0 ? this.left : this.right).lay(a3, b3, out);
    }
  }
}
