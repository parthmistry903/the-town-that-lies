import { COLOR } from '../../shared/tokens.ts';
import type { MeshBuilder } from '../kit/builder.ts';
import * as F from '../kit/facade.ts';
import { pot, sack } from '../kit/street.ts';
import { type Lot, PLASTER } from '../lots.ts';
import { MAT } from '../materials/ids.ts';
import { OVERHANG, onFront } from './frame.ts';

const SHUTTER = ['#6E3426', '#35437A', '#7A5626', '#5B2A3C', '#4A5468'] as const;
const WOOD = [COLOR.woodMid, '#4A2E1E', '#62402A', '#3F2A20'] as const;

const pick = <T>(b: MeshBuilder, list: readonly T[]): T => list[Math.floor(b.random() * list.length)] as T;

/** Two slopes of tiles. The eave is detailed, the part nobody sees up close is coarse. */
export const roof = (b: MeshBuilder, w: number, y: number, z: number, depth: number, color: string = COLOR.terracotta): void => {
  const eave = 0.95;
  const pitch = 0.42;
  const back = Math.max(0.6, depth / 2 - eave * 0.4);
  b.at(0, y - 0.02, z - eave + 0.42, () => F.tileRoof(b, { w: w + 0.24, d: eave, rise: eave * pitch, color }));
  b.at(0, y + eave * pitch - 0.02, z - eave + 0.42 - back, () => {
    F.tileRoof(b, { w: w + 0.2, d: back + 0.05, rise: back * pitch, color, tile: 0.62, row: 1.1, sag: 0.1 });
    b.paint(MAT.tile, color, 0.1);
    b.plane([w / 2 + 0.1, back * pitch, 0], [-w - 0.2, 0, 0], [0, -back * pitch, -back], 1.4);
  });
  // Gable triangles, plain boards
  b.paint(MAT.wood, COLOR.woodDark, 0.1);
  const top = y + (eave + back) * pitch - 0.08;
  const zr = z - eave + 0.42 - back;
  for (const s of [-1, 1]) {
    const x = (s * w) / 2;
    const p = [b.vertex(x, y, z, s, 0, 0), b.vertex(x, y, 2 * zr - z, s, 0, 0), b.vertex(x, top, zr, s, 0, 0)] as const;
    if (s > 0) b.tri(p[0], p[1], p[2]);
    else b.tri(p[0], p[2], p[1]);
  }
};

export interface Ground {
  w: number;
  /** Height of the ground floor. */
  h: number;
  color: string;
  wood: string;
  trim: string;
}

/**
 * A complete ordinary front from the numbers of its lot. The seed decides everything the lot does not say.
 * Shops give their own ground floor and get the ordinary rooms above it.
 */
export const house = (b: MeshBuilder, l: Lot, shop?: (g: Ground) => void): void => {
  const w = l.to - l.from;
  const has = (f: Lot['features'][number]) => l.features.includes(f);
  const shut = has('shut');
  const ground = 3.02 + (b.random() - 0.5) * 0.24;
  const upper = (l.height - ground) / Math.max(1, l.floors - 1);
  const step = has('otla') ? 0.45 : 0.05;
  const over = l.floors > 1 && has('otla') ? OVERHANG : 0;
  const color = PLASTER[l.palette];
  const trim = pick(b, SHUTTER);
  const wood = pick(b, WOOD);

  /** A door on one side, windows on the other. */
  const groundFloor = () => {
    const flip = b.random() < 0.5 ? -1 : 1;
    const doorW = 1.05 + b.random() * 0.25;
    const doorX = flip * w * (0.17 + b.random() * 0.08);
    const doorH = 2.05 + b.random() * 0.15;
    const windows: F.Opening[] = [];
    for (const x of w > 6 ? [-flip * w * 0.1, -flip * w * 0.33] : [-flip * w * 0.24])
      windows.push({ x, y: step + 0.92, w: 0.78 + b.random() * 0.2, h: 1.12 + b.random() * 0.2 });
    const doorOpening = { x: doorX, y: step, w: doorW, h: doorH };
    F.wall(b, { w, h: ground, color, openings: [doorOpening, ...windows], sides: l.depth, foot: step + 0.35 });
    if (has('otla')) F.otla(b, { w, door: doorX });
    b.at(doorX, step, 0, () => F.door(b, { w: doorW, h: doorH, color: pick(b, SHUTTER), frame: wood, plain: b.random() < 0.65 }));
    if (!shut && b.random() < 0.6) b.at(doorX, step + doorH + 0.03, 0.1, () => F.toran(b, { w: doorW + 0.1, swags: 2 }));
    for (const o of windows)
      b.at(o.x, o.y, 0, () =>
        F.shutters(b, {
          w: o.w,
          h: o.h,
          color: trim,
          open: shut ? 0.03 : 0.25 + b.random() * 0.7,
          lit: !shut && b.random() < 0.55,
          slats: 8,
        }),
      );
    if (has('columns')) {
      const count = w > 6 ? 4 : 3;
      for (let i = 0; i < count; i++) {
        const x = -w / 2 + 0.3 + (i * (w - 0.6)) / (count - 1);
        if (Math.abs(x - doorX) < doorW / 2 + 0.1) continue;
        b.crooked(x, step, 0.52, () => F.column(b, { h: ground - step - 0.02, color: wood }), 0.01, 0.4);
      }
    } else if (over > 0) {
      const count = Math.max(3, Math.round(w / 1.7));
      for (let i = 0; i < count; i++)
        b.at(-w / 2 + 0.25 + (i * (w - 0.5)) / (count - 1), ground - 0.56, 0, () =>
          F.bracket(b, { out: over + 0.12, h: 0.54, color: wood }),
        );
    }

    // Something that belongs to somebody
    if (has('otla') && !shut) {
      const x = -flip * w * (0.38 + b.random() * 0.06);
      b.at(x, 0.45, 0.33, () => {
        if (b.random() < 0.55) {
          pot(b, 0.15 + b.random() * 0.05);
          b.at(0.34 * flip, 0, 0.05, () => pot(b, 0.1 + b.random() * 0.03, '#7d4a35'));
        } else sack(b, 0.5, 0.2);
      });
    }
  };

  onFront(b, l, () => {
    if (shop) shop({ w, h: ground, color, wood, trim });
    else groundFloor();
    if (has('columns') || over > 0) b.at(0, ground - 0.02, has('columns') ? 0.5 : over + 0.02, () => F.beam(b, { w, color: wood }));
    // Upper floors, leaning a little into the lane
    b.at(
      0,
      ground,
      over,
      () => {
        for (let f = 1; f < l.floors; f++) {
          const y = (f - 1) * upper;
          const middle = has('balcony') && f === 1;
          const count = middle ? 2 : w > 6 ? 3 : 2;
          const list: F.Opening[] = [];
          const bw = middle ? Math.min(2.7, w * 0.42) : 0;
          for (let i = 0; i < count; i++) {
            const x = middle
              ? (i ? 1 : -1) * (bw / 2 + (w / 2 - bw / 2) * 0.52)
              : -w / 2 + (w * (i + 0.5)) / count + (b.random() - 0.5) * 0.25;
            list.push({ x, y: y + 0.72, w: 0.72 + b.random() * 0.22, h: Math.min(1.25, upper - 1.15) });
          }
          if (middle) list.push({ x: 0, y: y + 0.28, w: 1.0, h: Math.min(1.75, upper - 0.7) });
          F.wall(b, { w, h: upper, color, openings: list, foot: 0, sides: l.depth, y0: y, bulge: 0.025 });
          list.forEach((o, i) => {
            const lit = !shut && b.random() < 0.42;
            b.at(o.x, o.y, 0, () => {
              if (middle && i === list.length - 1) F.shutters(b, { w: o.w, h: o.h, color: trim, open: 1.6, lit: !shut, sill: false });
              else {
                F.shutters(b, {
                  w: o.w,
                  h: o.h,
                  color: trim,
                  open: shut ? 0.02 : b.random() < 0.3 ? 0.05 : 0.3 + b.random() * 0.7,
                  lit,
                  slats: 7,
                });
                if (has('lattice') && f === l.floors - 1)
                  b.at(0, 0, -0.06, () => F.lattice(b, { w: o.w, h: o.h, pattern: (l.seed + i) % 2 ? 1 : 0, color: wood }));
              }
            });
          });
          if (middle)
            b.at(0, y + 0.22, 0, () =>
              F.jharokha(b, {
                w: bw,
                d: 0.62,
                h: Math.min(1.8, upper - 0.55),
                arches: bw > 2.2 ? 3 : 2,
                color: wood,
                trim,
                brackets: 3,
                roof: upper > 2.5,
              }),
            );
          b.at(0, y + upper - 0.2, 0, () => F.cornice(b, { w, color: wood, size: 0.8, fringe: f === l.floors - 1 }));
        }
        // A board covers the joint between the floors on the open sides
        b.paint(MAT.wood, wood, 0.08);
        for (const s of [-1, 1])
          b.at((s * w) / 2, -0.09, -l.depth / 2 - over / 2, () => b.box(0.07, 0.17, l.depth + over, { skip: ['bottom'], maxEdge: 1.2 }));
        roof(b, w, l.height - ground, 0, l.depth);
      },
      { x: l.lean / Math.max(3, l.height - ground) },
    );
  });
};
