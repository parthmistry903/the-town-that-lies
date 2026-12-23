import type { V3 } from '../../shared/layout.ts';
import { COLOR } from '../../shared/tokens.ts';
import type { MeshBuilder, P2 } from '../kit/builder.ts';
import * as F from '../kit/facade.ts';
import { awning, bulbWire, cot, crate, handcart, hang, ladder, pot, sack, wire } from '../kit/street.ts';
import { lot } from '../lots.ts';
import { MAT } from '../materials/ids.ts';
import { house } from './house.ts';
import { signBack } from './office.ts';

const TOWER: V3 = [-3.6, 0, -61];

/** Strings of small bulbs from the bird tower to the houses. */
export const STRINGS: readonly V3[][] = (
  [
    [-8.55, 4.7, -54.6],
    [-8.55, 4.6, -67.2],
    [-1.9, 4.75, -69.75],
    [3.3, 4.95, -69.75],
    [8.55, 4.75, -57.4],
    [8.55, 4.65, -65.4],
  ] as V3[]
).map((to) => {
  const from: V3 = [TOWER[0] + Math.sign(to[0] - TOWER[0]) * 0.35, 4.72, TOWER[2] + Math.sign(to[2] - TOWER[2]) * 0.3];
  const n = Math.round(Math.hypot(to[0] - from[0], to[2] - from[2]) / 0.85);
  return hang(from, to, 0.42, n) as V3[];
});

/** The carved tower where the pigeons live. Eight sides, a small pavilion with arches, a dome. */
export const birdTower = (b: MeshBuilder): void => {
  b.at(...TOWER, () => {
    b.paint(MAT.stone, '#6E6458', 0.06);
    b.lathe(
      [
        [1.5, 0],
        [1.5, 0.16],
        [1.46, 0.2],
      ],
      8,
      20,
      true,
    );
    b.lathe(
      [
        [1.46, 0.2],
        [0, 0.2],
      ],
      8,
      20,
      true,
    );
    b.at(0, 0.2, 0, () => {
      b.lathe(
        [
          [1.12, 0],
          [1.12, 0.3],
          [1.16, 0.33],
          [1.16, 0.4],
          [1.05, 0.44],
        ],
        8,
        20,
        true,
      );
      b.lathe(
        [
          [1.05, 0.44],
          [0, 0.44],
        ],
        8,
        20,
        true,
      );
    });
    // A band of flowers around the base
    b.paint(MAT.stone, '#7d7264', 0.1);
    for (let i = 0; i < 8; i++) {
      const a = ((i + 0.5) / 8) * Math.PI * 2 + Math.PI / 8;
      b.at(
        Math.sin(a) * 1.035,
        0.36,
        Math.cos(a) * 1.035,
        () =>
          b.at(
            0,
            0,
            0,
            () =>
              b.lathe(
                [
                  [0.11, 0],
                  [0.1, 0.02],
                  [0.06, 0.012],
                  [0.03, 0.035],
                  [0, 0.04],
                ],
                9,
                45,
              ),
            { x: Math.PI / 2 },
          ),
        { y: a },
      );
    }
    b.paint(MAT.wood, '#6B4327', 0.08).grain('y');
    const shaft: P2[] = [
      [0.42, 0.64],
      [0.44, 0.7],
      [0.36, 0.78],
      [0.3, 0.86],
      [0.3, 1.2],
      [0.35, 1.24],
      [0.35, 1.3],
      [0.28, 1.36],
      [0.25, 2.3],
      [0.31, 2.36],
      [0.31, 2.43],
      [0.24, 2.5],
      [0.26, 2.7],
      [0.42, 2.92],
      [0.5, 2.98],
      [0.5, 3.05],
    ];
    b.lathe(shaft, 16, 40);
    // Eight brackets open like a flower under the pavilion
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      b.at(Math.sin(a) * 0.24, 2.42, Math.cos(a) * 0.24, () => F.bracket(b, { out: 0.66, h: 0.66, t: 0.06, color: '#7a4c2c' }), { y: a });
    }
    b.paint(MAT.wood, COLOR.woodRed, 0.06);
    b.lathe(
      [
        [0.2, 3.05],
        [0.94, 3.05],
        [1.0, 3.09],
        [1.0, 3.15],
        [0.94, 3.18],
      ],
      8,
      20,
      true,
    );
    b.lathe(
      [
        [0.94, 3.18],
        [0, 3.18],
      ],
      8,
      20,
      true,
    );
    const R = 0.78;
    const side = 2 * R * Math.tan(Math.PI / 8);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      b.at(
        Math.sin(a) * R,
        3.18,
        Math.cos(a) * R,
        () => {
          b.paint(MAT.wood, COLOR.woodRed, 0.08);
          F.archPanel(b, { w: side, h: 0.82, foils: 3, leg: 0.055, t: 0.05 });
          b.paint(MAT.wood, '#6B4327', 0.08);
          b.at(0, 0.13, 0, () => b.box(side - 0.1, 0.03, 0.03, { skip: ['left', 'right'] }));
        },
        { y: a },
      );
    }
    // Holes for the pigeons in the inner drum
    b.paint(MAT.wood, '#3b2517', 0.05);
    b.lathe(
      [
        [0.44, 3.18],
        [0.44, 4.0],
      ],
      8,
      20,
      true,
    );
    b.paint(MAT.wood, '#6B4327', 0.06);
    b.lathe(
      [
        [0.82, 4.0],
        [1.08, 3.98],
        [1.1, 4.03],
        [0.86, 4.12],
      ],
      8,
      20,
      true,
    );
    b.paint(MAT.tile, COLOR.terracotta, 0.06);
    b.lathe(
      [
        [0.92, 4.09],
        [0.88, 4.26],
        [0.74, 4.5],
        [0.5, 4.72],
        [0.24, 4.84],
        [0.13, 4.88],
        [0.15, 4.93],
        [0.05, 4.97],
      ],
      16,
      40,
    );
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const at = (r: number, y: number): [number, number, number] => [Math.sin(a) * r, y, Math.cos(a) * r];
      b.tube([at(0.92, 4.11), at(0.885, 4.27), at(0.745, 4.51), at(0.5, 4.735), at(0.24, 4.85)], 0.014, 4);
    }
    b.at(0, 4.95, 0, () => F.finial(b, 1.9));
  });
  for (const line of STRINGS) {
    const [a, c] = [line[0] as V3, line[line.length - 1] as V3];
    wire(b, a, c, 0.42, 0.007, line.length - 1);
    for (const p of line.slice(1, -1)) b.at(p[0], p[1] - 0.05, p[2], () => bulbWire(b, 0.05));
  }
};

/** The corners by the way in: too full to walk behind the camera. */
export const clutter = (b: MeshBuilder): void => {
  b.at(-5.6, 0, -54.6, () => handcart(b), { y: -0.35 });
  b.at(-5.9, 0.655, -54.7, () => sack(b, 0.55, 0.24), { z: 0.05 });
  b.at(-5.4, 0.655, -54.45, () => sack(b, 0.5, 0.22, '#7a6540'));
  b.at(-4.7, 0, -56.1, () => sack(b));
  b.at(-7.9, 0, -53.6, () => ladder(b, 3.0), { y: Math.PI / 2, z: 0.2 });
  b.at(-7.6, 0, -56.2, () => pot(b, 0.3));
  b.at(-7.1, 0, -56.4, () => pot(b, 0.2));
  b.at(6.4, 0, -53.7, () => cot(b), { y: 0.25 });
  for (const [x, y, z, r] of [
    [4.8, 0, -55.9, 0.1],
    [4.85, 0.35, -55.85, -0.2],
    [5.45, 0, -56.1, 0.4],
    [7.9, 0, -55.6, 0.1],
  ] as const)
    b.at(x, y, z, () => crate(b), { y: r });
  b.at(6.4, 0, -56.0, () => sack(b));
  b.at(6.95, 0, -55.8, () => sack(b, 0.56, 0.24, '#7a6540'));
  b.at(7.6, 0, -54.6, () => pot(b, 0.26));
};

const parcel = (b: MeshBuilder, w: number, h: number, d: number) => {
  b.paint(MAT.paper, '#A98455', 0.12);
  b.box(w, h, d, { bevel: 0.008 });
  b.paint(MAT.fibre, '#5a4128', 0.05);
  b.at(0, -0.002, 0, () => b.box(0.014, h + 0.006, d + 0.006, { maxEdge: 9 }));
  b.at(0, h / 2, 0, () => b.box(w + 0.006, 0.014, d + 0.006, { maxEdge: 9 }));
};

/** The rack behind the counter of the post office, in metres. x is its middle, z of the wall is -70. */
export const RACK = { x: 5.15, y: 1.0, w: 2.2, h: 1.5, deep: 0.6, across: 4, rows: 3, stepX: 0.55, stepY: 0.5 } as const;

export const postOffice = (b: MeshBuilder): void => {
  const l = lot('POST');
  const mid = (l.from + l.to) / 2;
  house(b, l, ({ w, h, wood }) => {
    const color = '#5F281D';
    const door = { x: 7.35 - mid, y: 0.45, w: 1.25, h: 2.3 };
    const window = { x: RACK.x - mid, y: RACK.y, w: RACK.w, h: RACK.h };
    F.wall(b, { w, h, color, openings: [door, window], sides: l.depth, foot: 0.7 });
    F.otla(b, { w, door: door.x });
    b.at(door.x, door.y, 0, () => {
      F.door(b, { w: door.w, h: door.h - 0.5, color: '#35437A', frame: '#CFC3AE', plain: true });
      b.paint(MAT.glow, '#A5672C', 0);
      b.plane([-door.w / 2, door.h - 0.5, -0.18], [door.w, 0, 0], [0, 0.5, 0], 0.3);
      b.paint(MAT.stone, '#CFC3AE', 0.05).grain('x');
      b.at(0, door.h - 0.62, -0.05, () => F.archPanel(b, { w: door.w + 0.02, h: 0.66, foils: 1, leg: 0.04, spring: 0.12 }));
    });
    // Pale brick bands and an arch, the way the railways built
    b.paint(MAT.stone, '#C9B79A', 0.1);
    for (const s of [-1, 1])
      for (let i = 0; i < 7; i++)
        b.at(door.x + s * (door.w / 2 + 0.13), 0.5 + i * 0.36, 0.03, () =>
          b.box(i % 2 ? 0.2 : 0.28, 0.33, 0.07, { bevel: 0.01, skip: ['back'] }),
        );
    b.at(0, 0.72, 0.02, () => b.box(w, 0.09, 0.08, { bevel: 0.012, skip: ['back'] }));
    // A wide open hatch, and behind it the rack: one compartment for every letter that waits
    b.at(window.x, window.y, 0, () => {
      const [w2, back] = [window.w / 2, -RACK.deep];
      b.paint(MAT.wood, '#3a2415', 0.08).grain('x');
      b.plane([-w2, 0, back], [window.w, 0, 0], [0, window.h, 0], 0.4);
      b.plane([-w2, 0, -0.2], [0, 0, back + 0.2], [0, window.h, 0], 0.4);
      b.plane([w2, 0, back], [0, 0, -back - 0.2], [0, window.h, 0], 0.4);
      b.plane([-w2, window.h, -0.2], [0, 0, back + 0.2], [window.w, 0, 0], 0.5);
      b.paint(MAT.wood, '#7a5430', 0.1);
      for (let r = 0; r < RACK.rows; r++)
        b.at(0, r * RACK.stepY, back + 0.13, () => b.box(window.w, 0.028, 0.24, { skip: ['back', 'left', 'right'], maxEdge: 0.5 }));
      for (let c = 1; c < RACK.across; c++)
        b.at(-w2 + c * RACK.stepX, 0, back + 0.12, () => b.box(0.024, window.h, 0.2, { skip: ['back', 'top', 'bottom'], maxEdge: 0.5 }));
      // Frame, sill and a small roof edge, thick enough to throw a shadow on the wall
      b.paint(MAT.wood, wood, 0.08);
      for (const k of [-1, 1])
        b.at(k * (w2 + 0.04), -0.04, 0.03, () => b.box(0.12, window.h + 0.08, 0.2, { bevel: 0.014, skip: ['back'] }));
      b.at(0, window.h, 0.04, () => b.box(window.w + 0.3, 0.11, 0.24, { bevel: 0.016, skip: ['back'] }));
      b.at(0, -0.08, 0.1, () => b.box(window.w + 0.3, 0.08, 0.42, { bevel: 0.016, skip: ['back'] }));
    });
    // Three brass slots: town, country, everywhere else
    b.paint(MAT.wood, wood, 0.05);
    b.at(3.62 - mid, 1.18, 0.02, () => {
      b.box(0.62, 0.86, 0.05, { bevel: 0.012, skip: ['back'] });
      b.paint(MAT.brass, COLOR.brass, 0.06);
      for (let i = 0; i < 3; i++)
        b.at(0, 0.12 + i * 0.25, 0.03, () => {
          b.box(0.44, 0.12, 0.012, { bevel: 0.004, skip: ['back'] });
          b.paint(MAT.wood, '#0d0906', 0);
          b.at(0, 0.045, 0.008, () => b.box(0.34, 0.03, 0.002, { skip: ['back'] }));
          b.paint(MAT.brass, COLOR.brass, 0.06);
        });
    });
    signBack(b, 0.15, 3.1, 2.5, 0.78, 0.5);
    // Parcels that arrived too late for today
    b.at(8.5 - mid, 0.45, 0.36, () => {
      b.at(0, 0, 0, () => parcel(b, 0.52, 0.36, 0.4), { y: 0.12 });
      b.at(0.03, 0.365, 0.01, () => parcel(b, 0.4, 0.26, 0.32), { y: -0.2 });
      b.at(-0.02, 0.63, 0, () => parcel(b, 0.26, 0.16, 0.22), { y: 0.35 });
      b.at(-0.46, 0, 0.06, () => parcel(b, 0.3, 0.24, 0.3), { y: -0.3 });
    });
  });
  // The round red letter box
  b.at(3.5, 0, -68.8, () => {
    b.paint(MAT.stone, COLOR.stone, 0.05);
    b.lathe(
      [
        [0.36, 0],
        [0.36, 0.08],
        [0.3, 0.1],
      ],
      18,
      30,
    );
    b.paint(MAT.enamel, '#8E1F1A', 0.02);
    b.lathe(
      [
        [0.27, 0.1],
        [0.29, 0.13],
        [0.29, 0.2],
        [0.265, 0.23],
        [0.265, 1.08],
        [0.3, 1.11],
        [0.3, 1.16],
        [0.34, 1.18],
        [0.34, 1.22],
        [0.22, 1.33],
        [0.07, 1.39],
        [0.05, 1.43],
        [0, 1.45],
      ],
      22,
      32,
    );
    b.paint(MAT.wood, '#070505', 0);
    b.at(0, 0.93, 0.262, () => b.box(0.24, 0.04, 0.012, { skip: ['back'] }));
    b.paint(MAT.brass, COLOR.brass, 0.05);
    b.at(0, 0.88, 0.258, () => b.box(0.3, 0.02, 0.025, { bevel: 0.005 }));
    b.at(0, 0.45, 0.262, () => b.box(0.2, 0.26, 0.008, { bevel: 0.003, skip: ['back'] }));
  });
};

/** One stall roof on the long side, so the square is not only fronts. */
export const squareAwning = (b: MeshBuilder): void => {
  b.at(8.98, 2.85, -59.4, () => awning(b, { w: 2.8, d: 1.2, drop: 0.4, color: '#C98A2E', stripe: 0.5, poles: 2.44 }), { y: -Math.PI / 2 });
  b.at(8.0, 0, -59.0, () => crate(b), { y: 1.4 });
  b.at(8.05, 0, -59.8, () => crate(b, 0.44, 0.3, 0.34), { y: 1.7 });
};
