import { BOARDS, GATE_Z } from '../../shared/layout.ts';
import { COLOR } from '../../shared/tokens.ts';
import type { MeshBuilder } from '../kit/builder.ts';
import * as F from '../kit/facade.ts';
import { bicycle, crate, pot, sack, wire } from '../kit/street.ts';
import { lot, PLASTER } from '../lots.ts';
import { MAT } from '../materials/ids.ts';
import { alongFront, onFront } from './frame.ts';
import { roof } from './house.ts';

const WOOD = '#4A2D1C';
/** Petals and size of each carved flower, left post then right post, from below. No two are alike, one has lost half of itself. */
const FLOWERS = [
  [8, 1.05, 8],
  [6, 0.92, 6],
  [9, 1.12, 9],
  [7, 1.0, 7],
  [10, 1.15, 4],
  [5, 0.9, 5],
] as const;

/** One carved post without its stone. Bottom middle at the origin, s = -1 left, 1 right. */
const gatePost = (b: MeshBuilder, s: -1 | 1): void => {
  b.paint(MAT.wood, WOOD, 0.06);
  b.box(0.42, 3.4, 0.5, { bevel: 0.03, grain: 'y' });
  // Carved bands and flowers on the side you walk towards
  for (const y of [0.07, 0.95, 1.83, 2.71]) {
    b.paint(MAT.wood, '#5d3a24', 0.08);
    b.crooked(0, y, 0, () => b.box(0.49, 0.1, 0.57, { bevel: 0.022 }), 0.008, 1);
  }
  [0.56, 1.44, 2.32].forEach((y, n) => {
    const [petals, size, left] = FLOWERS[n + (s > 0 ? 3 : 0)] as (typeof FLOWERS)[number];
    b.paint(MAT.wood, COLOR.woodRed, 0.12);
    b.at(
      s * 0.01,
      y,
      0.25,
      () => {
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
        for (let i = 0; i < left; i++) {
          const a = (i / petals) * Math.PI * 2 + n;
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
      },
      { s: size },
    );
  });
  b.at(-s * 0.2, 2.55, 0, () => F.bracket(b, { out: 0.78, h: 1.02, t: 0.13, color: WOOD, fine: true }), { y: (-s * Math.PI) / 2 });
};
const FOOT = 0.55;

/** The proud half of the gate: beam, fringe and right post. The bake keeps its shade, the browser draws it as a lie. */
export const gateWhole = (b: MeshBuilder): void => {
  b.at(0, 0, GATE_Z, () => {
    b.at(2.38, FOOT, 0, () => gatePost(b, 1));
    b.at(0, 4.2, 0, () => F.beam(b, { w: 5.5, h: 0.42, d: 0.56, color: WOOD }));
    b.at(0, 4.13, 0.3, () => F.cornice(b, { w: 4.3, color: COLOR.woodRed, size: 0.7 }));
  });
};

/** What it really is: the beam has snapped and sags, the right post leans and is split, two raw timbers carry the load. */
export const gateBroken = (b: MeshBuilder): void => {
  const splinters = (x: number, y: number, dir: 1 | -1) => {
    for (let i = 0; i < 9; i++) {
      b.paint(MAT.wood, i % 3 ? '#A9794A' : '#6a4428', 0.2);
      const h = 0.05 + b.random() * 0.05;
      b.at(
        x,
        y + 0.03 + i * 0.04,
        -0.24 + ((i * 5) % 9) * 0.06,
        () => b.at((dir * (0.1 + (i % 4) * 0.05)) / 2, 0, 0, () => b.box(0.16 + (i % 4) * 0.07, h, 0.06, { maxEdge: 9 })),
        { z: (b.random() - 0.5) * 0.3 },
      );
    }
  };
  b.at(0, 0, GATE_Z, () => {
    // Darkness behind the gap
    b.paint(MAT.wood, '#080504', 0);
    b.at(0, 4.3, -0.2, () => b.box(5.2, 0.42, 0.08, { skip: ['back'] }));
    // Two halves, hanging down towards the break
    const at = 0.42;
    b.at(
      -2.75,
      4.2,
      0,
      () => {
        b.at((at + 2.75) / 2, 0, 0, () => F.beam(b, { w: at + 2.75, h: 0.42, d: 0.56, color: WOOD }));
        splinters(at + 2.75, 0, 1);
        b.at(1.35, -0.07, 0.3, () => F.cornice(b, { w: 2.0, color: COLOR.woodRed, size: 0.7 }));
      },
      { z: -0.098 },
    );
    b.at(
      2.75,
      4.2,
      0,
      () => {
        b.at(-(2.75 - at) / 2, 0, 0, () => F.beam(b, { w: 2.75 - at, h: 0.42, d: 0.56, color: WOOD }));
        splinters(-(2.75 - at), 0, -1);
      },
      { z: 0.13 },
    );
    // A piece of the fringe hangs by one nail
    b.at(2.2, 4.02, 0.33, () => b.at(-0.55, 0, 0, () => F.cornice(b, { w: 1.1, color: COLOR.woodRed, size: 0.7 })), { z: 0.62 });
    // The post leans into the lane, open from top to bottom
    b.at(
      2.38,
      FOOT,
      0,
      () => {
        gatePost(b, 1);
        // It opens towards the foot. Torn pale wood on one side catches the lamp, the other falls into the dark
        const jag = [0.02, -0.03, 0.05, -0.01, 0.06, 0.02, 0.07, -0.02, 0.03, -0.05, 0.01, -0.03, 0.02, -0.01];
        const wide = [0.075, 0.058, 0.066, 0.036, 0.05, 0.022, 0.034, 0.014, 0.026, 0.009, 0.015, 0.006, 0.009, 0.002];
        const split = (dx: number, grow: number, z: number, color: string) => {
          const left: [number, number][] = [];
          const right: [number, number][] = [];
          jag.forEach((x, n) => {
            const y = 0.03 + (n / (jag.length - 1)) ** 0.92 * 3.3;
            const w = (wide[n] as number) * grow;
            left.push([x - w + dx, y]);
            right.push([x + w + dx + 0.004, y + 0.04]);
          });
          b.paint(MAT.wood, color, 0.05);
          b.at(-0.02, 0, z, () => b.extrude([...right, ...left.reverse()], 0.004, { back: false }));
        };
        split(0.022, 1.35, 0.288, '#86603A');
        split(0, 1, 0.293, '#070403');
        // Long splinters still hanging on
        for (let n = 0; n < 7; n++) {
          b.paint(MAT.wood, n % 2 ? '#B98C58' : '#8a5f38', 0.15);
          b.at(0.03 + (n % 3) * 0.03, 0.12 + n * 0.3, 0.29, () => b.box(0.014, 0.26, 0.02, { maxEdge: 9 }), {
            z: (n % 2 ? -0.2 : 0.14) * (1 + (n % 3) * 0.4),
            x: 0.14,
          });
        }
      },
      { z: 0.062 },
    );
    // Two raw timbers meet right under the break
    const prop = (x0: number, z0: number) => {
      const [x1, y1, z1] = [at + Math.sign(x0) * 0.12, 3.72, -0.32];
      const run = Math.hypot(x1 - x0, z1 - z0);
      const turn = { y: Math.atan2(x1 - x0, z1 - z0), x: Math.atan2(run, y1) };
      b.paint(MAT.wood, '#8C6A43', 0.12);
      b.at(x0, 0, z0, () => b.box(0.17, Math.hypot(run, y1), 0.15, { bevel: 0.014, grain: 'y' }), turn);
      // Mud splashed up, and a flat stone
      b.paint(MAT.fibre, '#241810', 0.1);
      b.at(x0, 0.04, z0, () => b.box(0.182, 0.55, 0.162, { grain: 'y' }), turn);
      b.paint(MAT.stone, '#5b534b', 0.1);
      b.at(x0, 0, z0, () => b.box(0.42, 0.08, 0.36, { bevel: 0.015 }));
    };
    prop(-1.72, 0.5);
    prop(1.72, 0.62);
    b.paint(MAT.wood, '#76573A', 0.12);
    b.at(at, 3.66, -0.3, () => b.box(1.25, 0.13, 0.34, { bevel: 0.012, grain: 'x' }), { z: 0.03 });
    b.at(at - 0.02, 2.05, 0.2, () => b.box(1.75, 0.1, 0.08, { bevel: 0.01, grain: 'x' }), { z: -0.05 });
    // Rope at the crossing and round the split post
    b.paint(MAT.fibre, '#8F7850', 0.15);
    const wound = (x: number, y: number, rx: number, rz: number, turns: number, z = 0) => {
      for (let i = 0; i < turns; i++)
        b.tube(
          Array.from({ length: 17 }, (_, k): [number, number, number] => {
            const a = (k / 16) * Math.PI * 2;
            return [x + Math.cos(a) * rx, y + i * 0.042 + Math.sin(k * 2 + i) * 0.006, z + Math.sin(a) * rz];
          }),
          0.021,
          5,
        );
    };
    wound(at, 3.42, 0.3, 0.16, 4, -0.3);
    wound(2.29, 1.95, 0.3, 0.33, 5);
  });
};

/** The carved timber gate of the pol, with a small room above it. Opening 4.4 m wide, 4.2 m high. */
export const gate = (b: MeshBuilder): void => {
  const wood = WOOD;
  b.at(0, 0, GATE_Z, () => {
    for (const s of [-1, 1] as const) {
      b.paint(MAT.stone, '#5d554d', 0.06);
      b.crooked(s * 2.38, 0, 0, () => b.box(0.6, FOOT, 0.72, { bevel: 0.035, skip: ['bottom'] }), 0.01, 1.2);
    }
    b.at(-2.38, FOOT, 0, () => gatePost(b, -1));
    // The room over the gate
    b.at(0, 4.62, 0.12, () => {
      const windows = [-1.15, 1.15].map((x) => ({ x, y: 0.55, w: 0.8, h: 0.95 }));
      F.wall(b, { w: 5.3, h: 1.85, color: PLASTER.rose, openings: windows, foot: 0, sides: 1.5, bulge: 0.02 });
      const right = windows[1] as F.Opening;
      b.at(right.x, right.y, 0, () => F.shutters(b, { w: right.w, h: right.h, color: '#35437A', open: 0.35, lit: false, slats: 7 }));
      b.at(0, 0.62, 0.0, () => F.lattice(b, { w: 0.8, h: 0.8, pattern: 1, color: wood }));
      roof(b, 5.3, 1.85, 0, 1.6);
    });
  });
};

/** The friendly lit window over the sign. The bake sees it as a source of light, the browser draws it as a lie. */
export const gateWindow = (b: MeshBuilder): void => {
  b.at(-1.15, 4.62 + 0.55, GATE_Z + 0.12, () => F.shutters(b, { w: 0.8, h: 0.95, color: '#35437A', open: 0.8, lit: true, slats: 7 }));
};
/** What it is: a window painted on a wall. The words canvas paints it. */
export const FAKE_WINDOW = { pos: [-1.15, 5.65, GATE_Z + 0.19] as const, w: 1.62, h: 1.5 };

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

/** A niche with a small oil lamp. */
const oilNiche = (b: MeshBuilder, niche: F.Opening) => {
  b.paint(MAT.plaster, '#3a2a20', 0.05);
  b.plane([niche.x - niche.w / 2, niche.y, -0.235], [niche.w, 0, 0], [0, niche.h, 0]);
  b.at(niche.x, niche.y, -0.08, () => {
    b.paint(MAT.tile, COLOR.terracotta, 0.1);
    b.lathe(
      [
        [0, 0],
        [0.05, 0],
        [0.085, 0.035],
        [0.075, 0.04],
        [0, 0.028],
      ],
      12,
      50,
    );
    b.paint(MAT.glow, '#FFC070', 0);
    b.at(0, 0.035, 0.05, () =>
      b.lathe(
        [
          [0, 0],
          [0.012, 0.018],
          [0.008, 0.045],
          [0, 0.075],
        ],
        6,
        90,
      ),
    );
  });
  b.paint(MAT.wood, COLOR.woodDark, 0.1);
  b.at(niche.x, niche.y - 0.06, 0.02, () => b.box(niche.w + 0.16, 0.06, 0.14, { bevel: 0.01, skip: ['back'] }));
};

/** A patchwork quilt that did not get dry: triangles and squares, sewn by hand, hanging from a pole. */
const quilt = (b: MeshBuilder, x: number) => {
  const colors = ['#7A1D1A', '#C98A2E', '#CFC3AE', '#35437A', '#8E4A32', '#3B2A3A'];
  const cols = 7;
  const rows = 6;
  const cell = 0.27;
  const at = (u: number, v: number): [number, number, number] => [
    (u - cols / 2) * cell,
    2.52 - v * cell - 0.035 * Math.sin((u / cols) * Math.PI) - 0.012 * Math.sin(u * 2.1),
    0.15 + 0.075 * Math.sin(u * 1.9 + v * 0.3) * (0.45 + (0.8 * v) / rows),
  ];
  b.sway((p) => Math.min(0.8, Math.max(0, 2.4 - p.y) * 0.35));
  b.at(x, 0, 0, () => {
    const patch = (points: [number, number][], color: string) => {
      b.paint(MAT.cloth, color, 0.18);
      const ids = points.map(([u, v]) => b.vertex(...at(u, v), -0.75 * Math.cos(u * 1.9 + v * 0.3), 0, 1));
      for (let i = 1; i < ids.length - 1; i++) b.tri(ids[0] as number, ids[i + 1] as number, ids[i] as number);
    };
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++) {
        const k = (r * 3 + c * 5 + ((r * c) % 3)) % colors.length;
        if ((r + c) % 2)
          patch(
            [
              [c, r],
              [c + 1, r],
              [c + 1, r + 1],
              [c, r + 1],
            ],
            colors[k] as string,
          );
        else {
          patch(
            [
              [c, r],
              [c + 1, r],
              [c, r + 1],
            ],
            colors[k] as string,
          );
          patch(
            [
              [c + 1, r],
              [c + 1, r + 1],
              [c, r + 1],
            ],
            colors[(k + 2) % colors.length] as string,
          );
        }
      }
    b.sway(null);
    b.paint(MAT.wood, '#6f5233', 0.1);
    b.tube(
      [
        [-1.15, 2.53, 0.075],
        [0, 2.5, 0.075],
        [1.15, 2.54, 0.075],
      ],
      0.022,
      7,
    );
  });
};

/** Outside the gate: two old walls, dark and close, that frame the first picture. People have used them for a hundred years. */
export const flanks = (b: MeshBuilder): void => {
  for (const id of ['W0', 'E0'] as const) {
    const l = lot(id);
    const w = l.to - l.from;
    const left = id === 'W0';
    onFront(b, l, () => {
      const x = (z: number) => alongFront(l, z);
      const windows = (left ? [0.6, 5.2] : [4.4]).map((z) => ({ x: x(z), y: left ? 3.3 : 3.6, w: left ? 0.8 : 1.0, h: left ? 1.05 : 0.8 }));
      const niche = { x: x(-2.35), y: 1.35, w: 0.42, h: 0.6 };
      const door = { x: x(left ? 3.4 : 0.9), y: 0.18, w: 1.0, h: 1.95 };
      F.wall(b, {
        w,
        h: l.height,
        color: PLASTER[l.palette],
        openings: left ? [...windows, niche, door] : [...windows, door],
        foot: 0.72,
        sides: l.depth,
        bulge: 0.06,
      });
      windows.forEach((o, i) => {
        b.at(o.x, o.y, 0, () => F.shutters(b, { w: o.w, h: o.h, color: '#4A5468', open: i ? 0.04 : 0.3, lit: false, slats: 7 }));
        b.paint(MAT.tile, COLOR.terracotta, 0.1);
        b.at(o.x, o.y + o.h + 0.2, 0, () => F.tileRoof(b, { w: 1.3, d: 0.42, rise: 0.2, sag: 0.01 }));
      });
      b.at(door.x, door.y, 0, () => F.door(b, { w: door.w, h: door.h, color: left ? '#35437A' : '#5B2A3C', plain: true }));
      b.paint(MAT.stone, COLOR.stone, 0.1);
      b.at(door.x, 0, 0.1, () => b.box(1.4, 0.18, 0.42, { bevel: 0.02, skip: ['bottom', 'back'] }));
      if (left) oilNiche(b, niche);
      else quilt(b, x(-2.0));
      // Band between the floors, a rain pipe, and the electricity that came later
      b.at(0, 2.78, 0, () => F.cornice(b, { w, size: 0.62, color: COLOR.woodDark, fringe: false }));
      b.paint(MAT.iron, '#4b4f57', 0.12);
      const px = x(left ? -3.55 : -3.7);
      b.tube(
        [
          [px, l.height - 0.1, 0.09],
          [px, 2.6, 0.1],
          [px + 0.02, 0.4, 0.1],
          [px + 0.05, 0.16, 0.2],
        ],
        0.042,
        8,
      );
      for (const y of [0.9, 2.3, 4.0]) b.at(px, y, 0.05, () => b.box(0.13, 0.035, 0.13));
      if (left) {
        const mx = x(-1.25);
        b.paint(MAT.paint, '#6d7078', 0.08);
        b.at(mx, 1.5, 0.05, () => b.box(0.3, 0.4, 0.12, { bevel: 0.012 }));
        wire(b, [mx - 0.08, 1.9, 0.06], [mx - 0.1, 2.72, 0.13], 0.0, 0.008, 4);
        wire(b, [mx + 0.06, 1.9, 0.06], [x(-4.2), 3.0, 0.16], 0.12, 0.007, 8);
      }
      wire(b, [x(7), 3.02, 0.17], [x(-4.2), 3.06, 0.17], 0.09, 0.011, 14);
      if (left) {
        b.at(x(-0.4), 0, 0.3, () => bicycle(b), { x: -0.16 });
        b.at(x(4.6), 0, 0.28, () => pot(b, 0.22));
      } else {
        b.at(x(-1.7), 0, 0.3, () => pot(b, 0.24));
        b.at(x(-1.2), 0, 0.27, () => pot(b, 0.17, '#7d4a35'));
        b.at(x(-2.9), 0, 0.32, () => crate(b, 0.5, 0.3, 0.34));
        b.at(x(-2.86), 0.31, 0.3, () => sack(b, 0.36, 0.16));
      }
      b.at(0, l.height - 0.18, 0, () => F.cornice(b, { w, size: 0.8 }));
      roof(b, w, l.height, 0, l.depth);
    });
  }
};
