import { FOCUS, type V3 } from '../../shared/layout.ts';
import { COLOR } from '../../shared/tokens.ts';
import type { MeshBuilder } from '../kit/builder.ts';
import * as F from '../kit/facade.ts';
import { awning, bicycle, crate, pot, sack } from '../kit/street.ts';
import { lot } from '../lots.ts';
import { MAT } from '../materials/ids.ts';
import { alongFront } from './frame.ts';
import { house } from './house.ts';
import { signBack } from './office.ts';

/** Where the steam rises. */
export const KETTLE: V3 = [-2.72, 1.36, -34.55];
/** r and thick in metres. real = the one that counts, in the middle of the heap. */
export const COIN = { r: 0.061, thick: 0.017, real: 0 } as const;
/** Stacks, counted by somebody careful: where from the middle, along the counter and across, and how many. */
export const STACKS: readonly (readonly [across: number, along: number, many: number])[] = [
  [-0.13, -0.43, 9],
  [-0.15, -0.27, 5],
  [-0.13, 0.3, 8],
  [-0.11, 0.45, 6],
  [0.07, 0.42, 4],
];
/** And a heap that somebody just poured out: across, along, layer, tilt. */
const HEAP: readonly (readonly [number, number, number, number])[] = [
  [0, 0, 0, 0],
  [0.13, 0.03, 0, 0],
  [0.05, 0.135, 0, 0],
  [-0.09, 0.105, 0, 0],
  [-0.14, -0.03, 0, 0],
  [-0.05, -0.135, 0, 0],
  [0.09, -0.11, 0, 0],
  [0.18, -0.2, 0, 0],
  [0.03, -0.26, 0, 0],
  [0.17, 0.17, 0, 0],
  [-0.02, 0.255, 0, 0],
  [0.2, -0.04, 0, 0],
  [0.13, -0.33, 0, 0],
  [0.075, -0.02, 1, 0.12],
  [-0.03, 0.1, 1, -0.14],
  [-0.075, -0.07, 1, 0.1],
  [0.1, 0.1, 1, -0.1],
  [0.04, -0.18, 1, 0.16],
];
const at = (across: number, along: number, up: number): V3 => [
  FOCUS.coins[0] + across,
  FOCUS.coins[1] - 0.012 + up,
  FOCUS.coins[2] + along,
];
/** Underside of all fifty coins: the heap first, then the stacks. */
export const COINS: readonly V3[] = [
  ...HEAP.map(([x, z, layer]) => at(x, z, layer * (COIN.thick + 0.004))),
  ...STACKS.flatMap(([x, z, many], s) =>
    Array.from({ length: many }, (_, i) => at(x + Math.sin(i * 2.3 + s) * 0.005, z + Math.cos(i * 3.1 + s) * 0.005, i * COIN.thick)),
  ),
];

const glass = (b: MeshBuilder, tea: boolean) => {
  b.paint(tea ? MAT.paint : MAT.brass, tea ? '#8E4A1E' : '#c9c4b4', 0.08);
  b.lathe(
    [
      [0, 0],
      [0.026, 0],
      [0.034, 0.085],
      [0.031, 0.085],
      [0.028, 0.07],
      [0, 0.07],
    ],
    8,
    40,
  );
};
const jar = (b: MeshBuilder, color: string) => {
  b.paint(MAT.enamel, color, 0.1);
  b.lathe(
    [
      [0, 0],
      [0.075, 0],
      [0.085, 0.02],
      [0.085, 0.16],
      [0.06, 0.19],
      [0.06, 0.2],
    ],
    12,
    50,
  );
  b.paint(MAT.brass, COLOR.brass, 0.05);
  b.at(0, 0.2, 0, () =>
    b.lathe(
      [
        [0.066, 0],
        [0.066, 0.03],
        [0, 0.036],
      ],
      12,
      30,
    ),
  );
};
const kettle = (b: MeshBuilder) => {
  b.paint(MAT.iron, '#9a9ca0', 0.05);
  b.lathe(
    [
      [0, 0],
      [0.13, 0],
      [0.155, 0.05],
      [0.14, 0.13],
      [0.08, 0.18],
      [0.05, 0.185],
      [0.05, 0.2],
      [0.015, 0.215],
      [0.02, 0.235],
      [0, 0.245],
    ],
    14,
    50,
  );
  b.tube(
    [
      [0.12, 0.06, 0],
      [0.2, 0.11, 0],
      [0.235, 0.18, 0],
    ],
    (t) => 0.026 - t * 0.011,
    7,
  );
  b.tube(
    [
      [-0.1, 0.16, 0],
      [-0.09, 0.27, 0],
      [0, 0.31, 0],
      [0.09, 0.27, 0],
      [0.1, 0.16, 0],
    ],
    0.009,
    5,
  );
};

export const teaStall = (b: MeshBuilder): void => {
  const l = lot('TEA');
  const x = (z: number) => alongFront(l, z);
  house(b, l, ({ w, h, color, wood }) => {
    const open = { x: x(-33.3), y: 0, w: 3.5, h: 2.5 };
    const side = { x: x(-30.0), y: 0.95, w: 0.8, h: 1.15 };
    F.wall(b, { w, h, color, openings: [open, side], sides: l.depth, foot: 0.5 });
    b.at(side.x, side.y, 0, () => F.shutters(b, { w: side.w, h: side.h, color: '#35437A', open: 0.45, lit: true }));
    signBack(b, x(-30.1), 2.58, 1.6, 0.5);
    const deep = 1.75;
    const [x0, x1] = [open.x - open.w / 2, open.x + open.w / 2];
    // The room behind the counter: smoke has made it dark
    b.paint(MAT.plaster, '#24170f', 0.05);
    b.plane([x0, 0, -deep], [open.w, 0, 0], [0, open.h, 0], 0.45);
    b.plane([x0, 0, -0.2], [0, 0, -deep + 0.2], [0, open.h, 0], 0.45);
    b.plane([x1, 0, -deep], [0, 0, deep - 0.2], [0, open.h, 0], 0.45);
    b.paint(MAT.stone, '#5a4a3c', 0.05);
    b.plane([x0, 0.012, 0.02], [open.w, 0, 0], [0, 0, -deep - 0.02], 0.45);
    b.paint(MAT.wood, COLOR.woodDark, 0.1).grain('x');
    b.plane([x0, open.h, -0.2], [0, 0, -deep + 0.2], [open.w, 0, 0], 0.6);
    // Deep enough to cover the cut side of the wall
    for (const s of [x0, x1]) b.at(s, 0, -0.08, () => b.box(0.14, open.h, 0.38, { bevel: 0.015 }));
    b.at(open.x, open.h - 0.02, 0.03, () => F.beam(b, { w: open.w + 0.3, h: 0.22, d: 0.2, color: wood }));

    // Shelves: jars, glasses, a tin god of small change
    for (const [y, n] of [
      [1.25, 7],
      [1.75, 8],
    ] as const) {
      b.paint(MAT.wood, COLOR.woodDark, 0.1);
      b.at(open.x, y - 0.04, -deep + 0.16, () => b.box(open.w - 0.3, 0.035, 0.28, { skip: ['back'] }));
      for (let i = 0; i < n; i++)
        b.crooked(
          x0 + 0.4 + (i * (open.w - 0.8)) / (n - 1),
          y,
          -deep + 0.17,
          () => {
            if (y < 1.5) jar(b, ['#B5752A', '#7A1D1A', '#CFC3AE', '#5a3a1c'][i % 4] as string);
            else for (const k of [0, 1]) b.at(k * 0.075, 0, k * 0.03, () => glass(b, false));
          },
          0.02,
          3,
        );
    }
    // The counter
    b.paint(MAT.paint, '#35437A', 0.06);
    b.at(x(-33.1), 0, 0.25, () => {
      b.box(2.0, 0.95, 0.56, { bevel: 0.012, skip: ['bottom'] });
      b.paint(MAT.paint, '#C98A2E', 0.08);
      // Four panels, each a frame around a darker field with a diamond, as on old trunks
      for (let i = 0; i < 4; i++)
        b.at(-0.735 + i * 0.49, 0.2, 0.285, () => {
          b.paint(MAT.paint, '#9A6826', 0.1);
          for (const y of [0, 0.52]) b.at(0, y, 0, () => b.box(0.4, 0.06, 0.02, { bevel: 0.005, skip: ['back'] }));
          for (const k of [-1, 1]) b.at(k * 0.17, 0.06, 0, () => b.box(0.06, 0.46, 0.02, { skip: ['back', 'top', 'bottom'] }));
          b.paint(MAT.paint, i % 2 ? '#5E2A1F' : '#26403D', 0.08);
          b.at(0, 0.06, -0.004, () => b.box(0.28, 0.46, 0.008, { skip: ['back', 'top', 'bottom', 'left', 'right'] }));
          b.paint(MAT.paint, '#A9823F', 0.1);
          b.at(0, 0.29, 0.004, () =>
            b.extrude(
              [
                [0.1, 0],
                [0, 0.17],
                [-0.1, 0],
                [0, -0.17],
              ],
              0.012,
              { back: false },
            ),
          );
          b.paint(MAT.paint, i % 2 ? '#26403D' : '#5E2A1F', 0.08);
          b.at(0, 0.29, 0.016, () =>
            b.extrude(
              [
                [0.05, 0],
                [0, 0.085],
                [-0.05, 0],
                [0, -0.085],
              ],
              0.008,
              { back: false },
            ),
          );
        });
      b.paint(MAT.stone, '#6f675e', 0.05);
      b.at(0, 0.95, 0, () => b.box(2.1, 0.045, 0.64, { bevel: 0.012, maxEdge: 0.22 }));
    });
    b.at(x(-32.35), 0.995, 0.22, () => {
      for (let i = 0; i < 6; i++) b.at((i % 3) * 0.085, 0, Math.floor(i / 3) * 0.085, () => glass(b, true));
    });
    b.at(x(-33.85), 0.995, 0.12, () => jar(b, '#CFC3AE'));
    b.at(x(-33.98), 0.995, 0.32, () => jar(b, '#8E4A32'));
    // Clay stove with the kettle
    b.at(x(-34.55), 0, -0.12, () => {
      b.paint(MAT.plaster, '#8E5A3C', 0.08);
      b.box(0.62, 0.92, 0.6, { bevel: 0.04, skip: ['bottom'] });
      // The mouth of the stove: a sooty arch with a bed of embers
      b.paint(MAT.iron, '#0c0705', 0);
      const arch: [number, number][] = [
        [-0.11, 0],
        [0.11, 0],
      ];
      for (let i = 0; i <= 6; i++) arch.push([Math.cos((i / 6) * Math.PI) * 0.11, 0.1 + Math.sin((i / 6) * Math.PI) * 0.1]);
      b.at(0, 0.36, 0.301, () => b.extrude(arch, 0.006, { back: false }));
      for (let i = 0; i < 6; i++) {
        b.paint(MAT.glow, i % 2 ? '#8A2A08' : '#4A1204', 0);
        b.at(-0.08 + i * 0.032, 0.362, 0.312, () => b.box(0.026, 0.018 + ((i * 5) % 3) * 0.01, 0.012, { skip: ['back', 'bottom'] }), {
          z: (i % 3) * 0.2 - 0.2,
        });
      }
      b.paint(MAT.iron, '#24262b', 0.05);
      b.at(0, 0.92, 0, () =>
        b.lathe(
          [
            [0.2, 0],
            [0.21, 0.03],
            [0.15, 0.035],
          ],
          14,
          30,
        ),
      );
      b.at(0, 0.955, 0, () => kettle(b), { y: 0.5 });
    });
    b.at(open.x, 2.95, 0.02, () => awning(b, { w: 4.1, d: 1.15, drop: 0.36, color: COLOR.lacquerMaroon, stripe: 3.2 }));
    // Life in front of it
    b.at(x(-35.6), 0, 0.42, () => sack(b, 0.62, 0.24));
    b.at(x(-36.05), 0, 0.36, () => sack(b, 0.5, 0.21, '#7a6540'));
    b.at(x(-31.35), 0, 0.42, () => crate(b, 0.46, 0.36, 0.36), { y: 0.2 });
    b.at(x(-29.6), 0, 0.3, () => pot(b, 0.2));
    // Low stool for one guest
    b.at(x(-30.4), 0, 0.62, () => {
      b.paint(MAT.paint, '#C98A2E', 0.1);
      b.at(0, 0.3, 0, () =>
        b.lathe(
          [
            [0, 0],
            [0.17, 0],
            [0.18, 0.02],
            [0.17, 0.04],
            [0, 0.045],
          ],
          14,
          40,
        ),
      );
      for (let i = 0; i < 3; i++)
        b.tube(
          [
            [Math.cos(i * 2.1) * 0.15, 0, Math.sin(i * 2.1) * 0.15],
            [Math.cos(i * 2.1) * 0.1, 0.31, Math.sin(i * 2.1) * 0.1],
          ],
          0.014,
          5,
        );
    });
  });
};

/** One coin, lying at the origin. */
const coin = (b: MeshBuilder, face: boolean) => {
  const { r, thick } = COIN;
  b.lathe(
    face
      ? [
          [r, 0],
          [r, thick * 0.9],
          [r * 0.88, thick],
          [r * 0.8, thick * 0.72],
          [0, thick * 0.72],
        ]
      : [
          [r * 0.97, 0],
          [r, thick * 0.2],
          [r, thick * 0.85],
          [r * 0.94, thick],
        ],
    16,
    30,
  );
  if (!face) return;
  // Struck: a lamp with its flame, too small to read, large enough to see
  b.at(
    0,
    thick * 0.7,
    0.008,
    () =>
      b.extrude(
        [
          [-0.028, 0],
          [-0.018, -0.014],
          [0.018, -0.014],
          [0.028, 0],
        ],
        0.004,
        { back: false },
      ),
    { x: -Math.PI / 2 },
  );
  b.at(
    0,
    thick * 0.7,
    0.004,
    () =>
      b.extrude(
        [
          [0, 0.03],
          [-0.009, 0.012],
          [0, 0.003],
          [0.009, 0.012],
        ],
        0.004,
        { back: false },
      ),
    { x: -Math.PI / 2 },
  );
};

/** Fifty of brass in the lie. In the light forty-nine are only outlines, and the real one stands up. Built in the browser: the files are full. */
export const teaCoins = (b: MeshBuilder): void => {
  const tops = new Set<number>();
  let n = HEAP.length;
  for (const [, , many] of STACKS) {
    n += many;
    tops.add(n - 1);
  }
  COINS.forEach(([cx, cy, cz], i) => {
    b.sway(() => i / 50);
    b.paint(MAT.brass, i % 4 === 1 ? '#B98A3A' : '#D9A850', 0.1);
    b.mode('lie').surface('chain');
    b.at(cx, cy + (i < HEAP.length && (HEAP[i]?.[2] ?? 0) > 0 ? 0.006 : 0), cz, () => coin(b, i < HEAP.length || tops.has(i)), {
      y: i * 2.4,
      x: HEAP[i]?.[3] ?? 0,
    });
  });
  const [x, y, z] = COINS[COIN.real] as V3;
  b.sway(null);
  b.mode('truth').surface('town');
  // Turned to whoever stands at the counter. Dull old gold, so that its face can be read: a rim of dots and a lamp with a flame
  b.at(
    x,
    y + 0.16,
    z,
    () =>
      b.at(
        0,
        0,
        0,
        () => {
          b.paint(MAT.tile, '#A9762A', 0);
          b.lathe(
            [
              [0.15, 0],
              [0.152, 0.02],
              [0.15, 0.04],
              [0.132, 0.042],
              [0.126, 0.03],
              [0, 0.03],
            ],
            34,
            30,
          );
          b.paint(MAT.tile, '#D9A441', 0);
          for (let i = 0; i < 20; i++)
            b.at(Math.sin(i * 0.31416) * 0.112, 0.029, Math.cos(i * 0.31416) * 0.112, () =>
              b.lathe(
                [
                  [0.0075, 0],
                  [0.006, 0.006],
                  [0, 0.008],
                ],
                6,
                90,
              ),
            );
          b.at(
            0,
            0.028,
            0.02,
            () =>
              b.extrude(
                [
                  [-0.062, 0],
                  [-0.045, -0.026],
                  [0, -0.036],
                  [0.045, -0.026],
                  [0.062, 0],
                ],
                0.014,
              ),
            { x: -Math.PI / 2 },
          );
          b.at(
            0,
            0.028,
            -0.004,
            () =>
              b.extrude(
                [
                  [0, 0.066],
                  [-0.02, 0.026],
                  [-0.012, 0.004],
                  [0.012, 0.004],
                  [0.02, 0.026],
                ],
                0.014,
              ),
            { x: -Math.PI / 2 },
          );
        },
        { x: Math.PI / 2 - 0.25 },
      ),
    { y: 0.95 },
  );
  b.mode('neutral').surface('town').sway(null);
};

/** The lane beside the stall. Somebody came by bicycle for a glass of tea and left the milk standing. */
export const teaLane = (b: MeshBuilder): void => {
  b.at(-2.12, 0, -37.35, () => bicycle(b), { y: Math.PI / 2, x: 0.02 });
  for (const [z, k] of [
    [-36.5, 1],
    [-36.2, 0.8],
  ] as const)
    b.at(-2.0, 0, z, () => {
      b.paint(MAT.enamel, '#A9A79E', 0.06);
      b.lathe(
        [
          [0, 0],
          [0.13 * k, 0],
          [0.14 * k, 0.03],
          [0.14 * k, 0.34 * k],
          [0.075 * k, 0.43 * k],
          [0.075 * k, 0.5 * k],
          [0.095 * k, 0.51 * k],
          [0.095 * k, 0.55 * k],
          [0, 0.57 * k],
        ],
        14,
        35,
      );
    });
};
