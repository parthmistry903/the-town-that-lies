import { type Mesh, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { ArmPart, COLORS, jacketGeometry } from '../../../src/experience/characters/figure.ts';
import { POLE } from '../../../src/experience/characters/pole.ts';
import { somebodyGeometry } from '../../../src/experience/characters/somebody.ts';
import { Visitor } from '../../../src/experience/characters/visitor.ts';
import { HANG } from '../../../src/experience/lantern/lantern.ts';
import type { PlayerPose } from '../../../src/shared/api.ts';
import { PLAYER } from '../../../src/shared/layout.ts';

const stand = (raise: number, speed = 0) => {
  const visitor = new Visitor();
  const pose: PlayerPose = { x: 0, z: 0, yaw: 0, speed, raise };
  const flame = new Vector3(...PLAYER.lanternLow).lerp(new Vector3(...PLAYER.lanternHigh), raise);
  for (let i = 0; i < 40; i++) visitor.update(speed ? 0.016 : 0, i * 0.016, pose, flame, HANG);
  visitor.group.updateMatrixWorld(true);
  return visitor;
};
const points = (mesh: Mesh): Vector3[] => {
  const at = mesh.geometry.getAttribute('position');
  return Array.from({ length: at.count }, (_, i) => new Vector3().fromBufferAttribute(at, i).applyMatrix4(mesh.matrixWorld));
};
const nearest = (all: readonly Vector3[], to: Vector3): number => Math.min(...all.map((p) => p.distanceTo(to)));

describe('the visitor', () => {
  for (const [name, raise, speed] of [
    ['low', 0, 0],
    ['raised', 1, 0],
    ['walking', 0, 3],
  ] as const) {
    const { parts } = stand(raise, speed);
    it(`has two whole arms, lantern ${name}`, () => {
      for (const [sleeve, forearm, hand] of [
        [...parts.arms.left, parts.hands[0]],
        [...parts.arms.right, parts.hands[1]],
      ] as [Mesh, Mesh, Mesh][]) {
        // Begins inside the jacket, goes on without a gap, ends in the hand
        const cloth = points(sleeve);
        const skin = points(forearm);
        expect(Math.min(...cloth.map((p) => Math.abs(p.x)))).toBeLessThan(0.17);
        expect(nearest(skin, cloth.at(-1) as Vector3)).toBeLessThan(0.05);
        expect(nearest(skin, hand.getWorldPosition(new Vector3()))).toBeLessThan(0.05);
      }
    });
    it(`holds the pole, and the pole never runs through the body, lantern ${name}`, () => {
      // In the pole's own space the hand sits on its axis, where the leather is
      const hand = parts.pole.worldToLocal(parts.hands[1].getWorldPosition(new Vector3()));
      expect(Math.hypot(hand.x, hand.z)).toBeLessThan(0.01);
      expect(hand.y).toBeGreaterThan(0.38);
      expect(hand.y).toBeLessThan(0.7);
      // Widest part of the body, jacket and folds included: 0.24 to the side, 0.2 to the back
      for (let y = 0; y <= POLE; y += 0.02) {
        const p = parts.pole.localToWorld(new Vector3(0, y, 0));
        if (p.y < 1.2) expect((p.x / 0.24) ** 2 + (p.z / 0.2) ** 2, `${y}`).toBeGreaterThan(1);
      }
    });
  }
  it('walks on two separate legs', () => {
    const { parts } = stand(0, 3);
    const [a, b] = parts.legs;
    expect(parts.legs).toHaveLength(2);
    expect(a?.rotation.x).toBeCloseTo(-(b?.rotation.x ?? 0), 1);
    expect(Math.abs(a?.rotation.x ?? 0)).toBeGreaterThan(0.02);
  });
  it('wears a jacket that is open in front', () => {
    const at = jacketGeometry().getAttribute('position');
    for (let i = 0; i < at.count; i++) if (at.getZ(i) < -0.05) expect(Math.abs(at.getX(i))).toBeGreaterThan(0.02);
    expect(COLORS.denim).not.toBe(COLORS.jeans);
  });
});

it('an arm keeps real numbers in every pose', () => {
  for (const wrist of [new Vector3(0.17, 0.74, 0), new Vector3(2, 2, 2), new Vector3(0.163, 0.3, 0)])
    for (const kind of ['sleeve', 'forearm'] as const) {
      const arm = new ArmPart(kind);
      arm.lay(new Vector3(0.163, 0.738, 0), wrist, new Vector3(0.3, -0.7, 0.4));
      expect(Array.from(arm.geometry.getAttribute('position').array).every(Number.isFinite)).toBe(true);
    }
});

it('other visitors are dressed like him, with few triangles', () => {
  const shape = somebodyGeometry();
  expect(shape.getAttribute('position').count / 3).toBeLessThan(6000);
  const where = Array.from(shape.getAttribute('aJacket').array);
  expect(where).toContain(1);
  expect(where).toContain(0);
  // Raised, their lantern goes up by as much as mine
  expect(Math.max(...Array.from(shape.getAttribute('aUp').array))).toBeGreaterThan(0.6);
});
