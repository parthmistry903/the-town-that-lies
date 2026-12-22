import { Color, Matrix4, ShapeUtils, Vector2, Vector3 } from 'three';
import type { RevealMode } from '../../shared/reveal.ts';
import { MAT, type MatId } from '../materials/ids.ts';

export type Random = () => number;
export type P2 = readonly [number, number];
export type P3 = readonly [number, number, number];
export type Axis = 'x' | 'y' | 'z';
/** town = the shared material, ground = the wet street, square = the ground that turns to glass, chain = rattles when found, blocker = never drawn, only throws shade, gate = turns together with the welcome sign. */
export type Surface = 'town' | 'ground' | 'square' | 'chain' | 'blocker' | 'gate';

/** Numbers per vertex: x y z, nx ny nz, r g b (linear), material, grain axis (0 1 2), sway (0..1). */
export const STRIDE = 12;
/** Light is stored per corner, so long faces are cut at this length. */
export const MAX_EDGE = 0.6;

export interface Part {
  mode: RevealMode;
  surface: Surface;
  vertices: number[];
  indices: number[];
}

const AXES: Readonly<Record<Axis, Vector3>> = { x: new Vector3(1, 0, 0), y: new Vector3(0, 1, 0), z: new Vector3(0, 0, 1) };
const v = new Vector3();
const n = new Vector3();
const step = new Matrix4();
const parse = new Color();

export interface BoxOptions {
  /** Rounded look: a narrow slanted edge that catches the light. 0 = sharp. */
  bevel?: number;
  /** Faces to leave out, for example 'back' against a wall. */
  skip?: readonly ('left' | 'right' | 'top' | 'bottom' | 'front' | 'back')[];
  grain?: Axis;
  maxEdge?: number;
}

/**
 * Collects shapes into plain arrays. No browser code: the bake script runs this in Node.
 * Local frame of a house front: x to the right when you look at it, y up, z out of the wall towards you.
 */
export class MeshBuilder {
  readonly parts = new Map<string, Part>();
  readonly random: Random;
  private stack: Matrix4[] = [];
  private m = new Matrix4();
  private flip = false;
  private material: MatId = MAT.plaster;
  private color: [number, number, number] = [1, 1, 1];
  private base: [number, number, number] = [1, 1, 1];
  private jitter = 0;
  private grainAxis: Axis = 'y';
  private swayFn: ((p: Vector3) => number) | null = null;
  private part!: Part;
  private currentMode: RevealMode = 'neutral';
  private currentSurface: Surface = 'town';

  constructor(random: Random) {
    this.random = random;
    this.select();
  }

  private select(): void {
    const key = `${this.currentMode}|${this.currentSurface}`;
    let part = this.parts.get(key);
    if (!part) {
      part = { mode: this.currentMode, surface: this.currentSurface, vertices: [], indices: [] };
      this.parts.set(key, part);
    }
    this.part = part;
  }

  // State ---------------------------------------------------------------------------------------

  mode(mode: RevealMode): this {
    this.currentMode = mode;
    this.select();
    return this;
  }
  surface(surface: Surface): this {
    this.currentSurface = surface;
    this.select();
    return this;
  }
  /** Material, colour (hex, sRGB) and how much each following shape may differ from it. */
  paint(material: MatId, color: string, jitter = 0.06): this {
    this.material = material;
    parse.set(color);
    this.base = [parse.r, parse.g, parse.b];
    this.jitter = jitter;
    this.vary();
    return this;
  }
  /** New small colour difference. Shapes call this by themselves. */
  vary(): this {
    const k = 1 + (this.random() - 0.5) * 2 * this.jitter;
    const warm = (this.random() - 0.5) * this.jitter * 0.7;
    this.color = [this.base[0] * k * (1 + warm), this.base[1] * k, this.base[2] * k * (1 - warm)];
    return this;
  }
  /** Direction of the wood grain, in the local frame. */
  grain(axis: Axis): this {
    this.grainAxis = axis;
    return this;
  }
  /** How much each point moves in the wind, from its local position. null = nothing moves. */
  sway(fn: ((p: Vector3) => number) | null): this {
    this.swayFn = fn;
    return this;
  }

  // Transform -----------------------------------------------------------------------------------

  /** Everything inside fn happens in a moved and turned frame. Angles in radians, order Y X Z. */
  at(
    x: number,
    y: number,
    z: number,
    fn: () => void,
    turn: { x?: number; y?: number; z?: number; s?: number; mirrorX?: boolean } = {},
  ): this {
    this.stack.push(this.m.clone());
    const flip = this.flip;
    this.m.multiply(step.makeTranslation(x, y, z));
    if (turn.y) this.m.multiply(step.makeRotationY(turn.y));
    if (turn.x) this.m.multiply(step.makeRotationX(turn.x));
    if (turn.z) this.m.multiply(step.makeRotationZ(turn.z));
    if (turn.s) this.m.multiply(step.makeScale(turn.s, turn.s, turn.s));
    if (turn.mirrorX) {
      this.m.multiply(step.makeScale(-1, 1, 1));
      this.flip = !this.flip;
    }
    fn();
    this.m = this.stack.pop() as Matrix4;
    this.flip = flip;
    return this;
  }
  /** A small random error, because nothing in this street is straight. Metres and degrees. */
  crooked(x: number, y: number, z: number, fn: () => void, move = 0.012, turn = 0.8): this {
    const r = () => (this.random() - 0.5) * 2;
    const a = (turn * Math.PI) / 180;
    return this.at(x + r() * move, y + r() * move * 0.5, z + r() * move * 0.6, fn, { x: r() * a * 0.5, y: r() * a, z: r() * a });
  }

  // Raw -----------------------------------------------------------------------------------------

  vertex(x: number, y: number, z: number, nx: number, ny: number, nz: number, shade = 1): number {
    const list = this.part.vertices;
    const sway = this.swayFn ? this.swayFn(v.set(x, y, z)) : 0;
    v.set(x, y, z).applyMatrix4(this.m);
    n.set(nx, ny, nz).transformDirection(this.m);
    list.push(v.x, v.y, v.z, n.x, n.y, n.z);
    list.push(this.color[0] * shade, this.color[1] * shade, this.color[2] * shade, this.material, this.worldGrain(), sway);
    return list.length / STRIDE - 1;
  }
  private worldGrain(): number {
    const e = this.m.elements;
    const c = this.grainAxis === 'x' ? 0 : this.grainAxis === 'y' ? 4 : 8;
    const ax = Math.abs(e[c] as number);
    const ay = Math.abs(e[c + 1] as number);
    const az = Math.abs(e[c + 2] as number);
    return ax > ay && ax > az ? 0 : ay > az ? 1 : 2;
  }
  tri(a: number, b: number, c: number): void {
    if (this.flip) this.part.indices.push(a, c, b);
    else this.part.indices.push(a, b, c);
  }
  /** a b c d counter-clockwise, seen from outside. */
  quad(a: number, b: number, c: number, d: number): void {
    this.tri(a, b, c);
    this.tri(a, c, d);
  }

  // Shapes --------------------------------------------------------------------------------------

  /** A flat rectangle from corner o along u and v (vectors), cut into cells no longer than maxEdge. Normal = u × v. */
  plane(o: P3, u: P3, w: P3, maxEdge = MAX_EDGE): this {
    const nu = Math.max(1, Math.ceil(Math.hypot(...u) / maxEdge));
    const nv = Math.max(1, Math.ceil(Math.hypot(...w) / maxEdge));
    n.set(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]).normalize();
    const { x: nx, y: ny, z: nz } = n;
    const first: number[] = [];
    for (let j = 0; j <= nv; j++)
      for (let i = 0; i <= nu; i++) {
        const a = i / nu;
        const b = j / nv;
        first.push(this.vertex(o[0] + u[0] * a + w[0] * b, o[1] + u[1] * a + w[1] * b, o[2] + u[2] * a + w[2] * b, nx, ny, nz));
      }
    const row = nu + 1;
    for (let j = 0; j < nv; j++)
      for (let i = 0; i < nu; i++) {
        const k = j * row + i;
        this.quad(first[k] as number, first[k + 1] as number, first[k + row + 1] as number, first[k + row] as number);
      }
    return this;
  }

  /** Centre of the bottom at the origin of the current frame: x ±w/2, y 0..h, z ±d/2. */
  box(w: number, h: number, d: number, options: BoxOptions = {}): this {
    this.vary();
    const { skip = [], maxEdge = MAX_EDGE } = options;
    const bevel = Math.min(options.bevel ?? 0, w / 3, h / 3, d / 3);
    const before = this.grainAxis;
    this.grainAxis = options.grain ?? (h >= w && h >= d ? 'y' : w >= d ? 'x' : 'z');
    const x = w / 2;
    const z = d / 2;
    const b = bevel;
    const face = (name: string, o: P3, u: P3, q: P3) => {
      if (!(skip as readonly string[]).includes(name)) this.plane(o, u, q, maxEdge);
    };
    face('front', [-x + b, b, z], [w - 2 * b, 0, 0], [0, h - 2 * b, 0]);
    face('back', [x - b, b, -z], [-(w - 2 * b), 0, 0], [0, h - 2 * b, 0]);
    face('right', [x, b, z - b], [0, 0, -(d - 2 * b)], [0, h - 2 * b, 0]);
    face('left', [-x, b, -z + b], [0, 0, d - 2 * b], [0, h - 2 * b, 0]);
    face('top', [-x + b, h, z - b], [w - 2 * b, 0, 0], [0, 0, -(d - 2 * b)]);
    face('bottom', [-x + b, 0, -z + b], [w - 2 * b, 0, 0], [0, 0, d - 2 * b]);
    if (b > 0) {
      // The slanted edges. Their corners carry the normals of the faces they join, so they shade as if round.
      const edge = (p0: P3, n0: P3, p1: P3, n1: P3, along: P3) => {
        const parts = Math.max(1, Math.ceil(Math.hypot(...along) / maxEdge));
        let last: [number, number] | null = null;
        for (let i = 0; i <= parts; i++) {
          const t = i / parts;
          const a = this.vertex(p0[0] + along[0] * t, p0[1] + along[1] * t, p0[2] + along[2] * t, ...n0);
          const c = this.vertex(p1[0] + along[0] * t, p1[1] + along[1] * t, p1[2] + along[2] * t, ...n1);
          if (last) this.quad(last[0], a, c, last[1]);
          last = [a, c];
        }
      };
      const H = h - 2 * b;
      const W = w - 2 * b;
      const D = d - 2 * b;
      // Along x: top front, top back, bottom front, bottom back
      edge([-x + b, h - b, z], [0, 0, 1], [-x + b, h, z - b], [0, 1, 0], [W, 0, 0]);
      edge([x - b, h - b, -z], [0, 0, -1], [x - b, h, -z + b], [0, 1, 0], [-W, 0, 0]);
      edge([-x + b, 0, z - b], [0, -1, 0], [-x + b, b, z], [0, 0, 1], [W, 0, 0]);
      edge([x - b, 0, -z + b], [0, -1, 0], [x - b, b, -z], [0, 0, -1], [-W, 0, 0]);
      // Along z: top right, top left
      edge([x, h - b, z - b], [1, 0, 0], [x - b, h, z - b], [0, 1, 0], [0, 0, -D]);
      edge([-x, h - b, -z + b], [-1, 0, 0], [-x + b, h, -z + b], [0, 1, 0], [0, 0, D]);
      // Along y: four uprights
      edge([x, b, z - b], [1, 0, 0], [x - b, b, z], [0, 0, 1], [0, H, 0]);
      edge([-x + b, b, z], [0, 0, 1], [-x, b, z - b], [-1, 0, 0], [0, H, 0]);
      edge([-x, b, -z + b], [-1, 0, 0], [-x + b, b, -z], [0, 0, -1], [0, H, 0]);
      edge([x - b, b, -z], [0, 0, -1], [x, b, -z + b], [1, 0, 0], [0, H, 0]);
      // The eight corners
      for (const sx of [1, -1])
        for (const sy of [1, -1])
          for (const sz of [1, -1]) {
            const cy = sy > 0 ? h : 0;
            const p = this.vertex(sx * x, cy - sy * b, sz * (z - b), sx, 0, 0);
            const q = this.vertex(sx * (x - b), cy, sz * (z - b), 0, sy, 0);
            const r = this.vertex(sx * (x - b), cy - sy * b, sz * z, 0, 0, sz);
            if (sx * sy * sz > 0) this.tri(p, q, r);
            else this.tri(p, r, q);
          }
    }
    this.grainAxis = before;
    return this;
  }

  /** Turns a profile of [radius, height] around y. Sharp corners stay sharp, soft ones are smoothed. */
  lathe(profile: readonly P2[], sides: number, crease = 40, flat = false): this {
    this.vary();
    const segments = profile.slice(1).map((p, i) => {
      const q = profile[i] as P2;
      const l = Math.hypot(p[0] - q[0], p[1] - q[1]) || 1;
      return [(p[1] - q[1]) / l, -(p[0] - q[0]) / l] as P2;
    });
    const limit = Math.cos((crease * Math.PI) / 180);
    const normalAt = (seg: number, end: 0 | 1): P2 => {
      const own = segments[seg] as P2;
      const other = segments[end === 0 ? seg - 1 : seg + 1];
      if (!other || own[0] * other[0] + own[1] * other[1] < limit) return own;
      const s: P2 = [own[0] + other[0], own[1] + other[1]];
      const l = Math.hypot(...s) || 1;
      return [s[0] / l, s[1] / l];
    };
    for (let s = 0; s < segments.length; s++) {
      const p0 = profile[s] as P2;
      const p1 = profile[s + 1] as P2;
      if (p0[0] === p1[0] && p0[1] === p1[1]) continue;
      const n0 = normalAt(s, 0);
      const n1 = normalAt(s, 1);
      const cuts = Math.max(1, Math.ceil(Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) / MAX_EDGE));
      for (let side = 0; side < (flat ? sides : 1); side++) {
        const ring: number[][] = [];
        const from = flat ? side : 0;
        const to = flat ? side + 1 : sides;
        for (let c = 0; c <= cuts; c++) {
          const t = c / cuts;
          const r = p0[0] + (p1[0] - p0[0]) * t;
          const y = p0[1] + (p1[1] - p0[1]) * t;
          const nr = n0[0] + (n1[0] - n0[0]) * t;
          const ny = n0[1] + (n1[1] - n0[1]) * t;
          const row: number[] = [];
          for (let i = from; i <= to; i++) {
            const a = ((i + (flat ? 0.5 : 0)) / sides) * Math.PI * 2;
            const an = flat ? ((side + 1) / sides) * Math.PI * 2 : a;
            row.push(this.vertex(Math.sin(a) * r, y, Math.cos(a) * r, Math.sin(an) * nr, ny, Math.cos(an) * nr));
          }
          ring.push(row);
        }
        for (let c = 0; c < cuts; c++) {
          const lo = ring[c] as number[];
          const hi = ring[c + 1] as number[];
          for (let i = 0; i < lo.length - 1; i++) {
            const [a, b, d, e] = [lo[i], lo[i + 1], hi[i + 1], hi[i]] as [number, number, number, number];
            if (p0[0] > 1e-5 || c > 0) this.tri(a, b, d);
            if (p1[0] > 1e-5 || c < cuts - 1) this.tri(a, d, e);
          }
        }
      }
    }
    return this;
  }

  /** A flat outline (counter-clockwise, x right, y up) made d thick, from z = 0 to z = d. */
  extrude(outline: readonly P2[], d: number, options: { crease?: number; back?: boolean; holes?: readonly (readonly P2[])[] } = {}): this {
    this.vary();
    const { crease = 35, back = true, holes = [] } = options;
    const faces = ShapeUtils.triangulateShape(
      outline.map((p) => new Vector2(...p)),
      holes.map((h) => h.map((p) => new Vector2(...p))),
    );
    const all = [...outline, ...holes.flat()];
    const front = all.map((p) => this.vertex(p[0], p[1], d, 0, 0, 1));
    for (const f of faces) this.tri(front[f[0] as number] as number, front[f[1] as number] as number, front[f[2] as number] as number);
    if (back) {
      const rear = all.map((p) => this.vertex(p[0], p[1], 0, 0, 0, -1));
      for (const f of faces) this.tri(rear[f[2] as number] as number, rear[f[1] as number] as number, rear[f[0] as number] as number);
    }
    for (const loop of [outline, ...holes]) this.rim(loop, d, Math.cos((crease * Math.PI) / 180));
    return this;
  }
  private rim(loop: readonly P2[], d: number, limit: number): void {
    const count = loop.length;
    const normals = loop.map((p, i) => {
      const q = loop[(i + 1) % count] as P2;
      const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
      return [(q[1] - p[1]) / l, -(q[0] - p[0]) / l] as P2;
    });
    const soft = (own: P2, other: P2): P2 => {
      if (own[0] * other[0] + own[1] * other[1] < limit) return own;
      const l = Math.hypot(own[0] + other[0], own[1] + other[1]) || 1;
      return [(own[0] + other[0]) / l, (own[1] + other[1]) / l];
    };
    for (let i = 0; i < count; i++) {
      const p = loop[i] as P2;
      const q = loop[(i + 1) % count] as P2;
      const own = normals[i] as P2;
      const a = soft(own, normals[(i + count - 1) % count] as P2);
      const b = soft(own, normals[(i + 1) % count] as P2);
      this.quad(
        this.vertex(p[0], p[1], d, a[0], a[1], 0),
        this.vertex(p[0], p[1], 0, a[0], a[1], 0),
        this.vertex(q[0], q[1], 0, b[0], b[1], 0),
        this.vertex(q[0], q[1], d, b[0], b[1], 0),
      );
    }
  }

  /** A profile of [z out, y up] points, bottom to top, drawn along x from -w/2 to w/2. For cornices and beams. */
  moulding(profile: readonly P2[], w: number, options: { crease?: number; caps?: boolean; maxEdge?: number } = {}): this {
    this.vary();
    const { crease = 40, caps = true, maxEdge = MAX_EDGE } = options;
    const before = this.grainAxis;
    this.grainAxis = 'x';
    const limit = Math.cos((crease * Math.PI) / 180);
    const cuts = Math.max(1, Math.ceil(w / maxEdge));
    const normals = profile.slice(1).map((p, i) => {
      const q = profile[i] as P2;
      const l = Math.hypot(p[0] - q[0], p[1] - q[1]) || 1;
      return [(p[1] - q[1]) / l, -(p[0] - q[0]) / l] as P2;
    });
    const soft = (own: P2, other: P2 | undefined): P2 => {
      if (!other || own[0] * other[0] + own[1] * other[1] < limit) return own;
      const l = Math.hypot(own[0] + other[0], own[1] + other[1]) || 1;
      return [(own[0] + other[0]) / l, (own[1] + other[1]) / l];
    };
    for (let s = 0; s < normals.length; s++) {
      const p = profile[s] as P2;
      const q = profile[s + 1] as P2;
      const own = normals[s] as P2;
      const a = soft(own, normals[s - 1]);
      const b = soft(own, normals[s + 1]);
      let last: [number, number] | null = null;
      for (let i = 0; i <= cuts; i++) {
        const x = -w / 2 + (w * i) / cuts;
        const lo = this.vertex(x, p[1], p[0], 0, a[1], a[0]);
        const hi = this.vertex(x, q[1], q[0], 0, b[1], b[0]);
        if (last) this.quad(last[0], lo, hi, last[1]);
        last = [lo, hi];
      }
    }
    if (caps) {
      const outline = profile.map((p) => new Vector2(p[0], p[1]));
      const faces = ShapeUtils.triangulateShape(outline, []);
      const ccw = ShapeUtils.area(outline) > 0;
      for (const s of [-1, 1]) {
        const ids = profile.map((p) => this.vertex((s * w) / 2, p[1], p[0], s, 0, 0));
        for (const f of faces) {
          const [i, j, k] = f.map((t) => ids[t] as number) as [number, number, number];
          if (ccw === s < 0) this.tri(i, j, k);
          else this.tri(i, k, j);
        }
      }
    }
    this.grainAxis = before;
    return this;
  }

  /** A round bar along a path. radius may change along the way. */
  tube(path: readonly P3[], radius: number | ((t: number) => number), sides = 6, options: { caps?: boolean; closed?: boolean } = {}): this {
    this.vary();
    const { caps = false, closed = false } = options;
    const pts = path.map((p) => new Vector3(...p));
    const count = pts.length;
    const at = (i: number) => pts[closed ? (i + count) % count : Math.min(count - 1, Math.max(0, i))] as Vector3;
    const tangent = new Vector3();
    const side = new Vector3();
    const other = new Vector3();
    tangent.copy(at(1)).sub(at(0)).normalize();
    side
      .copy(Math.abs(tangent.y) > 0.9 ? AXES.x : AXES.y)
      .cross(tangent)
      .normalize();
    const rings: number[][] = [];
    const total = closed ? count : count - 1;
    for (let i = 0; i <= total; i++) {
      tangent
        .copy(at(i + 1))
        .sub(at(i - 1))
        .normalize();
      side.addScaledVector(tangent, -side.dot(tangent)).normalize();
      other.copy(tangent).cross(side);
      const p = at(i);
      const r = typeof radius === 'number' ? radius : radius(i / total);
      const ring: number[] = [];
      for (let k = 0; k <= sides; k++) {
        const a = (k / sides) * Math.PI * 2;
        const c = Math.cos(a);
        const s = Math.sin(a);
        const nx = side.x * c + other.x * s;
        const ny = side.y * c + other.y * s;
        const nz = side.z * c + other.z * s;
        ring.push(this.vertex(p.x + nx * r, p.y + ny * r, p.z + nz * r, nx, ny, nz));
      }
      rings.push(ring);
    }
    for (let i = 0; i < rings.length - 1; i++)
      for (let k = 0; k < sides; k++) {
        const a = rings[i] as number[];
        const b = rings[i + 1] as number[];
        this.quad(a[k] as number, a[k + 1] as number, b[k + 1] as number, b[k] as number);
      }
    if (caps && !closed)
      for (const end of [0, 1]) {
        const p = end ? at(count - 1) : at(0);
        tangent
          .copy(end ? at(count - 1) : at(1))
          .sub(end ? at(count - 2) : at(0))
          .normalize()
          .multiplyScalar(end ? 1 : -1);
        const c = this.vertex(p.x, p.y, p.z, tangent.x, tangent.y, tangent.z);
        const ring = rings[end ? rings.length - 1 : 0] as number[];
        const own = ring.map((id) => {
          const s = this.part.vertices;
          const o = id * STRIDE;
          const copy = s.slice(o, o + STRIDE);
          const t = tangent.clone().transformDirection(this.m);
          copy[3] = t.x;
          copy[4] = t.y;
          copy[5] = t.z;
          s.push(...copy);
          return s.length / STRIDE - 1;
        });
        for (let k = 0; k < sides; k++)
          if (end) this.tri(c, own[k] as number, own[k + 1] as number);
          else this.tri(c, own[k + 1] as number, own[k] as number);
      }
    return this;
  }

  /** A soft sheet: fn gives the point for u, v in 0..1. Normals come from the shape. both = visible from two sides. */
  grid(nu: number, nv: number, fn: (u: number, v: number) => P3, both = false, shade?: (u: number, v: number) => number): this {
    this.vary();
    const E = 1e-3;
    const sheet = (sign: 1 | -1) => {
      const ids: number[] = [];
      for (let j = 0; j <= nv; j++)
        for (let i = 0; i <= nu; i++) {
          const u = i / nu;
          const w = j / nv;
          const p = fn(u, w);
          const a = fn(Math.min(1, u + E), w);
          const b = fn(Math.max(0, u - E), w);
          const c = fn(u, Math.min(1, w + E));
          const d = fn(u, Math.max(0, w - E));
          const du: P3 = [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
          const dv: P3 = [c[0] - d[0], c[1] - d[1], c[2] - d[2]];
          n.set(du[1] * dv[2] - du[2] * dv[1], du[2] * dv[0] - du[0] * dv[2], du[0] * dv[1] - du[1] * dv[0]).normalize();
          ids.push(this.vertex(p[0], p[1], p[2], n.x * sign, n.y * sign, n.z * sign, shade ? shade(u, w) : 1));
        }
      const row = nu + 1;
      for (let j = 0; j < nv; j++)
        for (let i = 0; i < nu; i++) {
          const k = j * row + i;
          const [a, b, c, d] = [ids[k], ids[k + 1], ids[k + row + 1], ids[k + row]] as [number, number, number, number];
          if (sign > 0) this.quad(a, b, c, d);
          else this.quad(b, a, d, c);
        }
    };
    sheet(1);
    if (both) sheet(-1);
    return this;
  }

  /** Numbers for tests and budgets. */
  get triangles(): number {
    let sum = 0;
    for (const p of this.parts.values()) sum += p.indices.length / 3;
    return sum;
  }
}
