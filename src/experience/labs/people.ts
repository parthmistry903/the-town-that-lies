import { HemisphereLight, Mesh, MeshStandardMaterial, PlaneGeometry, SpotLight, Vector3 } from 'three';
import type { CreateLab } from '../../shared/api.ts';
import type { CastId } from '../../shared/ids.ts';
import { CAST } from '../../shared/layout.ts';
import { applyReveal, BEAM, setBeam } from '../../shared/reveal.ts';
import { COLOR } from '../../shared/tokens.ts';
import { Cast } from '../characters/cast.ts';

/** Everyone in one row, facing you. &who=seller shows one person close up. &raise=1 for the truth. &turn=degrees */
export const createLab: CreateLab = ({ scene, camera, dev }) => {
  document.querySelector('#title')?.remove();
  const q = new URLSearchParams(location.search);
  const who = q.get('who') as CastId | null;
  const turn = (Number(q.get('turn') ?? 0) * Math.PI) / 180;
  const ground = new Mesh(
    new PlaneGeometry(30, 30).rotateX(-Math.PI / 2),
    applyReveal(new MeshStandardMaterial({ color: '#4d4a47', roughness: 0.5 }), 'neutral'),
  );
  const wall = new Mesh(
    new PlaneGeometry(30, 8).translate(0, 4, -3),
    applyReveal(new MeshStandardMaterial({ color: '#7d5a45' }), 'neutral'),
  );
  ground.receiveShadow = wall.receiveShadow = true;
  scene.add(ground, wall, new HemisphereLight(COLOR.moonlight, '#1a120d', 0.5));
  const light = { lightAt: () => ({ color: [1, 0.45, 0.11] as const, dir: [0.55, 0.62, 0.56] as const }) };
  const cast = new Cast(light, false, who ? [who] : null);
  const ids: readonly CastId[] = who ? [who] : ['seller', 'heir', 'teaSeller', 'twinA', 'twinB', 'postman'];
  const middle = (ids.length - 1) / 2;
  const seated = (id: CastId) => id.startsWith('twin');
  for (const child of cast.group.children) {
    // Move everyone from the street into the row.
    const id = ids.find((i) => child.position.distanceTo(new Vector3(...CAST[i].pos)) < 0.45);
    if (!id) {
      child.visible = false;
      continue;
    }
    child.position.set((ids.indexOf(id) - middle) * 1.05, seated(id) ? 0.45 : 0, 0);
    child.rotation.y = Math.PI + turn;
  }
  scene.add(cast.group);
  const near = Number(q.get('near') ?? (who ? 2.6 : 6));
  camera.position.set(0, 1.35, near);
  camera.lookAt(0, who ? 0.9 : 0.8, 0);
  const from = new Vector3(0, 1.5, who ? near + 1.6 : 6.4);
  const dir = new Vector3(0, 0.95, 0).sub(from).normalize();
  const raise = dev.raise ?? 0;
  const spot = new SpotLight(COLOR.lime, 66 * raise * (who ? 0.6 : 1.6), BEAM.range * 1.3, BEAM.outer * 1.02, 0.55, 1.6);
  spot.position.copy(from);
  spot.target.position.copy(from).addScaledVector(dir, 5);
  spot.castShadow = true;
  scene.add(spot, spot.target);
  setBeam(from, dir, raise);
  if (raise > 0.5) cast.heirFound();
  return { update: (f) => cast.update(f.dt, f.t, q.has('look') ? Number(q.get('look')) : 0.3, 3) };
};
