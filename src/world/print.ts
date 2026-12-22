import type { RawChunk } from './kit/pack.ts';
import { LAMPS } from './lamps.ts';

/** Raise this when the way light is calculated changes. */
const BAKE_VERSION = 1;

/** A short fingerprint of everything the baked light depends on. */
export const fingerprint = (chunks: readonly RawChunk[]): string => {
  let a = 0x811c9dc5;
  let b = 0x01000193;
  const add = (n: number) => {
    a = Math.imul(a ^ n, 0x01000193);
    b = Math.imul(b ^ (n + 0x9e37), 0x85ebca6b);
  };
  add(BAKE_VERSION);
  for (const l of LAMPS) for (const n of [...l.pos, ...l.color, l.power]) add(Math.round(n * 256));
  for (const c of chunks) {
    add(c.slot);
    for (const n of c.vertices) add(Math.round(n * 256));
    for (const n of c.index) add(n);
  }
  return ((a >>> 0).toString(16) + (b >>> 0).toString(16)).padStart(16, '0');
};
