import { describe, expect, it } from 'vitest';
import { mulberry32 } from '../../../src/shared/math.ts';
import { MeshBuilder, STRIDE } from '../../../src/world/kit/builder.ts';
import * as F from '../../../src/world/kit/facade.ts';
import { BAKE_STRIDE, cut, pack, packDir, packLive, unpackDir } from '../../../src/world/kit/pack.ts';
import * as S from '../../../src/world/kit/street.ts';
import { liveLight } from '../../../src/world/live.ts';

/** name: [what to build, most triangles, biggest size x y z in metres] */
const PARTS: Record<string, [(b: MeshBuilder) => void, number, [number, number, number]]> = {
  box: [(b) => b.box(1, 1, 1, { bevel: 0.05 }), 100, [1, 1, 1]],
  wall: [(b) => F.wall(b, { w: 8, h: 5, color: '#aaaaaa', openings: [{ x: 0, y: 0.45, w: 1.2, h: 2.2 }] }), 900, [8.3, 5, 0.6]],
  otla: [(b) => F.otla(b, { w: 8 }), 700, [8.1, 0.5, 1.2]],
  column: [(b) => F.column(b), 1000, [0.4, 2.46, 0.4]],
  bracket: [(b) => F.bracket(b), 800, [0.25, 0.9, 0.8]],
  beam: [(b) => F.beam(b, { w: 4 }), 700, [4.1, 0.3, 0.3]],
  door: [(b) => F.door(b, { w: 1.3, h: 2.3 }), 4200, [2.1, 2.9, 0.6]],
  toran: [(b) => F.toran(b, { w: 1.4 }), 2400, [1.6, 0.5, 0.2]],
  shutters: [(b) => F.shutters(b, { w: 0.9, h: 1.3 }), 900, [2.2, 1.6, 0.8]],
  jharokha: [(b) => F.jharokha(b, { w: 2.6 }), 13000, [3.1, 3.6, 1.5]],
  lattice: [(b) => F.lattice(b, { w: 1, h: 1.4, pattern: 1 }), 500, [1.1, 1.5, 0.1]],
  tileRoof: [(b) => F.tileRoof(b, { w: 5, d: 1.1, rise: 0.5 }), 1600, [5.1, 0.8, 1.4]],
  cornice: [(b) => F.cornice(b, { w: 5 }), 1100, [5.1, 0.4, 0.3]],
  lamp: [(b) => S.lampArm(b, 0.8), 500, [0.4, 0.6, 1.1]],
  awning: [(b) => S.awning(b, { w: 2, d: 1 }), 600, [2.2, 1, 1.2]],
  pot: [(b) => S.pot(b), 400, [0.5, 0.5, 0.5]],
  crate: [(b) => S.crate(b), 500, [0.6, 0.4, 0.5]],
  sack: [(b) => S.sack(b), 1400, [0.8, 0.75, 0.7]],
  ladder: [(b) => S.ladder(b), 500, [0.6, 2.7, 0.2]],
  cot: [(b) => S.cot(b), 1100, [1.9, 0.6, 1]],
  bucket: [(b) => S.bucket(b), 500, [0.4, 0.5, 0.4]],
  dish: [(b) => S.dish(b), 500, [0.8, 1.1, 0.9]],
  bicycle: [(b) => S.bicycle(b), 3200, [1.9, 1.1, 0.7]],
  handcart: [(b) => S.handcart(b), 1800, [2.7, 1, 1.4]],
  kite: [(b) => S.kite(b, '#aa0000'), 250, [0.8, 1.4, 0.3]],
  tree: [(b) => S.tree(b), 2600, [4.5, 5.5, 4.5]],
};

describe('the kit', () => {
  for (const [name, [make, most, size]] of Object.entries(PARTS))
    it(`${name}: clean numbers, right size, faces outwards, within its budget`, () => {
      const b = new MeshBuilder(mulberry32(3));
      make(b);
      expect(b.triangles).toBeGreaterThan(8);
      expect(b.triangles).toBeLessThanOrEqual(most);
      let wrong = 0;
      let total = 0;
      for (const part of b.parts.values()) {
        const v = part.vertices;
        expect(v.every(Number.isFinite)).toBe(true);
        const lo = [Infinity, Infinity, Infinity];
        const hi = [-Infinity, -Infinity, -Infinity];
        for (let i = 0; i < v.length; i += STRIDE) {
          expect(Math.hypot(v[i + 3] as number, v[i + 4] as number, v[i + 5] as number)).toBeCloseTo(1, 3);
          for (let k = 0; k < 3; k++) {
            lo[k] = Math.min(lo[k] as number, v[i + k] as number);
            hi[k] = Math.max(hi[k] as number, v[i + k] as number);
          }
        }
        if (v.length > 0)
          for (let k = 0; k < 3; k++)
            expect((hi[k] as number) - (lo[k] as number), `size ${'xyz'[k]}`).toBeLessThanOrEqual(size[k] as number);
        for (let t = 0; t < part.indices.length; t += 3) {
          const [a, c, d] = [0, 1, 2].map((k) => (part.indices[t + k] as number) * STRIDE) as [number, number, number];
          const p = (o: number, k: number) => v[o + k] as number;
          const u = [0, 1, 2].map((k) => p(c, k) - p(a, k)) as [number, number, number];
          const w = [0, 1, 2].map((k) => p(d, k) - p(a, k)) as [number, number, number];
          const f = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]] as const;
          if (Math.hypot(...f) < 1e-9) continue;
          const n = [0, 1, 2].map((k) => p(a, 3 + k) + p(c, 3 + k) + p(d, 3 + k)) as [number, number, number];
          total++;
          if (f[0] * n[0] + f[1] * n[1] + f[2] * n[2] <= 0) wrong++;
        }
      }
      // Leaves are shaded softly on purpose, everything else must face where its normal points.
      if (name !== 'tree') expect(wrong / total).toBeLessThan(0.01);
    });
});

describe('packing', () => {
  it('keeps directions within four degrees', () => {
    const random = mulberry32(9);
    for (let i = 0; i < 500; i++) {
      const v = [random() - 0.5, random() - 0.5, random() - 0.5] as const;
      const l = Math.hypot(...v);
      const p = packDir(v[0] / l, v[1] / l, v[2] / l);
      expect(p).toBeGreaterThanOrEqual(-32768);
      expect(p).toBeLessThanOrEqual(32767);
      const d = unpackDir(p);
      expect((d[0] * v[0] + d[1] * v[1] + d[2] * v[2]) / l).toBeGreaterThan(Math.cos((4 * Math.PI) / 180));
    }
  });
  it('keeps positions within two millimetres and light within its steps', () => {
    const b = new MeshBuilder(mulberry32(1));
    b.at(3, 1, -20, () => F.jharokha(b, { w: 2.4 }));
    for (const raw of cut([b])) {
      const count = raw.vertices.length / STRIDE;
      const baked = new Float32Array(count * BAKE_STRIDE).fill(0.7);
      const c = pack(raw, baked);
      for (let i = 0; i < count; i++)
        for (let k = 0; k < 3; k++)
          expect(
            Math.abs((c.position[i * 4 + k] as number) * c.scale + (c.offset[k] as number) - (raw.vertices[i * STRIDE + k] as number)),
          ).toBeLessThan(0.002);
      expect(((c.light[0] as number) / 255) ** 2 * 4).toBeCloseTo(0.7, 1);
    }
  });
  it('cuts the street into pieces and loses no triangle', () => {
    const b = new MeshBuilder(mulberry32(1));
    b.at(0, 0, -30, () => b.box(1, 1, 60));
    const chunks = cut([b]).map((r) => packLive(r, liveLight()));
    expect(chunks.length).toBeGreaterThan(4);
    expect(chunks.reduce((n, c) => n + c.index.length / 3, 0)).toBe(b.triangles);
  });
});
