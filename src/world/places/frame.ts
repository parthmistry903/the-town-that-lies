import type { MeshBuilder } from '../kit/builder.ts';
import type { Lot } from '../lots.ts';

/** How far the upper floors of an ordinary house reach over its step. */
export const OVERHANG = 0.34;

/** Runs fn in the front frame of a lot: x right, y up, z out of the wall. x = 0 is the middle of the lot. */
export const onFront = (b: MeshBuilder, l: Lot, fn: () => void): void => {
  const mid = (l.from + l.to) / 2;
  if (l.side === 'left') b.at(l.front, 0, mid, fn, { y: Math.PI / 2 });
  else if (l.side === 'right') b.at(l.front, 0, mid, fn, { y: -Math.PI / 2 });
  else b.at(mid, 0, l.front, fn);
};

/** Turns a position along the street into the front frame's x. */
export const alongFront = (l: Lot, z: number): number => {
  const mid = (l.from + l.to) / 2;
  return l.side === 'left' ? mid - z : l.side === 'right' ? z - mid : z - mid;
};
