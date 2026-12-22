import { describe, expect, it } from 'vitest';
import { mulberry32 } from '../../../src/shared/math.ts';
import { PUDDLES, WET_GLSL, wetness } from '../../../src/world/ground/puddles.ts';

describe('puddles', () => {
  it('are the same for the feet and for the eyes', () => {
    // The shader text is simple enough to run as JavaScript.
    const body = WET_GLSL.slice(WET_GLSL.indexOf('{') + 1, WET_GLSL.lastIndexOf('}')).replace(/float (\w+) =/g, 'let $1 =');
    const shader = new Function(
      'x',
      'z',
      `const { sin, max, pow } = Math; const smoothstep = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); }; ${body}`,
    ) as (x: number, z: number) => number;
    const random = mulberry32(4);
    for (let i = 0; i < 200; i++) {
      const x = (random() - 0.5) * 16;
      const z = 4 - random() * 98;
      expect(wetness(x, z)).toBeCloseTo(shader(x, z), 2);
    }
  });
  it('are really wet in the middle, and leave dry ground too', () => {
    for (const p of PUDDLES) expect(wetness(p.x, p.z)).toBeGreaterThan(0.9);
    let dry = 0;
    for (let z = 0; z > -95; z -= 0.5) if (wetness(-1.4, z) < 0.1) dry++;
    expect(dry).toBeGreaterThan(20);
  });
});
