import { BOARDS, GATE_Z } from '../../shared/layout.ts';
import { COLOR } from '../../shared/tokens.ts';
import type { MeshBuilder } from '../kit/builder.ts';
import * as F from '../kit/facade.ts';
import { lot, PLASTER } from '../lots.ts';
import { MAT } from '../materials/ids.ts';
import { onFront } from './frame.ts';
import { roof } from './house.ts';

/** The carved timber gate of the pol, with a small room above it. Opening 4.4 m wide, 4.2 m high. */
export const gate = (b: MeshBuilder): void => {
  const wood = '#4A2D1C';
  b.at(0, 0, GATE_Z, () => {
    for (const s of [-1, 1]) {
      b.at(s * 2.38, 0, 0, () => {
        b.paint(MAT.stone, '#5d554d', 0.06);
        b.box(0.6, 0.55, 0.72, { bevel: 0.035, skip: ['bottom'] });
        b.paint(MAT.wood, wood, 0.06);
        b.at(0, 0.55, 0, () => b.box(0.42, 3.4, 0.5, { bevel: 0.03, grain: 'y' }));
        // Carved bands and flowers on the side you walk towards
        for (const y of [0.62, 1.5, 2.38, 3.26])
          b.at(0, y, 0, () => {
            b.paint(MAT.wood, '#5d3a24', 0.08);
            b.box(0.49, 0.1, 0.57, { bevel: 0.022 });
          });
        b.paint(MAT.wood, COLOR.woodRed, 0.1);
        for (const y of [1.11, 1.99, 2.87]) {
          b.at(0, y, 0.25, () => {
            b.at(
              0,
              0,
              0,
              () =>
                b.lathe(
                  [
                    [0.15, 0],
                    [0.145, 0.022],
                    [0.11, 0.03],
                    [0.1, 0.014],
                    [0.05, 0.014],
                    [0.045, 0.04],
                    [0, 0.045],
                  ],
                  16,
                  40,
                ),
              { x: Math.PI / 2 },
            );
            for (let i = 0; i < 8; i++) {
              const a = (i / 8) * Math.PI * 2;
              b.at(
                Math.cos(a) * 0.077,
                Math.sin(a) * 0.077,
                0.014,
                () =>
                  b.lathe(
                    [
                      [0.027, 0],
                      [0.02, 0.016],
                      [0, 0.022],
                    ],
                    6,
                    60,
                  ),
                { x: Math.PI / 2 },
              );
            }
          });
        }
        b.at(-s * 0.2, 3.1, 0, () => F.bracket(b, { out: 0.78, h: 1.02, t: 0.13, color: wood, fine: true }), { y: (-s * Math.PI) / 2 });
      });
    }
    b.at(0, 4.2, 0, () => F.beam(b, { w: 5.5, h: 0.42, d: 0.56, color: wood }));
    b.at(0, 4.13, 0.3, () => F.cornice(b, { w: 4.3, color: COLOR.woodRed, size: 0.7 }));
    // The room over the gate
    b.at(0, 4.62, 0.12, () => {
      const windows = [-1.15, 1.15].map((x) => ({ x, y: 0.55, w: 0.8, h: 0.95 }));
      F.wall(b, { w: 5.3, h: 1.85, color: PLASTER.rose, openings: windows, foot: 0, sides: 1.5, bulge: 0.02 });
      windows.forEach((o, i) => {
        b.at(o.x, o.y, 0, () => F.shutters(b, { w: o.w, h: o.h, color: '#2F4B6E', open: i ? 0.35 : 0.8, lit: i === 0, slats: 7 }));
      });
      b.at(0, 0.62, 0.0, () => F.lattice(b, { w: 0.8, h: 0.8, pattern: 1, color: wood }));
      roof(b, 5.3, 1.85, 0, 1.6);
    });
  });
};

/** Wooden frame and two chains. It hangs from the lintel and swings, so it is built on its own. */
export const SIGN_HINGE = 4.2;
export const gateSignFrame = (b: MeshBuilder): void => {
  const { pos, w, h } = BOARDS.gateSign;
  b.at(pos[0], pos[1] - h / 2, pos[2] - 0.035, () => {
    b.paint(MAT.wood, '#3f2718', 0.06);
    b.box(w - 0.04, h, 0.05, { bevel: 0.006, grain: 'x' });
    for (const y of [-0.035, h - 0.035]) b.at(0, y, 0.012, () => b.box(w + 0.1, 0.07, 0.09, { bevel: 0.014 }));
    for (const s of [-1, 1]) b.at((s * w) / 2, 0, 0.012, () => b.box(0.07, h, 0.085, { bevel: 0.014 }));
  });
  b.paint(MAT.iron, COLOR.iron, 0.1);
  const from = pos[1] + h / 2 + 0.02;
  for (const s of [-1, 1])
    for (let i = 0; i < 5; i++) {
      const y = from + ((i + 0.5) / 5) * (SIGN_HINGE - from);
      b.at(
        s * (w / 2 - 0.22),
        y,
        pos[2] - 0.03,
        () => {
          const ring = Array.from({ length: 10 }, (_, k): [number, number, number] => {
            const a = (k / 10) * Math.PI * 2;
            return [Math.cos(a) * 0.026, Math.sin(a) * 0.042, 0];
          });
          b.tube(ring, 0.008, 4, { closed: true });
        },
        { y: i % 2 ? Math.PI / 2 : 0 },
      );
    }
};

/** Outside the gate: two quiet walls, dark and close, that frame the first picture. */
export const flanks = (b: MeshBuilder): void => {
  for (const id of ['W0', 'E0'] as const) {
    const l = lot(id);
    const w = l.to - l.from;
    onFront(b, l, () => {
      const list = [-0.28, 0.12].map((k) => ({ x: k * w, y: 3.3 + b.random() * 0.3, w: 0.8, h: 1.05 }));
      F.wall(b, { w, h: l.height, color: PLASTER[l.palette], openings: list, foot: 0.8, sides: l.depth, bulge: 0.05 });
      for (const o of list) b.at(o.x, o.y, 0, () => F.shutters(b, { w: o.w, h: o.h, color: '#4A5468', open: 0.04, lit: false, slats: 7 }));
      b.at(0, l.height - 0.18, 0, () => F.cornice(b, { w, size: 0.8 }));
      roof(b, w, l.height, 0, l.depth);
    });
  }
};
