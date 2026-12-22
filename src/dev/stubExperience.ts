import {
  Color,
  ConeGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PointLight,
  SphereGeometry,
  SpotLight,
  Vector3,
} from 'three';
import type { AppContext, CreateExperience, PlayerPose } from '../shared/api.ts';
import type { LieId, PlaceId } from '../shared/ids.ts';
import { DOOR_FOCUS, FOCUS, FOLLOW, fovFor, LOOK_UP_MAX, MOON_DIR, PLAYER, SHOTS, STAND } from '../shared/layout.ts';
import { applyReveal, BEAM, setBeam } from '../shared/reveal.ts';
import { COLOR } from '../shared/tokens.ts';

const AIM: Readonly<Record<PlaceId, LieId | 'door'>> = {
  gate: 'sign',
  house: 'heir',
  tea: 'coins',
  office: 'ink',
  bench: 'twins',
  chowk: 'street',
  post: 'face',
  door: 'door',
};
/** The moon has no place of its own. This is a good spot to look up from. */
const MOON_STAND = [0, -76] as const;

const up = new Vector3(0, 1, 0);

/** A fixed picture instead of Chat B's half: camera at the shot, a simple visitor at the stand, the beam on the aim. */
export const createExperience: CreateExperience = async (ctx: AppContext) => {
  const { scene, camera, dev } = ctx;
  const moon = dev.shot === 'moon';
  const place: PlaceId = dev.shot && dev.shot !== 'moon' ? dev.shot : 'gate';
  const [x, z] = moon ? MOON_STAND : STAND[place];
  const aim = dev.aim ?? AIM[place];
  const target =
    moon || aim === 'moon'
      ? new Vector3(...MOON_DIR).multiplyScalar(150).add(new Vector3(x, 1.5, z))
      : new Vector3(...(aim === 'door' ? DOOR_FOCUS : FOCUS[aim]));
  const yaw = Math.atan2(-(target.x - x), -(target.z - z));
  const raise = dev.raise ?? 1;
  const base = new Vector3(x, 0, z);
  const place3 = (p: readonly [number, number, number]) => new Vector3(...p).applyAxisAngle(up, yaw).add(base);
  const flamePos = place3(PLAYER.lanternLow).lerp(place3(PLAYER.lanternHigh), raise);
  const dir = moon || aim === 'moon' ? new Vector3(...MOON_DIR) : target.clone().sub(flamePos).normalize();
  setBeam(flamePos, dir, raise);

  const lime = new Color(COLOR.lime);
  const body = new Mesh(
    new ConeGeometry(0.3, PLAYER.height, 20, 1).translate(0, PLAYER.height / 2, 0),
    applyReveal(new MeshStandardMaterial({ color: '#4a3b30', roughness: 0.95 }), 'neutral'),
  );
  body.position.copy(base);
  body.castShadow = true;
  const flame = new Mesh(
    new SphereGeometry(0.05, 16, 12),
    new MeshBasicMaterial({ color: lime.clone().multiplyScalar(raise > 0.5 ? 7 : 3) }),
  );
  const glow = new PointLight(lime, 1.2, 4, 2);
  const spot = new SpotLight(lime, 85 * raise, BEAM.range * 1.3, BEAM.outer * 1.02, 0.55, 1.6);
  flame.position.copy(flamePos);
  glow.position.copy(flamePos);
  spot.position.copy(flamePos);
  spot.target.position.copy(flamePos).addScaledVector(dir, 5);
  spot.castShadow = true;
  spot.shadow.mapSize.setScalar(ctx.quality.get().tier === 'low' ? 512 : 1024);
  spot.shadow.camera.near = 0.2;
  spot.shadow.bias = -0.0006;
  spot.shadow.normalBias = 0.02;
  const group = new Group();
  group.add(body, flame, glow, spot, spot.target);
  scene.add(group);

  // For the colour check: the street alone, without a lantern
  if (new URLSearchParams(location.search).has('nolantern')) group.visible = false;

  const pose: PlayerPose = { x, z, yaw, speed: 0, raise };
  ctx.progress.set({ phase: 'play' });
  return {
    pose,
    begin() {},
    update() {
      if (moon) {
        camera.position.set(x, FOLLOW.up, z + FOLLOW.back);
        const pitch = Math.atan2(FOLLOW.lookUp - FOLLOW.up, FOLLOW.back + FOLLOW.ahead) + (LOOK_UP_MAX * Math.PI) / 180;
        camera.lookAt(x, FOLLOW.up + Math.tan(pitch) * 10, z + FOLLOW.back - 10);
      } else {
        camera.position.set(...SHOTS[place].pos);
        camera.lookAt(...SHOTS[place].target);
      }
      const fov = fovFor(moon ? FOLLOW.fov : SHOTS[place].fov, camera.aspect);
      if (camera.fov !== fov) {
        camera.fov = fov;
        camera.updateProjectionMatrix();
      }
    },
  };
};
