import { describe, expect, it } from 'vitest';
import type { Intent } from '../../../src/experience/input/input.ts';
import { nextPlace, Walker } from '../../../src/experience/walk/walker.ts';
import { PLACE_IDS, type PlaceId } from '../../../src/shared/ids.ts';
import { canStand, PLACE_RADIUS, PLAYER, STAND } from '../../../src/shared/layout.ts';
import { mulberry32 } from '../../../src/shared/math.ts';
import { nearestPathS, PATH_LENGTH, pathPoint } from '../../../src/shared/path.ts';

const DT = 1 / 60;
const make = () => {
  const places: (PlaceId | null)[] = [];
  let steps = 0;
  const w = new Walker({ step: () => steps++, place: (id) => places.push(id) });
  return { w, places, steps: () => steps };
};
const want = (o: Partial<Intent> = {}): Intent => ({
  move: { x: 0, z: 0 },
  along: 0,
  aim: { x: 0, y: 0 },
  aimMoved: 9,
  look: { x: 0, y: 0 },
  lookBy: 0,
  raise: false,
  byKey: false,
  run: false,
  touch: false,
  ...o,
});

describe('free walking', () => {
  it('reaches 3 m/s quickly and stops quickly', () => {
    const { w } = make();
    for (let i = 0; i < 60; i++) w.update(DT, want({ move: { x: 0, z: -1 } }), 0, null);
    const z = w.pose.z;
    w.update(DT, want({ move: { x: 0, z: -1 } }), 0, null);
    expect((z - w.pose.z) / DT).toBeCloseTo(PLAYER.walk, 1);
    const at = w.pose.z;
    for (let i = 0; i < 30; i++) w.update(DT, want(), 0, null);
    expect(at - w.pose.z).toBeLessThan(0.3);
    expect(w.pose.speed).toBe(0);
  });
  it('keeps its direction while the camera turns', () => {
    const { w } = make();
    for (let i = 0; i < 90; i++) w.update(DT, want({ move: { x: 0, z: -1 } }), i / 60, null);
    expect(Math.abs(w.pose.x)).toBeLessThan(0.001);
  });
  it('goes where the camera looks when a key goes down', () => {
    const { w } = make();
    w.put(0, -60);
    for (let i = 0; i < 30; i++) w.update(DT, want({ move: { x: 0, z: -1 } }), Math.PI / 2, null);
    expect(w.pose.x).toBeLessThan(-0.8);
    expect(w.pose.z).toBeCloseTo(-60, 3);
  });
  it('never leaves the ground, however hard you push', () => {
    const { w } = make();
    const r = mulberry32(5);
    for (let k = 0; k < 120; k++) {
      const a = r() * Math.PI * 2;
      const [x, z] = STAND[PLACE_IDS[k % 8] as PlaceId];
      if (k % 5 === 0) w.put(x, z);
      const i = want({ move: { x: Math.sin(a), z: Math.cos(a) }, run: true });
      for (let f = 0; f < 60; f++) {
        w.update(1 / 20, i, 0, null);
        if (!canStand(w.pose.x, w.pose.z)) throw new Error(`outside at ${w.pose.x} ${w.pose.z}`);
      }
      w.update(DT, want(), 0, null);
    }
  });
  it('slides along a wall', () => {
    const { w } = make();
    for (let i = 0; i < 120; i++) w.update(DT, want({ move: { x: Math.SQRT1_2, z: -Math.SQRT1_2 } }), 0, null);
    expect(w.pose.x).toBeGreaterThan(1.6);
    expect(w.pose.z).toBeLessThan(-2.5);
  });
});

describe('the guided walk', () => {
  it('visits all eight places in order, with footsteps', () => {
    const { w, places, steps } = make();
    w.put(...PLAYER.start);
    for (let i = 0; i < 60 * 60 && w.pose.z > -92.1; i++) w.update(DT, want({ along: 0.06 }), 0, null);
    expect(w.pose.z).toBeLessThan(-92);
    expect([...new Set(places.filter((p) => p))]).toEqual([...PLACE_IDS]);
    expect(places.filter((p) => p)).toHaveLength(8);
    expect(steps()).toBeGreaterThan(PATH_LENGTH / 0.9);
  });
  it('never walks faster than 5 m/s and never overshoots the ends', () => {
    const { w } = make();
    let top = 0;
    for (let i = 0; i < 300; i++) {
      const z = w.pose.z;
      w.update(DT, want({ along: 3 }), 0, null);
      top = Math.max(top, Math.abs(z - w.pose.z) / DT);
    }
    expect(top).toBeLessThan(5.3);
    for (let i = 0; i < 3000; i++) w.update(DT, want({ along: -3 }), 0, null);
    expect(w.pose.z).toBeCloseTo(1.2, 1);
  });
  it('is harder to scroll past a stand', () => {
    const { w } = make();
    w.put(...STAND.tea);
    const s = nearestPathS(w.pose.x, w.pose.z);
    w.update(DT, want({ along: 0.6 }), 0, null);
    for (let i = 0; i < 200; i++) w.update(DT, want(), 0, null);
    expect(nearestPathS(w.pose.x, w.pose.z) - s).toBeLessThan(0.55);
  });
  it('takes a free walker back without a jump, around the bird tower', () => {
    for (const [x, z] of [
      [-7.5, -61],
      [8, -68],
      [-8, -58],
      [3, -27],
      [-2.9, -45],
    ] as const) {
      const { w } = make();
      w.put(x, z);
      let last = { ...w.pose };
      for (let i = 0; i < 75; i++) {
        w.update(DT, want({ along: i === 0 ? 0.02 : 0 }), 0, null);
        expect(Math.hypot(w.pose.x - last.x, w.pose.z - last.z), `${x} ${z}`).toBeLessThan(0.45);
        last = { ...w.pose };
      }
      const p = pathPoint(nearestPathS(last.x, last.z));
      expect(Math.hypot(p.x - last.x, p.z - last.z), `${x} ${z}`).toBeLessThan(0.15);
    }
  });
});

describe('arriving', () => {
  it('a long scroll stops at a place that still hides something, once', () => {
    const w = new Walker({ step() {}, place() {}, hidden: (id) => id === 'house' });
    w.put(0, -15);
    let still = 0;
    for (let i = 0; i < 60 * 8; i++) {
      w.update(DT, want({ along: 0.08 }), 0, null);
      if (Math.hypot(w.pose.x - STAND.house[0], w.pose.z - STAND.house[1]) < 0.3) still++;
    }
    expect(still / 60).toBeGreaterThan(0.8);
    expect(still / 60).toBeLessThan(2);
    expect(w.pose.z).toBeLessThan(-32);
  });
});

describe('places', () => {
  it('do not flicker at the edge', () => {
    const [x, z] = STAND.gate;
    const r = PLACE_RADIUS.gate;
    expect(nextPlace(null, x, z - r - 0.1)).toBeNull();
    expect(nextPlace('gate', x, z - r - 0.1)).toBe('gate');
    expect(nextPlace('gate', x, z - r - 0.5)).toBeNull();
  });
});
