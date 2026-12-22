import { describe, expect, it } from 'vitest';
import { PLACE_IDS } from '../../../src/shared/ids.ts';
import { type Rect, SHOTS, STAND, WALK } from '../../../src/shared/layout.ts';
import { LAMPS, lampLightAt } from '../../../src/world/lamps.ts';
import { CLUTTER, footprint, LOTS } from '../../../src/world/lots.ts';

const overlap = (a: Rect, b: Rect) => a.minX < b.maxX && a.maxX > b.minX && a.minZ < b.maxZ && a.maxZ > b.minZ;
const distance = (r: Rect, x: number, z: number) => Math.hypot(Math.max(r.minX - x, 0, x - r.maxX), Math.max(r.minZ - z, 0, z - r.maxZ));

describe('the lots', () => {
  it('leave the walk free, with their steps', () => {
    for (const l of LOTS) for (const w of WALK) expect(overlap(footprint(l, true), w), l.id).toBe(false);
    for (const c of Object.values(CLUTTER)) for (const w of WALK) expect(overlap(c, w)).toBe(false);
  });
  it('keep 0.6 m away from every camera and from its view of the visitor', () => {
    for (const id of PLACE_IDS) {
      const [x, , z] = SHOTS[id].pos;
      const [sx, sz] = STAND[id];
      for (const l of LOTS)
        for (let t = 0; t <= 1; t += 0.05)
          expect(distance(footprint(l), x + (sx - x) * t, z + (sz - z) * t), `${id} and ${l.id}`).toBeGreaterThan(0.6);
    }
  });
  it('have unique names and seeds', () => {
    expect(new Set(LOTS.map((l) => l.id)).size).toBe(LOTS.length);
    expect(new Set(LOTS.map((l) => l.seed)).size).toBe(LOTS.length);
  });
  it('never put the same plaster on two neighbours', () => {
    for (const side of ['left', 'right'] as const) {
      const row = LOTS.filter((l) => l.side === side).sort((a, b) => b.to - a.to);
      for (let i = 1; i < row.length; i++) expect(row[i]?.palette, row[i]?.id).not.toBe(row[i - 1]?.palette);
    }
  });
});

describe('the lamps', () => {
  it('leave no dark stretch longer than nine metres before the last lane', () => {
    const zs = LAMPS.map((l) => l.pos[2]).sort((a, b) => b - a);
    for (let i = 1; i < zs.length; i++) if ((zs[i] as number) > -70) expect((zs[i - 1] as number) - (zs[i] as number)).toBeLessThan(9);
  });
  it('light a point close to a lamp more than one far away, and nothing while they are off', () => {
    const near = lampLightAt(1.8, 2.5, -15.8, () => 1).color[0];
    const far = lampLightAt(0, 0, -19.8, () => 1).color[0];
    expect(near).toBeGreaterThan(far * 3);
    expect(lampLightAt(1.8, 2.5, -15.8, () => 0).color[0]).toBe(0);
  });
});
