import { BOARDS, GATE_Z } from '../../shared/layout.ts';
import { COLOR } from '../../shared/tokens.ts';
import type { MeshBuilder } from '../kit/builder.ts';
import * as F from '../kit/facade.ts';
import { bicycle, crate, pot, sack, wire } from '../kit/street.ts';
import { lot, PLASTER } from '../lots.ts';
import { MAT } from '../materials/ids.ts';
import { alongFront, onFront } from './frame.ts';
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
            const petals = 6 + Math.round(y + s);
            for (let i = 0; i < petals; i++) {
              const a = (i / petals) * Math.PI * 2;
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

/** What holds the proud right post: a crack from top to bottom, two raw props, rope, a wedge. */
export const gateProps = (b: MeshBuilder): void => {
  const front = GATE_Z + 0.29;
  b.paint(MAT.wood, '#050302', 0);
  const jag = [0, 0.05, -0.03, 0.06, -0.02, 0.07, 0.0, 0.05, -0.05, 0.02, -0.04, 0.03];
  const left: [number, number][] = [];
  const right: [number, number][] = [];
  jag.forEach((x, i) => {
    const t = i / (jag.length - 1);
    const wide = 0.008 + 0.034 * Math.sin(t * Math.PI) ** 0.7;
    left.push([x - wide, 0.6 + t * 3.2]);
    right.push([x + wide, 0.6 + t * 3.2 + 0.03]);
  });
  b.at(2.36, 0, front - 0.005, () => b.extrude([...right, ...left.reverse()], 0.012, { back: false }));
  // Splinters along it
  b.paint(MAT.wood, '#B98C58', 0.2);
  for (let i = 0; i < 9; i++)
    b.at(2.3 + (i % 2) * 0.13, 0.85 + i * 0.32, front, () => b.box(0.02, 0.2, 0.05, { maxEdge: 9 }), {
      z: (i % 2 ? -1 : 1) * 0.35,
      x: 0.25,
    });
  // Raw new timber leaning against old carving
  const prop = (x0: number, z0: number, x1: number, y1: number, z1: number) => {
    const run = Math.hypot(x1 - x0, z1 - z0);
    const len = Math.hypot(run, y1);
    b.paint(MAT.wood, '#8C6A43', 0.12);
    b.at(x0, 0, z0, () => b.box(0.15, len, 0.13, { bevel: 0.012, grain: 'y' }), {
      y: Math.atan2(x1 - x0, z1 - z0),
      x: Math.atan2(run, y1),
    });
    b.paint(MAT.stone, '#6d655c', 0.1);
    b.at(x0, 0, z0, () => b.box(0.36, 0.09, 0.32, { bevel: 0.015 }));
    // Mud splashed up the first half metre, and trodden earth that ties it to the ground
    b.paint(MAT.fibre, '#241810', 0.1);
    b.at(x0, 0.05, z0, () => b.box(0.162, 0.42, 0.142, { grain: 'y' }), { y: Math.atan2(x1 - x0, z1 - z0), x: Math.atan2(run, y1) });
    b.at(x0, 0.002, z0, () =>
      b.lathe(
        [
          [0.42, 0],
          [0.33, 0.018],
          [0.2, 0.05],
          [0, 0.07],
        ],
        13,
        80,
      ),
    );
  };
  prop(1.62, -3.55, 2.2, 3.35, front + 0.02);
  prop(2.3, -3.3, 2.42, 2.45, front + 0.02);
  b.paint(MAT.wood, '#76573A', 0.12);
  b.crooked(2.38, 2.42, front + 0.05, () => b.box(0.72, 0.12, 0.07, { bevel: 0.01, grain: 'x' }), 0.01, 4);
  // Rope, wound round and round
  b.paint(MAT.fibre, '#8F7850', 0.15);
  for (let i = 0; i < 5; i++)
    b.tube(
      Array.from({ length: 13 }, (_, k): [number, number, number] => {
        const a = (k / 12) * Math.PI;
        return [2.38 - Math.cos(a) * 0.31, 1.72 + i * 0.042 + Math.sin(k + i) * 0.006, front - 0.2 + Math.sin(a) * 0.3];
      }),
      0.02,
      5,
    );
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
