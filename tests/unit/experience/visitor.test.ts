import { Color } from 'three';
import { describe, expect, it } from 'vitest';
import { shawlGeometry, WOOL_COLOR } from '../../../src/experience/characters/visitor.ts';

describe('the shawl', () => {
  const at = shawlGeometry().getAttribute('position');
  /** Widest distance between two points of the cloth at a height, seen from behind. */
  const width = (from: number, to: number) => {
    let lo = 9;
    let hi = -9;
    for (let i = 0; i < at.count; i++) {
      const y = at.getY(i);
      if (y < from || y > to) continue;
      lo = Math.min(lo, at.getX(i));
      hi = Math.max(hi, at.getX(i));
    }
    return hi - lo;
  };
  it('is round on top, never pointed', () => {
    let top = 0;
    for (let i = 0; i < at.count; i++) top = Math.max(top, at.getY(i));
    expect(top).toBeLessThan(1.3);
    // Five centimetres below the top it is already as wide as a head.
    expect(width(top - 0.075, top - 0.03)).toBeGreaterThan(0.2);
  });
  it('is closed at the crown', () => expect(width(1.2495, 1.4)).toBeLessThan(0.03));
  it('is dark, clearly coloured cloth, never white', () => {
    const { s, l } = new Color(WOOL_COLOR).getHSL({ h: 0, s: 0, l: 0 });
    expect(s).toBeGreaterThan(0.4);
    expect(l).toBeLessThan(0.36);
  });
});
