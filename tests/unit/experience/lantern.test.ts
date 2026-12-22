import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { keepInside, wantedView } from '../../../src/experience/camera/rig.ts';
import { aimFromCamera, castStreet, createAim } from '../../../src/experience/lantern/aim.ts';
import { Beam, type BeamWish, flameAt, type Target } from '../../../src/experience/lantern/beam.ts';
import { LIE_IDS, LIE_PLACE, type LieId, PLACE_IDS, type PlaceId } from '../../../src/shared/ids.ts';
import { DOOR_FOCUS, FOCUS, fovFor, SHOTS, STAND } from '../../../src/shared/layout.ts';
import { revealAt } from '../../../src/shared/reveal.ts';

const cast = (from: [number, number, number], to: [number, number, number]) => {
  const aim = createAim();
  const o = new Vector3(...from);
  aim.ray
    .set(...to)
    .sub(o)
    .normalize();
  return castStreet(o, aim);
};
const pose = (place: PlaceId, yaw = 0) => ({ x: STAND[place][0], z: STAND[place][1], yaw, speed: 0, raise: 0 });
const wish = (o: Partial<BeamWish>): BeamWish => ({
  raise: true,
  byKey: false,
  touch: false,
  aimMoved: 0,
  aim: createAim(),
  open: [],
  cameraYaw: 0,
  forced: null,
  ...o,
});
const cameraAt = (place: PlaceId, aspect = 16 / 9) => {
  const s = SHOTS[place];
  const cam = new PerspectiveCamera(fovFor(s.fov, aspect), aspect, 0.1, 200);
  cam.position.set(...s.pos);
  cam.lookAt(...s.target);
  cam.updateMatrixWorld();
  return cam;
};

describe('the ray through the street', () => {
  it('meets the ground, the walls and the end', () => {
    const ground = cast([0, 2, 0], [0, 0, -4]);
    expect(ground.sky).toBe(false);
    expect(ground.point.y).toBeCloseTo(0);
    expect(cast([0, 2, -10], [2.6, 2, -12]).point.x).toBeCloseTo(2.6, 0);
    expect(cast([0, 2, -90], [0, 1.7, -96]).point.z).toBeCloseTo(-96, 0);
  });
  it('knows the sky', () => expect(cast([0, 2, -20], [0, 12, -40]).sky).toBe(true));
});

describe('pointing at a lie on the screen', () => {
  const targets = [...LIE_IDS.filter((l) => l !== 'moon'), 'door'] as Exclude<Target, 'moon'>[];
  for (const aspect of [16 / 9, 9 / 19.5])
    it(`lights it (${aspect > 1 ? 'laptop' : 'phone'})`, () => {
      for (const id of targets) {
        const place = id === 'door' ? 'door' : (LIE_PLACE[id as LieId] as PlaceId);
        const goal = new Vector3(...(id === 'door' ? DOOR_FOCUS : FOCUS[id]));
        const cam = cameraAt(place, aspect);
        const s = goal.clone().project(cam);
        const beam = new Beam('low');
        const body = pose(place);
        const w = wish({ aim: aimFromCamera(cam, s.x, s.y, createAim()) });
        for (let i = 0; i < 90; i++) {
          beam.update(1 / 60, body, w);
          body.yaw = beam.face ?? body.yaw;
        }
        expect(revealAt(goal), id).toBeGreaterThan(0.9);
      }
    });
});

describe('help', () => {
  const settle = (w: BeamWish, place: PlaceId) => {
    const beam = new Beam('low');
    const body = pose(place);
    for (let i = 0; i < 180; i++) {
      beam.update(1 / 60, body, w);
      body.yaw = beam.face ?? body.yaw;
    }
    return beam;
  };
  it('turns the lantern to the nearest hidden thing for keyboards, at every place', () => {
    for (const id of LIE_IDS) {
      const place = LIE_PLACE[id];
      if (!place || id === 'moon') continue;
      const cam = cameraAt(place);
      const d = cam.getWorldDirection(new Vector3());
      settle(wish({ byKey: true, aimMoved: 5, open: [id, 'moon'], cameraYaw: Math.atan2(-d.x, -d.z) }), place);
      expect(revealAt(new Vector3(...FOCUS[id])), id).toBeGreaterThan(0.95);
    }
  });
  it('looks up when nothing is hidden down here, but not at the last door', () => {
    expect(settle(wish({ byKey: true, aimMoved: 5, open: ['moon'] }), 'gate').lookUp).toBeGreaterThan(0.5);
    const atDoor = settle(wish({ byKey: true, aimMoved: 5, open: ['moon', 'door'] }), 'door');
    expect(atDoor.lookUp).toBe(0);
    expect(revealAt(new Vector3(...DOOR_FOCUS))).toBeGreaterThan(0.95);
  });
  it('pulls the light towards a lie near the finger', () => {
    const body = pose('gate');
    const flame = flameAt({ ...body, raise: 1 }, new Vector3());
    const goal = new Vector3(...FOCUS.sign);
    const off = goal
      .clone()
      .sub(flame)
      .normalize()
      .applyAxisAngle(new Vector3(0, 1, 0), 0.14);
    const aim = { point: new Vector3(), ray: off, origin: new Vector3(), sky: true };
    const angle = (touch: boolean) => settle(wish({ touch, aim, open: ['sign'] }), 'gate').dir.angleTo(goal.clone().sub(flame).normalize());
    expect(angle(true)).toBeLessThan(angle(false) * 0.7);
  });
});

describe('the camera', () => {
  it('stands in the composed picture at every place, almost', () => {
    const at = new Vector3();
    const to = new Vector3();
    for (const id of PLACE_IDS) {
      wantedView(...STAND[id], at, to);
      expect(at.distanceTo(new Vector3(...SHOTS[id].pos)), id).toBeLessThan(2.3);
    }
  });
  it('stays out of the walls and never jumps', () => {
    const at = new Vector3();
    const to = new Vector3();
    const last = new Vector3();
    for (let z = 1.2; z > -92; z -= 0.05) {
      wantedView(0, z, at, to);
      if (z < 1.2) expect(at.distanceTo(last), `z ${z}`).toBeLessThan(0.4);
      last.copy(at);
      keepInside(at);
      expect(Math.abs(at.x)).toBeLessThanOrEqual(7.5);
    }
  });
});
