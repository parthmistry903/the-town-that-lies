import { COLOR } from '../../shared/tokens.ts';
import { MAT } from '../materials/ids.ts';
import { MAX_EDGE, type MeshBuilder, type P2, type P3 } from './builder.ts';

/** Parts of a house front. Frame of every part: x right, y up, z out of the wall. The wall itself is z = 0. */

export interface Opening {
  /** Middle. */
  x: number;
  /** Lower edge. */
  y: number;
  w: number;
  h: number;
}

const lines = (from: number, to: number, stops: readonly number[], maxEdge: number): number[] => {
  const all = [from, ...stops.filter((s) => s > from + 1e-4 && s < to - 1e-4), to].sort((a, b) => a - b);
  const out: number[] = [];
  for (let i = 0; i < all.length - 1; i++) {
    const a = all[i] as number;
    const b = all[i + 1] as number;
    if (b - a < 1e-4) continue;
    const n = Math.max(1, Math.ceil((b - a) / maxEdge));
    for (let k = 0; k < n; k++) out.push(a + ((b - a) * k) / n);
  }
  out.push(to);
  return out;
};

export interface WallOptions {
  w: number;
  h: number;
  color: string;
  openings?: readonly Opening[];
  /** How deep windows and doors sit. */
  reveal?: number;
  /** Height of the stone foot, 0 for none. */
  foot?: number;
  bulge?: number;
  /** Side walls going back this far. */
  sides?: number;
  y0?: number;
}

/** Plaster with openings really cut out, a stone foot, and a belly that no builder intended. */
export const wall = (b: MeshBuilder, o: WallOptions): void => {
  const { w, h, openings = [], reveal = 0.24, foot = 0.6, bulge = 0.035, sides = 0, y0 = 0 } = o;
  b.paint(MAT.plaster, o.color, 0.03);
  const phase = b.random() * 6;
  const belly = (x: number, y: number) =>
    bulge * Math.sin((x / w + 0.5) * Math.PI) * Math.sin(((y - y0) / h) * Math.PI) +
    bulge * 0.4 * Math.sin(x * 1.3 + phase) * Math.sin(y * 1.1 + phase);
  const xs = lines(
    -w / 2,
    w / 2,
    openings.flatMap((p) => [p.x - p.w / 2, p.x + p.w / 2]),
    MAX_EDGE,
  );
  const ys = lines(
    y0,
    y0 + h,
    openings.flatMap((p) => [p.y, p.y + p.h]),
    MAX_EDGE,
  );
  const ids = ys.map((y) =>
    xs.map((x) => {
      const e = 0.05;
      const dx = (belly(x + e, y) - belly(x - e, y)) / (2 * e);
      const dy = (belly(x, y + e) - belly(x, y - e)) / (2 * e);
      const l = Math.hypot(dx, dy, 1);
      return b.vertex(x, y, belly(x, y), -dx / l, -dy / l, 1 / l);
    }),
  );
  const inside = (x: number, y: number) => openings.some((p) => Math.abs(x - p.x) < p.w / 2 && y > p.y && y < p.y + p.h);
  for (let j = 0; j < ys.length - 1; j++)
    for (let i = 0; i < xs.length - 1; i++) {
      const cx = ((xs[i] as number) + (xs[i + 1] as number)) / 2;
      const cy = ((ys[j] as number) + (ys[j + 1] as number)) / 2;
      if (inside(cx, cy)) continue;
      const lo = ids[j] as number[];
      const hi = ids[j + 1] as number[];
      b.quad(lo[i] as number, lo[i + 1] as number, hi[i + 1] as number, hi[i] as number);
    }
  for (const p of openings) {
    const l = p.x - p.w / 2;
    const r = p.x + p.w / 2;
    const t = p.y + p.h;
    b.plane([l, p.y, 0.03], [0, 0, -reveal - 0.03], [0, p.h, 0]);
    b.plane([r, p.y, -reveal], [0, 0, reveal + 0.03], [0, p.h, 0]);
    b.plane([l, t, 0.03], [0, 0, -reveal - 0.03], [p.w, 0, 0]);
    b.plane([l, p.y, -reveal], [0, 0, reveal + 0.03], [p.w, 0, 0]);
  }
  if (sides > 0) {
    b.plane([w / 2, y0, 0], [0, 0, -sides], [0, h, 0], 1.1);
    b.plane([-w / 2, y0, -sides], [0, 0, sides], [0, h, 0], 1.1);
  }
  if (foot > 0) stoneFoot(b, o);
};

/** The stone band at the bottom of a wall, with gaps for the doors. */
const stoneFoot = (b: MeshBuilder, o: WallOptions): void => {
  const { w, openings = [], foot = 0.6, y0 = 0 } = o;
  b.paint(MAT.stone, COLOR.stone, 0.12);
  const doors = openings.filter((p) => p.y < y0 + foot).sort((p, q) => p.x - q.x);
  let from = -w / 2;
  for (const p of [...doors, { x: w / 2 + 1, w: 2 }]) {
    const to = Math.min(w / 2, p.x - p.w / 2);
    if (to - from > 0.05)
      b.at((from + to) / 2, y0, 0, () => {
        b.moulding(
          [
            [0.07, 0],
            [0.07, foot - 0.09],
            [0.1, foot - 0.07],
            [0.1, foot - 0.02],
            [0.02, foot + 0.02],
          ],
          to - from,
        );
      });
    from = p.x + p.w / 2;
  }
};

export { stoneFoot as foot };

/** The raised step in front of a house, with two smaller steps down to the lane. */
export const otla = (b: MeshBuilder, o: { w: number; h?: number; d?: number; door?: number; color?: string }): void => {
  const { w, h = 0.45, d = 0.7, door = 0 } = o;
  b.paint(MAT.stone, o.color ?? '#57504A', 0.08);
  const slabs = Math.max(2, Math.round(w / 1.15));
  const sw = w / slabs;
  for (let i = 0; i < slabs; i++)
    b.at(-w / 2 + sw * (i + 0.5), h - 0.09, d / 2 + 0.005, () => {
      b.crooked(0, 0, 0, () => b.box(sw - 0.012, 0.09, d + 0.03, { bevel: 0.018, skip: ['bottom', 'back'], grain: 'x' }), 0.004, 0.25);
    });
  b.paint(MAT.stone, COLOR.stone, 0.1);
  b.moulding(
    [
      [d - 0.03, 0],
      [d - 0.045, h - 0.09],
    ],
    w,
    { caps: true },
  );
  if (door !== null)
    b.crooked(door, 0, d, () => {
      b.box(1.25, 0.16, 0.3, { bevel: 0.02, skip: ['bottom', 'back'] });
      b.at(0, 0.15, -0.09, () => b.box(1.05, 0.15, 0.2, { bevel: 0.02, skip: ['bottom', 'back'] }));
    });
};

/** Carved wooden column: square base, lotus ring, eight-sided shaft, flared head. */
export const column = (b: MeshBuilder, o: { h?: number; r?: number; color?: string } = {}): void => {
  const { h = 2.45, r = 0.085 } = o;
  b.paint(MAT.wood, o.color ?? COLOR.woodMid, 0.1).grain('y');
  const k = r / 0.085;
  b.box(0.27 * k, 0.2, 0.27 * k, { bevel: 0.018, skip: ['bottom'] });
  b.at(0, 0.2, 0, () => {
    b.lathe(
      [
        [0.125 * k, 0],
        [0.145 * k, 0.03],
        [0.13 * k, 0.075],
        [0.095 * k, 0.1],
        [0.1 * k, 0.125],
        [0.088 * k, 0.15],
      ],
      14,
      50,
    );
    const top = h - 0.2;
    b.lathe(
      [
        [0.092 * k, 0.15],
        [0.08 * k, top * 0.34],
      ],
      8,
      0,
      true,
    );
    b.lathe(
      [
        [0.08 * k, top * 0.34],
        [0.104 * k, top * 0.352],
        [0.104 * k, top * 0.372],
        [0.08 * k, top * 0.386],
      ],
      12,
      30,
    );
    b.lathe(
      [
        [0.079 * k, top * 0.386],
        [0.068 * k, top - 0.42],
      ],
      8,
      0,
      true,
    );
    b.lathe(
      [
        [0.07 * k, top - 0.42],
        [0.1 * k, top - 0.4],
        [0.1 * k, top - 0.37],
        [0.072 * k, top - 0.34],
        [0.085 * k, top - 0.27],
        [0.13 * k, top - 0.19],
        [0.158 * k, top - 0.15],
        [0.158 * k, top - 0.12],
        [0.12 * k, top - 0.09],
      ],
      14,
      46,
    );
    b.at(0, top - 0.09, 0, () => b.box(0.34 * k, 0.09, 0.3 * k, { bevel: 0.014, grain: 'x' }));
  });
};

/** Runs fn in a frame where drawing in x,y means drawing in "out of the wall, up". Centred on its thickness. */
const sideways = (b: MeshBuilder, thickness: number, fn: () => void) => b.at(thickness / 2, 0, 0, fn, { y: -Math.PI / 2 });

const bezier = (p0: P2, p1: P2, p2: P2, p3: P2, t: number): P2 => {
  const s = 1 - t;
  const f = (i: 0 | 1) => s * s * s * p0[i] + 3 * s * s * t * p1[i] + 3 * s * t * t * p2[i] + t * t * t * p3[i];
  return [f(0), f(1)];
};

/** Flat round knob on both faces of a carved board. */
const rosette = (b: MeshBuilder, r: number, thickness: number, fine: boolean) => {
  const profile: P2[] = fine
    ? [
        [r, 0],
        [r, 0.012],
        [r * 0.62, 0.02],
        [r * 0.5, 0.012],
        [r * 0.3, 0.026],
        [0, 0.03],
      ]
    : [
        [r, 0],
        [r * 0.8, 0.018],
        [0, 0.026],
      ];
  for (const s of [0, 1]) b.at(0, 0, s ? thickness : 0, () => b.lathe(profile, fine ? 10 : 7, 35), { x: s ? Math.PI / 2 : -Math.PI / 2 });
};

/** S-shaped carved strut that carries a balcony or a beam. Its foot is at the wall, its head at (out, h). */
export const bracket = (b: MeshBuilder, o: { out?: number; h?: number; t?: number; color?: string; fine?: boolean } = {}): void => {
  const { out = 0.62, h = 0.72, t = 0.07, fine = false } = o;
  b.paint(MAT.wood, o.color ?? COLOR.woodMid, 0.12).grain('y');
  const left: P2[] = [];
  const right: P2[] = [];
  const steps = fine ? 16 : 9;
  for (let i = 0; i <= steps; i++) {
    const k = i / steps;
    const p = bezier([0.05, 0], [0.02 + out * 0.42, h * 0.12], [out * 0.02, h * 0.78], [out, h * 0.96], k);
    const q = bezier([0.05, 0], [0.02 + out * 0.42, h * 0.12], [out * 0.02, h * 0.78], [out, h * 0.96], Math.min(1, k + 0.01));
    const r = k < 1 ? p : bezier([0.05, 0], [0.02 + out * 0.42, h * 0.12], [out * 0.02, h * 0.78], [out, h * 0.96], 0.99);
    const dx = k < 1 ? q[0] - p[0] : p[0] - r[0];
    const dy = k < 1 ? q[1] - p[1] : p[1] - r[1];
    const l = Math.hypot(dx, dy) || 1;
    const half = 0.032 + 0.04 * Math.sin(k * Math.PI) + 0.012 * Math.sin(k * Math.PI * 5);
    left.push([p[0] - (dy / l) * half, p[1] + (dx / l) * half]);
    right.push([p[0] + (dy / l) * half, p[1] - (dx / l) * half]);
  }
  sideways(b, t, () => {
    b.extrude([...right, ...left.reverse()], t, { crease: 30 });
    b.at(0.07, 0.03, 0, () => rosette(b, 0.062, t, fine));
    b.at(out * 0.93, h * 0.9, 0, () => rosette(b, 0.055, t, fine));
    if (fine) b.at(out * 0.33, h * 0.46, 0, () => rosette(b, 0.04, t, true));
  });
  // Upright plate against the wall and a lying one under the load
  b.at(0, -0.06, 0.02, () => b.box(t * 1.5, h + 0.06, 0.045, { skip: ['back'] }));
  b.at(0, h - 0.02, out / 2, () => b.box(t * 1.4, 0.05, out + 0.1, { bevel: 0.01, skip: ['back'] }));
};

/** Main beam over the columns, with a row of small teeth. */
export const beam = (b: MeshBuilder, o: { w: number; h?: number; d?: number; color?: string }): void => {
  const { w, h = 0.24, d = 0.2 } = o;
  b.paint(MAT.wood, o.color ?? COLOR.woodMid, 0.08);
  b.moulding(
    [
      [-d / 2, 0],
      [d / 2 - 0.02, 0],
      [d / 2 - 0.02, h * 0.42],
      [d / 2 + 0.012, h * 0.48],
      [d / 2 + 0.03, h * 0.62],
      [d / 2 + 0.05, h * 0.8],
      [d / 2 + 0.05, h],
      [-d / 2, h],
    ],
    w,
    { crease: 20 },
  );
  const n = Math.floor(w / 0.19);
  for (let i = 0; i < n; i++)
    b.at(-w / 2 + (w * (i + 0.5)) / n, h * 0.08, d / 2 - 0.005, () => b.box(0.08, h * 0.26, 0.035, { skip: ['back', 'top'], maxEdge: 9 }));
};

/** Half a ball of brass or a bud. */
const knob = (b: MeshBuilder, r: number, sides = 7) =>
  b.lathe(
    [
      [r, 0],
      [r * 0.86, r * 0.5],
      [r * 0.45, r * 0.85],
      [0, r * 0.95],
    ],
    sides,
    90,
  );

export interface DoorOptions {
  w: number;
  h: number;
  color?: string;
  frame?: string;
  /** 0 shut .. 1 wide open, inwards. */
  open?: number;
  leaves?: boolean;
  /** Plain: no studs, simple panels. */
  plain?: boolean;
}

/** One door leaf. Hinge at x = 0, it reaches to x = w. Front face at z = 0. */
export const doorLeaf = (b: MeshBuilder, o: { w: number; h: number; color: string; plain?: boolean }): void => {
  const { w, h, plain = false } = o;
  b.paint(MAT.wood, o.color, 0.08);
  b.at(w / 2, 0, -0.045, () => b.box(w - 0.012, h, 0.03, { grain: 'y' }));
  const st = 0.085;
  b.at(st / 2 + 0.006, 0, -0.015, () => b.box(st, h, 0.03, { bevel: plain ? 0 : 0.006, skip: ['back', 'top', 'bottom'], maxEdge: 0.9 }));
  b.at(w - st / 2 - 0.006, 0, -0.015, () =>
    b.box(st, h, 0.03, { bevel: plain ? 0 : 0.006, skip: ['back', 'top', 'bottom'], maxEdge: 0.9 }),
  );
  const rows = plain ? 3 : 5;
  const cell = (h - 0.09) / rows;
  for (let r = 0; r <= rows; r++)
    b.at(w / 2, r * cell, -0.017, () => b.box(w - 2 * st, 0.09, 0.028, { skip: ['back', 'left', 'right'], grain: 'x' }));
  for (let r = 0; r < rows; r++)
    b.at(w / 2, r * cell + 0.09 + (cell - 0.09) / 2, -0.03, () => {
      const pw = w - 2 * st - 0.05;
      const ph = cell - 0.09 - 0.05;
      // A raised panel: a flat pyramid cut off at the top
      const [x, y] = [pw / 2, ph / 2];
      const k = 0.035;
      const f = b.vary();
      f.plane([-x + k, -y + k, 0.02], [pw - 2 * k, 0, 0], [0, ph - 2 * k, 0]);
      f.plane([-x, -y, 0], [k, 0, 0.02], [0, ph, 0]);
      f.plane([x - k, -y, 0.02], [k, 0, -0.02], [0, ph, 0]);
      f.plane([-x, -y, 0], [pw, 0, 0], [0, k, 0.02]);
      f.plane([-x, y - k, 0.02], [pw, 0, 0], [0, k, -0.02]);
    });
  if (plain) return;
  b.paint(MAT.brass, COLOR.brass, 0.1);
  for (let r = 0; r <= rows; r++)
    for (const x of [st / 2 + 0.006, w - st / 2 - 0.006]) b.at(x, r * cell + 0.045, 0, () => knob(b, 0.021), { x: Math.PI / 2 });
};

/** Nested frames, two leaves with panels, brass studs and a threshold. Bottom middle at the origin. */
export const door = (b: MeshBuilder, o: DoorOptions): void => {
  const { w, h, color = COLOR.woodRed, frame = COLOR.woodDark, open = 0, leaves = true, plain = false } = o;
  b.paint(MAT.wood, frame, 0.1);
  const steps = plain ? 1 : 3;
  for (let i = 0; i < steps; i++) {
    const t = 0.075;
    const out = w / 2 + t * (i + 0.5);
    const z = -0.14 + i * 0.075;
    const d = 0.1;
    for (const s of [-1, 1]) b.at(s * out, 0, z, () => b.box(t, h + t * i, d, { bevel: 0.01, skip: ['back', 'bottom'], maxEdge: 0.9 }));
    b.at(0, h + t * i, z, () => b.box(w + t * 2 * (i + 1), t, d, { bevel: 0.01, skip: ['back'] }));
  }
  if (!plain) {
    // A carved board over the door
    b.at(0, h + 0.23, 0.02, () => {
      b.box(w * 0.92, 0.2, 0.05, { bevel: 0.012, skip: ['back'] });
      b.paint(MAT.wood, color, 0.12);
      for (let i = -3; i <= 3; i++)
        b.at(
          i * w * 0.125,
          0.1,
          0.028,
          () =>
            b.lathe(
              [
                [0.055, 0],
                [0.05, 0.02],
                [0.03, 0.012],
                [0.022, 0.03],
                [0, 0.034],
              ],
              9,
              40,
            ),
          { x: Math.PI / 2 },
        );
    });
  }
  b.paint(MAT.stone, '#5d5650', 0.05);
  b.at(0, -0.02, -0.03, () => b.box(w + 0.3, 0.07, 0.34, { bevel: 0.015, skip: ['bottom'] }));
  if (!leaves) return;
  const lw = w / 2;
  for (const s of [-1, 1])
    b.at(s * lw, 0.05, -0.13, () => b.at(0, 0, 0, () => doorLeaf(b, { w: lw - 0.004, h: h - 0.05, color, plain }), { y: open * 1.35 }), {
      mirrorX: s > 0,
    });
  b.paint(MAT.brass, COLOR.brass);
  b.at(-0.07, h * 0.46, -0.1, () => {
    b.tube(
      Array.from({ length: 12 }, (_, i): P3 => {
        const a = (i / 12) * Math.PI * 2;
        return [Math.sin(a) * 0.05, Math.cos(a) * 0.05 - 0.05, 0.012];
      }),
      0.009,
      5,
      { closed: true },
    );
  });
};

/** Marigolds on a string over a door. Gold and orange only: nothing green unless the lantern makes it so. */
export const toran = (b: MeshBuilder, o: { w: number; swags?: number; drop?: number }): void => {
  const { w, swags = 3, drop = 0.16 } = o;
  const flower = (x: number, y: number, r: number, i: number) => {
    b.paint(MAT.fibre, i % 3 === 0 ? '#E8A21E' : '#D9701A', 0.18);
    b.at(x, y, 0.02, () =>
      b.lathe(
        [
          [0, -r * 0.8],
          [r, -r * 0.25],
          [r * 0.95, r * 0.35],
          [0, r * 0.8],
        ],
        6,
        80,
      ),
    );
  };
  b.sway((p) => Math.min(1, Math.max(0, -p.y * 1.2)));
  const per = Math.max(5, Math.round((w / swags) * 12));
  for (let s = 0; s < swags; s++)
    for (let i = 0; i < per; i++) {
      const t = i / per;
      flower(-w / 2 + ((s + t) * w) / swags, -Math.sin(t * Math.PI) * drop, 0.03 + b.random() * 0.007, i);
    }
  for (let s = 0; s <= swags; s++) for (let i = 0; i < 5; i++) flower(-w / 2 + (s * w) / swags, -0.03 - i * 0.048, 0.032 - i * 0.002, i);
  b.sway(null);
};

export interface ShutterOptions {
  w: number;
  h: number;
  color?: string;
  /** 0 shut .. 1 flat against the wall */
  open?: number;
  /** Lit room behind. */
  lit?: boolean;
  glow?: string;
  slats?: number;
  sill?: boolean;
}

/** A window: frame, lit or dark pane set back, two slatted leaves. Bottom middle at the origin. */
export const shutters = (b: MeshBuilder, o: ShutterOptions): void => {
  const { w, h, color = COLOR.woodRed, open = 0.55, lit = true, glow = '#FFB45E', slats = 9, sill = true } = o;
  const depth = -0.2;
  if (lit) {
    b.paint(MAT.glow, glow, 0.05);
    b.grid(
      3,
      4,
      (u, v) => [(u - 0.5) * w, v * h, depth],
      false,
      (u, v) => (1.05 - v * 0.75) * (0.75 + 0.25 * Math.sin(u * Math.PI)),
    );
  } else {
    b.paint(MAT.wood, '#120C09', 0.02);
    b.plane([-w / 2, 0, depth], [w, 0, 0], [0, h, 0], 2);
  }
  b.paint(MAT.wood, COLOR.woodDark, 0.1);
  // Bars in front of the pane throw the shape of the window
  b.at(0, 0, depth + 0.03, () => b.box(0.035, h, 0.03, { skip: ['back', 'top', 'bottom'] }));
  for (const y of [0.33, 0.66]) b.at(0, h * y, depth + 0.03, () => b.box(w, 0.03, 0.025, { skip: ['back', 'left', 'right'] }));
  const t = 0.07;
  for (const s of [-1, 1]) b.at(s * (w / 2 + t / 2 - 0.012), -0.02, 0.0, () => b.box(t, h + 0.04, 0.1, { bevel: 0.01, skip: ['back'] }));
  b.at(0, h - 0.02, 0.005, () => b.box(w + t * 2 + 0.06, 0.085, 0.13, { bevel: 0.012, skip: ['back'] }));
  if (sill) b.at(0, -0.075, 0.03, () => b.box(w + t * 2 + 0.1, 0.07, 0.19, { bevel: 0.014, skip: ['back'] }));
  if (open >= 1.5) return;
  const lw = w / 2 - 0.006;
  for (const s of [-1, 1])
    b.at(
      s * (w / 2),
      0.01,
      0.045,
      () =>
        b.at(
          0,
          0,
          0,
          () => {
            b.paint(MAT.paint, color, 0.12);
            const f = 0.05;
            const lh = h - 0.03;
            for (const x of [f / 2, lw - f / 2]) b.at(x, 0, 0, () => b.box(f, lh, 0.032, { maxEdge: 0.9 }));
            for (const y of [0, lh / 2 - f / 2, lh - f])
              b.at(lw / 2, y, 0, () => b.box(lw - 2 * f, f, 0.028, { skip: ['left', 'right'], maxEdge: 0.9 }));
            const gap = (lh - f) / slats;
            for (let i = 0; i < slats; i++) {
              if (Math.abs((i + 0.5) * gap + f / 2 - lh / 2) < f * 0.8) continue;
              b.at(
                lw / 2,
                f + i * gap + gap * 0.3,
                0,
                () => b.box(lw - 2 * f, gap * 0.92, 0.008, { skip: ['left', 'right', 'top', 'bottom'], maxEdge: 0.9 }),
                {
                  x: -0.62,
                },
              );
            }
          },
          { y: -open * 2.6 },
        ),
      { mirrorX: s > 0 },
    );
};

/** A wooden panel with a scalloped arch cut into it. Legs left and right, w wide, h high, spring where the arch begins. */
export const archPanel = (b: MeshBuilder, o: { w: number; h: number; t?: number; foils?: number; leg?: number; spring?: number }): void => {
  const { w, h, t = 0.045, foils = 5, leg = 0.045, spring = h * 0.32 } = o;
  const inner = w / 2 - leg;
  const rise = h - spring - 0.07;
  const arch: P2[] = [];
  const per = foils === 1 ? 16 : 4;
  for (let f = 0; f < foils; f++)
    for (let i = 0; i <= per; i++) {
      if (f > 0 && i === 0) continue;
      const a = Math.PI * ((f + i / per) / foils);
      const lobe = 1 - 0.13 * Math.sin((i / per) * Math.PI) * -1 - 0.13;
      const point = 1 + 0.12 * Math.max(0, 1 - Math.abs(a - Math.PI / 2) / 0.5);
      arch.push([Math.cos(a) * inner * lobe, spring + Math.sin(a) * rise * lobe * point * 0.9]);
    }
  // Counter-clockwise: right leg up, over the top, left leg down, then back along the arch
  const outline: P2[] = [[inner, 0], [w / 2, 0], [w / 2, h], [-w / 2, h], [-w / 2, 0], [-inner, 0], ...arch.slice().reverse()];
  b.at(0, 0, -t / 2, () => b.extrude(outline, t, { crease: 25 }));
};

/** Small turned post for railings. */
const baluster = (b: MeshBuilder, h: number) =>
  b.lathe(
    [
      [0.026, 0],
      [0.013, h * 0.16],
      [0.031, h * 0.36],
      [0.013, h * 0.62],
      [0.024, h * 0.8],
      [0.024, h],
    ],
    5,
    180,
  );

/** Pointed knob on roofs. */
export const finial = (b: MeshBuilder, k = 1): void => {
  b.paint(MAT.brass, COLOR.brass, 0.1);
  b.lathe(
    [
      [0.03 * k, 0],
      [0.045 * k, 0.03 * k],
      [0.018 * k, 0.06 * k],
      [0.05 * k, 0.12 * k],
      [0.03 * k, 0.17 * k],
      [0.012 * k, 0.2 * k],
      [0, 0.32 * k],
    ],
    8,
    60,
  );
};

export interface RoofOptions {
  w: number;
  /** Horizontal reach. */
  d: number;
  /** Rise over that reach. */
  rise: number;
  color?: string;
  tile?: number;
  sag?: number;
  row?: number;
}

/** Curved clay tiles in rows. The eave is at z = d, y = 0, the ridge at z = 0, y = rise. */
export const tileRoof = (b: MeshBuilder, o: RoofOptions): void => {
  const { w, d, rise, color = COLOR.terracotta, tile = 0.19, sag = 0.04, row = 0.3 } = o;
  b.paint(MAT.tile, color, 0.04);
  const slope = Math.hypot(d, rise);
  const rows = Math.max(2, Math.round(slope / row));
  const cols = Math.max(3, Math.round(w / tile));
  const ny = d / slope;
  const nz = rise / slope;
  const seed = b.random() * 100;
  const hash = (i: number, j: number) => {
    const s = Math.sin(i * 12.99 + j * 78.23 + seed) * 43758.5453;
    return s - Math.floor(s);
  };
  const cuts = 4;
  for (let r = 0; r < rows; r++) {
    const v0 = r / rows;
    const v1 = (r + 1.12) / rows;
    for (let c = 0; c < cols; c++) {
      const slip = (hash(c, r) - 0.5) * 0.025;
      const shade = 0.72 + hash(r, c + 9) * 0.55;
      const lift = 0.02 + hash(c + 5, r) * 0.008;
      const ring = (v: number, up: number) =>
        Array.from({ length: cuts + 1 }, (_, i) => {
          const a = i / cuts;
          const x = -w / 2 + ((c + a) * w) / cols;
          const bow = Math.sin(a * Math.PI);
          const drop = -sag * Math.sin((x / w + 0.5) * Math.PI);
          const t = Math.min(1.04, v) + (up > 0 ? slip : 0);
          const h = bow * 0.055 + up;
          const side = Math.cos(a * Math.PI) * -0.75;
          const l = Math.hypot(side, 1);
          return b.vertex(x, rise * (1 - t) + drop + h * ny, d * t + h * nz, side / l, ny / l, nz / l, shade);
        });
      const top = ring(v0, 0);
      const low = ring(v1, lift);
      for (let i = 0; i < cuts; i++) b.quad(low[i] as number, low[i + 1] as number, top[i + 1] as number, top[i] as number);
      // The visible thickness at the lower end of each tile
      if (r === rows - 1) {
        const a = Array.from({ length: cuts + 1 }, (_, i) => {
          const k = i / cuts;
          const x = -w / 2 + ((c + k) * w) / cols;
          const bow = Math.sin(k * Math.PI);
          const drop = -sag * Math.sin((x / w + 0.5) * Math.PI);
          const t = Math.min(1.04, v1) + slip;
          const h = bow * 0.055 + lift;
          return [x, rise * (1 - t) + drop + h * ny, d * t + h * nz] as P3;
        });
        const hi = a.map((p) => b.vertex(p[0], p[1], p[2], 0, 0, 1, shade * 0.8));
        const lo = a.map((p) => b.vertex(p[0], p[1] - 0.03, p[2] - 0.005, 0, 0, 1, shade * 0.5));
        for (let i = 0; i < cuts; i++) b.quad(lo[i] as number, lo[i + 1] as number, hi[i + 1] as number, hi[i] as number);
      }
    }
  }
  // Underside boards
  b.paint(MAT.wood, COLOR.woodDark, 0.1).grain('x');
  b.plane([-w / 2, rise - 0.05, 0], [w, 0, 0], [0, -rise, d], 0.8);
};

/** Moulded band with a fringe of small half-moons. */
export const cornice = (b: MeshBuilder, o: { w: number; color?: string; size?: number; fringe?: boolean }): void => {
  const { w, size = 1, fringe = true } = o;
  const s = size;
  b.paint(MAT.wood, o.color ?? COLOR.woodMid, 0.08);
  b.moulding(
    [
      [0.02, 0],
      [0.05 * s, 0.01 * s],
      [0.07 * s, 0.05 * s],
      [0.12 * s, 0.08 * s],
      [0.13 * s, 0.12 * s],
      [0.19 * s, 0.15 * s],
      [0.2 * s, 0.2 * s],
      [0.0, 0.21 * s],
    ],
    w,
    { crease: 28 },
  );
  if (!fringe) return;
  const n = Math.max(3, Math.round(w / (0.2 * s)));
  const step = w / n;
  const outline: P2[] = [];
  for (let i = 0; i < n; i++)
    for (let k = 0; k < 5; k++) {
      const a = (k / 4) * Math.PI;
      outline.push([-w / 2 + step * (i + 0.5) - Math.cos(a) * step * 0.44, -Math.sin(a) * step * 0.52]);
    }
  outline.push([w / 2, 0.035], [-w / 2, 0.035]);
  b.at(0, 0.005, 0.065 * s, () => b.extrude(outline, 0.022, { back: false, crease: 60 }));
};

/** Thin crossed bars. pattern 0 = squares with a frame, 1 = diagonals. Middle of the bottom at the origin. */
export const lattice = (b: MeshBuilder, o: { w: number; h: number; pattern?: 0 | 1; color?: string; gap?: number }): void => {
  const { w, h, pattern = 0, gap = 0.11 } = o;
  b.paint(MAT.wood, o.color ?? COLOR.woodMid, 0.14);
  const bar = (x: number, y: number, len: number, turn: number) =>
    b.at(x, y, 0, () => b.at(0, -len / 2, 0, () => b.box(0.02, len, 0.022, { skip: ['top', 'bottom', 'back'], maxEdge: 0.7 })), {
      z: turn,
    });
  if (pattern === 0) {
    const nx = Math.round(w / gap);
    const ny = Math.round(h / gap);
    for (let i = 1; i < nx; i++) bar(-w / 2 + (i * w) / nx, h / 2, h, 0);
    for (let j = 1; j < ny; j++) bar(0, (j * h) / ny, w, Math.PI / 2);
  } else {
    const d = gap * 1.35;
    for (const s of [1, -1])
      for (let c = -h; c < w; c += d) {
        // The line y = s * (x - c0), clipped to the rectangle
        const x0 = Math.max(0, c);
        const x1 = Math.min(w, c + h);
        const len = (x1 - x0) * Math.SQRT2;
        if (len < 0.05) continue;
        const mx = (x0 + x1) / 2;
        const my = mx - c;
        bar(-w / 2 + (s > 0 ? mx : w - mx), my, len, (-s * Math.PI) / 4);
      }
  }
  const t = 0.05;
  for (const s of [-1, 1]) b.at(s * (w / 2), 0, 0, () => b.box(t, h, 0.05, { skip: ['back'], maxEdge: 0.8 }));
  for (const y of [0, h - t]) b.at(0, y, 0.002, () => b.box(w + t, t, 0.05, { skip: ['back'], maxEdge: 0.8 }));
};

export interface JharokhaOptions {
  w: number;
  /** How far it reaches out. */
  d?: number;
  /** Floor to beam. */
  h?: number;
  arches?: number;
  color?: string;
  trim?: string;
  roof?: boolean;
  brackets?: number;
  lit?: boolean;
}

/** The hanging balcony. Its floor is at y = 0, brackets below it. */
export const jharokha = (b: MeshBuilder, o: JharokhaOptions): void => {
  const { w, d = 0.8, h = 1.75, arches = 3, color = COLOR.woodMid, trim = COLOR.woodRed, roof = true, brackets = arches + 1 } = o;
  for (let i = 0; i < brackets; i++)
    b.at(-w / 2 + 0.16 + (i * (w - 0.32)) / Math.max(1, brackets - 1), -0.78, 0, () => bracket(b, { out: d * 0.86, h: 0.7, color }));
  b.paint(MAT.wood, color, 0.08);
  b.moulding(
    [
      [-0.02, -0.08],
      [d - 0.03, -0.08],
      [d + 0.02, -0.04],
      [d + 0.05, 0],
      [d + 0.05, 0.04],
      [d + 0.01, 0.06],
      [-0.02, 0.06],
    ],
    w + 0.08,
    { crease: 25 },
  );
  b.at(0, -0.09, d - 0.02, () => cornice(b, { w: w + 0.04, color: trim, size: 0.55 }));
  // Railing: turned posts between two rails, on three sides
  const rail = 0.72;
  const run = (len: number, at: P3, turn: number) =>
    b.at(
      ...at,
      () => {
        b.paint(MAT.wood, color, 0.1);
        b.at(0, 0.06, 0, () => b.box(len, 0.05, 0.075, { bevel: 0.008, skip: ['bottom', 'left', 'right'] }));
        b.at(0, rail, 0, () => b.box(len, 0.055, 0.1, { bevel: 0.014, skip: ['left', 'right'] }));
        b.paint(MAT.wood, trim, 0.14);
        const n = Math.max(2, Math.round(len / 0.17));
        for (let i = 0; i < n; i++) b.at(-len / 2 + ((i + 0.5) * len) / n, 0.11, 0, () => baluster(b, rail - 0.11));
      },
      { y: turn },
    );
  run(w - 0.1, [0, 0, d - 0.05], 0);
  run(d - 0.1, [-w / 2 + 0.05, 0, d / 2 - 0.02], Math.PI / 2);
  run(d - 0.1, [w / 2 - 0.05, 0, d / 2 - 0.02], Math.PI / 2);
  // Posts and arches
  b.paint(MAT.wood, color, 0.1).grain('y');
  const cell = (w - 0.1) / arches;
  for (let i = 0; i <= arches; i++)
    b.at(-w / 2 + 0.05 + i * cell, 0.06, d - 0.05, () => {
      b.box(0.085, rail, 0.085, { bevel: 0.01, skip: ['top', 'bottom'] });
      b.at(0, rail, 0, () =>
        b.lathe(
          [
            [0.05, 0],
            [0.056, 0.03],
            [0.036, 0.07],
            [0.041, 0.12],
            [0.034, h - rail - 0.24],
            [0.05, h - rail - 0.16],
            [0.062, h - rail - 0.06],
          ],
          8,
          45,
        ),
      );
    });
  const archH = h * 0.42;
  for (let i = 0; i < arches; i++)
    b.at(-w / 2 + 0.05 + (i + 0.5) * cell, h - archH + 0.02, d - 0.05, () => {
      b.paint(MAT.wood, trim, 0.1).grain('x');
      archPanel(b, { w: cell - 0.05, h: archH, foils: 5 });
    });
  for (const s of [-1, 1])
    b.at(
      s * (w / 2 - 0.05),
      h - archH + 0.02,
      d / 2 - 0.02,
      () => {
        b.paint(MAT.wood, trim, 0.1).grain('x');
        archPanel(b, { w: d - 0.12, h: archH, foils: 3 });
      },
      { y: Math.PI / 2 },
    );
  b.at(0, h, d - 0.05, () => beam(b, { w: w + 0.06, h: 0.13, d: 0.12, color }));
  if (roof) {
    b.at(0, h + 0.12, -0.02, () => tileRoof(b, { w: w + 0.3, d: d + 0.24, rise: 0.4, sag: 0.02 }));
    for (const s of [-1, 1]) b.at(s * (w / 2 + 0.05), h + 0.52, 0.04, () => finial(b, 0.8));
  } else {
    b.paint(MAT.wood, color, 0.08);
    b.at(0, h + 0.13, d / 2, () => b.box(w + 0.1, 0.05, d + 0.1, { bevel: 0.012, skip: ['back'] }));
  }
  // Ceiling
  b.paint(MAT.wood, COLOR.woodDark, 0.08).grain('x');
  b.plane([-w / 2, h, 0], [w, 0, 0], [0, 0, d], 0.8);
};
