import { COLOR } from '../../shared/tokens.ts';
import { MAT } from '../materials/ids.ts';
import type { MeshBuilder, P2, P3 } from './builder.ts';

/** Things that hang, stand and lie around in the street. */

const circle = (r: number, n: number, z = 0): P3[] =>
  Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    return [Math.cos(a) * r, Math.sin(a) * r, z];
  });

/** Iron arm with an enamel shade. The bulb hangs at the origin, the wall is at (0, _, -reach). */
export const lampArm = (b: MeshBuilder, reach: number): void => {
  b.paint(MAT.iron, COLOR.iron, 0.1);
  const path: P3[] = [];
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    path.push([0, 0.2 + Math.sin(t * Math.PI * 0.5) * 0.28 - Math.max(0, t - 0.7) * 0.75, -reach + t * reach]);
  }
  b.tube(path, 0.013, 5);
  b.at(0, 0.12, -reach + 0.01, () => b.box(0.09, 0.2, 0.02, { bevel: 0.004, skip: ['back'] }));
  b.paint(MAT.paint, '#2C3A4E', 0.1);
  b.lathe(
    [
      [0.17, 0.02],
      [0.155, 0.035],
      [0.075, 0.11],
      [0.04, 0.15],
      [0.036, 0.23],
      [0, 0.24],
    ],
    14,
    40,
  );
  b.paint(MAT.plaster, '#F0E2C4', 0.02);
  // The white inside of the shade
  b.lathe(
    [
      [0.036, 0.13],
      [0.07, 0.1],
      [0.15, 0.03],
      [0.17, 0.02],
    ]
      .reverse()
      .map(([r, y]) => [r, y] as P2)
      .reverse(),
    14,
    60,
  );
  b.paint(MAT.brass, COLOR.brass, 0.05);
  b.at(0, 0.05, 0, () =>
    b.lathe(
      [
        [0.02, 0],
        [0.024, 0.02],
        [0.024, 0.07],
        [0, 0.08],
      ],
      7,
    ),
  );
};

/** Bare bulb: only its socket and wire, up to (0, up, 0). */
export const bulbWire = (b: MeshBuilder, up: number): void => {
  b.paint(MAT.brass, COLOR.brass, 0.05);
  b.at(0, 0.035, 0, () =>
    b.lathe(
      [
        [0.02, 0],
        [0.024, 0.02],
        [0.022, 0.07],
        [0, 0.08],
      ],
      7,
    ),
  );
  b.paint(MAT.iron, '#15161A', 0.05);
  b.tube(
    [
      [0, 0.1, 0],
      [0.01, up * 0.5, 0.005],
      [0, up, 0],
    ],
    0.006,
    3,
  );
};

/** Points of a rope that hangs between two places. */
export const hang = (a: P3, c: P3, sag: number, n = 10): P3[] =>
  Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n;
    return [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (c[2] - a[2]) * t];
  });

export const wire = (b: MeshBuilder, a: P3, c: P3, sag = 0.25, r = 0.009, n = 10): void => {
  b.paint(MAT.iron, '#15161A', 0.05);
  b.tube(hang(a, c, sag, n), r, 3);
};

/** Cloth on two poles. The wall is z = 0, it reaches to z = d and hangs lower there. */
export const awning = (
  b: MeshBuilder,
  o: { w: number; d: number; drop?: number; color?: string; stripe?: number; poles?: number },
): void => {
  const { w, d, drop = 0.45, color = COLOR.lacquerMaroon, stripe = 0.55, poles = 0 } = o;
  b.paint(MAT.cloth, color, 0.05);
  const n = Math.round(w / 0.16);
  const stripes = Math.round(w / 0.3);
  b.sway((p) => Math.max(0, p.z / d - 0.6) * 0.8);
  const fold = (u: number, v: number) =>
    Math.sin(v * Math.PI) * 0.09 + Math.sin(u * w * 7) * 0.012 * v + Math.sin(u * Math.PI * 3) * 0.02 * v;
  b.grid(
    n,
    6,
    (u, v) => [(u - 0.5) * w, -v * drop - fold(u, v), (1 - v) * 0 + v * d],
    true,
    (u) => (Math.floor(u * stripes) % 2 ? 1 : stripe),
  );
  // The loose edge at the front
  b.grid(
    n,
    1,
    (u, v) => [
      (u - 0.5) * w,
      -drop - fold(u, 1) - v * (0.13 + 0.03 * Math.sin(u * stripes * Math.PI * 2)),
      d + 0.005 * Math.sin(u * w * 9),
    ],
    true,
    (u) => (Math.floor(u * stripes) % 2 ? 0.95 : stripe),
  );
  b.sway(null);
  b.paint(MAT.wood, COLOR.woodMid, 0.15);
  b.tube(
    [
      [-w / 2, -drop - 0.01, d],
      [0, -drop - 0.03, d],
      [w / 2, -drop - 0.01, d],
    ],
    0.018,
    5,
  );
  if (poles > 0)
    for (const s of [-1, 1])
      b.tube(
        [
          [s * (w / 2 - 0.05), -drop, d - 0.02],
          [s * (w / 2 - 0.04), -drop - poles / 2, d],
          [s * (w / 2 - 0.05), -drop - poles, d - 0.01],
        ],
        0.022,
        6,
      );
};

export const pot = (b: MeshBuilder, r = 0.2, color: string = COLOR.terracotta): void => {
  b.paint(MAT.tile, color, 0.14);
  b.lathe(
    [
      [0, 0],
      [r * 0.45, 0],
      [r * 0.85, r * 0.45],
      [r, r * 0.95],
      [r * 0.88, r * 1.35],
      [r * 0.5, r * 1.62],
      [r * 0.45, r * 1.75],
      [r * 0.6, r * 1.9],
      [r * 0.52, r * 1.92],
      [r * 0.38, r * 1.74],
      [0, r * 1.7],
    ],
    14,
    50,
  );
};

export const crate = (b: MeshBuilder, w = 0.5, h = 0.34, d = 0.36): void => {
  b.paint(MAT.wood, '#6b4a2c', 0.2);
  const rows = 3;
  const s = h / rows;
  for (let i = 0; i < rows; i++) {
    for (const z of [d / 2 - 0.01, -d / 2 + 0.01]) b.crooked(0, i * s + 0.01, z, () => b.box(w, s - 0.025, 0.018), 0.004, 0.5);
    for (const x of [w / 2 - 0.01, -w / 2 + 0.01]) b.crooked(x, i * s + 0.01, 0, () => b.box(0.018, s - 0.025, d - 0.03), 0.004, 0.5);
  }
  for (const x of [-1, 1]) for (const z of [-1, 1]) b.at(x * (w / 2 - 0.035), 0, z * (d / 2 - 0.035), () => b.box(0.04, h, 0.04));
  b.plane([-w / 2, 0.03, d / 2], [w, 0, 0], [0, 0, -d]);
};

export const sack = (b: MeshBuilder, h = 0.62, r = 0.25, color = '#8A744E'): void => {
  b.paint(MAT.cloth, color, 0.12);
  const lean = (b.random() - 0.5) * 0.12;
  const phase = b.random() * 6;
  const neck = 0.8;
  b.grid(
    26,
    11,
    (u, v) => {
      const a = u * Math.PI * 2;
      // Full below, drawn together by a string, a loose collar above it
      const body = v < 0.08 ? 0.78 + v * 2.8 : v < 0.5 ? 1 + 0.09 * Math.sin(v * 5) : 1.05 - ((v - 0.5) / (neck - 0.5)) ** 1.8 * 0.77;
      const k = v <= neck ? body : 0.28 + (v - neck) * 1.9;
      // Pleats run down from the neck and get lost in the belly, heavy corners sag
      const pleat = Math.sin(a * 8 + phase) * 0.13 * Math.min(1, Math.max(0, (v - 0.34) / 0.4)) * (v > neck ? 1.4 : 1);
      const slump = Math.sin(a * 3 + phase * 2) * 0.06 * (1 - v) + Math.sin(a * 2 + v * 5) * 0.035;
      const q = r * k * (1 + pleat + slump);
      return [
        Math.sin(a) * q + lean * v,
        v * h + (v > neck ? Math.sin(a * 5 + phase) * 0.02 : 0) - 0.02 * v * Math.sin(a + phase),
        Math.cos(a) * q * 0.86,
      ];
    },
    true,
  );
  b.paint(MAT.fibre, '#4e3d26', 0.1);
  for (let i = 0; i < 3; i++)
    b.at(lean * neck, h * (neck - 0.02) + i * 0.013, 0, () =>
      b.tube(
        circle(r * 0.31, 9).map(([x, y]) => [x, Math.sin(x * 40) * 0.003, y * 0.9] as P3),
        0.009,
        4,
        { closed: true },
      ),
    );
  // Seam down the side
  b.tube(
    Array.from(
      { length: 7 },
      (_, i): P3 => [r * (1.03 - (i > 4 ? (i - 4) * 0.2 : 0)) + lean * i * 0.11, h * (0.06 + i * 0.105), 0.02 * Math.sin(i * 2)],
    ),
    0.006,
    3,
  );
};

/** Leans by itself when placed inside b.at(..., { x: angle }). */
export const ladder = (b: MeshBuilder, h = 2.6, w = 0.42): void => {
  b.paint(MAT.wood, '#6f5233', 0.15);
  for (const s of [-1, 1]) b.at((s * w) / 2, 0, 0, () => b.box(0.05, h, 0.035, { bevel: 0.006 }));
  const n = Math.round(h / 0.3);
  for (let i = 0; i < n; i++)
    b.at(0, 0.18 + i * 0.3, 0, () => b.crooked(0, 0, 0, () => b.box(w, 0.032, 0.026, { skip: ['left', 'right'] }), 0.005, 1));
};

/** Woven string cot. */
export const cot = (b: MeshBuilder, w = 1.75, d = 0.8, h = 0.42): void => {
  b.paint(MAT.paint, COLOR.lacquerMaroon, 0.12);
  for (const x of [-1, 1])
    for (const z of [-1, 1])
      b.at((x * w) / 2, 0, (z * d) / 2, () =>
        b.lathe(
          [
            [0.022, 0],
            [0.04, 0.06],
            [0.026, 0.12],
            [0.034, h * 0.7],
            [0.048, h * 0.8],
            [0.048, h + 0.05],
            [0.03, h + 0.09],
            [0, h + 0.1],
          ],
          8,
          50,
        ),
      );
  b.paint(MAT.wood, COLOR.woodMid, 0.1);
  for (const z of [-1, 1]) b.at(0, h - 0.03, (z * d) / 2, () => b.box(w, 0.05, 0.05, { bevel: 0.01, skip: ['left', 'right'] }));
  for (const x of [-1, 1]) b.at((x * w) / 2, h - 0.03, 0, () => b.box(0.05, 0.05, d, { bevel: 0.01, skip: ['front', 'back'] }));
  b.paint(MAT.fibre, '#A08A63', 0.15);
  b.grid(
    10,
    5,
    (u, v) => [(u - 0.5) * (w - 0.05), h - 0.01 - 0.07 * Math.sin(u * Math.PI) * Math.sin(v * Math.PI), (0.5 - v) * (d - 0.05)],
    true,
    (u, v) => ((Math.floor(u * 10) + Math.floor(v * 5)) % 2 ? 0.75 : 1.05),
  );
};

export const bucket = (b: MeshBuilder, r = 0.15): void => {
  b.paint(MAT.iron, '#6f7680', 0.1);
  const h = r * 1.9;
  b.lathe(
    [
      [0, 0.01],
      [r * 0.72, 0],
      [r, h],
      [r * 1.05, h],
      [r * 1.05, h - 0.015],
    ],
    14,
    30,
  );
  b.lathe(
    [
      [r * 0.98, h],
      [r * 0.72, 0.03],
      [0, 0.03],
    ],
    14,
    30,
  );
  b.tube(
    Array.from({ length: 9 }, (_, i): P3 => [Math.cos((i / 8) * Math.PI) * r, h - Math.sin((i / 8) * Math.PI) * -r * 0.75, 0.02]),
    0.005,
    4,
  );
};

/** Satellite dish on a short pole, looking up along +z. */
export const dish = (b: MeshBuilder, r = 0.34): void => {
  b.paint(MAT.iron, COLOR.iron, 0.1);
  b.tube(
    [
      [0, 0, 0],
      [0, 0.35, 0],
      [0, 0.45, 0.06],
    ],
    0.018,
    6,
  );
  b.paint(MAT.paint, '#A9A79E', 0.05);
  b.at(
    0,
    0.5,
    0.05,
    () => {
      const cup: P2[] = [
        [0, 0],
        [r * 0.4, 0.015],
        [r * 0.75, 0.055],
        [r, 0.11],
      ];
      b.lathe(
        cup
          .slice()
          .reverse()
          .map(([x, y]) => [x, y + 0.006] as P2),
        18,
        60,
      );
      b.lathe(cup, 18, 60);
      b.paint(MAT.iron, '#22252b', 0.05);
      b.tube(
        [
          [0, 0.05, -r * 0.9],
          [0, 0.26, -r * 0.35],
          [0, 0.34, 0],
        ],
        0.009,
        4,
      );
      b.at(0, 0.32, 0, () => b.box(0.06, 0.06, 0.05));
    },
    { x: 0.95 },
  );
};

/** An old black roadster. Wheels along x, about 1.75 m long, standing at y = 0. */
export const bicycle = (b: MeshBuilder): void => {
  const r = 0.33;
  const wheel = (x: number) =>
    b.at(x, r, 0, () => {
      b.paint(MAT.fibre, '#17181B', 0.05);
      b.tube(circle(r - 0.015, 22), 0.017, 5, { closed: true });
      b.paint(MAT.iron, '#8b8f97', 0.05);
      b.tube(circle(r - 0.04, 18), 0.008, 3, { closed: true });
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2 + x;
        b.tube(
          [
            [Math.cos(a) * 0.02, Math.sin(a) * 0.02, 0.01],
            [Math.cos(a + 0.2) * (r - 0.04), Math.sin(a + 0.2) * (r - 0.04), 0],
          ],
          0.0028,
          3,
        );
      }
      b.at(
        0,
        0,
        -0.04,
        () =>
          b.lathe(
            [
              [0.022, 0],
              [0.022, 0.08],
            ],
            6,
          ),
        { x: Math.PI / 2 },
      );
    });
  wheel(-0.54);
  wheel(0.54);
  b.paint(MAT.paint, '#15181d', 0.05);
  const seat: P3 = [-0.2, 0.78, 0];
  const crank: P3 = [-0.06, 0.29, 0];
  const bar = (p: P3, q: P3, t = 0.014) => b.tube([p, q], t, 6);
  bar(crank, seat);
  bar([0.38, 0.72, 0], crank, 0.016);
  bar([0.36, 0.82, 0], [-0.19, 0.74, 0]);
  for (const s of [-0.05, 0.05]) {
    bar([-0.19, 0.74, 0], [-0.54, r, s], 0.009);
    bar(crank, [-0.54, r, s], 0.009);
    b.tube(
      [
        [0.38, 0.72, s * 0.4],
        [0.44, 0.55, s],
        [0.54, r, s],
      ],
      0.01,
      5,
    );
  }
  bar([0.39, 0.68, 0], [0.33, 0.98, 0], 0.016);
  b.tube(
    [
      [0.12, 0.93, 0.27],
      [0.27, 0.99, 0.22],
      [0.34, 0.99, 0],
      [0.27, 0.99, -0.22],
      [0.12, 0.93, -0.27],
    ],
    0.011,
    6,
  );
  b.paint(MAT.fibre, '#3b2417', 0.05);
  b.at(-0.22, 0.84, 0, () =>
    b.grid(
      6,
      5,
      (u, v) => {
        const w = 0.05 + 0.06 * (1 - u) ** 2;
        const a = (v - 0.5) * Math.PI;
        return [-0.13 + u * 0.27, Math.cos(a) * 0.045, -Math.sin(a) * w];
      },
      true,
    ),
  );
  bar(seat, [-0.22, 0.86, 0], 0.012);
  // Mudguard and carrier
  b.paint(MAT.paint, '#15181d', 0.05);
  for (const x of [-0.54, 0.54])
    b.tube(
      Array.from({ length: 9 }, (_, i): P3 => {
        const a = Math.PI * (0.15 + (i / 8) * 0.62) + (x > 0 ? 0.1 : 0.25);
        return [x + Math.cos(a) * (r + 0.02), r + Math.sin(a) * (r + 0.02), 0];
      }),
      0.02,
      4,
    );
  b.at(-0.6, 0.72, 0, () => b.box(0.34, 0.015, 0.13));
};

/** Two-wheeled wooden handcart, handles towards +x. */
export const handcart = (b: MeshBuilder): void => {
  const r = 0.42;
  b.paint(MAT.wood, '#5f4227', 0.18);
  for (let i = 0; i < 6; i++) b.crooked(0, 0.62, -0.42 + i * 0.168, () => b.box(1.7, 0.035, 0.15), 0.006, 0.4);
  for (const z of [-0.45, 0.45]) {
    b.at(0.25, 0.55, z, () => b.box(2.5, 0.07, 0.06, { bevel: 0.01 }));
    b.at(z > 0 ? -0.2 : -0.2, r, z * 1.28, () => {
      b.paint(MAT.wood, '#4a3320', 0.1);
      b.tube(circle(r - 0.03, 20), 0.032, 5, { closed: true });
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        b.tube(
          [
            [0, 0, 0],
            [Math.cos(a) * (r - 0.05), Math.sin(a) * (r - 0.05), 0],
          ],
          0.016,
          4,
        );
      }
      b.at(
        0,
        0,
        -0.07,
        () =>
          b.lathe(
            [
              [0, 0],
              [0.06, 0.0],
              [0.06, 0.14],
              [0, 0.14],
            ],
            9,
          ),
        { x: Math.PI / 2 },
      );
      b.paint(MAT.wood, '#5f4227', 0.18);
    });
  }
  b.at(0.72, 0, 0.35, () => b.box(0.05, 0.55, 0.05));
  b.at(0.72, 0, -0.35, () => b.box(0.05, 0.55, 0.05));
};

/** Washing on a line: shirts and lengths of cloth. */
export const washing = (b: MeshBuilder, a: P3, c: P3, colors: readonly string[], sag = 0.18): void => {
  wire(b, a, c, sag, 0.006, 12);
  const line = hang(a, c, sag, 40);
  const len = Math.hypot(c[0] - a[0], c[2] - a[2]);
  const turn = Math.atan2(-(c[2] - a[2]), c[0] - a[0]);
  let at = 0.12;
  let i = 0;
  while (at < 0.86) {
    const w = 0.42 + b.random() * 0.45;
    const h = 0.5 + b.random() * 0.45;
    const share = w / len;
    if (at + share > 0.93) break;
    const p = line[Math.round((at + share / 2) * 40)] as P3;
    const phase = b.random() * 6;
    b.paint(MAT.cloth, colors[i % colors.length] as string, 0.08);
    b.sway((q) => Math.min(1, Math.max(0, -q.y)) * 0.9);
    b.at(
      p[0],
      p[1],
      p[2],
      () =>
        b.grid(
          6,
          5,
          (u, v) => [
            (u - 0.5) * w * (1 - v * 0.06),
            -v * h - 0.02 * Math.sin(u * 7 + phase) * v,
            0.05 * Math.sin(u * 9 + phase) * v + 0.02 * Math.sin(v * 5),
          ],
          true,
        ),
      { y: turn },
    );
    b.sway(null);
    at += share + 0.05;
    i++;
  }
};

/** A paper kite that lost. */
export const kite = (b: MeshBuilder, color: string): void => {
  b.paint(MAT.paper, color, 0.05);
  b.sway(() => 0.5);
  b.grid(
    4,
    4,
    (u, v) => {
      const x = (u + v - 1) * 0.3;
      const y = (v - u) * 0.3;
      return [x, y, 0.05 * (1 - Math.abs(x) * 3) + 0.03 * Math.sin(x * 9)];
    },
    true,
  );
  b.paint(MAT.wood, '#C9A66B', 0.05);
  b.tube(
    [
      [0, -0.3, 0.05],
      [0, 0.3, 0.05],
    ],
    0.004,
    3,
  );
  b.tube(
    [
      [-0.3, 0, 0],
      [0, 0.12, 0.05],
      [0.3, 0, 0],
    ],
    0.004,
    3,
  );
  b.paint(MAT.fibre, color, 0.05);
  b.tube(
    [
      [0, -0.3, 0.05],
      [0.05, -0.5, 0.03],
      [-0.03, -0.75, 0.06],
      [0.06, -0.95, 0.02],
    ],
    0.007,
    3,
  );
  b.sway(null);
};

/** A small street tree: crooked trunk and blue-grey clumps. Nothing here is green at night. */
export const tree = (b: MeshBuilder, h = 3.6): void => {
  b.paint(MAT.wood, '#3b2f2a', 0.1);
  const crown: P3[] = [];
  b.tube(
    [
      [0, -0.1, 0],
      [0.06, h * 0.25, 0.04],
      [-0.05, h * 0.5, 0.02],
      [0.08, h * 0.72, -0.05],
    ],
    (t) => 0.11 - t * 0.055,
    7,
  );
  for (let i = 0; i < 6; i++) {
    const a = i * 1.05 + b.random();
    const y = h * (0.45 + 0.07 * i);
    const l = h * (0.3 - i * 0.02);
    const end: P3 = [Math.cos(a) * l, y + l * 0.7, Math.sin(a) * l];
    b.tube([[0, y - 0.1, 0], [end[0] * 0.5, y + l * 0.25, end[2] * 0.5], end], (t) => 0.045 * (1 - t) + 0.01, 5);
    crown.push(end, [end[0] * 0.55, y + l * 0.55, end[2] * 0.55]);
  }
  crown.push([0, h * 1.02, 0]);
  b.paint(MAT.fibre, '#3E4A5C', 0.25);
  b.sway(() => 0.35);
  // Leaves are small tilted cards in loose clumps, so the sky shows between them
  for (const c of crown)
    for (let i = 0; i < 26; i++) {
      const a = b.random() * Math.PI * 2;
      const e = Math.acos(b.random() * 2 - 1);
      const r = 0.2 + b.random() * 0.42;
      b.vary();
      b.at(
        c[0] + Math.sin(e) * Math.cos(a) * r,
        c[1] + Math.cos(e) * r * 0.7,
        c[2] + Math.sin(e) * Math.sin(a) * r,
        () => {
          const s = 0.05 + b.random() * 0.045;
          const up = [0, 0, 0].map(() => b.random() - 0.5) as [number, number, number];
          for (const f of [1, -1]) {
            const ids = [
              b.vertex(-s, -s * 0.5, 0, up[0], 0.6, f * 0.7),
              b.vertex(s * 0.4, -s * 0.9, 0, up[0], 0.6, f * 0.7),
              b.vertex(s * 1.3, s * 0.3, 0, up[1], 0.6, f * 0.7),
              b.vertex(-s * 0.2, s * 0.9, 0, up[2], 0.6, f * 0.7),
            ] as [number, number, number, number];
            if (f > 0) b.quad(...ids);
            else b.quad(ids[3], ids[2], ids[1], ids[0]);
          }
        },
        { y: b.random() * 6, x: b.random() * 2 - 1 },
      );
    }
  b.sway(null);
};
