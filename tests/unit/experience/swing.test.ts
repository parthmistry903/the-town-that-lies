import { type PointLight, type SpotLight, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { lampUniforms } from '../../../src/experience/characters/lit.ts';
import { Visitor } from '../../../src/experience/characters/visitor.ts';
import { createAim } from '../../../src/experience/lantern/aim.ts';
import { Beam, type BeamWish } from '../../../src/experience/lantern/beam.ts';
import { HANG, Lantern } from '../../../src/experience/lantern/lantern.ts';
import type { PlayerPose } from '../../../src/shared/api.ts';
import { FOCUS, STAND } from '../../../src/shared/layout.ts';
import { revealAt, revealUniforms } from '../../../src/shared/reveal.ts';

const sense = { x: 0, z: 0, pull: 0, still: 0, plain: 0 };

/** The same few lines the street runs in every frame. */
const walkAbout = (calm = false) => {
  const visitor = new Visitor();
  const lantern = new Lantern(lampUniforms());
  const beam = new Beam('low');
  const pose: PlayerPose = { x: STAND.post[0], z: STAND.post[1], yaw: 0, speed: 0, raise: 0 };
  const flame = new Vector3();
  const hook = new Vector3();
  const spot = beam.group.children.find((o) => (o as SpotLight).isSpotLight) as SpotLight;
  const glow = beam.group.children.find((o) => (o as PointLight).isPointLight) as PointLight;
  let t = 0;
  const run = (seconds: number, speed: number, raise: boolean, each?: () => void) => {
    const wish: BeamWish = {
      raise,
      byKey: false,
      touch: false,
      aimMoved: 0,
      aim: createAim(),
      open: [],
      cameraYaw: 0,
      forced: raise ? 'face' : null,
    };
    for (let i = 0; i < seconds * 60; i++) {
      t += 1 / 60;
      pose.speed = speed;
      pose.z -= speed / 60;
      beam.update(1 / 60, pose, wish);
      flame.copy(beam.flame).sub(new Vector3(pose.x, 0, pose.z));
      visitor.update(1 / 60, t, pose, flame, HANG);
      hook.copy(visitor.tip).add(new Vector3(pose.x, 0, pose.z));
      lantern.update(1 / 60, t, hook, beam.dir, pose.raise, sense, calm);
      beam.follow(lantern.burn);
      each?.();
    }
  };
  /** How far the flame hangs from straight below the hook. */
  const off = () => Math.hypot(lantern.burn.x - hook.x, lantern.burn.z - hook.z);
  return { run, off, lantern, spot, glow, beam, pose };
};

describe('the swinging lantern', () => {
  it('swings when he walks and comes to rest when he stops', () => {
    const w = walkAbout();
    let most = 0;
    w.run(2, 3, false, () => {
      most = Math.max(most, w.off());
    });
    expect(most).toBeGreaterThan(0.02);
    expect(most).toBeLessThan(0.2);
    w.run(4, 0, false);
    expect(w.off()).toBeLessThan(0.006);
  });

  it('carries its light with it', () => {
    const w = walkAbout();
    w.run(1, 3, false, () => {
      expect(w.spot.position.distanceTo(w.lantern.burn)).toBeLessThan(1e-6);
      expect(w.glow.position.distanceTo(w.lantern.burn)).toBeLessThan(1e-6);
    });
  });

  it('never changes what is lit and found, and the beam rests on the letter', () => {
    const w = walkAbout();
    const face = new Vector3(...FOCUS.face);
    w.run(0.4, 3, false);
    w.pose.z = STAND.post[1];
    w.run(2, 0, true, () => expect(revealUniforms.uLanternPos.value.distanceTo(w.beam.flame)).toBe(0));
    expect(revealAt(face)).toBeGreaterThan(0.9);
    const from = w.spot.position.clone();
    let shake = 0;
    w.run(1, 0, true, () => {
      shake = Math.max(shake, w.spot.position.distanceTo(from));
    });
    expect(shake).toBeLessThan(0.01);
  });

  it('hardly swings with reduced motion', () => {
    let most = 0;
    const w = walkAbout(true);
    w.run(3, 3, false, () => {
      most = Math.max(most, w.off());
    });
    expect(most).toBeLessThan(0.015);
  });
});
