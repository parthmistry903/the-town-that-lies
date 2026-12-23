import { PerspectiveCamera } from 'three';
import { beforeEach, describe, expect, it } from 'vitest';
import { Look, type LookWish } from '../../../src/experience/camera/look.ts';
import { Rig, roomFor, type View, WIDE } from '../../../src/experience/camera/rig.ts';

const wish = (o: Partial<LookWish> = {}): LookWish => ({ keyX: 0, keyY: 0, by: 0, walking: false, backing: false, calm: false, ...o });
let look = new Look();
const run = (seconds: number, o: Partial<LookWish> = {}) => {
  for (let i = 0; i < seconds * 60; i++) look.update(1 / 60, wish(o));
};
beforeEach(() => {
  look = new Look();
});

describe('looking around', () => {
  it('turns while a key is held and stops softly at the widest view', () => {
    run(0.3, { keyX: 1 });
    expect(look.x).toBeGreaterThan(0.05);
    expect(look.x).toBeLessThan(0.4);
    run(4, { keyX: 1 });
    expect(look.x).toBeGreaterThan(0.98);
    expect(look.x).toBeLessThanOrEqual(1);
  });
  it('stays where it was put while the visitor stands still', () => {
    run(1, { keyX: -1 });
    run(1);
    const { x } = look;
    run(20);
    expect(look.x).toBeCloseTo(x, 2);
  });
  it('comes back gently when they walk on, and not while the key is held', () => {
    run(2, { keyX: 1 });
    run(3, { keyX: 1, walking: true });
    expect(look.x).toBeGreaterThan(0.95);
    run(0.6, { walking: true });
    expect(look.x).toBeGreaterThan(0.7);
    run(8, { walking: true });
    expect(look.x).toBeCloseTo(0, 2);
  });
  it('keeps the view of the ground behind while they back away', () => {
    run(2, { keyY: -1 });
    run(6, { walking: true, backing: true });
    expect(look.y).toBeLessThan(-0.95);
    run(8, { walking: true });
    expect(look.y).toBeCloseTo(0, 2);
  });
  it('is slower with reduced motion', () => {
    run(0.5, { keyX: 1 });
    const fast = look.x;
    look = new Look();
    run(0.5, { keyX: 1, calm: true });
    expect(look.x).toBeLessThan(fast * 0.7);
  });
});

describe('the camera', () => {
  const frame = (lookX: number, lookY: number, script = 0) => {
    const camera = new PerspectiveCamera(46, 16 / 9);
    const rig = new Rig(camera);
    rig.script.k = script;
    const view: View = {
      pose: { x: 0, z: -78, yaw: 0, speed: 0, raise: 0 },
      aimX: 0,
      aimY: 0,
      touch: false,
      lookUp: 0,
      calm: true,
      lookX,
      lookY,
      aside: false,
    };
    rig.update(1 / 60, 0, view);
    return { rig, at: camera.position.clone() };
  };
  it('never bends the path: walking keeps its heading while the view turns', () => {
    const plain = frame(0, 0);
    const turned = frame(1, 0);
    expect(turned.rig.heading).toBeCloseTo(plain.rig.heading);
    expect(plain.rig.yaw - turned.rig.yaw).toBeCloseTo(WIDE.turn);
  });
  it('rises and pulls back to look down, inside the walls', () => {
    const plain = frame(0, 0);
    const low = frame(1, -1);
    expect(low.at.y - plain.at.y).toBeGreaterThan(0.8);
    expect(low.at.z).toBeGreaterThan(plain.at.z + 0.8);
    expect(Math.abs(low.at.x)).toBeLessThanOrEqual(1.95);
  });
  it('ignores it during the crane shot and the ending', () => {
    const plain = frame(0, 0, 1);
    const turned = frame(1, 1, 1);
    expect(turned.at.distanceTo(plain.at)).toBeLessThan(1e-6);
    expect(turned.rig.yaw).toBeCloseTo(plain.rig.yaw);
  });
});

it('does not rise into the gate sign, the hanging resumes or over the garden wall', () => {
  expect(roomFor(-10, -4).low).toBeLessThan(0.01);
  expect(roomFor(-43.2, -40.6).low).toBeLessThan(0.01);
  expect(roomFor(-24.2, -20.3).low).toBeLessThan(0.01);
  expect(roomFor(-0.6, 5.4).low).toBe(1);
  expect(roomFor(-62, -56).low).toBe(1);
  // No jump on the way: the limits open and close softly
  for (let z = 0; z > -90; z -= 0.1) {
    const [a, b] = [roomFor(z, z + 6), roomFor(z - 0.1, z + 5.9)];
    for (const k of ['left', 'right', 'low'] as const) expect(Math.abs(a[k] - b[k])).toBeLessThan(0.2);
  }
});
