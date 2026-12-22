import { BoxGeometry, HemisphereLight, Mesh, MeshStandardMaterial, PlaneGeometry, PointLight } from 'three';
import type { CreateWorld, LampLight } from '../shared/api.ts';
import { applyReveal } from '../shared/reveal.ts';
import { COLOR } from '../shared/tokens.ts';

export const createWorld: CreateWorld = async ({ scene }) => {
  const grey = applyReveal(new MeshStandardMaterial({ color: '#77716a', roughness: 0.7 }), 'neutral');
  const floor = new Mesh(new PlaneGeometry(30, 120).rotateX(-Math.PI / 2), grey);
  floor.position.z = -45;
  floor.receiveShadow = true;
  const cube = new Mesh(new BoxGeometry(1, 1, 1), grey);
  cube.position.set(0, 0.5, -4);
  cube.castShadow = cube.receiveShadow = true;
  const lamp = new PointLight(COLOR.lamp, 12, 12, 1.8);
  lamp.position.set(1.6, 3, -2.5);
  scene.add(new HemisphereLight(COLOR.moonlight, '#1a120d', 0.55), floor, cube, lamp);
  const light: LampLight = { color: [0.6, 0.35, 0.15], dir: [0, 1, 0] };
  return {
    sections: [Promise.resolve()],
    loaded: 1,
    update() {},
    setLampFront() {},
    setDoor() {},
    wetness: () => 0.5,
    lightAt: () => light,
  };
};
