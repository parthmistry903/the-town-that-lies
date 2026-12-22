import { describe, expect, it } from 'vitest';
import { mulberry32 } from '../../../src/shared/math.ts';
import { PUDDLES, WET_MAP, wetness, wetPixels } from '../../../src/world/ground/puddles.ts';

describe('puddles', () => {
  it('are the same for the feet and for the eyes', () => {
    // Read the picture the way the graphics card does: smoothly between four pixels
    const map = wetPixels();
    const { minX, minZ, width, length, columns, rows } = WET_MAP;
    const seen = (x: number, z: number) => {
      const u = ((x - minX) / width) * columns - 0.5;
      const v = ((z - minZ) / length) * rows - 0.5;
      const [i, j] = [Math.floor(u), Math.floor(v)];
      const at = (a: number, b: number) => map[b * columns + a] as number;
      const [f, g] = [u - i, v - j];
      const raw = (at(i, j) * (1 - f) + at(i + 1, j) * f) * (1 - g) + (at(i, j + 1) * (1 - f) + at(i + 1, j + 1) * f) * g;
      const t = Math.min(1, Math.max(0, ((raw / 255) * 2 - 0.5 - 0.02) / 0.6));
      return t * t * (3 - 2 * t);
    };
    const random = mulberry32(4);
    for (let i = 0; i < 200; i++) {
      const x = (random() - 0.5) * 16;
      const z = 4 - random() * 98;
      expect(Math.abs(wetness(x, z) - seen(x, z))).toBeLessThan(0.08);
    }
  });
  it('are really wet in the middle, and leave dry ground too', () => {
    for (const p of PUDDLES) expect(wetness(p.x, p.z)).toBeGreaterThan(0.9);
    let dry = 0;
    for (let z = 0; z > -95; z -= 0.5) if (wetness(-1.4, z) < 0.1) dry++;
    expect(dry).toBeGreaterThan(20);
  });
});
