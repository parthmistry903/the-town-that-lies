import { COLOR } from '../../shared/tokens.ts';
import type { MeshBuilder, P3 } from '../kit/builder.ts';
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

/** First lane. Its file is full, so these few triangles are built in the browser. */
export const firstLaneLife = (b: MeshBuilder): void => {
  for (let i = 0; i < 3; i++) wire(b, [-2.2, 5.5 + i * 0.06, -13.2], [2.2, 5.2 - i * 0.05, -12.2 - i * 0.05], 0.28 + i * 0.12, 0.008, 9);
  wire(b, [2.2, 5.2, -12.2], [2.35, 5.0, -19.8], 0.3, 0.011, 10);
  wire(b, [-2.2, 5.5, -13.2], [-2.35, 5.3, -19.6], 0.25, 0.011, 10);
  wire(b, [-2.35, 5.3, -19.6], [4.0, 6.6, -20.7], 0.5, 0.009, 12);
  b.at(-1.95, 0.45, -18.4, () => pot(b, 0.16));
};
