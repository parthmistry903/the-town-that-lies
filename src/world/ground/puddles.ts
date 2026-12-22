import type { PlaceId } from '../../shared/ids.ts';
import { SHOTS, type V3 } from '../../shared/layout.ts';
import { LAMPS } from '../lamps.ts';

export interface Puddle {
  x: number;
  z: number;
  rx: number;
  rz: number;
}

/** Where a bright thing at p shows in flat water, seen from the camera of a picture. */
const mirrorPoint = (from: V3, p: V3): [number, number] => {
  const t = from[1] / (from[1] + p[1]);
  return [from[0] + (p[0] - from[0]) * t, from[2] + (p[2] - from[2]) * t];
};
const lamp = (id: string): V3 => {
  const l = LAMPS.find((x) => x.id === id);
  if (!l) throw new Error(`No lamp ${id}`);
  return l.pos;
};

/** Every composed picture gets its reflection: these lights land in a puddle. */
const SHOWS: Readonly<Record<PlaceId, readonly V3[]>> = {
  gate: [lamp('e2'), lamp('w1')],
  house: [lamp('house'), lamp('houseBalconyA'), lamp('teaCorner')],
  tea: [lamp('tea')],
  office: [lamp('e5'), lamp('bench'), [-3.8, 2.2, -41]],
  bench: [lamp('bench'), lamp('w6')],
  chowk: [lamp('post'), lamp('c4'), lamp('cn'), lamp('door')],
  post: [lamp('post')],
  door: [lamp('door')],
};

const made: Puddle[] = [];
for (const id of Object.keys(SHOWS) as PlaceId[])
  SHOWS[id].forEach((p, i) => {
    const [x, z] = mirrorPoint(SHOTS[id].pos, p);
    made.push({ x, z, rx: 0.62 + (i % 2) * 0.2, rz: 1.25 - (i % 3) * 0.2 });
  });
// And some that are just there
made.push(
  // In front of the bench
  { x: 0.7, z: -44.2, rx: 0.85, rz: 1.15 },
  // One large sheet in front of the gate, wide enough for the whole sign from every first picture
  { x: 0, z: 1.45, rx: 2.15, rz: 2.2 },
  { x: 0, z: -91.2, rx: 1.6, rz: 2.2 },
  { x: 5.75, z: -66.75, rx: 1.35, rz: 0.72 },
  { x: 1.5, z: -22.35, rx: 0.95, rz: 0.75 },
  { x: -1.0, z: -17.6, rx: 0.6, rz: 1.1 },
  { x: -0.6, z: -47.6, rx: 0.8, rz: 1.0 },
  { x: 5.2, z: -61.5, rx: 1.5, rz: 0.8 },
  { x: -0.5, z: -79, rx: 0.7, rz: 1.4 },
);
export const PUDDLES: readonly Puddle[] = made;

/** How wet before the edge is drawn: above 1 deep inside a puddle, below 0 on dry stone. */
const depth = (x: number, z: number): number => {
  const ragged = Math.sin(x * 2.1 + Math.sin(z * 1.7) * 1.3) * 0.5 + Math.sin(z * 2.9 + Math.sin(x * 2.3 + 1) * 1.1) * 0.5;
  let w = Math.sin(x * 0.83 + Math.sin(z * 0.41) * 1.9 + 2) * Math.sin(z * 0.57 + Math.sin(x * 0.61) * 1.4) * 0.55 + ragged * 0.12 - 0.12;
  for (const p of PUDDLES) w = Math.max(w, 1 - (((x - p.x) / p.rx) ** 2 + ((z - p.z) / p.rz) ** 2) * 0.55 + ragged * 0.16);
  return w;
};

/** 0 dry .. 1 puddle. */
export const wetness = (x: number, z: number): number => {
  const t = Math.min(1, Math.max(0, (depth(x, z) - 0.02) / 0.6));
  return t * t * (3 - 2 * t);
};

/** The same thing as a small picture for the ground shader, so feet and eyes never disagree. */
export const WET_MAP = { minX: -9.6, minZ: -97.6, width: 19.2, length: 108.8, columns: 96, rows: 544 } as const;
/** Stored as a byte: -0.5 .. 1.5 */
export const wetPixels = (): Uint8Array => {
  const { minX, minZ, width, length, columns, rows } = WET_MAP;
  const out = new Uint8Array(columns * rows);
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < columns; i++) {
      const w = depth(minX + ((i + 0.5) / columns) * width, minZ + ((j + 0.5) / rows) * length);
      out[j * columns + i] = Math.round(Math.min(1, Math.max(0, (w + 0.5) / 2)) * 255);
    }
  return out;
};
export const WET_GLSL = /* glsl */ `
uniform sampler2D tWet;
// About 1 deep inside a puddle, 0 at its edge, below that dry
float groundDepth(float x, float z) {
  return texture2D(tWet, vec2((x + ${(-WET_MAP.minX).toFixed(1)}) / ${WET_MAP.width.toFixed(1)}, (z + ${(-WET_MAP.minZ).toFixed(1)}) / ${WET_MAP.length.toFixed(1)})).r * 2. - .5;
}
`;
