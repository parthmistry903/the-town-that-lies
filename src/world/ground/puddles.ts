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
  gate: [lamp('gateL'), lamp('gateR'), lamp('e2'), lamp('w1')],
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
  { x: 1.5, z: -22.35, rx: 0.95, rz: 0.75 },
  { x: 0.7, z: 0.2, rx: 0.9, rz: 0.6 },
  { x: -1.0, z: -17.6, rx: 0.6, rz: 1.1 },
  { x: -0.6, z: -47.6, rx: 0.8, rz: 1.0 },
  { x: 5.2, z: -61.5, rx: 1.5, rz: 0.8 },
  { x: -0.5, z: -79, rx: 0.7, rz: 1.4 },
);
export const PUDDLES: readonly Puddle[] = made;

const n = (v: number) => {
  const s = v.toFixed(3);
  return s.includes('.') ? s : `${s}.`;
};
/**
 * The one formula for "how wet is it here", 0..1. Written once as shader text; the test runs the same text as
 * JavaScript and compares it with wetness() below, so feet and eyes never disagree.
 */
const RAGGED = 'sin(x * 2.1 + sin(z * 1.7) * 1.3) * .5 + sin(z * 2.9 + sin(x * 2.3 + 1.) * 1.1) * .5';
const BROAD = 'sin(x * .83 + sin(z * .41) * 1.9 + 2.) * sin(z * .57 + sin(x * .61) * 1.4)';
export const WET_GLSL = /* glsl */ `
float groundWet(float x, float z) {
  float ragged = ${RAGGED};
  float w = ${BROAD} * .55 + ragged * .12 - .12;
  ${PUDDLES.map((p) => `w = max(w, 1. - (pow((x - (${n(p.x)})) / ${n(p.rx)}, 2.) + pow((z - (${n(p.z)})) / ${n(p.rz)}, 2.)) * .55 + ragged * .16);`).join('\n  ')}
  return smoothstep(.02, .62, w);
}
`;

export const wetness = (x: number, z: number): number => {
  const ragged = Math.sin(x * 2.1 + Math.sin(z * 1.7) * 1.3) * 0.5 + Math.sin(z * 2.9 + Math.sin(x * 2.3 + 1) * 1.1) * 0.5;
  let w = Math.sin(x * 0.83 + Math.sin(z * 0.41) * 1.9 + 2) * Math.sin(z * 0.57 + Math.sin(x * 0.61) * 1.4) * 0.55 + ragged * 0.12 - 0.12;
  for (const p of PUDDLES) w = Math.max(w, 1 - (((x - p.x) / p.rx) ** 2 + ((z - p.z) / p.rz) ** 2) * 0.55 + ragged * 0.16);
  const t = Math.min(1, Math.max(0, (w - 0.02) / 0.6));
  return t * t * (3 - 2 * t);
};
