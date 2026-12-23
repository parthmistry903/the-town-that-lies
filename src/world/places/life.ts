import { COLOR } from '../../shared/tokens.ts';
import type { MeshBuilder, P3 } from '../kit/builder.ts';
import * as F from '../kit/facade.ts';
import { bicycle, dish, kite, pot, sack, washing, wire } from '../kit/street.ts';
import { MAT } from '../materials/ids.ts';

/** On the steps of the last lane, left and right in turn. */
export const OIL_LAMPS: readonly P3[] = [
  [1.72, 0.45, -74.2],
  [-1.72, 0.45, -78.4],
  [1.72, 0.45, -82.0],
  [-1.72, 0.45, -85.6],
  [1.72, 0.45, -89.0],
];

/** Electricity, television, laundry and two kites that lost their fight. Everything stays above 4.6 m, where no camera goes. */
export const life = (b: MeshBuilder): void => {
  // Second lane: a pole box on each side and a bundle that crosses
  const from: P3 = [-2.45, 5.6, -36.2];
  const to: P3 = [2.45, 5.9, -35.2];
  for (let i = 0; i < 4; i++)
    wire(b, [from[0], from[1] + i * 0.05, from[2]], [to[0], to[1] - i * 0.04, to[2] + i * 0.03], 0.3 + i * 0.13, 0.008, 10);
  wire(b, [2.45, 5.9, -35.2], [2.45, 5.3, -46.5], 0.35, 0.012, 14);
  wire(b, [2.45, 5.95, -35.2], [2.45, 5.35, -46.5], 0.5, 0.008, 14);
  wire(b, [-2.45, 6.2, -49.2], [2.45, 5.8, -48.2], 0.45, 0.009, 10);
  wire(b, [-2.45, 6.1, -49.2], [2.45, 5.5, -50.4], 0.3, 0.008, 10);
  washing(b, [-3.7, 6.25, -45.9], [2.5, 6.4, -46.4], ['#CFC3AE', COLOR.lacquerMaroon, COLOR.plasterIndigo, '#C98A2E', '#E6DCC6'], 0.22);
  b.at(-0.7, 5.5, -48.75, () => kite(b, COLOR.lacquerMaroon), { z: 0.5, y: 0.3 });
  // The square: a dish on the post office, a cable to the tower, an orange kite in the bulbs
  b.at(7.6, 6.35, -69.9, () => dish(b, 0.42), { y: 0.5 });
  b.at(-6.6, 6.2, -69.9, () => dish(b, 0.36), { y: -0.4 });
  wire(b, [7.6, 6.7, -69.8], [8.7, 5.4, -66.2], 0.35, 0.009, 9);
  b.at(1.15, 5.02, -65.6, () => kite(b, COLOR.lacquerOrange), { z: -0.6 });
  // Last lane: one line, nothing on it
  wire(b, [-2.1, 4.9, -73.5], [2.1, 4.7, -74.6], 0.25, 0.008, 8);
  // Somebody put oil lamps out along the way to the last door
  for (const [x, y, z] of OIL_LAMPS)
    b.at(x, y, z, () => {
      b.paint(MAT.tile, COLOR.terracotta, 0.12);
      b.lathe(
        [
          [0, 0],
          [0.045, 0],
          [0.08, 0.032],
          [0.07, 0.037],
          [0, 0.026],
        ],
        12,
        50,
      );
      b.paint(MAT.glow, '#FFC070', 0);
      b.at(0, 0.03, 0.045, () =>
        b.lathe(
          [
            [0, 0],
            [0.011, 0.016],
            [0.007, 0.04],
            [0, 0.068],
          ],
          6,
          90,
        ),
      );
    });
  b.at(-1.72, 0, -80.6, () => bicycle(b), { y: Math.PI / 2, x: 0 });
  b.at(1.86, 0.45, -83.3, () => sack(b, 0.5, 0.2));
  b.at(1.85, 0.45, -76.6, () => pot(b, 0.17));
  b.at(1.82, 0.45, -76.1, () => pot(b, 0.12, '#7d4a35'));
};

/** Closes two holes that only show when visitors turn the camera: no ground behind the garden wall, sky beside the house for sale. */
export const backs = (b: MeshBuilder): void => {
  b.paint(MAT.fibre, '#1a130d', 0.1);
  b.plane([-14, -0.03, -48], [0, 0, 38], [11.15, 0, 0], 3.2);
  // Its far wall, a little above eye level, so that the sky begins above it
  b.plane([-13.9, -0.03, -10], [0, 0, -38], [0, 2.9, 0], 3.2);
  b.paint(MAT.plaster, '#15100e', 0.02);
  b.plane([4.5, -0.4, -20.75], [0, 0, 1], [0, 6.6, 0], 2);
  b.plane([2.5, -0.03, -20.9], [0, 0, 1.2], [2.1, 0, 0], 2.4);
};

/** First lane. Its file is full, so these few triangles are built in the browser. */
export const firstLaneLife = (b: MeshBuilder): void => {
  for (let i = 0; i < 3; i++) wire(b, [-2.2, 5.5 + i * 0.06, -13.2], [2.2, 5.2 - i * 0.05, -12.2 - i * 0.05], 0.28 + i * 0.12, 0.008, 9);
  wire(b, [2.2, 5.2, -12.2], [2.35, 5.0, -19.8], 0.3, 0.011, 10);
  wire(b, [-2.2, 5.5, -13.2], [-2.35, 5.3, -19.6], 0.25, 0.011, 10);
  wire(b, [-2.35, 5.3, -19.6], [4.0, 6.6, -20.7], 0.5, 0.009, 12);
  // The side wall next to the house for sale, seen from the lane: a barred window, a pipe, baskets, a broom, a niche with pots
  b.at(3.38, 0, -28.985, () => {
    b.at(0.05, 4.35, 0.05, () => {
      F.shutters(b, { w: 0.62, h: 0.85, color: '#7A5626', open: 0.7, lit: true, slats: 6 });
      b.paint(MAT.plaster, '#5a4a44', 0.05);
      b.at(0, -0.1, -0.03, () => b.box(0.95, 1.08, 0.04, { skip: ['back', 'front'] }));
    });
    b.at(0.05, 5.42, 0.02, () => F.tileRoof(b, { w: 1.15, d: 0.4, rise: 0.2, sag: 0.01 }));
    b.paint(MAT.iron, '#5a5e66', 0.1);
    b.tube(
      [
        [0.66, 7.6, 0.09],
        [0.66, 2.4, 0.1],
        [0.64, 0.3, 0.1],
        [0.62, 0.12, 0.2],
      ],
      0.045,
      8,
    );
    b.paint(MAT.wood, COLOR.woodMid, 0.1);
    b.at(-0.05, 2.62, 0.13, () => b.box(1.1, 0.045, 0.26, { bevel: 0.008 }));
    for (const x of [-0.42, 0.32]) b.at(x, 2.36, 0, () => F.bracket(b, { out: 0.2, h: 0.24, t: 0.04 }));
    for (const [x, r, c] of [
      [-0.42, 0.12, COLOR.terracotta],
      [-0.14, 0.09, '#7d4a35'],
      [0.12, 0.1, '#C98A2E'],
      [0.34, 0.075, COLOR.terracotta],
    ] as const)
      b.at(x, 2.665, 0.13, () => pot(b, r, c));
    // Flat baskets on nails
    b.paint(MAT.fibre, '#B08A52', 0.14);
    for (const [x, y, r] of [
      [-0.36, 1.86, 0.24],
      [0.2, 1.98, 0.18],
      [0.24, 1.5, 0.21],
    ] as const)
      b.at(
        x,
        y,
        0.03,
        () =>
          b.lathe(
            [
              [r, 0.05],
              [r * 0.93, 0.06],
              [r * 0.7, 0.025],
              [r * 0.4, 0.012],
              [0, 0.01],
            ],
            18,
            60,
          ),
        { x: Math.PI / 2 },
      );
    // Red chillies drying on strings
    for (let s = 0; s < 3; s++)
      for (let i = 0; i < 9; i++) {
        b.paint(MAT.fibre, i % 3 ? '#8E1F1A' : '#A8321E', 0.2);
        b.at(
          -0.56 + s * 0.09,
          2.3 - i * 0.075,
          0.05,
          () =>
            b.lathe(
              [
                [0, -0.07],
                [0.017, -0.02],
                [0.012, 0.015],
                [0, 0.02],
              ],
              5,
              90,
            ),
          { z: (i % 2 ? 1 : -1) * 0.5 },
        );
      }
  });
  b.at(-1.95, 0.45, -18.4, () => pot(b, 0.16));
};
