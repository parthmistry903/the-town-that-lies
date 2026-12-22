import type { RevealMode } from '../../shared/reveal.ts';
import { type MeshBuilder, STRIDE, type Surface } from './builder.ts';

/** One draw call: everything of one mode and surface inside twelve metres of street. */
export interface Chunk {
  /** Index along the street, counted from CHUNK_START northwards. */
  slot: number;
  mode: RevealMode;
  surface: Surface;
  /** Position = value * scale + offset. One scale for all axes, or the normals would bend. */
  scale: number;
  offset: [number, number, number];
  /** x y z + direction of the strongest lamp (two bytes, octahedral). */
  position: Int16Array;
  /** x y z + grain axis and sway. */
  normal: Int8Array;
  /** Square root of linear r g b + material. */
  color: Uint8Array;
  /** Square root of light / 4 for r g b + shade from corners. */
  light: Uint8Array;
  index: Uint32Array;
  /** Fewer triangles over the same corners, for chunks far away. */
  far: Uint32Array;
}

/** Baked result per vertex: light r g b, shade, direction x y z. */
export const BAKE_STRIDE = 7;
export type LightFn = (x: number, y: number, z: number, nx: number, ny: number, nz: number, out: Float32Array, at: number) => void;

/** Where the street is cut into chunks. Every section boundary is one of them. */
export const CUTS = [-5.6, -18, -30, -41, -52, -61, -70, -83] as const;
export const slotOf = (z: number): number => CUTS.reduce((n, c) => n + (z < c ? 1 : 0), 0);
/** The four files: up to -30, to -52, to -70, and the last lane. */
export const sectionOf = (slot: number): number => (slot < 3 ? 0 : slot < 5 ? 1 : slot < 7 ? 2 : 3);
/** The square's own ground is one mesh, because it can turn to glass. */
const SQUARE_SLOT = 6;

/** Raw geometry of one chunk before light and packing. */
export interface RawChunk {
  slot: number;
  mode: RevealMode;
  surface: Surface;
  vertices: Float32Array;
  index: Uint32Array;
}

/** Cuts the builder's parts into pieces of street by the middle of each triangle, and joins equal corners. */
export const cut = (builders: readonly MeshBuilder[]): RawChunk[] => {
  const out = new Map<
    string,
    { slot: number; mode: RevealMode; surface: Surface; vertices: number[]; index: number[]; seen: Map<string, number> }
  >();
  for (const b of builders)
    for (const part of b.parts.values()) {
      const { vertices: src, indices } = part;
      const local = new Map<string, Map<number, number>>();
      for (let t = 0; t < indices.length; t += 3) {
        const ids = [indices[t], indices[t + 1], indices[t + 2]] as [number, number, number];
        const z = ((src[ids[0] * STRIDE + 2] as number) + (src[ids[1] * STRIDE + 2] as number) + (src[ids[2] * STRIDE + 2] as number)) / 3;
        const slot = part.surface === 'square' ? SQUARE_SLOT : slotOf(z);
        const key = `${slot}|${part.mode}|${part.surface}`;
        let chunk = out.get(key);
        if (!chunk) {
          chunk = { slot, mode: part.mode, surface: part.surface, vertices: [], index: [], seen: new Map() };
          out.set(key, chunk);
        }
        let map = local.get(key);
        if (!map) {
          map = new Map();
          local.set(key, map);
        }
        for (const id of ids) {
          let to = map.get(id);
          if (to === undefined) {
            const o = id * STRIDE;
            const row = src.slice(o, o + STRIDE);
            const hash = row.map((n) => Math.round(n * 2000)).join(',');
            to = chunk.seen.get(hash);
            if (to === undefined) {
              to = chunk.vertices.length / STRIDE;
              chunk.vertices.push(...row);
              chunk.seen.set(hash, to);
            }
            map.set(id, to);
          }
          chunk.index.push(to);
        }
      }
    }
  return [...out.values()]
    .map((c) => ({
      slot: c.slot,
      mode: c.mode,
      surface: c.surface,
      vertices: new Float32Array(c.vertices),
      index: new Uint32Array(dropFlat(c.vertices, c.index)),
    }))
    .sort((a, b) => a.slot - b.slot || a.mode.localeCompare(b.mode) || a.surface.localeCompare(b.surface));
};

/** Triangles without area only cost time. */
const dropFlat = (v: readonly number[], index: readonly number[]): number[] => {
  const keep: number[] = [];
  for (let t = 0; t < index.length; t += 3) {
    const [a, b, c] = [index[t], index[t + 1], index[t + 2]] as [number, number, number];
    if (a === b || b === c || a === c) continue;
    const p = (i: number, k: number) => v[i * STRIDE + k] as number;
    const ux = p(b, 0) - p(a, 0);
    const uy = p(b, 1) - p(a, 1);
    const uz = p(b, 2) - p(a, 2);
    const wx = p(c, 0) - p(a, 0);
    const wy = p(c, 1) - p(a, 1);
    const wz = p(c, 2) - p(a, 2);
    if (Math.hypot(uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx) > 1e-8) keep.push(a, b, c);
  }
  return keep;
};

const byte = (x: number) => Math.max(0, Math.min(255, Math.round(x)));
const sign = (x: number) => (x < 0 ? -1 : 1);

/** Steps of 4 of 255: nobody sees the difference, and the file shrinks. */
const coarse = (x: number) => Math.min(255, Math.round(((x * 0.5 + 0.5) * 255) / 4) * 4);
/** A direction in 16 bits. */
export const packDir = (x: number, y: number, z: number): number => {
  const l = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1;
  let u = x / l;
  let w = z / l;
  if (y < 0) {
    const t = u;
    u = (1 - Math.abs(w)) * sign(t);
    w = (1 - Math.abs(t)) * sign(w);
  }
  return coarse(u) * 256 + coarse(w) - 32768;
};
export const unpackDir = (value: number): [number, number, number] => {
  const n = value + 32768;
  let x = (Math.floor(n / 256) / 255) * 2 - 1;
  let z = ((n % 256) / 255) * 2 - 1;
  const y = 1 - Math.abs(x) - Math.abs(z);
  if (y < 0) {
    const t = x;
    x = (1 - Math.abs(z)) * sign(t);
    z = (1 - Math.abs(t)) * sign(z);
  }
  const l = Math.hypot(x, y, z) || 1;
  return [x / l, y / l, z / l];
};

/** Light, then small numbers. baked has BAKE_STRIDE values per vertex. */
export const pack = (raw: RawChunk, baked: Float32Array): Chunk => {
  const count = raw.vertices.length / STRIDE;
  const v = raw.vertices;
  const lo = [Infinity, Infinity, Infinity] as [number, number, number];
  const hi = [-Infinity, -Infinity, -Infinity] as [number, number, number];
  for (let i = 0; i < count; i++)
    for (let k = 0; k < 3; k++) {
      const x = v[i * STRIDE + k] as number;
      lo[k] = Math.min(lo[k] as number, x);
      hi[k] = Math.max(hi[k] as number, x);
    }
  const offset: [number, number, number] = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2];
  const scale = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2], 0.01) / 2 / 6000;
  const position = new Int16Array(count * 4);
  const normal = new Int8Array(count * 4);
  const color = new Uint8Array(count * 4);
  const light = new Uint8Array(count * 4);
  for (let i = 0; i < count; i++) {
    const s = i * STRIDE;
    const b = i * BAKE_STRIDE;
    const o = i * 4;
    const at = (k: number) => v[s + k] as number;
    const lit = (k: number) => baked[b + k] as number;
    for (let k = 0; k < 3; k++) {
      position[o + k] = Math.round((at(k) - (offset[k] as number)) / scale);
      normal[o + k] = Math.round(at(3 + k) * 127);
      color[o + k] = byte(Math.sqrt(Math.max(0, at(6 + k))) * 255);
      light[o + k] = Math.min(254, Math.round(Math.sqrt(Math.max(0, lit(k)) / 4) * 127.5) * 2);
    }
    position[o + 3] = packDir(lit(4), lit(5), lit(6));
    normal[o + 3] = at(10) + 3 * Math.round(Math.min(1, Math.max(0, at(11))) * 41);
    color[o + 3] = at(9) * 20;
    light[o + 3] = Math.min(252, Math.round(lit(3) * 63.75) * 4);
  }
  return {
    slot: raw.slot,
    mode: raw.mode,
    surface: raw.surface,
    scale,
    offset,
    position,
    normal,
    color,
    light,
    index: raw.index,
    far: raw.index,
  };
};

/** Light without shadows, for test scenes and for working without a bake file. */
export const packLive = (raw: RawChunk, lightFn: LightFn): Chunk => {
  const count = raw.vertices.length / STRIDE;
  const baked = new Float32Array(count * BAKE_STRIDE);
  const v = raw.vertices;
  for (let i = 0; i < count; i++) {
    const s = i * STRIDE;
    lightFn(
      v[s] as number,
      v[s + 1] as number,
      v[s + 2] as number,
      v[s + 3] as number,
      v[s + 4] as number,
      v[s + 5] as number,
      baked,
      i * BAKE_STRIDE,
    );
  }
  return pack(raw, baked);
};
