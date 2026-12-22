import type { Rect } from '../shared/layout.ts';
import { DOOR, LANE_HALF, LAST_LANE_HALF, OTLA } from '../shared/layout.ts';
import { COLOR } from '../shared/tokens.ts';

/** left and right line the lane, end closes it and faces south. */
export type Side = 'left' | 'right' | 'end';
export type Plaster = 'turmeric' | 'indigo' | 'rose' | 'cream' | 'terracotta' | 'lime';
export type Feature = 'columns' | 'balcony' | 'lattice' | 'awning' | 'shut' | 'otla' | 'washing' | 'lowWall' | 'niche' | 'counter' | 'arch';

export interface Lot {
  id: string;
  side: Side;
  /** Along the lane: z for left and right, x for end. from < to. */
  from: number;
  to: number;
  /** Where the front wall stands: x for left and right, z for end. */
  front: number;
  depth: number;
  floors: number;
  height: number;
  palette: Plaster;
  seed: number;
  /** How far the top leans into the lane, in metres. */
  lean: number;
  features: readonly Feature[];
}

export const PLASTER: Readonly<Record<Plaster, string>> = {
  turmeric: COLOR.plasterTurmeric,
  // A little more violet than the token: warm light on it must not turn green
  indigo: '#38467A',
  rose: COLOR.plasterRose,
  cream: COLOR.plasterCream,
  terracotta: COLOR.terracotta,
  lime: '#D6CFC0',
};

type Row = [string, Side, number, number, number, number, number, Plaster, number, number, Feature[]];
const L = LANE_HALF;
const N = LAST_LANE_HALF;
// id, side, from, to, front, floors, height, plaster, lean, depth, features
const ROWS: readonly Row[] = [
  // Outside the gate: two quiet flanks that frame the first picture.
  ['W0', 'left', -4.4, 8, -L, 2, 6.2, 'cream', 0, 4, ['shut']],
  ['E0', 'right', -4.4, 8, L, 2, 5.6, 'terracotta', 0, 4, ['shut']],
  // First lane
  ['W1', 'left', -13, -6, -L, 3, 8.9, 'indigo', 0.14, 6, ['otla', 'columns', 'balcony']],
  ['E1', 'right', -13, -6, L, 3, 9.3, 'rose', 0.12, 6, ['otla', 'columns', 'lattice']],
  ['W2', 'left', -20, -13, -L, 2, 6.7, 'rose', 0.05, 6, ['otla', 'lattice']],
  ['E2', 'right', -20, -13, L, 2, 6.3, 'cream', 0.06, 6, ['otla', 'columns', 'balcony']],
  ['W3', 'left', -29, -20, -L, 1, 1.5, 'cream', 0, 0.35, ['lowWall']],
  ['HOUSE', 'right', -28.5, -20.5, 4.2, 3, 7.6, 'turmeric', 0, 6, ['otla', 'columns', 'balcony', 'lattice']],
  // Second lane
  ['TEA', 'left', -37, -29, -L, 2, 6.6, 'terracotta', 0.06, 5, ['niche', 'awning', 'balcony']],
  ['E4', 'right', -36, -29, L, 3, 9.0, 'indigo', 0.12, 6, ['otla', 'lattice']],
  ['E5', 'right', -43, -36, L, 2, 6.4, 'cream', 0.05, 6, ['otla', 'balcony', 'washing']],
  ['OFFICE', 'left', -47, -37, -3.8, 2, 7.2, 'cream', 0, 5, ['otla', 'counter']],
  ['E6', 'right', -52, -43, L, 3, 8.6, 'rose', 0.1, 6, ['otla', 'lattice']],
  ['W6', 'left', -52, -47, -L, 3, 8.8, 'indigo', 0.1, 6, ['otla', 'shut']],
  // The square
  ['C1', 'left', -61, -52, -9, 3, 9.2, 'rose', 0, 6, ['otla', 'columns', 'balcony']],
  ['C2', 'left', -70, -61, -9, 3, 8.4, 'turmeric', 0, 6, ['otla', 'columns', 'lattice']],
  ['C3', 'right', -61, -52, 9, 3, 8.8, 'cream', 0, 6, ['otla', 'columns', 'lattice']],
  ['C4', 'right', -70, -61, 9, 3, 9.4, 'indigo', 0, 6, ['otla', 'columns', 'balcony']],
  ['CN', 'end', -9, -N, -70, 2, 6.0, 'terracotta', 0, 5, ['otla', 'columns', 'balcony']],
  ['POST', 'end', 3, 9, -70, 2, 6.2, 'terracotta', 0, 5, ['arch', 'otla']],
  // The last lane, shut and dark
  ['L1', 'left', -78, -70, -N, 2, 5.9, 'rose', 0.05, 4, ['otla', 'shut']],
  ['L2', 'right', -78, -70, N, 2, 5.5, 'turmeric', 0.04, 0.8, ['shut', 'otla']],
  ['L3', 'left', -87, -78, -N, 2, 5.6, 'terracotta', 0.05, 4, ['otla', 'shut']],
  ['L4', 'right', -86, -78, N, 2, 5.3, 'indigo', 0.04, 4, ['otla', 'shut']],
  ['L5', 'left', -95, -87, -N, 2, 5.4, 'indigo', 0.03, 4, ['otla', 'shut', 'columns']],
  ['L6', 'right', -95, -86, N, 2, 5.1, 'cream', 0.03, 4, ['otla', 'shut']],
  ['DOOR', 'end', -3, 3, DOOR.z, 1, 4.9, 'lime', 0, 5, []],
];

export const LOTS: readonly Lot[] = ROWS.map(([id, side, from, to, front, floors, height, palette, lean, depth, features], i) => ({
  id,
  side,
  from,
  to,
  front,
  floors,
  height,
  palette,
  lean,
  depth,
  features,
  seed: 1000 + i * 77,
}));

export const lot = (id: string): Lot => {
  const found = LOTS.find((l) => l.id === id);
  if (!found) throw new Error(`No lot ${id}`);
  return found;
};

/** The ground a building covers. With its raised step when asked. */
export const footprint = (l: Lot, withOtla = false): Rect => {
  const step = withOtla && l.features.includes('otla') ? OTLA.depth : 0;
  if (l.side === 'left') return { minX: l.front - l.depth, maxX: l.front + step, minZ: l.from, maxZ: l.to };
  if (l.side === 'right') return { minX: l.front - step, maxX: l.front + l.depth, minZ: l.from, maxZ: l.to };
  return { minX: l.from, maxX: l.to, minZ: l.front - l.depth, maxZ: l.front + step };
};

/** Corners of the square, filled with a cart, sacks and a ladder. Too low to hide anything, too full to walk into. */
export const CLUTTER: Readonly<Record<'CS1' | 'CS2', Rect>> = {
  CS1: { minX: -8.6, maxX: -4.2, minZ: -56.6, maxZ: -52.2 },
  CS2: { minX: 4.2, maxX: 8.6, minZ: -56.6, maxZ: -52.2 },
};
