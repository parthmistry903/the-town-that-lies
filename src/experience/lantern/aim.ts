import type { PerspectiveCamera } from 'three';
import { Vector3 } from 'three';
import { BOARDS, CAST, DOOR, FOCUS, LANE_HALF, LAST_LANE_HALF, SQUARE, type V3 } from '../../shared/layout.ts';

/**
 * Where does the pointer point? Answered from the numbers of the map, without touching a single mesh.
 * The street is a few boxes of air. A ray that leaves the air has hit a wall.
 */
type Box = readonly [minX: number, maxX: number, minY: number, maxY: number, minZ: number, maxZ: number];
const AIR: readonly (readonly [minX: number, maxX: number, minZ: number, maxZ: number])[] = [
  [-LANE_HALF, LANE_HALF, SQUARE.maxZ, 40],
  [0, 4.2, -28.5, -20.5], // yard of the house for sale
  [-3.8, 0, -46, -38], // yard of the hiring office
  [-4.0, 0, -34.4, -31.8], // the tea stall's niche
  [SQUARE.minX, SQUARE.maxX, SQUARE.minZ, SQUARE.maxZ],
  [-LAST_LANE_HALF, LAST_LANE_HALF, DOOR.z, SQUARE.minZ],
];
/** Above the roofs there is only sky. */
const ROOF = 6.4;
const STEP = 0.15;
const REACH = 60;

const around = ([x, y, z]: V3, w: number, h: number, d: number): Box => [x - w, x + w, y - h, y + h, z - d, z + d];
const standing = ({ pos: [x, y, z] }: { pos: V3 }, height = 1.75): Box => [x - 0.34, x + 0.34, y, y + height, z - 0.34, z + 0.34];
/** Things that hang or stand in the air. Boards are a little larger than they are, so near is good enough. */
const THINGS: readonly Box[] = [
  around(BOARDS.gateSign.pos, 1.9, 0.85, 0.1),
  around(BOARDS.saleBoard.pos, 0.08, 0.45, 1.05),
  around(BOARDS.bigSheet.pos, 0.6, 0.8, 0.06),
  around(BOARDS.letter.pos, 0.2, 0.16, 0.05),
  around(FOCUS.coins, 0.32, 0.12, 0.8),
  standing(CAST.seller),
  standing(CAST.heir),
  standing(CAST.twinA, 1.3),
  standing(CAST.twinB, 1.3),
  standing(CAST.postman),
  [-4.8, -2.4, 0, 5, -62.2, -59.8], // bird tower
];

export interface Aim {
  /** The point under the pointer. Meaningless while sky is true. */
  point: Vector3;
  /** The view ray itself, and where it starts. */
  ray: Vector3;
  origin: Vector3;
  sky: boolean;
}
export const createAim = (): Aim => ({ point: new Vector3(), ray: new Vector3(0, 0, -1), origin: new Vector3(), sky: false });

const inAir = (x: number, z: number): boolean => {
  for (const r of AIR) if (x >= r[0] && x <= r[1] && z >= r[2] && z <= r[3]) return true;
  return false;
};

/** Distance along the ray to a box, or Infinity. */
const hitBox = (b: Box, o: Vector3, d: Vector3): number => {
  let near = 0;
  let far = REACH;
  for (let axis = 0; axis < 3; axis++) {
    const from = axis === 0 ? o.x : axis === 1 ? o.y : o.z;
    const dir = axis === 0 ? d.x : axis === 1 ? d.y : d.z;
    const lo = b[axis * 2] as number;
    const hi = b[axis * 2 + 1] as number;
    if (Math.abs(dir) < 1e-6) {
      if (from < lo || from > hi) return Number.POSITIVE_INFINITY;
      continue;
    }
    const a = (lo - from) / dir;
    const c = (hi - from) / dir;
    near = Math.max(near, Math.min(a, c));
    far = Math.min(far, Math.max(a, c));
  }
  return near < far ? near : Number.POSITIVE_INFINITY;
};

/** Follows a ray through the street and writes what it meets into out. */
export const castStreet = (origin: Vector3, out: Aim): Aim => {
  const d = out.ray;
  out.origin.copy(origin);
  let hit = Number.POSITIVE_INFINITY;
  for (const b of THINGS) hit = Math.min(hit, hitBox(b, origin, d));
  if (d.y < -1e-4) hit = Math.min(hit, -origin.y / d.y);
  const end = Math.min(hit, REACH);
  for (let t = 0.3; t < end; t += STEP) {
    if (inAir(origin.x + d.x * t, origin.z + d.z * t)) continue;
    hit = t;
    break;
  }
  out.sky = !Number.isFinite(hit) || origin.y + d.y * hit > ROOF;
  out.point.copy(origin).addScaledVector(d, Number.isFinite(hit) ? hit : REACH);
  return out;
};

export const aimFromCamera = (camera: PerspectiveCamera, x: number, y: number, out: Aim): Aim => {
  out.ray.set(x, y, 0.5).unproject(camera).sub(camera.position).normalize();
  return castStreet(camera.position, out);
};
