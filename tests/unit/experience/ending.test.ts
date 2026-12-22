import { PerspectiveCamera } from 'three';
import { describe, expect, it } from 'vitest';
import { Rig } from '../../../src/experience/camera/rig.ts';
import { ENDING, Ending } from '../../../src/experience/ending.ts';
import type { World } from '../../../src/shared/api.ts';
import { DOOR, STAND } from '../../../src/shared/layout.ts';

const play = (again: boolean) => {
  const log: [number, string][] = [];
  let t = 0;
  const note = (what: string) => log.push([Math.round(t * 10) / 10, what]);
  const doors: number[] = [];
  const world = { setDoor: (k: number) => doors.push(k) } as unknown as World;
  const end = new Ending({
    hush: () => note('hush'),
    melody: () => note('melody'),
    creak: () => note('creak'),
    say: (l) => note(l),
    stage: (s) => note(s),
    lower: () => note('lower'),
  });
  const rig = new Rig(new PerspectiveCamera(42, 1.6));
  end.start(STAND.door[1], again);
  let lift = 0;
  let last = end.z;
  let done = false;
  while (!done && t < 30) {
    t += 1 / 60;
    done = end.update(1 / 60, world, rig);
    lift = Math.max(lift, end.lift);
    expect(Math.abs(end.z - last)).toBeLessThan(0.05);
    last = end.z;
  }
  return { log, t, doors, z: last, lift, rig };
};

describe('the last door', () => {
  it('is silent first, then plays, then opens, then lets you in', () => {
    const { log, t, doors, z, lift, rig } = play(false);
    expect(log.map(([, w]) => w)).toEqual(['hush', 'tested', 'melody', 'opening', 'creak', 'lower', 'opening', 'entered']);
    expect(log.find(([, w]) => w === 'melody')?.[0]).toBeCloseTo(ENDING.silence, 0);
    expect(t).toBeGreaterThan(12);
    expect(t).toBeLessThan(13);
    expect(doors.at(-1)).toBe(1);
    expect(doors.every((d, i) => i === 0 || d >= (doors[i - 1] as number))).toBe(true);
    // Up the steps and inside
    expect(z).toBeLessThan(DOOR.z - 0.5);
    expect(lift).toBeCloseTo(DOOR.sill, 2);
    expect(rig.script.k).toBe(0);
  });
  it('is quick the second time', () => {
    const { log, t } = play(true);
    expect(t).toBeLessThan(4);
    expect(log.map(([, w]) => w)).toEqual(['lower', 'opening', 'entered']);
  });
});
