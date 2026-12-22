import { BOARDS } from '../../shared/layout.ts';
import { COLOR } from '../../shared/tokens.ts';
import type { MeshBuilder } from '../kit/builder.ts';
import * as F from '../kit/facade.ts';
import { bulbWire, hang, pot, tree, wire } from '../kit/street.ts';
import { lot, PLASTER } from '../lots.ts';
import { MAT } from '../materials/ids.ts';
import { alongFront, onFront } from './frame.ts';
import { roof } from './house.ts';

/** Small bulbs along the balcony. The glow layer draws the lights themselves. */
export const BALCONY_STRING = Array.from({ length: 3 }, (_, i) => {
  const z = -22.05 - i * 1.633;
  return hang([3.28, 5.42, z], [3.28, 5.42, z - 1.633], 0.17, 6);
});

/** A wall somebody repaints every year. */
export const kept = (b: MeshBuilder, o: F.WallOptions): void => {
  b.sway(() => 1);
  F.wall(b, { ...o, foot: 0 });
  b.sway(null);
  if (o.foot) F.foot(b, o);
};

/** The best-looking house in the street, and the only one that is cared for. */
export const houseForSale = (b: MeshBuilder): void => {
  const l = lot('HOUSE');
  const w = l.to - l.from;
  const wood = '#4F2F1D';
  const red = '#7B3527';
  const x = (z: number) => alongFront(l, z);
  const g = 3.52;
  onFront(b, l, () => {
    const windows = [-22.45, -26.55].map((z) => ({ x: x(z), y: 1.32, w: 1.0, h: 1.2 }));
    kept(b, {
      w,
      h: g,
      color: PLASTER.turmeric,
      openings: [{ x: x(-24.5), y: 0.45, w: 1.3, h: 2.3 }, ...windows],
      sides: l.depth,
      foot: 0.62,
      bulge: 0.015,
    });
    F.otla(b, { w, door: x(-24.5), color: '#6A625A' });
    b.at(x(-24.5), 0.45, 0, () => F.door(b, { w: 1.3, h: 2.3, color: red, frame: wood }));
    b.at(x(-24.5), 2.78, 0.12, () => F.toran(b, { w: 1.5 }));
    for (const o of windows) b.at(o.x, o.y, 0, () => F.shutters(b, { w: o.w, h: o.h, color: red, open: 0.9, lit: true }));
    // Four carved columns carry the balcony. None of them stands in front of the board or the door.
    for (const z of [-20.95, -23.75, -25.25, -28.05]) {
      b.at(x(z), 0.45, 0.6, () => F.column(b, { h: g - 0.45, r: 0.1, color: wood }));
      for (const s of [-1, 1]) {
        if ((z === -20.95 && s > 0) || (z === -28.05 && s < 0) || Math.abs(z + 24.5) < 0.8) continue;
        b.at(x(z), g - 0.62, 0.6, () => F.bracket(b, { out: 0.42, h: 0.58, color: wood, fine: true }), { y: (s * Math.PI) / 2 });
      }
    }
    b.at(0, g - 0.02, 0.6, () => F.beam(b, { w: w - 0.1, h: 0.26, d: 0.22, color: wood }));
    b.paint(MAT.wood, wood, 0.08);
    b.at(0, g + 0.22, 0.32, () => b.box(w, 0.05, 0.7, { skip: ['back'] }));

    // First floor: the long balcony
    const f1 = 2.42;
    b.at(0, g + 0.04, 0, () => {
      const doors = [-22.9, -24.5, -26.1].map((z) => ({ x: x(z), y: 0.24, w: 0.95, h: 1.72 }));
      kept(b, { w, h: f1, color: PLASTER.turmeric, openings: doors, foot: 0, sides: l.depth, bulge: 0.015 });
      doors.forEach((o, i) => {
        b.at(o.x, o.y, 0, () => F.shutters(b, { w: o.w, h: o.h, color: red, open: i === 1 ? 1.6 : 0.95, lit: true, sill: false }));
      });
      b.at(0, 0.24, 0, () => F.jharokha(b, { w: 5, d: 0.84, h: 1.86, arches: 5, color: wood, trim: red, brackets: 0 }));
      b.at(0, f1 - 0.12, 0, () => F.cornice(b, { w, color: wood, size: 0.8 }));
    });
    // Second floor: shutters and lattice
    const y2 = g + 0.04 + f1;
    const f2 = l.height - y2;
    b.at(0, y2, 0, () => {
      const row = [-21.6, -23.5, -25.5, -27.4].map((z) => ({ x: x(z), y: 0.62, w: 0.85, h: 0.78 }));
      kept(b, { w, h: f2, color: PLASTER.turmeric, openings: row, foot: 0, sides: l.depth, bulge: 0.01 });
      row.forEach((o, i) => {
        b.at(o.x, o.y, 0, () => {
          F.shutters(b, { w: o.w, h: o.h, color: red, open: 0.95, lit: i === 1, slats: 6 });
          if (i !== 1) b.at(0, 0, -0.05, () => F.lattice(b, { w: o.w, h: o.h, pattern: 1, color: wood }));
        });
      });
      b.at(0, f2 - 0.17, 0, () => F.cornice(b, { w: w + 0.06, color: wood }));
      roof(b, w, f2, 0.05, l.depth, '#9A4E34');
    });
    for (const [z, r] of [
      [-20.85, 0.2],
      [-21.25, 0.13],
      [-28.1, 0.19],
    ] as const)
      b.at(x(z), 0.45, 0.3, () => pot(b, r));
  });
  const { pos, w: bw, h: bh, yaw } = BOARDS.saleBoard;
  b.at(
    pos[0] + 0.045,
    pos[1] - bh / 2,
    pos[2],
    () => {
      b.paint(MAT.wood, '#3f2718', 0.06);
      b.box(bw - 0.02, bh, 0.05, { bevel: 0.006, grain: 'x' });
      for (const y of [-0.03, bh - 0.025]) b.at(0, y, 0.012, () => b.box(bw + 0.07, 0.055, 0.08, { bevel: 0.012 }));
      for (const s of [-1, 1]) b.at((s * bw) / 2, 0, 0.012, () => b.box(0.055, bh, 0.075, { bevel: 0.012 }));
    },
    { y: yaw + Math.PI },
  );
  for (const line of BALCONY_STRING) {
    wire(b, line[0] as [number, number, number], line[line.length - 1] as [number, number, number], 0.17, 0.006, 6);
    for (const p of line.slice(1, -1)) b.at(p[0], p[1] - 0.05, p[2], () => bulbWire(b, 0.05));
  }
};

/** Opposite the house: a low wall and one small tree, so there is room to look. */
export const lowWall = (b: MeshBuilder): void => {
  const l = lot('W3');
  const w = l.to - l.from;
  onFront(b, l, () => {
    F.wall(b, { w, h: l.height, color: PLASTER.cream, foot: 0.4, sides: l.depth, bulge: 0.03 });
    b.paint(MAT.tile, COLOR.terracotta, 0.12);
    const n = Math.round(w / 0.42);
    for (let i = 0; i < n; i++)
      b.crooked(
        -w / 2 + ((i + 0.5) * w) / n,
        l.height - 0.01,
        -l.depth / 2,
        () => b.box(w / n - 0.012, 0.07, l.depth + 0.14, { bevel: 0.02, skip: ['bottom'] }),
        0.006,
        1,
      );
    // The yard behind it
    b.paint(MAT.plaster, '#4d4740', 0.1);
    b.at(0, 0, -5.2, () => b.box(w, 3.1, 0.2, { skip: ['back', 'bottom'], maxEdge: 1.2 }));
    b.at(-0.6, 0, -2.1, () => tree(b, 4.1));
  });
};
