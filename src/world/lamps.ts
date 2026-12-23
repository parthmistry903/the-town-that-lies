import type { LampLight } from '../shared/api.ts';
import type { V3 } from '../shared/layout.ts';

/** arm = enamel shade on an iron arm, bulb = bare bulb on a wire, glow = light without a lamp to see (a window, a stove). */
export type LampKind = 'arm' | 'bulb' | 'glow';
export interface Lamp {
  id: string;
  pos: V3;
  kind: LampKind;
  /** Linear RGB. */
  color: V3;
  /** Light at one metre. */
  power: number;
  /** For arms: the direction from the wall to the lamp, on the ground plane. */
  out?: readonly [x: number, z: number];
  /** Behind a closed door: only the bake sees it. */
  inside?: boolean;
  /** Length of the arm. */
  reach?: number;
}

// Paler than the bulbs look, or turmeric, rose and wood would all turn into the same orange.
const WARM: V3 = [1, 0.62, 0.3];
const DEEP: V3 = [1, 0.42, 0.14];
const PANE: V3 = [1, 0.68, 0.38];
const E = [1, 0] as const;
const W = [-1, 0] as const;
const S = [0, 1] as const;

/** Every light source of the street, once. The bake, the glow and lightAt() all read this list. */
export const LAMPS: readonly Lamp[] = [
  { id: 'gateL', pos: [-1.95, 3.3, -4.2], kind: 'arm', color: WARM, power: 4.5, out: S, reach: 0.5 },
  { id: 'gateR', pos: [1.95, 3.3, -4.2], kind: 'arm', color: WARM, power: 4.5, out: S, reach: 0.5 },
  { id: 'diyaW', pos: [-2.6, 1.5, -2.35], kind: 'glow', color: DEEP, power: 0.55 },
  { id: 'w1', pos: [-1.85, 3.3, -12.1], kind: 'arm', color: WARM, power: 7, out: E },
  { id: 'e2', pos: [1.85, 3.3, -14.2], kind: 'arm', color: WARM, power: 7, out: W },
  { id: 'house', pos: [3.35, 3.05, -24.5], kind: 'bulb', color: WARM, power: 9 },
  { id: 'houseBalconyA', pos: [3.1, 4.75, -22.7], kind: 'glow', color: PANE, power: 3.5 },
  { id: 'houseBalconyB', pos: [3.1, 4.75, -26.3], kind: 'glow', color: PANE, power: 3.5 },
  { id: 'teaCorner', pos: [-1.85, 3.4, -29.7], kind: 'arm', color: WARM, power: 5, out: E },
  { id: 'tea', pos: [-2.2, 2.2, -33.1], kind: 'bulb', color: WARM, power: 4.4 },
  { id: 'teaFace', pos: [-2.6, 1.6, -32.85], kind: 'glow', color: WARM, power: 1.5 },
  { id: 'stove', pos: [-2.9, 0.9, -34.6], kind: 'glow', color: DEEP, power: 2 },
  { id: 'e5', pos: [1.85, 3.4, -37.1], kind: 'arm', color: WARM, power: 6, out: W },
  { id: 'officeRoom', pos: [-4.6, 2.3, -41.0], kind: 'glow', color: PANE, power: 8 },
  { id: 'bench', pos: [1.85, 3.2, -44.5], kind: 'arm', color: WARM, power: 7, out: W },
  { id: 'w6', pos: [-1.85, 4.65, -49.6], kind: 'arm', color: WARM, power: 5, out: E },
  { id: 'stringA', pos: [-6.2, 4.3, -58.0], kind: 'glow', color: PANE, power: 3 },
  { id: 'stringB', pos: [2.6, 4.35, -59.8], kind: 'glow', color: PANE, power: 3.4 },
  { id: 'stringC', pos: [-0.3, 4.4, -65.8], kind: 'glow', color: PANE, power: 3 },
  { id: 'stringD', pos: [2.6, 4.35, -64.0], kind: 'glow', color: PANE, power: 2.6 },
  { id: 'c1', pos: [-8.0, 3.5, -59.0], kind: 'arm', color: WARM, power: 9, out: E },
  { id: 'c3', pos: [8.0, 3.5, -57.6], kind: 'arm', color: WARM, power: 9, out: W },
  { id: 'c2', pos: [-8.0, 3.5, -65.6], kind: 'arm', color: WARM, power: 9, out: E },
  { id: 'c4', pos: [8.0, 3.5, -62.8], kind: 'arm', color: WARM, power: 5, out: W },
  { id: 'cn', pos: [-3.3, 3.4, -69.1], kind: 'arm', color: WARM, power: 7, out: S },
  { id: 'post', pos: [6.15, 3.85, -69.05], kind: 'arm', color: WARM, power: 3, out: S, reach: 0.62 },
  { id: 'postFront', pos: [5.3, 3.35, -67.55], kind: 'arm', color: WARM, power: 10, out: S, reach: 2.1 },
  { id: 'postRack', pos: [5.35, 2.36, -70.1], kind: 'glow', color: PANE, power: 2.6 },
  { id: 'last', pos: [-1.5, 3.1, -76.5], kind: 'arm', color: DEEP, power: 2, out: E },
  { id: 'oil0', pos: [1.62, 0.62, -74.2], kind: 'glow', color: DEEP, power: 0.5 },
  { id: 'oil1', pos: [-1.62, 0.62, -78.4], kind: 'glow', color: DEEP, power: 0.5 },
  { id: 'oil2', pos: [1.62, 0.62, -82.0], kind: 'glow', color: DEEP, power: 0.5 },
  { id: 'oil3', pos: [-1.62, 0.62, -85.6], kind: 'glow', color: DEEP, power: 0.5 },
  { id: 'oil4', pos: [1.62, 0.62, -89.0], kind: 'glow', color: DEEP, power: 0.5 },
  { id: 'door', pos: [0, 3.35, -95.35], kind: 'arm', color: WARM, power: 7, out: S, reach: 0.62 },
  { id: 'desk', pos: [1.15, 1.72, -99.75], kind: 'glow', color: WARM, power: 5, inside: true },
  { id: 'room', pos: [-0.4, 2.75, -98.2], kind: 'glow', color: PANE, power: 4, inside: true },
];

export const LAMP_REACH = 10;

/** Light left over at a distance: 1 at one metre, 0 at LAMP_REACH. The 0.5 stops a wall right behind a lamp from turning white. */
export const lampFalloff = (d2: number): number => {
  const window = Math.max(0, 1 - (d2 / (LAMP_REACH * LAMP_REACH)) ** 2);
  return (window * window * 1.5) / (d2 + 0.5);
};

/** Scratch objects, so that asking for light every frame leaves no garbage. Copy what you want to keep. */
const color: [number, number, number] = [0, 0, 0];
const dir: [number, number, number] = [0, 1, 0];
const result: LampLight = { color, dir };

/** Warm light at a point, from every lamp that is already lit. gain(z) is 0 for a dark lamp and 1 for a lit one. */
export const lampLightAt = (x: number, y: number, z: number, gain: (lampZ: number) => number): LampLight => {
  color[0] = color[1] = color[2] = 0;
  dir[0] = dir[2] = 0;
  dir[1] = 1;
  let best = 0;
  for (const lamp of LAMPS) {
    if (lamp.inside) continue;
    const dx = lamp.pos[0] - x;
    const dy = lamp.pos[1] - y;
    const dz = lamp.pos[2] - z;
    const d2 = dx * dx + dy * dy + dz * dz;
    if (d2 >= LAMP_REACH * LAMP_REACH) continue;
    const light = lamp.power * lampFalloff(d2) * gain(lamp.pos[2]);
    color[0] += lamp.color[0] * light;
    color[1] += lamp.color[1] * light;
    color[2] += lamp.color[2] * light;
    if (light > best) {
      best = light;
      const d = Math.sqrt(d2) || 1;
      dir[0] = dx / d;
      dir[1] = dy / d;
      dir[2] = dz / d;
    }
  }
  return result;
};

/** A lamp wakes up over four metres of the sweep. */
export const lampGain = (lampZ: number, front: number): number => Math.min(1, Math.max(0, (lampZ - front) / 4));
