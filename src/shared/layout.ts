import type { CastId, LieId, PlaceId } from './ids.ts';

/**
 * The map. Metres. Y is up.
 * North = -Z = the way the visitor walks. East = +X = right. West = -X = left.
 * Yaw 0 looks north. Positive yaw turns left (three.js rotation.y): +PI/2 looks west, -PI/2 east, PI south.
 */
export type V3 = readonly [x: number, y: number, z: number];
export type V2 = readonly [x: number, z: number];
export interface Rect {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}
export interface Circle {
  x: number;
  z: number;
  r: number;
}

/** Inner faces of the lane walls sit at x = -LANE_HALF and x = +LANE_HALF. */
export const LANE_HALF = 2.6;
/** The last lane is a little tighter. */
export const LAST_LANE_HALF = 2.2;
/** The raised step in front of a house. It takes this much of the lane on each side. */
export const OTLA = { depth: 0.7, height: 0.45 } as const;
export const GATE_Z = -5;
export const SQUARE = { minX: -9, maxX: 9, minZ: -70, maxZ: -52 } as const;
export const DOOR = { x: 0, z: -96, width: 1.5, height: 2.5, sill: 0.45 } as const;

/**
 * Unit vector towards the moon: 24 degrees up, 6 degrees right of north, so it hangs over the end of the
 * street and no wall hides it. It is just above the picture until the visitor looks up. That is the secret.
 */
export const MOON_DIR: V3 = [0.0955, 0.4067, -0.9085];
/** The beam must point this close to the moon (degrees) to find it. */
export const MOON_ANGLE = 5;
/** How far the camera tilts up when the pointer reaches the top edge (degrees). */
export const LOOK_UP_MAX = 12;

export const PLAYER = {
  radius: 0.28,
  height: 1.25,
  walk: 3.0,
  run: 5.2,
  start: [0, 1.2] as V2,
  /** Lantern flame in the player's own space (x right, y up, z back). */
  lanternLow: [0.36, 0.78, -0.28] as V3,
  lanternHigh: [0.32, 1.5, -0.35] as V3,
} as const;

/** The player's centre may be anywhere inside the union of these. Walls and steps are already taken off. */
export const WALK: readonly Rect[] = [
  { minX: -1.7, maxX: 1.7, minZ: -52.2, maxZ: 2.5 }, // first and second lane
  { minX: 1.5, maxX: 3.1, minZ: -28.4, maxZ: -20.6 }, // in front of the house for sale
  { minX: -3.0, maxX: -1.5, minZ: -46.0, maxZ: -38.0 }, // in front of the hiring office
  { minX: -3.4, maxX: 3.4, minZ: -57.2, maxZ: -52.0 }, // way into the square
  { minX: -8.2, maxX: 8.2, minZ: -69.2, maxZ: -57.0 }, // the square
  { minX: -1.5, maxX: 1.5, minZ: -93.2, maxZ: -69.0 }, // last lane
];

/** Things standing inside the walkable area. */
export const BLOCK_CIRCLES: readonly Circle[] = [
  { x: 2.7, z: -22.6, r: 0.42 }, // seller
  { x: -3.6, z: -61.0, r: 1.75 }, // bird tower
  { x: 5.4, z: -68.6, r: 0.42 }, // postman
  { x: 3.5, z: -68.8, r: 0.38 }, // letter box
];
export const BLOCK_RECTS: readonly Rect[] = [
  { minX: 1.5, maxX: 2.6, minZ: -45.7, maxZ: -43.3 }, // bench
];

/** Where the visitor stands to see each place best. The guided walk stops here. */
export const STAND: Readonly<Record<PlaceId, V2>> = {
  gate: [0, -0.6],
  house: [1.0, -24.2],
  tea: [-0.35, -32.4],
  office: [0.2, -36.4],
  bench: [0.1, -43.2],
  chowk: [0.9, -55.6],
  post: [4.7, -65.4],
  door: [0, -92.2],
};

/** Walking into this distance of a stand counts as arriving at the place. */
export const PLACE_RADIUS: Readonly<Record<PlaceId, number>> = {
  gate: 3.5,
  house: 4.2,
  tea: 3.0,
  office: 2.8,
  bench: 2.8,
  chowk: 4.5,
  post: 4.2,
  door: 4.5,
};

/** The guided walk used by scroll, swipe and "walk for me". Stands must lie on it. */
export const PATH_POINTS: readonly V2[] = [
  [0, 1.2],
  [0, -0.6],
  [0, -6.5],
  [-0.45, -14],
  [0.25, -20.5],
  [1.0, -24.2],
  [0.3, -28.4],
  [-0.35, -32.4],
  [0.2, -36.4],
  [-0.15, -40.0],
  [0.1, -43.2],
  [0, -49.0],
  [0.9, -55.6],
  [2.0, -60.2],
  [4.7, -65.4],
  [3.0, -67.6],
  [0.7, -69.4],
  [0, -72.5],
  [0, -82],
  [0, -92.2],
];

/** The point the beam must rest on. The moon is a direction instead (see MOON_DIR). */
export const FOCUS: Readonly<Record<Exclude<LieId, 'moon'>, V3>> = {
  sign: [0, 3.35, -5.0],
  heir: [3.75, 1.35, -24.5],
  loan: [3.5, 1.7, -27.2],
  coins: [-2.35, 1.02, -33.1],
  ink: [0.55, 2.25, -40.0],
  twins: [2.05, 1.0, -44.5],
  street: [1.4, 0, -59.2],
  face: [5.4, 1.62, -68.6],
};
/** The last door. Resting the beam here starts the ending. */
export const DOOR_FOCUS: V3 = [0, 1.7, -96];

/** Where each person stands, and which way they look. y is the height of the floor under them. */
export const CAST: Readonly<Record<CastId, { pos: V3; yaw: number }>> = {
  seller: { pos: [2.7, 0, -22.6], yaw: Math.PI / 2 },
  heir: { pos: [3.75, 0.45, -24.5], yaw: Math.PI / 2 },
  teaSeller: { pos: [-3.3, 0, -33.1], yaw: -Math.PI / 2 },
  twinA: { pos: [2.05, 0.45, -43.95], yaw: Math.PI / 2 },
  twinB: { pos: [2.05, 0.45, -45.05], yaw: Math.PI / 2 },
  postman: { pos: [5.4, 0, -68.6], yaw: Math.PI },
};

/** Flat things that carry text. Chat A builds them; the words come from content/signs.ts. */
export const BOARDS = {
  gateSign: { pos: [0, 3.35, -4.8] as V3, yaw: Math.PI, w: 3.2, h: 1.1 },
  saleBoard: { pos: [4.1, 2.95, -22.6] as V3, yaw: Math.PI / 2, w: 1.9, h: 0.72 },
  bigSheet: { pos: [0.55, 2.25, -40.0] as V3, yaw: Math.PI, w: 0.9, h: 1.27 },
  letter: { pos: [4.82, 1.12, -68.35] as V3, yaw: Math.PI, w: 0.56, h: 0.395 },
  nameplate: { pos: [1.25, 2.05, -95.86] as V3, yaw: Math.PI, w: 0.9, h: 0.3 },
} as const;

export interface Shot {
  pos: V3;
  target: V3;
  /** Vertical field of view on a wide screen, in degrees. */
  fov: number;
}
/** The composed picture at each place. The camera blends towards it as the visitor gets near. */
export const SHOTS: Readonly<Record<PlaceId, Shot>> = {
  gate: { pos: [0, 2.5, 5.4], target: [0, 2.1, -5], fov: 46 },
  house: { pos: [-1.9, 2.35, -19.4], target: [3.0, 1.75, -25.2], fov: 46 },
  tea: { pos: [0.85, 2.25, -30.0], target: [-2.05, 1.02, -33.25], fov: 44 },
  office: { pos: [-0.9, 1.95, -31.8], target: [0.35, 1.95, -40], fov: 42 },
  bench: { pos: [-1.45, 1.9, -40.4], target: [1.62, 0.9, -44.5], fov: 44 },
  chowk: { pos: [0.4, 3.6, -49.9], target: [0.9, 0.35, -60.5], fov: 48 },
  post: { pos: [6.3, 1.9, -61.9], target: [4.95, 1.4, -68.8], fov: 36 },
  door: { pos: [0, 2.1, -86.8], target: [0, 1.65, -96], fov: 42 },
};

/** The camera between places: behind the visitor, always looking north. */
export const FOLLOW = { back: 6, up: 2.35, ahead: 4.5, lookUp: 1.3, fov: 46 } as const;

/** Tall screens need a wider lens, or the picture loses its sides. */
export const fovFor = (fov: number, aspect: number, minHorizontal = 40): number => {
  const half = Math.tan((minHorizontal * Math.PI) / 360) / aspect;
  return Math.min(76, Math.max(fov, (Math.atan(half) * 360) / Math.PI));
};

const inRect = (r: Rect, x: number, z: number, pad = 0): boolean =>
  x >= r.minX - pad && x <= r.maxX + pad && z >= r.minZ - pad && z <= r.maxZ + pad;

/** May the player's centre be here? */
export const canStand = (x: number, z: number): boolean =>
  WALK.some((r) => inRect(r, x, z)) &&
  !BLOCK_CIRCLES.some((c) => Math.hypot(x - c.x, z - c.z) < c.r + PLAYER.radius) &&
  !BLOCK_RECTS.some((r) => inRect(r, x, z, PLAYER.radius));

/** The nearest place the visitor is inside of, or null. */
export const placeAt = (x: number, z: number): PlaceId | null => {
  let best: PlaceId | null = null;
  let bestRatio = 1;
  for (const id of Object.keys(STAND) as PlaceId[]) {
    const [sx, sz] = STAND[id];
    const ratio = Math.hypot(x - sx, z - sz) / PLACE_RADIUS[id];
    if (ratio < bestRatio) {
      best = id;
      bestRatio = ratio;
    }
  }
  return best;
};
