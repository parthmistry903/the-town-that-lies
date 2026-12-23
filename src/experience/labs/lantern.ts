import { HemisphereLight, Mesh, MeshStandardMaterial, PlaneGeometry, Vector3 } from 'three';
import type { CreateLab, PlayerPose } from '../../shared/api.ts';
import { applyReveal } from '../../shared/reveal.ts';
import { COLOR } from '../../shared/tokens.ts';
import { sampleLamps } from '../characters/lit.ts';
import { Visitor } from '../characters/visitor.ts';
import { createAim } from '../lantern/aim.ts';
import { Beam, type BeamWish } from '../lantern/beam.ts';
import { HANG, Lantern } from '../lantern/lantern.ts';

/** The visitor from behind, close up. Address: &yaw=0..360, &near=2.5, &pull=0..1, &still=1 */
export const createLab: CreateLab = ({ scene, camera, dev }) => {
  document.querySelector('#title')?.remove();
  const q = new URLSearchParams(location.search);
  const num = (k: string, d: number) => Number(q.get(k) ?? d);
  const ground = new Mesh(
    new PlaneGeometry(30, 30).rotateX(-Math.PI / 2),
    applyReveal(new MeshStandardMaterial({ color: '#4d4a47', roughness: 0.5 }), 'neutral'),
  );
  const wall = new Mesh(
    new PlaneGeometry(30, 8).translate(0, 4, -5),
    applyReveal(new MeshStandardMaterial({ color: '#7d5a45' }), 'neutral'),
  );
  ground.receiveShadow = wall.receiveShadow = true;
  scene.add(ground, wall, new HemisphereLight(COLOR.moonlight, '#1a120d', 0.5));
  const visitor = new Visitor();
  const lantern = new Lantern(visitor.lamp);
  const beam = new Beam('high');
  scene.add(visitor.group, lantern.swing, lantern.cone, beam.group);
  const angle = (num('yaw', 0) * Math.PI) / 180;
  const pose: PlayerPose = { x: 0, z: 0, yaw: angle, speed: num('speed', 0), raise: 0 };
  sampleLamps(visitor.lamp, { lightAt: () => ({ color: [1, 0.45, 0.11], dir: [0.6, 0.7, 0.38] }) }, 0, 0, 0);
  const near = num('near', 3);
  camera.position.set(0, num('eye', 1.5), near);
  camera.lookAt(0, num('look', 0.85), 0);
  let on = false;
  addEventListener('pointerdown', () => {
    on = !on;
  });
  const aim = createAim();
  aim.sky = true;
  aim.ray.set(-Math.sin(angle), -0.05, -Math.cos(angle)).normalize();
  const wish: BeamWish = { raise: false, byKey: false, touch: false, aimMoved: 0, aim, open: [], cameraYaw: 0, forced: null };
  const flame = new Vector3();
  const hook = new Vector3();
  const sense = { x: 1, z: 0, pull: num('pull', 0), still: num('still', 0), plain: num('plain', 0) };
  return {
    update(f) {
      if (dev.raise !== null) beam.setRaise(dev.raise);
      wish.raise = dev.raise === null ? on : dev.raise > 0;
      beam.update(f.dt, pose, wish, dev.raise !== null);
      flame.copy(beam.flame);
      visitor.group.worldToLocal(flame);
      visitor.update(f.dt, f.t, pose, flame, HANG);
      visitor.group.updateMatrixWorld();
      lantern.update(f.dt, f.t, visitor.group.localToWorld(hook.copy(visitor.tip)), beam.dir, pose.raise, sense, false);
      beam.follow(lantern.burn);
    },
  };
};
