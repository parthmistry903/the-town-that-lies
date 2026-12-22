import { BOARDS, DOOR, type V3 } from '../../shared/layout.ts';
import { COLOR } from '../../shared/tokens.ts';
import type { MeshBuilder, P3 } from '../kit/builder.ts';
import * as F from '../kit/facade.ts';
import { lot } from '../lots.ts';
import { MAT } from '../materials/ids.ts';
import { roof } from './house.ts';
import { kept } from './sale.ts';

const WHITE = '#CFC9BB';
const LEAF = '#6A4124';
/** Inner size of the room and where it begins. */
const ROOM = { w: 4, d: 4, h: 2.9, z: DOOR.z - 0.3 } as const;
const FLOOR = DOOR.sill;

/** The plainest front in town, and the most careful one. Nothing here is a lie, so nothing here changes in the light. */
export const lastHouse = (b: MeshBuilder): void => {
  const l = lot('DOOR');
  const w = l.to - l.from;
  b.at(DOOR.x, 0, DOOR.z, () => {
    kept(b, {
      w,
      h: l.height,
      color: WHITE,
      openings: [{ x: 0, y: FLOOR, w: DOOR.width, h: DOOR.height }],
      foot: 0.4,
      reveal: 0.3,
      bulge: 0.008,
    });
    // Frame without ornament
    b.paint(MAT.wood, '#4d2f1b', 0.04);
    for (const s of [-1, 1]) b.at(s * (DOOR.width / 2 + 0.05), FLOOR, -0.02, () => b.box(0.1, DOOR.height + 0.1, 0.12, { bevel: 0.012 }));
    b.at(0, FLOOR + DOOR.height, -0.02, () => b.box(DOOR.width + 0.2, 0.1, 0.12, { bevel: 0.012 }));
    // Three steps, worn in the middle
    b.paint(MAT.stone, '#7A7268', 0.05);
    for (let i = 0; i < 3; i++)
      b.at(0, 0, 0.62 - i * 0.29, () =>
        b.box(2.5 - i * 0.28, 0.15 * (i + 1), 0.3 + (i === 2 ? 0.05 : 0), { bevel: 0.022, skip: ['bottom'], maxEdge: 0.35 }),
      );
    b.at(0, FLOOR - 0.05, -0.13, () => b.box(DOOR.width, 0.055, 0.4, { bevel: 0.01, maxEdge: 0.35 }));
    // Nameplate back, a bell with a string, one pot
    const { pos, w: nw, h: nh } = BOARDS.nameplate;
    b.paint(MAT.wood, '#3f2718', 0.04);
    b.at(pos[0], pos[1] - nh / 2 - 0.025, 0.09, () => b.box(nw + 0.05, nh + 0.05, 0.06, { bevel: 0.01, grain: 'x' }));
    b.paint(MAT.tile, COLOR.terracotta, 0.06);
    b.at(-1.75, 0, 0.42, () =>
      b.lathe(
        [
          [0, 0],
          [0.13, 0],
          [0.19, 0.25],
          [0.205, 0.26],
          [0.205, 0.3],
          [0.17, 0.3],
          [0.16, 0.25],
          [0, 0.25],
        ],
        16,
        35,
      ),
    );
    b.paint(MAT.fibre, '#46505F', 0.2);
    for (let i = 0; i < 26; i++) {
      const a = i * 2.4;
      const r = 0.05 + (i % 7) * 0.028;
      b.tube(
        [
          [-1.75, 0.24, 0.42],
          [-1.75 + Math.cos(a) * r, 0.42 + (i % 5) * 0.05, 0.42 + Math.sin(a) * r],
          [-1.75 + Math.cos(a) * r * 2, 0.5 + (i % 6) * 0.055, 0.42 + Math.sin(a) * r * 2],
        ],
        (t) => 0.012 * (1 - t) + 0.002,
        4,
      );
    }
    // An umbrella that is still wet, and a small bell with a string
    b.at(
      -1.12,
      0.02,
      0.2,
      () => {
        b.paint(MAT.cloth, '#1d2028', 0.05);
        b.lathe(
          [
            [0.004, 0],
            [0.012, 0.08],
            [0.045, 0.36],
            [0.05, 0.6],
            [0.03, 0.68],
            [0.012, 0.7],
          ],
          9,
          60,
        );
        b.paint(MAT.wood, '#5a3620', 0.05);
        b.tube(
          [
            [0, 0.7, 0],
            [0, 0.84, 0],
            [0.015, 0.9, 0],
            [0.055, 0.92, 0],
            [0.085, 0.88, 0],
            [0.08, 0.84, 0],
          ],
          0.011,
          6,
        );
      },
      { x: -0.16, z: 0.05 },
    );
    b.at(-1.02, 2.2, 0.12, () => {
      b.paint(MAT.iron, COLOR.iron, 0.05);
      b.tube(
        [
          [0, 0.12, -0.1],
          [0, 0.15, -0.02],
          [0, 0.1, 0],
        ],
        0.007,
        5,
      );
      b.paint(MAT.brass, COLOR.brass, 0.05);
      b.lathe(
        [
          [0.062, 0],
          [0.056, 0.012],
          [0.04, 0.05],
          [0.034, 0.08],
          [0.014, 0.1],
          [0, 0.102],
        ],
        14,
        50,
      );
      b.paint(MAT.fibre, '#7A1D1A', 0.05);
      b.tube(
        [
          [0, 0.01, 0],
          [0.004, -0.2, 0.004],
          [-0.004, -0.42, 0],
        ],
        0.005,
        4,
      );
      b.at(0, -0.46, 0, () =>
        b.lathe(
          [
            [0, 0],
            [0.014, 0.012],
            [0.011, 0.04],
            [0, 0.046],
          ],
          6,
          90,
        ),
      );
    });
    // Sandals. Somebody is at home
    for (const s of [-1, 1])
      b.at(
        0.72 + s * 0.065,
        0.3,
        0.33,
        () => {
          b.paint(MAT.fibre, '#4a2c17', 0.06);
          b.extrude(
            [
              [-0.04, -0.12],
              [0.035, -0.12],
              [0.045, 0],
              [0.05, 0.08],
              [0.02, 0.13],
              [-0.03, 0.12],
              [-0.045, 0.05],
              [-0.035, -0.03],
            ].map(([x, y]) => [x as number, y as number] as const),
            0.018,
          );
          b.paint(MAT.fibre, '#7A1D1A', 0.05);
          b.tube(
            [
              [-0.045, 0.02, 0.018],
              [-0.02, 0.05, 0.05],
              [0.02, 0.05, 0.05],
              [0.048, 0.02, 0.018],
            ],
            0.008,
            4,
          );
        },
        { x: -Math.PI / 2, z: s * 0.09 },
      );
    b.at(0, l.height - 0.16, 0, () => F.cornice(b, { w, size: 0.8, color: '#5a3a24', fringe: false }));
    roof(b, w, l.height, 0, l.depth);
  });
  room(b);
  // Shut leaves for the bake only: the real ones move
  b.surface('blocker');
  b.at(DOOR.x, FLOOR, DOOR.z - 0.16, () => b.box(DOOR.width + 0.1, DOOR.height + 0.05, 0.05));
  b.surface('town');
};

const PIECES: readonly (readonly [col: number, row: number, white: boolean, kind: number])[] = [
  [6, 7, true, 3],
  [5, 6, true, 0],
  [6, 6, true, 0],
  [7, 5, true, 0],
  [3, 7, true, 2],
  [2, 5, true, 1],
  [4, 4, true, 0],
  [6, 0, false, 3],
  [5, 1, false, 0],
  [6, 1, false, 0],
  [7, 1, false, 0],
  [3, 2, false, 2],
  [5, 2, false, 1],
  [4, 3, false, 0],
  [1, 3, false, 0],
];
const chess = (b: MeshBuilder) => {
  const s = 0.055;
  b.paint(MAT.wood, '#3b2415', 0.03);
  b.box(s * 8 + 0.06, 0.025, s * 8 + 0.06, { bevel: 0.006 });
  for (let r = 0; r < 8; r++)
    for (let c = 0; c < 8; c++) {
      b.paint(MAT.wood, (r + c) % 2 ? '#5a3620' : '#D8BE8E', 0.06);
      b.plane([(c - 4) * s, 0.0262, (r - 3) * s], [s, 0, 0], [0, 0, -s]);
    }
  for (const [c, r, white, kind] of PIECES) {
    b.paint(MAT.paint, white ? '#E8DBBD' : '#241510', 0.04);
    const h = [0.045, 0.06, 0.08, 0.088][kind] as number;
    b.at((c - 3.5) * s, 0.026, (r - 3.5) * s, () =>
      b.lathe(
        [
          [0.019, 0],
          [0.019, 0.008],
          [0.009, 0.018],
          [0.008, h * 0.6],
          [0.014, h * 0.66],
          [kind === 0 ? 0.013 : 0.016, h * 0.85],
          [0.005, h],
          [0, h + 0.003],
        ],
        9,
        50,
      ),
    );
  }
};

const racket = (b: MeshBuilder) => {
  b.paint(MAT.paint, '#7A1D1A', 0.03);
  const oval = Array.from({ length: 20 }, (_, i): P3 => {
    const a = (i / 20) * Math.PI * 2;
    return [Math.sin(a) * 0.105, 0.53 + Math.cos(a) * 0.135, 0];
  });
  b.tube(oval, 0.0075, 6, { closed: true });
  b.tube(
    [
      [0, 0.395, 0],
      [0, 0.16, 0],
    ],
    0.0055,
    6,
  );
  b.paint(MAT.cloth, '#22262e', 0.05);
  b.tube(
    [
      [0, 0.17, 0],
      [0, -0.02, 0],
    ],
    0.0145,
    8,
    { caps: true },
  );
  b.paint(MAT.fibre, '#E8E2D2', 0);
  for (let i = -4; i <= 4; i++) {
    const x = i * 0.021;
    const y = Math.sqrt(Math.max(0, 1 - (x / 0.105) ** 2)) * 0.135;
    b.tube(
      [
        [x, 0.53 - y, 0],
        [x, 0.53 + y, 0],
      ],
      0.0012,
      3,
    );
  }
  for (let i = -5; i <= 5; i++) {
    const y = i * 0.022;
    const x = Math.sqrt(Math.max(0, 1 - (y / 0.135) ** 2)) * 0.105;
    b.tube(
      [
        [-x, 0.53 + y, 0],
        [x, 0.53 + y, 0],
      ],
      0.0012,
      3,
    );
  }
};

/** Six pencil drawings: the town itself, as a plan. The words canvas draws them. */
export const SKETCHES: readonly { pos: V3; tilt: number }[] = [
  [-0.62, 2.35, 0.03],
  [-0.2, 2.42, -0.02],
  [0.22, 2.33, 0.015],
  [-0.45, 1.78, -0.03],
  [0.0, 1.82, 0.02],
  [0.42, 1.76, -0.015],
].map(([x, y, tilt]) => ({ pos: [x as number, y as number, ROOM.z - ROOM.d + 0.03] as V3, tilt: tilt as number }));

/** The room behind the door: desk, books, an unfinished game. */
const room = (b: MeshBuilder) => {
  const { w, d, h } = ROOM;
  b.at(0, FLOOR, ROOM.z, () => {
    const cell = 0.36;
    b.sway(() => 1);
    b.paint(MAT.plaster, '#D9CBB0', 0.02);
    b.plane([-w / 2, 0, -d], [w, 0, 0], [0, h, 0], cell);
    b.plane([-w / 2, 0, 0], [0, 0, -d], [0, h, 0], cell);
    b.plane([w / 2, 0, -d], [0, 0, d], [0, h, 0], cell);
    b.plane([w / 2, 0, 0], [-w / 2 + DOOR.width / 2, 0, 0], [0, h, 0], cell);
    b.plane([-DOOR.width / 2, 0, 0], [-w / 2 + DOOR.width / 2, 0, 0], [0, h, 0], cell);
    b.sway(null);
    b.paint(MAT.wood, '#4a2f1d', 0.05).grain('x');
    b.plane([-w / 2, h, 0], [0, 0, -d], [w, 0, 0], 0.5);
    for (let i = 0; i < 5; i++) b.at(0, h - 0.1, -0.4 - i * 0.8, () => b.box(w, 0.1, 0.1, { skip: ['top', 'left', 'right'] }));
    b.paint(MAT.wood, '#7A5232', 0.12);
    for (let i = 0; i < 14; i++)
      b.at(-w / 2 + (i + 0.5) * (w / 14), -0.03, -d / 2 + 0.15, () =>
        b.box(w / 14 - 0.006, 0.03, d + 0.3, { skip: ['bottom', 'left', 'right', 'front', 'back'], grain: 'z', maxEdge: 0.4 }),
      );
    // A woven rug
    b.paint(MAT.cloth, '#7A1D1A', 0.03);
    b.grid(
      8,
      14,
      (u, v) => [(u - 0.5) * 1.5, 0.012, -0.9 - v * 2.1],
      false,
      (_, v) => (Math.floor(v * 14) % 4 === 0 ? 2.4 : 1),
    );

    // Desk with a lamp, a keyboard, a screen that sleeps, papers
    b.at(0.95, 0, -d + 0.42, () => {
      b.paint(MAT.wood, '#6B4327', 0.05);
      b.at(0, 0.72, 0, () => b.box(1.75, 0.04, 0.72, { bevel: 0.01, grain: 'x', maxEdge: 0.3 }));
      for (const x of [-0.8, 0.8]) for (const z of [-0.3, 0.3]) b.at(x, 0, z, () => b.box(0.06, 0.72, 0.06, { bevel: 0.008 }));
      b.at(0.5, 0.42, 0.02, () => b.box(0.55, 0.3, 0.6, { bevel: 0.008 }));
      b.paint(MAT.brass, COLOR.brass, 0.05);
      b.at(0.5, 0.56, 0.33, () => knobRound(b));
      b.paint(MAT.paint, '#1b1e24', 0.03);
      b.at(-0.12, 0.76, -0.16, () => {
        b.box(0.22, 0.012, 0.16, { bevel: 0.004 });
        b.at(0, 0.01, -0.03, () => b.box(0.04, 0.2, 0.03));
        b.at(0, 0.13, 0, () => b.box(0.62, 0.37, 0.025, { bevel: 0.006 }));
      });
      b.paint(MAT.paint, '#2a2f38', 0.02);
      b.at(-0.14, 0.76, 0.17, () => {
        b.box(0.42, 0.016, 0.14, { bevel: 0.004 });
        for (let r = 0; r < 4; r++)
          for (let c = 0; c < 13; c++) {
            b.paint(MAT.paint, r === 1 && c === 6 ? '#D2601A' : '#CFC9BB', 0.05);
            b.at(-0.186 + c * 0.031, 0.015, -0.047 + r * 0.031, () => b.box(0.026, 0.009, 0.026, { skip: ['bottom'], maxEdge: 9 }));
          }
      });
      b.paint(MAT.iron, '#23262c', 0.05);
      b.at(0.2, 0.76, -0.13, () => {
        b.lathe(
          [
            [0.07, 0],
            [0.07, 0.015],
            [0.012, 0.025],
          ],
          12,
          30,
        );
        b.tube(
          [
            [0, 0.02, 0],
            [0.06, 0.28, -0.04],
            [0.02, 0.52, 0.02],
          ],
          0.008,
          5,
        );
        b.paint(MAT.paint, '#7A1D1A', 0.03);
        b.at(0.02, 0.5, 0.04, () =>
          b.lathe(
            [
              [0.1, 0],
              [0.045, 0.1],
              [0.02, 0.12],
              [0, 0.12],
            ],
            14,
            50,
          ),
        );
        b.paint(MAT.glow, '#FFD9A0', 0);
        b.at(0.02, 0.485, 0.04, () =>
          b.lathe(
            [
              [0, 0],
              [0.03, 0.012],
              [0.035, 0.035],
              [0, 0.06],
            ],
            9,
            90,
          ),
        );
      });
      b.paint(MAT.paper, '#E9DFC8', 0.05);
      for (let i = 0; i < 4; i++) b.crooked(-0.62, 0.762 + i * 0.003, 0.1, () => b.box(0.21, 0.002, 0.29, { maxEdge: 9 }), 0.03, 9);
      b.paint(MAT.paint, '#35437A', 0.05);
      b.at(0.52, 0.76, 0.08, () =>
        b.lathe(
          [
            [0, 0],
            [0.04, 0],
            [0.043, 0.085],
            [0.037, 0.085],
            [0.034, 0.012],
            [0, 0.012],
          ],
          12,
          40,
        ),
      );
    });
    // Chair, half turned away, as if somebody just got up
    b.at(
      0.55,
      0,
      -d + 1.25,
      () => {
        b.paint(MAT.wood, '#5a3620', 0.06);
        for (const x of [-0.19, 0.19]) {
          b.at(x, 0, 0.19, () => b.box(0.035, 0.88, 0.035, { bevel: 0.006 }));
          b.at(x, 0, -0.19, () => b.box(0.035, 0.44, 0.035, { bevel: 0.006 }));
        }
        b.at(0, 0.43, 0, () => b.box(0.44, 0.03, 0.43, { bevel: 0.01 }));
        for (const y of [0.58, 0.7, 0.82]) b.at(0, y, 0.19, () => b.box(0.36, 0.06, 0.016));
      },
      { y: 0.7 },
    );
    // Books along the left wall
    b.at(
      -w / 2 + 0.16,
      0,
      -2.45,
      () => {
        b.paint(MAT.wood, '#5a3620', 0.05);
        for (const x of [-0.85, 0.85]) b.at(x, 0, 0, () => b.box(0.04, 2.1, 0.3, { bevel: 0.006 }));
        const colors = ['#7A1D1A', '#35437A', '#B9812F', '#CFC3AE', '#4a3a5a', '#8E4A32', '#22262e'];
        for (let r = 0; r < 6; r++) {
          b.paint(MAT.wood, '#5a3620', 0.05);
          b.at(0, 0.06 + r * 0.4, 0, () => b.box(1.7, 0.03, 0.3, { skip: ['left', 'right'] }));
          if (r === 5) continue;
          let x = -0.8;
          while (x < 0.76) {
            const t = 0.022 + b.random() * 0.032;
            if (b.random() < 0.06) {
              x += 0.1;
              continue;
            }
            b.paint(MAT.cloth, colors[Math.floor(b.random() * colors.length)] as string, 0.14);
            b.at(x + t / 2, 0.09 + r * 0.4, 0.02, () => b.box(t, 0.2 + b.random() * 0.12, 0.19, { skip: ['bottom', 'back'], maxEdge: 9 }), {
              z: b.random() < 0.12 ? -0.14 : 0,
            });
            x += t + 0.003;
          }
        }
      },
      { y: Math.PI / 2 },
    );
    // The game nobody has finished
    b.at(-0.95, 0, -d + 0.75, () => {
      b.paint(MAT.wood, '#6B4327', 0.05);
      b.at(0, 0.58, 0, () =>
        b.lathe(
          [
            [0, 0],
            [0.36, 0],
            [0.38, 0.015],
            [0.36, 0.03],
            [0, 0.03],
          ],
          22,
          40,
        ),
      );
      b.lathe(
        [
          [0.2, 0],
          [0.2, 0.03],
          [0.04, 0.06],
          [0.035, 0.3],
          [0.05, 0.34],
          [0.035, 0.5],
          [0.12, 0.58],
        ],
        12,
        50,
      );
      b.at(0, 0.61, 0, () => chess(b), { y: 0.35 });
    });
    b.at(w / 2 - 0.05, 1.35, -1.6, () => b.at(0, 0, 0, () => racket(b), { z: 0.35 }), { y: -Math.PI / 2 });
    // The bulb hangs from the ceiling
    b.paint(MAT.iron, '#15161A', 0.05);
    b.tube(
      [
        [-0.4, h, -1.9],
        [-0.4, 2.38, -1.9],
      ],
      0.005,
      3,
    );
    b.paint(MAT.glow, '#FFD9A0', 0);
    b.at(-0.4, 2.3, -1.9, () =>
      b.lathe(
        [
          [0, 0],
          [0.032, 0.015],
          [0.036, 0.04],
          [0.015, 0.08],
          [0, 0.085],
        ],
        9,
        90,
      ),
    );
  });
};
const knobRound = (b: MeshBuilder) =>
  b.at(
    0,
    0,
    0,
    () =>
      b.lathe(
        [
          [0.016, 0],
          [0.018, 0.012],
          [0, 0.022],
        ],
        8,
        60,
      ),
    { x: Math.PI / 2 },
  );

/** One moving leaf, built around its hinge. */
export const lastLeaf = (b: MeshBuilder): void => {
  const lw = DOOR.width / 2;
  F.doorLeaf(b, { w: lw - 0.003, h: DOOR.height - 0.01, color: LEAF, plain: true });
  // Its back, which only shows once it is open
  b.paint(MAT.wood, LEAF, 0.06);
  b.at(lw / 2, 0, -0.062, () => {
    for (const y of [0.2, 1.2, 2.2]) b.at(0, y, 0, () => b.box(lw - 0.05, 0.12, 0.03, { grain: 'x', bevel: 0.006 }));
  });
  // A strip that covers the gap between the two leaves
  b.at(lw - 0.012, 0, 0.004, () => b.box(0.05, DOOR.height - 0.01, 0.014, { bevel: 0.004 }));
  b.paint(MAT.brass, COLOR.brass, 0.05);
  b.at(
    lw - 0.09,
    1.12,
    0.012,
    () =>
      b.lathe(
        [
          [0.03, 0],
          [0.03, 0.006],
          [0.01, 0.012],
          [0.01, 0.035],
          [0.026, 0.045],
          [0.022, 0.065],
          [0, 0.07],
        ],
        12,
        50,
      ),
    { x: Math.PI / 2 },
  );
};
