import {
  BufferGeometry,
  CatmullRomCurve3,
  Float32BufferAttribute,
  Group,
  type Material,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
  type Texture,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { angleDelta, clamp, damp, smoothstep } from '../../shared/math.ts';
import { applyReveal, markMesh, type RevealMode, revealUniforms } from '../../shared/reveal.ts';
import { type LampUniforms, lit, NOISE } from './lit.ts';
import { uvBody, uvHead, uvSwatch } from './paint.ts';

/** People turned on a lathe. Everyone faces north (-Z) in their own space, feet on y = 0, right hand at +X. */
export type P3 = readonly [x: number, y: number, z: number];
/** Height and radius. */
export type Profile = readonly (readonly [y: number, r: number])[];

const spline = (p: Profile, t: number): readonly [number, number] => {
  const f = clamp(t, 0, 1) * (p.length - 1);
  const k = Math.min(p.length - 2, Math.floor(f));
  const u = f - k;
  const at = (n: number, i: 0 | 1) => (p[clamp(n, 0, p.length - 1)] as readonly [number, number])[i];
  const mix = (i: 0 | 1) => {
    const [a, b, c, d] = [at(k - 1, i), at(k, i), at(k + 1, i), at(k + 2, i)];
    return 0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u * u * u);
  };
  return [mix(0), Math.max(0.0005, mix(1))];
};

const finish = (pos: number[], uv: number[], shade: number[], index: number[]): BufferGeometry => {
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setAttribute(
    'color',
    new Float32BufferAttribute(
      shade.flatMap((s) => [s, s, s]),
      3,
    ),
  );
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
};

const grid = (index: number[], base: number, rows: number, sides: number): void => {
  const n = sides + 1;
  for (let r = 0; r < rows; r++)
    for (let s = 0; s < sides; s++) {
      const a = base + r * n + s;
      index.push(a, a + n, a + 1, a + 1, a + n, a + n + 1);
    }
};

/** A turned piece. The seam is at the back, u = .5 is the front. */
export const turned = (
  profile: Profile,
  o: {
    sides?: number;
    rows?: number;
    squash?: number;
    uv: (u: number, v: number) => readonly [number, number];
    shade?: (y: number) => number;
    bulge?: (a: number, y: number) => number;
  },
): BufferGeometry => {
  const sides = o.sides ?? 36;
  const rows = o.rows ?? 24;
  const pos: number[] = [];
  const uv: number[] = [];
  const shade: number[] = [];
  const index: number[] = [];
  const [y0] = profile[0] as readonly [number, number];
  const [y1] = profile.at(-1) as readonly [number, number];
  for (let r = 0; r <= rows; r++) {
    const [y, rad] = spline(profile, r / rows);
    for (let s = 0; s <= sides; s++) {
      const u = s / sides;
      // u .5 faces -Z. Growing u goes to the person's right (+X).
      const a = (u - 0.5) * Math.PI * 2;
      const k = rad * (1 + (o.bulge?.(a, y) ?? 0));
      pos.push(Math.sin(a) * k, y, -Math.cos(a) * k * (o.squash ?? 1));
      uv.push(...o.uv(u, (y - y0) / (y1 - y0)));
      shade.push(o.shade?.(y) ?? 1);
    }
  }
  grid(index, 0, rows, sides);
  const g = finish(pos, uv, shade, index);
  // One smooth surface across the seam at the back
  const n = g.getAttribute('normal');
  for (let r = 0; r <= rows; r++) {
    const a = r * (sides + 1);
    const b = a + sides;
    const v = new Vector3(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize();
    n.setXYZ(a, v.x, v.y, v.z);
    n.setXYZ(b, v.x, v.y, v.z);
  }
  return g;
};

/** An arm, a leg, a strap: a round bar through points, with its own thickness at each. */
export const limb = (points: readonly P3[], radii: readonly number[], swatch: number, sides = 10, shade = 1): BufferGeometry => {
  const curve = new CatmullRomCurve3(points.map((p) => new Vector3(...p)));
  const rows = (points.length - 1) * 5;
  const frames = curve.computeFrenetFrames(rows, false);
  const pos: number[] = [];
  const uv: number[] = [];
  const dark: number[] = [];
  const index: number[] = [];
  const [su, sv] = uvSwatch(swatch);
  const p = new Vector3();
  for (let r = 0; r <= rows; r++) {
    const t = r / rows;
    curve.getPoint(t, p);
    const f = t * (radii.length - 1);
    const k = Math.min(radii.length - 2, Math.floor(f));
    const rad = (radii[k] as number) + ((radii[k + 1] as number) - (radii[k] as number)) * smoothstep(0, 1, f - k);
    const n = frames.normals[r] as Vector3;
    const b = frames.binormals[r] as Vector3;
    for (let s = 0; s <= sides; s++) {
      const a = (s / sides) * Math.PI * 2;
      const c = Math.cos(a) * rad;
      const d = Math.sin(a) * rad;
      pos.push(p.x + n.x * c + b.x * d, p.y + n.y * c + b.y * d, p.z + n.z * c + b.z * d);
      uv.push(su, sv);
      dark.push(shade);
    }
  }
  grid(index, 0, rows, sides);
  // grid() winds for the lathe. A bar needs the other way round.
  for (let i = 0; i < index.length; i += 3) {
    const t = index[i] as number;
    index[i] = index[i + 1] as number;
    index[i + 1] = t;
  }
  const bar = finish(pos, uv, dark, index);
  // Round ends, so a shoulder is a shoulder and not a pipe.
  const cap = (at: P3, r: number) => ball(at, [r, r, r], swatch, shade, 8);
  return merge([bar, cap(points[0] as P3, radii[0] as number), cap(points.at(-1) as P3, radii.at(-1) as number)]);
};

/** A ball of one plain colour, stretched. Hands, noses, ears, knots. */
export const ball = (at: P3, size: P3, swatch: number, shade = 1, detail = 12): BufferGeometry => {
  const g = new SphereGeometry(1, detail, Math.max(6, Math.round(detail * 0.7))).scale(...size).translate(...at);
  return plain(g, swatch, shade);
};

/** Gives any geometry one plain colour of the sheet. */
export const plain = (g: BufferGeometry, swatch: number, shade = 1): BufferGeometry => {
  const n = g.getAttribute('position').count;
  const [u, v] = uvSwatch(swatch);
  g.setAttribute(
    'uv',
    new Float32BufferAttribute(
      Array.from({ length: n * 2 }, (_, i) => (i % 2 ? v : u)),
      2,
    ),
  );
  g.setAttribute('color', new Float32BufferAttribute(new Array(n * 3).fill(shade), 3));
  return g;
};

/** Hand like a mitten, with a thumb. */
export const hand = (at: P3, swatch: number, size = 1, thumb: P3 = [0, 0.03, -0.01]): BufferGeometry[] => [
  ball(at, [0.038 * size, 0.048 * size, 0.04 * size], swatch),
  ball(
    [at[0] + thumb[0] * size, at[1] + thumb[1] * size, at[2] + thumb[2] * size],
    [0.014 * size, 0.026 * size, 0.015 * size],
    swatch,
    1,
    8,
  ),
];

export const merge = (parts: readonly BufferGeometry[]): BufferGeometry =>
  mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)));

/** Everyone has the same head on the lathe, in different sizes. Eyes are at y = 0. */
const HEAD: Profile = [
  [-1.02, 0.02],
  [-0.98, 0.36],
  [-0.78, 0.7],
  [-0.42, 0.93],
  [0, 1.0],
  [0.42, 0.95],
  [0.78, 0.72],
  [1.0, 0.38],
  [1.06, 0.02],
];
export const headGeometry = (r: number, o: { nose?: boolean; ears?: boolean; long?: number } = {}): BufferGeometry => {
  const long = o.long ?? 1.08;
  const parts = [
    turned(
      HEAD.map(([y, w]) => [y * r * long, w * r] as const),
      { sides: 28, rows: 16, squash: 0.96, uv: uvHead, shade: (y) => 0.55 + 0.45 * smoothstep(-r * 1.1, -r * 0.35, y) },
    ),
  ];
  if (o.nose !== false) parts.push(ball([0, -0.13 * r, -0.98 * r], [0.115 * r, 0.2 * r, 0.15 * r], 0));
  if (o.ears !== false)
    for (const s of [-1, 1]) parts.push(ball([s * 0.99 * r, -0.02 * r, 0.05 * r], [0.07 * r, 0.2 * r, 0.13 * r], 0, 0.85, 10));
  return merge(parts);
};

/** Lacquered, turned wood: thin rings from the lathe, a clear highlight, small chips. */
export const lacquer = (
  map: Texture,
  lamp: LampUniforms,
  mode: RevealMode,
  blink?: { value: number },
  show?: { value: number },
): MeshStandardMaterial =>
  applyReveal(
    lit(new MeshStandardMaterial({ map, roughness: 0.5, vertexColors: true }), lamp, {
      uniforms: { uBlink: blink ?? { value: 0 }, uShow: show ?? { value: 1 }, uTruth: revealUniforms.uLime },
      head: `${NOISE}\nuniform float uBlink; uniform float uShow; uniform vec3 uTruth;`,
      color: /* glsl */ `
        // A whole person appears or goes, grain by grain
        float grain = ltNoise(vObj.xy * 38. + vObj.z * 23.) * .7 + ltNoise(vObj.zy * 90.) * .3;
        if (uShow < .999 && grain > uShow) discard;
        // Eyelids: painted skin comes down over the eye
        vec2 hu = vec2((vSkin.x - .5) * 6.2832, ((1. - vSkin.y) * 1280. - 793.65) / 169.15);
        vec2 eye = vec2(abs(hu.x) - .44, hu.y + .02);
        float inEye = step(length(eye / vec2(.27, .165)), 1.);
        vec3 lid = texture2D(map, vec2(.5, 1. - (793.65 - 32.) / 1280.)).rgb * .82;
        diffuseColor.rgb = mix(diffuseColor.rgb, lid, inEye * step(.01, uBlink) * step(eye.y, -.165 + .33 * uBlink));
        // Rings from the lathe
        float ring = ltNoise(vec2(vObj.y * 210., 3.)) * .6 + ltNoise(vec2(vObj.y * 640., 9.)) * .4;
        diffuseColor.rgb *= .9 + ring * .13;
        // Paint that has seen some years
        float worn = ltNoise(vObj.xy * 47. + vObj.z * 29.) * ltNoise(vObj.zy * 71. + vObj.x * 37.);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.12, .062, .034), smoothstep(.69, .76, worn) * .7);`,
      rough: 'roughnessFactor = mix(roughnessFactor, .75, smoothstep(.6, .76, worn)); roughnessFactor += (ring - .5) * .16;',
      normal: 'normal = normalize(normal + (viewMatrix * vec4(0., (ring - .5) * .05, 0., 0.)).xyz);',
      // A thin edge of lamp light from above and behind keeps people clear of dark walls.
      emissive: `if (uShow < .999) totalEmissiveRadiance += uTruth * smoothstep(uShow - .16, uShow, grain) * 2.5;
        float rim = pow(clamp(1. - dot(normal, normalize(vViewPosition)), 0., 1.), 3.5) * smoothstep(-.3, .7, dot(normal, (viewMatrix * vec4(0., 1., 0., 0.)).xyz));
        totalEmissiveRadiance += uLampColor * rim * .5;`,
      wrap: 0.1,
    }),
    mode,
    // Someone who does not change gets no burning line: it would run across the face.
    mode === 'neutral' ? 0 : undefined,
  );

export interface PersonParts {
  /** Everything that stays still, in the person's own space. */
  body: BufferGeometry;
  /** Everything that turns with the head. Origin at the neck. */
  head: BufferGeometry;
  /** Where the neck is. */
  neck: P3;
}

const EYES = { reach: 6.5, turn: (50 * Math.PI) / 180 } as const;

/** One version of a person: the lie, the truth, or both at once (neutral). */
export class Person {
  readonly group = new Group();
  readonly head = new Group();
  readonly body: Mesh;
  readonly face: Mesh;
  /** 0..1 how much this person follows the visitor with the head. */
  attention = 1;
  /** Breathing exactly together needs the same number. */
  rhythm: number;
  private readonly blink: { value: number };
  private turn = 0;
  private nod = 0;
  private readonly neck: P3;

  constructor(
    parts: PersonParts,
    map: Texture,
    lamp: LampUniforms,
    mode: RevealMode,
    seed: number,
    faceMode: RevealMode = mode,
    show?: { value: number },
  ) {
    this.rhythm = seed;
    this.blink = { value: 0 };
    this.neck = parts.neck;
    this.body = new Mesh(parts.body, lacquer(map, lamp, mode, undefined, show));
    this.face = new Mesh(parts.head, lacquer(map, lamp, faceMode, this.blink, show));
    for (const [m, how] of [
      [this.body, mode],
      [this.face, faceMode],
    ] as const) {
      m.receiveShadow = true;
      if (how === 'neutral') m.castShadow = true;
      else markMesh(m, how);
    }
    this.head.add(this.face);
    this.head.position.set(...parts.neck);
    this.group.add(this.body, this.head);
  }

  /** One more thing that turns with the head: another face, a cap. */
  addToHead(geometry: BufferGeometry, material: Material, mode: RevealMode): Mesh {
    const m = new Mesh(geometry, material);
    m.receiveShadow = true;
    if (mode === 'neutral') m.castShadow = true;
    else markMesh(m, mode);
    this.head.add(m);
    return m;
  }
  get blinking(): { value: number } {
    return this.blink;
  }

  /** x, z: the visitor in the world. */
  update(dt: number, t: number, x: number, z: number): void {
    const { group, head } = this;
    const breath = Math.sin(t * 1.5 + this.rhythm);
    this.body.scale.set(1 + breath * 0.006, 1, 1 + breath * 0.009);
    head.position.y = this.neck[1] + breath * 0.0035;

    const dx = x - group.position.x;
    const dz = z - group.position.z;
    const d = Math.hypot(dx, dz);
    const near = (1 - smoothstep(EYES.reach - 1, EYES.reach + 0.5, d)) * this.attention;
    const to = clamp(angleDelta(group.rotation.y, Math.atan2(-dx, -dz)), -EYES.turn, EYES.turn);
    const idle = Math.sin(t * 0.31 + this.rhythm * 2) * 0.09;
    const want = idle * (1 - near) + to * near;
    this.turn = dt > 0 ? damp(this.turn, want, 2.6, dt) : want;
    this.nod = Math.sin(t * 0.7 + this.rhythm) * 0.018 + near * 0.05;
    head.rotation.set(-this.nod, this.turn, Math.sin(t * 0.43 + this.rhythm) * 0.02);

    // A slow blink every 4 to 7 seconds
    const every = 4 + (Math.sin(this.rhythm * 12.9) * 0.5 + 0.5) * 3;
    const b = (t + this.rhythm * 3.7) % every;
    this.blink.value = b < 0.34 ? Math.sin((b / 0.34) * Math.PI) : 0;
  }
}

export const bodyGeometry = (profile: Profile, squash: number, bulge?: (a: number, y: number) => number): BufferGeometry => {
  const top = (profile.at(-1) as readonly [number, number])[0];
  const low = (profile[0] as readonly [number, number])[0];
  const options = {
    sides: 40,
    rows: 30,
    squash,
    uv: uvBody,
    shade: (y: number) => (0.5 + 0.5 * smoothstep(low, low + 0.22, y)) * (0.6 + 0.4 * smoothstep(top, top - 0.14, y)),
  };
  return turned(profile, bulge ? { ...options, bulge } : options);
};
