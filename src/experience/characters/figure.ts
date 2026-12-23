import {
  BufferGeometry,
  Color,
  CylinderGeometry,
  Float32BufferAttribute,
  LatheGeometry,
  Quaternion,
  SphereGeometry,
  Vector2,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp, lerp, smoothstep } from '../../shared/math.ts';

/**
 * The shapes of the visitor: a young man of today who still belongs in this street. An open denim jacket over a short
 * cream kurta, dark jeans, white sneakers, short messy hair. Anybody, not a portrait. Faces north (-Z), feet on y = 0.
 */
export const HEIGHT = 1.25;
/** Where the legs hang from. */
export const HIP = 0.43;
export const LEG_X = 0.076;
/** Middle of the head. */
export const HEAD_Y = 1.015;
export const COLORS = {
  denim: '#4b6a92',
  kurta: '#d9c9a4',
  jeans: '#252b3d',
  sneakers: '#d9d3c6',
  hair: '#1f1612',
  skin: '#9a6542',
} as const;

/** height, half width, half depth, how far the middle leans back */
type Row = readonly [y: number, w: number, d: number, back: number];
const JACKET: readonly Row[] = [
  [0.424, 0.168, 0.138, 0.004],
  [0.431, 0.184, 0.154, 0.004],
  [0.472, 0.186, 0.156, 0.004],
  [0.488, 0.196, 0.167, 0.006],
  [0.56, 0.203, 0.17, 0.008],
  [0.65, 0.211, 0.166, 0.008],
  [0.725, 0.219, 0.155, 0.008],
  [0.775, 0.209, 0.14, 0.01],
  [0.81, 0.166, 0.12, 0.013],
  [0.835, 0.112, 0.1, 0.016],
  [0.842, 0.09, 0.088, 0.016],
];
const KURTA: readonly Row[] = [
  [0.322, 0.158, 0.132, 0.004],
  [0.326, 0.171, 0.145, 0.004],
  [0.4, 0.166, 0.139, 0.004],
  [0.5, 0.166, 0.134, 0.004],
  [0.65, 0.17, 0.13, 0.004],
  [0.76, 0.158, 0.112, 0.008],
  [0.815, 0.1, 0.088, 0.012],
  [0.85, 0.074, 0.074, 0.014],
  [0.872, 0.071, 0.071, 0.014],
];
export const bump = (x: number, at: number, wide: number): number => Math.exp(-(((x - at) / wide) ** 2));

const rowAt = (table: readonly Row[], v: number, i: 0 | 1 | 2 | 3): number => {
  const f = v * (table.length - 1);
  const k = Math.min(table.length - 2, Math.floor(f));
  const t = f - k;
  const p = (n: number) => (table[clamp(n, 0, table.length - 1)] as Row)[i];
  // Catmull-Rom, so the few rows become one soft line.
  const [a, b, c, d] = [p(k - 1), p(k), p(k + 1), p(k + 2)];
  return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
};

/** Cloth around a body. The angle is 0 in front and PI behind; `open` is half of the gap in front. */
const wrap = (
  table: readonly Row[],
  rows: number,
  sides: number,
  open: (y: number) => number,
  fold: (a: number, y: number) => number,
): BufferGeometry => {
  const pos: number[] = [];
  const uv: number[] = [];
  const shade: number[] = [];
  const index: number[] = [];
  for (let r = 0; r <= rows; r++) {
    const v = r / rows;
    const [y, w, d, back] = [rowAt(table, v, 0), rowAt(table, v, 1), rowAt(table, v, 2), rowAt(table, v, 3)];
    const gap = open(y);
    for (let s = 0; s <= sides; s++) {
      const u = s / sides;
      const a = lerp(gap, Math.PI * 2 - gap, u);
      const f = fold(a, y);
      pos.push(Math.sin(a) * (w + f), y, -Math.cos(a) * (d + f) + back);
      uv.push(u, v);
      const deep = clamp(1 + f * 18, 0.45, 1.25);
      shade.push(deep, deep, deep);
      if (r === rows || s === sides) continue;
      const k = r * (sides + 1) + s;
      index.push(k, k + sides + 1, k + 1, k + 1, k + sides + 1, k + sides + 2);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new Float32BufferAttribute(shade, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
};

export const jacketGeometry = (rows = 40, sides = 44): BufferGeometry =>
  wrap(
    JACKET,
    rows,
    sides,
    (y) => lerp(0.5, 0.3, smoothstep(0.42, 0.8, y)),
    (a, y) => {
      const soft = smoothstep(0.485, 0.53, y) * smoothstep(0.76, 0.66, y);
      return (
        // Stiff cloth: few, broad folds that run from the arms to the middle of the back
        (Math.sin(a * 4 + y * 30) * 0.0045 + Math.sin(a * 6 - y * 24 + 1.1) * 0.004) * soft +
        // The yoke lies on top of the back
        0.004 * smoothstep(0.694, 0.702, y - 0.02 * (Math.abs(Math.sin(a)) - 0.5))
      );
    },
  );

export const kurtaGeometry = (rows = 22, sides = 40): BufferGeometry =>
  wrap(
    KURTA,
    rows,
    sides,
    () => 0,
    (a, y) => (Math.sin(a * 8 + 0.5) * 0.006 + Math.sin(a * 5 + 2) * 0.004) * smoothstep(0.52, 0.34, y),
  );

/** A turned-down collar, open in front. */
export const collarGeometry = (sides = 28): BufferGeometry =>
  new LatheGeometry(
    [
      [0.09, 0.812],
      [0.092, 0.862],
      [0.1, 0.877],
      [0.114, 0.87],
      [0.15, 0.818],
      [0.145, 0.81],
      [0.112, 0.83],
    ].map(([x, y]) => new Vector2(x, y)),
    sides,
    Math.PI + 0.42,
    Math.PI * 2 - 0.84,
  )
    .scale(1, 1, 0.94)
    .translate(0, 0, 0.014);

/** Head, ears and neck around the origin; the neck reaches down into the collar. */
export const headGeometry = (detail = 28): BufferGeometry => {
  const small = Math.max(4, Math.round(detail / 3));
  const skull = new SphereGeometry(1, detail, Math.round(detail * 0.7));
  const at = skull.getAttribute('position');
  for (let i = 0; i < at.count; i++) {
    const y = at.getY(i);
    // Narrower towards the chin
    const jaw = 1 - 0.16 * smoothstep(0, -1, y);
    at.setXYZ(i, at.getX(i) * 0.134 * jaw, y * 0.152, at.getZ(i) * 0.146 * jaw);
  }
  skull.computeVertexNormals();
  const ears = [-1, 1].map((x) => new SphereGeometry(1, small, small).scale(0.017, 0.033, 0.024).translate(x * 0.133, -0.012, 0.012));
  const nose = new SphereGeometry(1, small, small).scale(0.015, 0.02, 0.02).translate(0, -0.03, -0.146);
  const neck = new CylinderGeometry(0.054, 0.064, 0.13, 16, 1, true).translate(0, -0.168, 0.016);
  return mergeGeometries([skull, ...ears, nose, neck].map((g) => g.toNonIndexed()));
};

/** Short at the sides, longer and messy on top. One cap of hair and a handful of loose tufts. */
export const hairGeometry = (rows = 22, sides = 40, tufts = 34): BufferGeometry => {
  const g = new SphereGeometry(1, sides, rows);
  const at = g.getAttribute('position');
  const n = new Vector3();
  for (let i = 0; i < at.count; i++) {
    n.fromBufferAttribute(at, i);
    const front = smoothstep(0.1, 0.8, -n.z);
    const side = Math.abs(n.x);
    // The hairline: over the forehead, around the ears, down to the nape
    const line = lerp(lerp(-0.62, -0.12, smoothstep(0.55, 0.95, side)), 0.42, front);
    const on = smoothstep(line - 0.05, line + 0.1, n.y);
    const top = smoothstep(0.25, 0.75, n.y);
    const messy = Math.sin(n.x * 17 + n.z * 9) * Math.sin(n.z * 15 - n.x * 6 + 1) * 0.5 + Math.sin(n.x * 31 + n.z * 23 + 2) * 0.3;
    const thick = lerp(-0.012, lerp(0.007, 0.034 + 0.012 * messy, top), on);
    at.setXYZ(i, n.x * (0.135 + thick), n.y * (0.152 + thick), n.z * (0.147 + thick) + 0.004);
  }
  g.computeVertexNormals();
  const parts: BufferGeometry[] = [g.toNonIndexed()];
  const up = new Vector3(0, 1, 0);
  for (let i = 0; i < tufts; i++) {
    // Spread like seeds in a sunflower over the upper half
    const a = i * 2.39996;
    const h = 0.98 - (i / tufts) * 0.55;
    const r = Math.sqrt(1 - h * h);
    n.set(Math.cos(a) * r, h, Math.sin(a) * r);
    if (n.z < -0.66) continue;
    // A soft lock that lies along the head, blown to one side, its end a little up
    const long = 0.043 + 0.016 * Math.abs(Math.sin(i * 5.3));
    const along = new Vector3(0.9 + 0.5 * Math.sin(i * 2.1), 0, 0.9 * Math.cos(i * 3.7) + 0.35);
    along.addScaledVector(n, -along.dot(n)).normalize().addScaledVector(n, 0.24).normalize();
    const tuft = new SphereGeometry(1, 8, 7).scale(0.021, long, 0.012);
    const p = tuft.getAttribute('position');
    // Thick at the root, thin at the end
    for (let k = 0; k < p.count; k++) {
      const thin = 1 - 0.75 * smoothstep(-0.2, 1, p.getY(k) / long);
      p.setX(k, p.getX(k) * thin);
      p.setZ(k, p.getZ(k) * thin);
    }
    tuft.computeVertexNormals();
    tuft.applyQuaternion(new Quaternion().setFromUnitVectors(up, along)).translate(n.x * 0.16, n.y * 0.183, n.z * 0.172 + 0.004);
    parts.push(tuft.toNonIndexed());
  }
  return mergeGeometries(parts);
};

/** One leg in slim jeans, hanging from the hip at y = 0, with a small turn-up. */
export const legGeometry = (sides = 16): BufferGeometry =>
  new LatheGeometry(
    [
      [0.03, -0.352],
      [0.056, -0.35],
      [0.058, -0.318],
      [0.051, -0.314],
      [0.053, -0.295],
      [0.06, -0.21],
      [0.067, -0.18],
      [0.074, -0.06],
      [0.076, 0.02],
      [0.03, 0.05],
    ].map(([x, y]) => new Vector2(x, y)),
    sides,
  );

/** A simple sneaker: thick flat sole, round toe, ankle collar. */
export const shoeGeometry = (sides = 16): BufferGeometry => {
  const shape = (wide: number, low: number, high: number, long: number, back: number): BufferGeometry => {
    const g = new SphereGeometry(1, sides, Math.max(5, Math.round(sides * 0.62)));
    const at = g.getAttribute('position');
    for (let i = 0; i < at.count; i++) at.setXYZ(i, at.getX(i) * wide, clamp(at.getY(i) * high, -low, high), at.getZ(i) * long - back);
    g.computeVertexNormals();
    return g.toNonIndexed();
  };
  const sole = shape(0.061, 0.014, 0.014, 0.112, 0.03).translate(0, -HIP + 0.014, 0);
  const upper = shape(0.054, 0.02, 0.056, 0.102, 0.03).translate(0, -HIP + 0.038, 0);
  const heel = new CylinderGeometry(0.043, 0.05, 0.05, sides).translate(0, -HIP + 0.07, 0.012).toNonIndexed();
  return mergeGeometries([sole, upper, heel]);
};

const ARM = { rows: 24, cap: 5, sides: 16, upper: 0.215, fore: 0.225 } as const;

/** Jacket sleeves are pushed up: cloth to here, then the bare forearm. */
const PUSHED = 0.7;
const cA = new Vector3();
const cT = new Vector3();
const cN = new Vector3();
const cB = new Vector3();
const cC = new Vector3();
const elbow = new Vector3();

/**
 * A piece of an arm, laid along the bent arm again in every frame. The jacket sleeve begins inside the shoulder,
 * so it cannot come apart from the body. The forearm begins inside the sleeve and ends in the hand.
 */
export class ArmPart {
  readonly geometry = new BufferGeometry();
  private readonly at: Float32BufferAttribute;
  private readonly to: Float32BufferAttribute;
  private readonly kind: 'sleeve' | 'forearm';
  private readonly sides: number;

  constructor(kind: 'sleeve' | 'forearm', sides: number = ARM.sides) {
    this.kind = kind;
    this.sides = sides;
    const { rows } = ARM;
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
    const { rows, cap, upper, fore } = ARM;
    const { sides } = this;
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
      // Where on the arm: 0 the shoulder, 1 the wrist
      const t = this.kind === 'sleeve' ? v * PUSHED : lerp(PUSHED - 0.12, 1, v);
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
      let wide: number;
      if (this.kind === 'sleeve') {
        wide = lerp(0.083, 0.062, smoothstep(0, 0.8, v));
        // Pushed up, the cloth gathers in rings above its end
        wide += (0.006 * Math.sin(v * 58) + 0.006) * smoothstep(0.55, 0.75, v) * smoothstep(0.93, 0.86, v);
        if (v > 0.9) wide = 0.061;
        if (r === rows) wide = 0.03;
      } else wide = lerp(0.043, 0.031, smoothstep(0.1, 1, v)) * (r === rows ? 0.3 : 1);
      if (r < cap && this.kind === 'sleeve') {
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
        const k = wide * (1 + 0.07 * Math.sin(a * 2 + v * 19) * (this.kind === 'sleeve' ? bump(v, 0.62, 0.25) : 0));
        this.to.setXYZ(n, side.x * x + cB.x * y, side.y * x + cB.y * y, side.z * x + cB.z * y);
        this.at.setXYZ(n, cA.x + this.to.getX(n) * k, cA.y + this.to.getY(n) * k, cA.z + this.to.getZ(n) * k);
        n++;
      }
    }
    this.at.needsUpdate = this.to.needsUpdate = true;
  }
}

export const SHOULDER = [0.163, 0.738, 0.006] as const;
export const REST = { left: [-0.252, 0.372, -0.035], right: [0.5, 0.62, -0.02] } as const;

/**
 * Somebody else in the street: the same kind of person in one piece, few triangles, nothing moves.
 * The attribute "aJacket" says where the jacket is, so everyone can have another colour.
 */
export const figureGeometry = (): BufferGeometry => {
  const parts: { g: BufferGeometry; color: string; jacket?: boolean }[] = [
    { g: jacketGeometry(12, 18), color: '#ffffff', jacket: true },
    { g: collarGeometry(12), color: '#ffffff', jacket: true },
    { g: kurtaGeometry(6, 16), color: COLORS.kurta },
    { g: headGeometry(10).translate(0, HEAD_Y, 0), color: COLORS.skin },
    { g: hairGeometry(9, 12, 0).translate(0, HEAD_Y, 0), color: COLORS.hair },
  ];
  for (const x of [-1, 1]) {
    parts.push({ g: legGeometry(8).translate(x * LEG_X, HIP, 0), color: COLORS.jeans });
    parts.push({ g: shoeGeometry(6).translate(x * LEG_X, HIP, 0), color: COLORS.sneakers });
    const from = new Vector3(x * SHOULDER[0], SHOULDER[1], SHOULDER[2]);
    const wrist = new Vector3(...(x < 0 ? REST.left : REST.right));
    for (const kind of ['sleeve', 'forearm'] as const) {
      const arm = new ArmPart(kind, 7);
      arm.lay(from, wrist, new Vector3(x * 0.4, -0.5, 0.8));
      parts.push({ g: arm.geometry, color: kind === 'sleeve' ? '#ffffff' : COLORS.skin, jacket: kind === 'sleeve' });
    }
    parts.push({ g: new SphereGeometry(0.036, 8, 6).translate(wrist.x, wrist.y, wrist.z), color: COLORS.skin });
  }
  const pos: number[] = [];
  const nor: number[] = [];
  const tint: number[] = [];
  const where: number[] = [];
  const c = new Color();
  for (const part of parts) {
    const g = part.g.index ? part.g.toNonIndexed() : part.g;
    const at = g.getAttribute('position');
    const to = g.getAttribute('normal');
    c.set(part.color);
    for (let i = 0; i < at.count; i++) {
      pos.push(at.getX(i), at.getY(i), at.getZ(i));
      nor.push(to.getX(i), to.getY(i), to.getZ(i));
      tint.push(c.r, c.g, c.b);
      where.push(part.jacket ? 1 : 0);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new Float32BufferAttribute(tint, 3));
  g.setAttribute('aJacket', new Float32BufferAttribute(where, 1));
  return g;
};
