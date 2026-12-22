import { CatmullRomCurve3, Vector3 } from 'three';
import type { PlaceId } from './ids.ts';
import { PATH_POINTS, STAND } from './layout.ts';

/** The guided walk as a smooth curve, measured in metres from the start. */
const curve = new CatmullRomCurve3(
  PATH_POINTS.map(([x, z]) => new Vector3(x, 0, z)),
  false,
  'centripetal',
);
curve.arcLengthDivisions = 1000;
export const PATH_LENGTH = curve.getLength();

/** Position s metres along the walk. */
export const pathPoint = (s: number, out = new Vector3()): Vector3 => curve.getPointAt(Math.min(1, Math.max(0, s / PATH_LENGTH)), out);

const STEP = 0.2;
const table = Array.from({ length: Math.ceil(PATH_LENGTH / STEP) + 1 }, (_, i) => pathPoint(i * STEP));

/** How far along the walk is the closest point to (x, z)? Used when free walking hands back to the guided walk. */
export const nearestPathS = (x: number, z: number): number => {
  let best = 0;
  let bestD = Number.POSITIVE_INFINITY;
  for (let i = 0; i < table.length; i++) {
    const p = table[i] as Vector3;
    const d = (p.x - x) ** 2 + (p.z - z) ** 2;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return Math.min(PATH_LENGTH, best * STEP);
};

/** Distance along the walk of every stand. */
export const STAND_S = Object.fromEntries(
  (Object.keys(STAND) as PlaceId[]).map((id) => [id, nearestPathS(STAND[id][0], STAND[id][1])]),
) as Record<PlaceId, number>;
