import {
  BoxGeometry,
  HemisphereLight,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  SpotLight,
  TorusGeometry,
  Vector3,
} from 'three';
import type { CreateLab } from '../../shared/api.ts';
import { applyReveal, BEAM, markMesh, revealUniforms, setBeam } from '../../shared/reveal.ts';
import { COLOR } from '../../shared/tokens.ts';
import { truthLine } from '../../world/materials/truth.ts';

/** The effect on its own. Hold the mouse button to raise. A white truth card in the middle checks the lime. */
export const createLab: CreateLab = ({ scene, camera, dev }) => {
  camera.position.set(0, 2.2, 7);
  camera.lookAt(0, 1, -2);
  const std = (color: string) => new MeshStandardMaterial({ color, roughness: 0.7 });
  const floor = new Mesh(new PlaneGeometry(14, 24).rotateX(-Math.PI / 2), applyReveal(std('#6a5a4a'), 'neutral'));
  const wall = new Mesh(new BoxGeometry(14, 6, 0.4), applyReveal(std('#7d5a45'), 'neutral'));
  wall.position.set(0, 3, -5);
  floor.receiveShadow = wall.receiveShadow = true;
  const lie = markMesh(new Mesh(new BoxGeometry(0.8, 1.8, 0.8), applyReveal(std('#a3271c'), 'lie')), 'lie');
  lie.position.set(-1.1, 0.9, -1.5);
  const ico = markMesh(new Mesh(new IcosahedronGeometry(0.6, 1), applyReveal(std('#dfe8c8'), 'truth')), 'truth');
  ico.position.set(1.1, 0.9, -1.5);
  const card = markMesh(new Mesh(new PlaneGeometry(0.7, 0.7), applyReveal(std('#ffffff'), 'truth')), 'truth');
  card.position.set(0, 1.1, -1.5);
  const line = new Mesh(new TorusGeometry(0.25, 0.012, 6, 40), truthLine());
  line.position.set(0, 1.85, -1.5);
  const chain = markMesh(new InstancedMesh(new TorusGeometry(0.13, 0.04, 8, 16), applyReveal(std('#9aa0aa'), 'truth'), 12), 'truth');
  const m = new Matrix4();
  for (let i = 0; i < 12; i++) chain.setMatrixAt(i, m.makeTranslation(-1.6 + i * 0.29, 2.3, -1.5));
  scene.add(floor, wall, lie, ico, card, line, chain, new HemisphereLight(COLOR.moonlight, '#1a120d', 0.5));

  const from = new Vector3(0.2, 1.5, 4.2);
  const dir = new Vector3(0, 1.1, -1.5).sub(from).normalize();
  const spot = new SpotLight(COLOR.lime, 1, BEAM.range * 1.3, BEAM.outer * 1.02, 0.55, 1.6);
  spot.position.copy(from);
  spot.target.position.copy(from).addScaledVector(dir, 5);
  spot.castShadow = true;
  spot.shadow.mapSize.setScalar(1024);
  spot.shadow.bias = -0.0006;
  scene.add(spot, spot.target);

  let on = false;
  addEventListener('pointerdown', () => {
    on = true;
  });
  addEventListener('pointerup', () => {
    on = false;
  });
  const pulse = new URLSearchParams(location.search).get('pulse');
  if (pulse) revealUniforms.uPulse.value.set(0, 1, -5, Number(pulse));
  return {
    update() {
      const raise = dev.raise ?? (on ? 1 : 0);
      setBeam(from, dir, raise);
      spot.intensity = 66 * raise;
    },
  };
};
