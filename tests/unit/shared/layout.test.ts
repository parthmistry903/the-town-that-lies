import { PerspectiveCamera, Vector3 } from 'three';
import { beforeEach, describe, expect, it } from 'vitest';
import { LIE_IDS, LIE_PLACE, type LieId, PLACE_IDS, type PlaceId } from '../../../src/shared/ids.ts';
import {
  canStand,
  DOOR_FOCUS,
  FOCUS,
  FOLLOW,
  fovFor,
  LOOK_UP_MAX,
  MOON_DIR,
  PLAYER,
  placeAt,
  SHOTS,
  STAND,
  type V3,
} from '../../../src/shared/layout.ts';
import { nearestPathS, PATH_LENGTH, pathPoint, STAND_S } from '../../../src/shared/path.ts';
import { BEAM, revealAt, setBeam } from '../../../src/shared/reveal.ts';

const v = (p: V3) => new Vector3(...p);
/** Where the flame is when the visitor stands at a place, turned to a target, lantern up. */
const flameAt = (place: PlaceId, target: Vector3): Vector3 => {
  const [x, z] = STAND[place];
  const yaw = Math.atan2(-(target.x - x), -(target.z - z));
  return v(PLAYER.lanternHigh)
    .applyAxisAngle(new Vector3(0, 1, 0), yaw)
    .add(new Vector3(x, 0, z));
};
const found = LIE_IDS.filter((id): id is Exclude<LieId, 'moon'> => id !== 'moon');

describe('the walk', () => {
  it('is about a hundred metres and never leaves the ground you can stand on', () => {
    expect(PATH_LENGTH).toBeGreaterThan(90);
    expect(PATH_LENGTH).toBeLessThan(115);
    for (let s = 0; s <= PATH_LENGTH; s += 0.1) {
      const p = pathPoint(s);
      expect(canStand(p.x, p.z), `s=${s.toFixed(1)} x=${p.x.toFixed(2)} z=${p.z.toFixed(2)}`).toBe(true);
    }
  });
  it('passes every stand, in walking order', () => {
    let last = -1;
    for (const id of PLACE_IDS) {
      const [x, z] = STAND[id];
      const p = pathPoint(STAND_S[id]);
      expect(Math.hypot(p.x - x, p.z - z), id).toBeLessThan(0.3);
      expect(STAND_S[id], id).toBeGreaterThan(last);
      last = STAND_S[id];
      expect(placeAt(x, z), id).toBe(id);
    }
  });
  it('finds its way back from free walking', () => {
    expect(nearestPathS(0, 1.2)).toBeLessThan(0.3);
    expect(nearestPathS(0, -92.2)).toBeGreaterThan(PATH_LENGTH - 0.5);
  });
});

describe('the lies', () => {
  beforeEach(() => setBeam(new Vector3(0, -100, 0), new Vector3(0, 0, -1), 0));
  it('can each be reached by the beam from their stand', () => {
    for (const id of found) {
      const target = v(FOCUS[id]);
      const flame = flameAt(LIE_PLACE[id] as PlaceId, target);
      const dir = target.clone().sub(flame);
      expect(dir.length(), id).toBeLessThan(BEAM.range * 0.8);
      setBeam(flame, dir.normalize(), 1);
      expect(revealAt(target), id).toBeGreaterThan(0.95);
    }
  });
  it('are never found by accident while looking at a neighbour', () => {
    for (const a of found)
      for (const b of found) {
        if (a === b || LIE_PLACE[a] !== LIE_PLACE[b]) continue;
        const target = v(FOCUS[a]);
        const flame = flameAt(LIE_PLACE[a] as PlaceId, target);
        setBeam(flame, target.clone().sub(flame).normalize(), 1);
        expect(revealAt(v(FOCUS[b])), `${a} also shows ${b}`).toBeLessThan(0.3);
      }
  });
  it('stay hidden while the lantern is down', () => {
    const target = v(FOCUS.heir);
    const flame = flameAt('house', target);
    setBeam(flame, target.clone().sub(flame).normalize(), 0);
    expect(revealAt(target)).toBe(0);
  });
});

describe('the pictures', () => {
  const inside = (cam: PerspectiveCamera, p: Vector3, label: string, edge = 0.96) => {
    const n = p.clone().project(cam);
    expect(Math.abs(n.x), `${label} x`).toBeLessThan(edge);
    expect(Math.abs(n.y), `${label} y`).toBeLessThan(edge);
    expect(n.z, `${label} depth`).toBeLessThan(1);
  };
  for (const [name, aspect] of [
    ['laptop', 16 / 9],
    ['tablet', 4 / 3],
    ['phone', 9 / 19.5],
  ] as const)
    it(`show the visitor and the subject on a ${name}`, () => {
      for (const id of PLACE_IDS) {
        const shot = SHOTS[id];
        const cam = new PerspectiveCamera(fovFor(shot.fov, aspect), aspect, 0.1, 200);
        cam.position.set(...shot.pos);
        cam.lookAt(v(shot.target));
        cam.updateMatrixWorld();
        const [x, z] = STAND[id];
        inside(cam, new Vector3(x, PLAYER.height * 0.6, z), `${id} visitor`);
        for (const lie of found.filter((l) => LIE_PLACE[l] === id)) inside(cam, v(FOCUS[lie]), `${id} ${lie}`);
        if (id === 'door') inside(cam, v(DOOR_FOCUS), 'door');
      }
    });
  it('are taken from inside the street, not from inside a wall', () => {
    for (const id of PLACE_IDS) {
      const [x, y, z] = SHOTS[id].pos;
      const half = z < -52 && z > -70 ? 8.6 : z < -70 ? 1.9 : 2.3;
      expect(Math.abs(x), id).toBeLessThanOrEqual(half);
      expect(y, id).toBeGreaterThan(1.5);
    }
  });
  it('hide the moon until the visitor looks up', () => {
    expect(v(MOON_DIR).length()).toBeCloseTo(1, 3);
    const up = (Math.asin(MOON_DIR[1]) * 180) / Math.PI;
    const pitch = (Math.atan2(FOLLOW.lookUp - FOLLOW.up, FOLLOW.back + FOLLOW.ahead) * 180) / Math.PI;
    const top = pitch + FOLLOW.fov / 2;
    expect(up).toBeGreaterThan(top + 2);
    expect(up).toBeLessThan(top + LOOK_UP_MAX - 2);
  });
});
