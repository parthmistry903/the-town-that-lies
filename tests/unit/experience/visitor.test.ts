import { Color, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { CLOTH_COLOR, figureGeometry, hoodieGeometry, Sleeve } from '../../../src/experience/characters/visitor.ts';

describe('the hoodie', () => {
  const at = hoodieGeometry().getAttribute('position');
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
    const { s, l } = new Color(CLOTH_COLOR).getHSL({ h: 0, s: 0, l: 0 });
    expect(s).toBeGreaterThan(0.4);
    expect(l).toBeLessThan(0.36);
  });
});

describe('the sleeve', () => {
  const shoulder = new Vector3(0.175, 0.755, 0);
  for (const [pose, wrist] of [
    ['low', new Vector3(0.5, 0.62, -0.02)],
    ['raised', new Vector3(0.5, 1.1, -0.15)],
  ] as const)
    it(`reaches from inside the shoulder to the hand, lantern ${pose}`, () => {
      const sleeve = new Sleeve();
      sleeve.lay(shoulder, wrist, new Vector3(0.35, -0.75, 0.4));
      const at = sleeve.geometry.getAttribute('position');
      const p = new Vector3();
      let start = 9;
      let end = 9;
      for (let i = 0; i < at.count; i++) {
        p.fromBufferAttribute(at, i);
        expect(Number.isFinite(p.x + p.y + p.z)).toBe(true);
        start = Math.min(start, p.distanceTo(shoulder));
        end = Math.min(end, p.distanceTo(wrist));
      }
      expect(start).toBeLessThan(0.11);
      expect(end).toBeLessThan(0.03);
    });
});

it('other visitors are the same person with few triangles', () => {
  const shape = figureGeometry();
  expect((shape.getIndex()?.count ?? 0) / 3).toBeLessThan(3500);
});
