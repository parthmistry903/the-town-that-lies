import { BOARDS, type V3 } from '../../shared/layout.ts';
import { COLOR } from '../../shared/tokens.ts';
import type { MeshBuilder } from '../kit/builder.ts';
import * as F from '../kit/facade.ts';
import { crate, hang, wire } from '../kit/street.ts';
import { lot } from '../lots.ts';
import { MAT } from '../materials/ids.ts';
import { alongFront, onFront } from './frame.ts';
import { house } from './house.ts';

/** The four lines the resumes hang on, and the line of the big one. */
export const LINES: readonly { a: V3; c: V3; sag: number }[] = [
  { a: [-2.62, 3.95, -37.6], c: [2.62, 3.85, -37.7], sag: 0.2 },
  { a: [-3.8, 3.8, -39.2], c: [2.62, 3.95, -39.0], sag: 0.24 },
  { a: [-3.8, 3.95, -41.3], c: [2.62, 3.8, -41.4], sag: 0.2 },
  { a: [-3.8, 3.75, -42.8], c: [2.62, 3.95, -42.7], sag: 0.22 },
];
const BIG = BOARDS.bigSheet;
const BIG_LINE = { a: [-3.8, 3.35, -40.0] as V3, c: [2.62, 3.4, -40.0] as V3, sag: 0.42 };

/** Old notices above the bench. The words canvas prints them. */
export const NOTICES: readonly { pos: V3; tilt: number; kind: number; big: boolean }[] = Array.from({ length: 6 }, (_, i) => ({
  pos: [2.515, 1.62 + (i % 2) * 0.2 + Math.sin(i * 5) * 0.03, -43.52 - i * 0.385] as V3,
  tilt: Math.sin(i * 7.3) * 0.055,
  kind: (i * 3 + 1) % 8,
  big: i % 2 === 1,
}));

/** Where each small sheet hangs: middle of the paper, and a small tilt. */
export const SHEETS: readonly { pos: V3; kind: number; tilt: number }[] = LINES.flatMap((line, n) => {
  const points = hang(line.a, line.c, line.sag, 100);
  return Array.from({ length: 6 }, (_, i) => {
    const t = 0.16 + (i * 0.7) / 5 + Math.sin(n * 7 + i * 3) * 0.02;
    const p = points[Math.round(t * 100)] as V3;
    return { pos: [p[0], p[1] - 0.31, p[2] + 0.012] as V3, kind: (n * 3 + i * 5) % 8, tilt: Math.sin(n * 5 + i * 2.3) * 0.06 };
  });
});

const peg = (b: MeshBuilder, p: V3) => {
  b.paint(MAT.wood, '#b08a56', 0.12);
  b.at(p[0], p[1] - 0.045, p[2] + 0.012, () => b.box(0.016, 0.075, 0.026));
};

const file = (b: MeshBuilder, h: number, w: number, color: string) => {
  b.paint(MAT.paper, color, 0.16);
  b.box(w, h, 0.2, { skip: ['bottom', 'back'], maxEdge: 9 });
};

export const office = (b: MeshBuilder): void => {
  const l = lot('OFFICE');
  const x = (z: number) => alongFront(l, z);
  house(b, l, ({ w, h, color, wood }) => {
    const hatch = { x: x(-41.4), y: 1.35, w: 3.8, h: 1.35 };
    const door = { x: x(-45.2), y: 0.45, w: 1.1, h: 2.1 };
    F.wall(b, { w, h, color, openings: [hatch, door], sides: l.depth, foot: 0.75 });
    F.otla(b, { w, door: door.x });
    b.at(door.x, door.y, 0, () => F.door(b, { w: door.w, h: door.h, color: '#35437A', plain: true }));
    const deep = 1.9;
    const x0 = hatch.x - hatch.w / 2;
    // A lit room, shelves up to the ceiling, more files than anyone will ever read
    b.paint(MAT.plaster, '#CDBB95', 0.04);
    b.plane([x0, hatch.y, -deep], [hatch.w, 0, 0], [0, hatch.h, 0], 0.4);
    b.plane([x0, hatch.y, -0.2], [0, 0, -deep + 0.2], [0, hatch.h, 0], 0.4);
    b.plane([x0 + hatch.w, hatch.y, -deep], [0, 0, deep - 0.2], [0, hatch.h, 0], 0.4);
    b.plane([x0, hatch.y + hatch.h, -0.2], [0, 0, -deep + 0.2], [hatch.w, 0, 0], 0.6);
    b.paint(MAT.wood, '#6b4a2c', 0.08);
    b.plane([x0, hatch.y - 0.02, -0.2], [hatch.w, 0, 0], [0, 0, -deep + 0.2], 0.5);
    for (let r = 0; r < 3; r++) {
      const y = hatch.y + 0.06 + r * 0.42;
      b.paint(MAT.wood, COLOR.woodMid, 0.08);
      b.at(hatch.x, y - 0.03, -deep + 0.16, () => b.box(hatch.w - 0.1, 0.03, 0.3, { skip: ['back', 'left', 'right'] }));
      let at = -hatch.w / 2 + 0.12;
      while (at < hatch.w / 2 - 0.14) {
        const t = 0.045 + b.random() * 0.05;
        if (b.random() < 0.1) at += 0.08;
        else
          b.at(
            hatch.x + at,
            y,
            -deep + 0.17,
            () =>
              file(
                b,
                0.25 + b.random() * 0.1,
                t,
                ['#C8A15A', '#8E4A32', '#5C6B82', '#D8CBA8', '#7A1D1A'][Math.floor(b.random() * 5)] as string,
              ),
            {
              z: (b.random() - 0.5) * 0.09,
            },
          );
        at += t + 0.012;
      }
    }
    // The counter and what waits on it: a stamp, a bell, a pile nobody touched
    b.paint(MAT.wood, wood, 0.06);
    b.at(hatch.x, hatch.y - 0.06, 0.1, () => b.box(hatch.w + 0.24, 0.07, 0.52, { bevel: 0.016, maxEdge: 0.4 }));
    for (let i = 0; i < 9; i++) {
      b.paint(MAT.paper, '#E9DFC8', 0.08);
      b.crooked(hatch.x - 1.1, hatch.y + 0.01 + i * 0.022, 0.1, () => b.box(0.24, 0.02, 0.32, { maxEdge: 9 }), 0.012, 5);
    }
    b.paint(MAT.brass, COLOR.brass, 0.05);
    b.at(hatch.x + 0.9, hatch.y + 0.01, 0.16, () =>
      b.lathe(
        [
          [0.065, 0],
          [0.065, 0.012],
          [0.055, 0.02],
          [0.045, 0.05],
          [0.012, 0.062],
          [0.012, 0.075],
          [0, 0.08],
        ],
        14,
        50,
      ),
    );
    b.paint(MAT.wood, COLOR.lacquerMaroon, 0.05);
    b.at(hatch.x + 0.5, hatch.y + 0.01, 0.14, () =>
      b.lathe(
        [
          [0.035, 0],
          [0.035, 0.03],
          [0.012, 0.045],
          [0.016, 0.09],
          [0.022, 0.1],
          [0, 0.115],
        ],
        10,
        50,
      ),
    );
    for (const s of [-1, 1])
      b.at(hatch.x + (s * hatch.w) / 2 + s * 0.06, hatch.y, 0.02, () => b.box(0.12, hatch.h, 0.12, { bevel: 0.012, skip: ['back'] }));
    b.at(hatch.x, hatch.y + hatch.h, 0.02, () => F.cornice(b, { w: hatch.w + 0.4, color: COLOR.woodRed, size: 0.8 }));
    // The rope for a queue that is not there
    b.paint(MAT.brass, COLOR.brass, 0.05);
    const posts = [-39.3, -40.7, -42.1, -43.5].map(x);
    for (const p of posts)
      b.at(p, 0.45, 0.52, () =>
        b.lathe(
          [
            [0, 0],
            [0.11, 0],
            [0.11, 0.015],
            [0.02, 0.035],
            [0.016, 0.62],
            [0.03, 0.64],
            [0.03, 0.67],
            [0, 0.69],
          ],
          10,
          40,
        ),
      );
    b.paint(MAT.cloth, COLOR.lacquerMaroon, 0.05);
    for (let i = 0; i < 3; i++) b.tube(hang([posts[i] as number, 1.06, 0.52], [posts[i + 1] as number, 1.06, 0.52], 0.17, 9), 0.017, 6);
    b.at(x(-46.4), 0.45, 0.3, () => crate(b, 0.42, 0.3, 0.34));
  });
  onFront(b, l, () => signBack(b, x(-41.4), 3.18, 2.5, 0.78, 0.5));

  for (const line of [...LINES, BIG_LINE]) wire(b, line.a, line.c, line.sag, 0.007, 12);
  for (const s of SHEETS) for (const k of [-1, 1]) peg(b, [s.pos[0] + k * 0.15, s.pos[1] + 0.32, s.pos[2] - 0.012]);
  const top = BIG.pos[1] + BIG.h / 2;
  b.paint(MAT.wood, '#7b5a34', 0.08);
  b.at(BIG.pos[0], top - 0.015, BIG.pos[2] - 0.022, () => b.box(BIG.w + 0.08, 0.035, 0.03, { bevel: 0.006, grain: 'x' }));
  for (const k of [-0.3, 0.3])
    wire(b, [BIG.pos[0] + k, top + 0.01, BIG.pos[2] - 0.02], [BIG.pos[0] + k * 0.9, top + 0.14, BIG.pos[2]], 0, 0.004, 1);
};

/** Wooden back and frame of a painted board on a wall. Middle at (x, y). */
export const signBack = (b: MeshBuilder, x: number, y: number, w: number, h: number, z = 0.06): void => {
  b.at(x, y - h / 2, z, () => {
    b.paint(MAT.wood, '#3f2718', 0.06);
    b.box(w, h, 0.05, { bevel: 0.006, grain: 'x' });
    for (const k of [-0.03, h - 0.025]) b.at(0, k, 0.012, () => b.box(w + 0.08, 0.055, 0.08, { bevel: 0.012 }));
    for (const s of [-1, 1]) b.at((s * w) / 2, 0, 0.012, () => b.box(0.055, h, 0.075, { bevel: 0.012 }));
  });
};

/** The house behind the bench: the step is cut out where two people sit and wait. */
export const benchHouse = (b: MeshBuilder): void => {
  const l = lot('E6');
  const x = (z: number) => alongFront(l, z);
  house(b, l, ({ w, h, color, wood, trim }) => {
    const door = { x: x(-49.6), y: 0.45, w: 1.1, h: 2.1 };
    const window = { x: x(-47.4), y: 1.35, w: 0.85, h: 1.2 };
    F.wall(b, { w, h, color, openings: [door, window], sides: l.depth, foot: 0.75 });
    b.at(door.x, door.y, 0, () => F.door(b, { w: door.w, h: door.h, color: trim, frame: wood, plain: true }));
    b.at(window.x, window.y, 0, () => F.shutters(b, { w: window.w, h: window.h, color: trim, open: 0.7, lit: true }));
    const n = -45.75;
    b.at((x(-52) + x(n)) / 2, 0, 0, () => F.otla(b, { w: Math.abs(x(-52) - x(n)), door: door.x - (x(-52) + x(n)) / 2 }));
    // The notice board: old planks in a frame, with a small roof against the rain
    b.at(x(-44.5), 1.3, 0.03, () => {
      for (let i = 0; i < 5; i++) {
        b.paint(MAT.wood, i % 2 ? '#5b3b22' : '#4a2f1b', 0.12).grain('x');
        b.at(0, i * 0.18, 0, () => b.box(2.5, 0.174, 0.03, { skip: ['back'], maxEdge: 0.5 }));
      }
      b.paint(MAT.wood, wood, 0.08);
      for (const k of [-1, 1]) b.at(k * 1.27, -0.04, 0.01, () => b.box(0.08, 1.0, 0.07, { bevel: 0.01, skip: ['back'] }));
      b.at(0, -0.06, 0.01, () => b.box(2.6, 0.07, 0.07, { bevel: 0.01, skip: ['back'] }));
      b.at(0, 0.92, 0.06, () => b.box(2.76, 0.05, 0.22, { bevel: 0.01, skip: ['back'] }), { x: 0.2 });
    });
    b.at(x(-44.5), 0, 0, () => {
      const len = 2.3;
      b.paint(MAT.wood, '#8A5A32', 0.16);
      for (let i = 0; i < 4; i++)
        b.crooked(0, 0.405, 0.2 + i * 0.145, () => b.box(len, 0.042, 0.13, { bevel: 0.008, grain: 'x', maxEdge: 0.4 }), 0.004, 0.3);
      for (let i = 0; i < 3; i++)
        b.crooked(0, 0.62 + i * 0.16, 0.09 - i * 0.012, () => b.box(len, 0.12, 0.028, { bevel: 0.006, grain: 'x' }), 0.004, 0.3);
      b.paint(MAT.iron, COLOR.iron, 0.08);
      for (const k of [-1, 0, 1])
        b.tube(
          [
            [k * 1.05, 0, 0.66],
            [k * 1.05, 0.38, 0.62],
            [k * 1.05, 0.39, 0.16],
            [k * 1.05, 0.98, 0.05],
            [k * 1.05, 0.95, 0.06],
          ],
          0.02,
          6,
        );
      for (const k of [-1, 1])
        b.tube(
          [
            [k * 1.12, 0.42, 0.66],
            [k * 1.12, 0.68, 0.64],
            [k * 1.12, 0.7, 0.4],
            [k * 1.12, 0.62, 0.1],
          ],
          0.016,
          6,
        );
    });
  });
};
