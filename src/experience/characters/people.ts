import { type BufferGeometry, CylinderGeometry, Float32BufferAttribute, PlaneGeometry, SphereGeometry, TorusGeometry } from 'three';
import { TWINS } from '../../content/signs.ts';
import { COLOR } from '../../shared/tokens.ts';
import { ball, bodyGeometry, hand, headGeometry, limb, merge, type P3, type PersonParts, type Profile, plain } from './kit.ts';
import { EXTRA, type Face, Painter, SHEET_W, uvExtra } from './paint.ts';

/** Who lives here: shapes and paint. No movement, no place. */
const GOLD = COLOR.lacquerGold;
const CREAM = '#e9dcc0';
const top = (p: Profile) => (p.at(-1) as readonly [number, number])[0];
const low = (p: Profile) => (p[0] as readonly [number, number])[0];

/** Swatches: 0 skin, 1 sleeve, 2 second cloth, 3 dark, 4 gold, 5 headwear, 6 headwear second colour, 7 legs */
const swatches = (p: Painter, ...colors: string[]): void => {
  colors.forEach((c, i) => {
    p.swatch(i, c);
  });
};

export interface Made {
  parts: PersonParts;
  paint: Painter;
}

/** Head above the neck. Extras sit on it and turn with it. */
const onNeck = (r: number, head: BufferGeometry[]): BufferGeometry => merge(head).translate(0, r * 1.0, 0);

const foldLines = (p: Painter, from: number, to: number, n: number, color: string, width = 3): void => {
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.5) / n) * Math.PI * 2 - Math.PI;
    p.shape(
      [
        [a, from],
        [a + Math.sin(i * 7.3) * 0.05, to],
      ],
      null,
      color,
      width,
    );
  }
};

// ---------------------------------------------------------------- the seller

const SELLER: Profile = [
  [0, 0.16],
  [0.03, 0.205],
  [0.1, 0.195],
  [0.28, 0.2],
  [0.43, 0.225],
  [0.46, 0.288],
  [0.6, 0.32],
  [0.78, 0.326],
  [0.93, 0.29],
  [1.05, 0.215],
  [1.12, 0.105],
  [1.18, 0.08],
];
const SELLER_R = 0.168;
/** Friendly first: round open brows, a warm smile. He is a salesman, not a villain. */
const SELLER_SKIN = '#b98257';
export const sellerFace = (kind: 'lie' | 'truth'): Face => ({
  skin: SELLER_SKIN,
  hair: '#17100d',
  mouth: kind === 'lie' ? 'smile' : 'flat',
  moustache: 'curled',
  hairline: 0.66,
  parting: true,
  eyes: kind === 'lie' ? 1.05 : 0.78,
  brow: kind === 'lie' ? -0.16 : -0.02,
  browWidth: 0.05,
  look: kind === 'lie' ? 0 : -1,
});
export const SELLER_SHOULDER: P3 = [0.205, 0.985, 0];
export const seller = (face: 'lie' | 'truth', scale: number): Made & { arm: BufferGeometry } => {
  const p = new Painter(low(SELLER), top(SELLER), scale);
  swatches(p, SELLER_SKIN, CREAM, COLOR.lacquerMaroon, COLOR.lacquerBlack, GOLD, COLOR.lacquerOrange);
  p.band(-1, 0.47, '#dccfb2');
  foldLines(p, 0, 0.45, 26, 'rgba(90,60,30,.35)', 5);
  p.band(0.045, 0.075, COLOR.lacquerOrange);
  p.band(0.47, 1.3, CREAM);
  p.band(0.485, 0.5, GOLD);
  // Waistcoat, open at the front
  const v: (readonly [number, number])[] = [
    [-3.2, 0.56],
    [-0.3, 0.56],
    [-0.2, 0.72],
    [-0.34, 1.0],
    [-0.75, 1.13],
    [-3.2, 1.13],
  ];
  for (const s of [-1, 1]) {
    p.shape(
      v.map(([a, m]) => [a * s, m] as const),
      COLOR.lacquerMaroon,
      GOLD,
      9,
    );
    // Small plain dots in even rows. No crossing lines, nothing that could be taken for a symbol.
    for (let i = 0; i < 7; i++) for (let k = 0; k < 11; k++) p.dot(s * (0.6 + k * 0.25 + (i % 2) * 0.125), 0.62 + i * 0.07, 4.5, GOLD);
  }
  for (let i = 0; i < 5; i++) p.dot(0, 0.62 + i * 0.09, 8, GOLD);
  p.head(sellerFace(face));
  const body = merge([
    bodyGeometry(SELLER, 0.9, (a, y) => (y > 0.5 && y < 0.95 ? Math.max(0, Math.cos(a)) * 0.07 : 0)),
    limb(
      [
        [-0.205, 0.985, 0],
        [-0.35, 0.82, -0.03],
        [-0.34, 0.73, -0.18],
        [-0.2, 0.74, -0.31],
      ],
      [0.085, 0.078, 0.07, 0.05],
      1,
    ),
    ...hand([-0.155, 0.75, -0.335], 0, 1.1),
    // Pointed shoes
    ...[-1, 1].flatMap((s) => [
      ball([s * 0.09, 0.03, -0.19], [0.06, 0.04, 0.1], 2),
      ball([s * 0.09, 0.06, -0.285], [0.018, 0.026, 0.018], 4, 1, 8),
    ]),
  ]);
  // One hand presents the house. It hangs from the shoulder, because it drops when the truth comes out.
  const arm = merge([
    limb(
      [
        [0, 0, 0],
        [0.145, -0.125, 0],
        [0.265, -0.155, -0.05],
        [0.395, -0.055, -0.07],
      ],
      [0.085, 0.078, 0.07, 0.05],
      1,
    ),
    ...hand([0.44, -0.03, -0.075], 0, 1.15, [0, 0.045, 0.005]),
  ]);
  return { arm, parts: { body, head: onNeck(SELLER_R, [headGeometry(SELLER_R, { long: 1.04 })]), neck: [0, 1.14, 0] }, paint: p };
};

// ---------------------------------------------------------------- the missing heir, drawn in light

const HEIR: Profile = [
  [0, 0.2],
  [0.03, 0.235],
  [0.3, 0.215],
  [0.55, 0.195],
  [0.78, 0.185],
  [0.95, 0.19],
  [1.06, 0.165],
  [1.14, 0.085],
  [1.2, 0.062],
];
const HEIR_R = 0.142;
/** Returns the body with its arms, the head, and the paper, separately: the paper moves. */
export const heir = (scale: number): Made & { arms: BufferGeometry } => {
  const p = new Painter(low(HEIR), top(HEIR), scale);
  const { c } = p;
  c.fillStyle = '#000';
  c.fillRect(0, 0, SHEET_W, 1290);
  p.swatch(15, '#d8d8d8');
  p.swatch(3, '#1c1c1c');
  const line = '#fff';
  const soft = 'rgba(255,255,255,.45)';
  foldLines(p, 0.02, 0.9, 11, 'rgba(255,255,255,.28)', 5);
  p.band(0.05, 0.062, line);
  p.band(0.09, 0.097, soft);
  // A long scarf over the shoulders
  for (const s of [-1, 1])
    p.shape(
      [
        [s * 0.75, 1.12],
        [s * 0.42, 0.92],
        [s * 0.5, 0.45],
        [s * 0.95, 0.45],
        [s * 1.2, 0.95],
      ],
      null,
      line,
      6,
    );
  p.head({ skin: '#000', hair: '#5c5c5c', mouth: 'calm', eyes: 0.86, brow: -0.24, browWidth: 0.045, hairline: 0.62, parting: true, line });
  paintDeed(p);
  // Only the lines stay: the red mouth and the whites would be too loud
  const body = bodyGeometry(HEIR, 0.82);
  const sleeve = 3;
  const arms = merge([
    ...[-1, 1].flatMap((s) => [
      limb(
        [
          [s * 0.17, 1.03, 0],
          [s * 0.245, 0.86, -0.02],
          [s * 0.2, 0.74, -0.14],
          [s * 0.085, 0.79, -0.25],
        ],
        [0.06, 0.056, 0.05, 0.034],
        sleeve,
      ),
      ...hand([s * 0.06, 0.8, -0.27], sleeve, 0.9),
    ]),
    deed(),
  ]);
  return {
    parts: { body, head: onNeck(HEIR_R, [headGeometry(HEIR_R, { ears: false }), ...veil(HEIR_R)]), neck: [0, 1.16, 0] },
    paint: p,
    arms,
  };
};

/** The deed: one flat sheet with written lines and a seal, held out so it can be read. Drawn in the free strip. */
const deed = (): BufferGeometry => {
  const w = 0.25;
  const h = 0.19;
  const g = new PlaneGeometry(w, h).rotateY(Math.PI);
  const at = g.getAttribute('position');
  const uv: number[] = [];
  for (let i = 0; i < at.count; i++) uv.push(...uvExtra((0.5 - at.getX(i) / w) * 0.3, at.getY(i) / h + 0.5));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new Float32BufferAttribute(new Array(at.count * 3).fill(1), 3));
  return g.rotateX(0.3).translate(0, 0.9, -0.335);
};
const paintDeed = (p: Painter): void => {
  const { c } = p;
  c.save();
  c.translate(0, EXTRA.y);
  c.fillStyle = '#d6d6d6';
  c.fillRect(0, 0, 310, EXTRA.h);
  c.fillStyle = '#151515';
  c.fillRect(60, 26, 190, 20);
  for (let i = 0; i < 5; i++) c.fillRect(28, 76 + i * 27, [252, 232, 248, 180, 150][i] as number, 10);
  c.beginPath();
  c.arc(256, 206, 27, 0, Math.PI * 2);
  c.fill();
  c.restore();
};
/** The end of a sari over the head: a shell around the back, open at the face. */
const veil = (r: number): BufferGeometry[] => [
  plain(
    new SphereGeometry(1.13 * r, 26, 16, Math.PI * -0.2, Math.PI * 1.4, 0, Math.PI * 0.74)
      .scale(1, 1.06, 1.05)
      .translate(0, 0.02 * r, 0.06 * r),
    3,
  ),
];

// ---------------------------------------------------------------- the tea seller

const TEA: Profile = [
  [0, 0.12],
  [0.03, 0.155],
  [0.3, 0.15],
  [0.52, 0.16],
  [0.55, 0.19],
  [0.72, 0.182],
  [0.9, 0.186],
  [1.06, 0.182],
  [1.16, 0.125],
  [1.22, 0.066],
  [1.28, 0.056],
];
const TEA_R = 0.14;
const turban = (r: number, layers: number): BufferGeometry[] => {
  const parts: BufferGeometry[] = [ball([0, 0.62 * r, 0], [0.86 * r, 0.62 * r, 0.86 * r], 5)];
  for (let i = 0; i < layers; i++) {
    const t = i / Math.max(1, layers - 1);
    const g = new TorusGeometry((1.0 - t * 0.3) * r, 0.2 * r, 9, 30)
      .rotateX(Math.PI / 2 + Math.sin(i * 2.4) * 0.2)
      .rotateZ(Math.cos(i * 1.9) * 0.17)
      .translate(0, (0.5 + t * 0.52) * r, 0.02 * r);
    parts.push(plain(g, i % 2 ? 6 : 5, 0.8 + 0.2 * t));
  }
  parts.push(ball([0.55 * r, 1.05 * r, -0.35 * r], [0.17 * r, 0.32 * r, 0.12 * r], 6, 1, 8));
  return parts;
};
/** The pouring arm turns around its shoulder, so it is separate. Truth: the same arm, one finger up. */
export const TEA_SHOULDER: P3 = [0.145, 1.07, 0];
/** A warm, ordinary brown. No face on this street is darker because of what it stands for. */
const TEA_SKIN = '#9a6542';
export const teaSeller = (
  scale: number,
): Made & { pour: BufferGeometry; one: BufferGeometry; left: BufferGeometry; leftTruth: BufferGeometry } => {
  const p = new Painter(low(TEA), top(TEA), scale);
  swatches(p, TEA_SKIN, '#c9b48c', COLOR.brass, COLOR.lacquerBlack, GOLD, COLOR.lacquerOrange, '#a83c14', '#cfe0e6');
  // Checked lungi
  p.band(-1, 0.55, '#5b2420');
  for (let i = 0; i < 9; i++) p.band(0.03 + i * 0.058, 0.04 + i * 0.058, i % 3 ? '#c98a3a' : '#e9dcc0');
  foldLines(p, 0, 0.54, 30, 'rgba(233,220,192,.4)', 5);
  p.band(0.55, 1.4, '#c9b48c');
  p.band(0.55, 0.575, '#8d7a56');
  p.shape(
    [
      [-0.6, 1.26],
      [0, 1.07],
      [0.6, 1.26],
    ],
    TEA_SKIN,
    '#7a6746',
    7,
  );
  for (let i = 0; i < 4; i++) p.dot(0.02, 0.92 - i * 0.08, 6, '#5a4a30');
  // A red checked cloth over one shoulder
  p.shape(
    [
      [-1.25, 1.24],
      [-0.75, 1.24],
      [-0.62, 0.7],
      [-1.05, 0.7],
    ],
    '#a5261d',
  );
  for (let i = 0; i < 6; i++)
    p.shape(
      [
        [-1.2 + i * 0.02, 0.76 + i * 0.08],
        [-0.64 - i * 0.01, 0.76 + i * 0.08],
      ],
      null,
      'rgba(244,234,212,.75)',
      5,
    );
  p.head({
    skin: TEA_SKIN,
    hair: '#4a4440',
    mouth: 'warm',
    moustache: 'thick',
    hairline: 0.5,
    eyes: 0.88,
    brow: 0.12,
    browWidth: 0.075,
  });
  const [sx, sy, sz] = TEA_SHOULDER;
  const kettle = merge([
    plain(new CylinderGeometry(0.052, 0.07, 0.085, 18), 2),
    ball([0, 0.045, 0], [0.05, 0.02, 0.05], 2),
    ball([0, 0.07, 0], [0.012, 0.012, 0.012], 3, 1, 8),
    limb(
      [
        [-0.06, -0.01, 0],
        [-0.1, 0.015, 0],
        [-0.125, 0.06, 0],
      ],
      [0.017, 0.012, 0.008],
      2,
      8,
    ),
    limb(
      [
        [0.055, -0.03, 0],
        [0.1, 0, 0],
        [0.055, 0.04, 0],
      ],
      [0.008, 0.008, 0.008],
      3,
      6,
    ),
  ]);
  // Relative to the shoulder: up and across, the spout over the glass
  const pour = merge([
    limb(
      [
        [0, 0, 0],
        [0.15, -0.12, -0.04],
        [0.24, -0.1, -0.16],
        [0.215, 0.0, -0.26],
      ],
      [0.056, 0.048, 0.042, 0.032],
      1,
    ),
    ...hand([0.2, 0.04, -0.28], 0, 0.95),
    kettle.clone().rotateZ(0.7).translate(0.11, 0.045, -0.28),
  ]);
  const one = merge([
    limb(
      [
        [sx, sy, sz],
        [sx + 0.15, sy - 0.12, -0.03],
        [sx + 0.2, sy - 0.04, -0.12],
        [sx + 0.2, sy + 0.12, -0.15],
      ],
      [0.056, 0.048, 0.042, 0.032],
      1,
    ),
    ...hand([sx + 0.2, sy + 0.16, -0.155], 0, 1.05, [-0.035, 0.0, -0.01]),
    limb(
      [
        [sx + 0.2, sy + 0.18, -0.155],
        [sx + 0.2, sy + 0.235, -0.157],
        [sx + 0.2, sy + 0.29, -0.155],
      ],
      [0.0145, 0.013, 0.011],
      0,
      8,
    ),
  ]);
  const leftArm = limb(
    [
      [-sx, sy, sz],
      [-0.27, 0.9, -0.04],
      [-0.22, 0.84, -0.18],
      [-0.06, 0.95, -0.29],
    ],
    [0.056, 0.048, 0.042, 0.032],
    1,
  );
  const left = merge(
    [
      leftArm,
      ...hand([-0.035, 0.96, -0.305], 0, 0.95),
      // A small glass
      plain(new CylinderGeometry(0.024, 0.019, 0.062, 12, 1, true), 7),
      plain(new CylinderGeometry(0.02, 0.019, 0.035, 12), 6),
    ].map((g, i) => (i > 2 ? g.translate(-0.015, i === 3 ? 1.015 : 1.0, -0.325) : g)),
  );
  const leftTruth = merge([leftArm.clone(), ...hand([-0.035, 0.96, -0.305], 0, 0.95)]);
  const body = bodyGeometry(TEA, 0.86);
  return {
    parts: { body, head: onNeck(TEA_R, [headGeometry(TEA_R, { long: 1.12 }), ...turban(TEA_R, 5)]), neck: [0, 1.24, 0] },
    paint: p,
    pour,
    one,
    left,
    leftTruth,
  };
};

// ---------------------------------------------------------------- two people on a bench

const SEATED: Profile = [
  [0, 0.17],
  [0.03, 0.2],
  [0.14, 0.205],
  [0.3, 0.192],
  [0.45, 0.198],
  [0.56, 0.17],
  [0.63, 0.085],
  [0.7, 0.06],
];
const SEATED_R = 0.14;
const legs = (swatch: number, shoes: number): BufferGeometry[] =>
  [-1, 1].flatMap((s) => [
    limb(
      [
        [s * 0.085, 0.075, -0.02],
        [s * 0.1, 0.085, -0.2],
        [s * 0.1, 0.065, -0.36],
        [s * 0.1, -0.1, -0.41],
        [s * 0.1, -0.39, -0.39],
      ],
      [0.095, 0.09, 0.08, 0.068, 0.058],
      swatch,
      12,
    ),
    ball([s * 0.1, -0.415, -0.44], [0.05, 0.035, 0.09], shoes),
  ]);
const holding = (sleeve: number): BufferGeometry[] =>
  [-1, 1].flatMap((s) => [
    limb(
      [
        [s * 0.145, 0.525, 0],
        [s * 0.245, 0.37, -0.05],
        [s * 0.2, 0.285, -0.19],
        [s * 0.11, 0.325, -0.29],
      ],
      [0.058, 0.052, 0.045, 0.033],
      sleeve,
    ),
    ...hand([s * 0.105, 0.335, -0.31], 0, 0.9),
  ]);
/** The resume in their hands, tilted up so it can be read. Uses the free strip of the sheet. */
const card = (): BufferGeometry => {
  const w = 0.2;
  const h = 0.26;
  const g = new PlaneGeometry(w, h).rotateY(Math.PI);
  const at = g.getAttribute('position');
  const uv: number[] = [];
  for (let i = 0; i < at.count; i++) uv.push(...uvExtra((0.5 - at.getX(i) / w) * 0.24, at.getY(i) / h + 0.5));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new Float32BufferAttribute(new Array(at.count * 3).fill(1), 3));
  const back = plain(new PlaneGeometry(w, h).translate(0, 0, 0.002), 15, 0.8);
  return merge([g, back]).rotateX(0.5).translate(0, 0.4, -0.345);
};
const paintCard = (p: Painter, name: string, photo: string): void => {
  const { c } = p;
  c.save();
  c.translate(0, EXTRA.y);
  // The card is 246 × 256 of the strip; letters are drawn a little wide because the paper is taller than that.
  c.fillStyle = '#efe6d2';
  c.fillRect(0, 0, 250, EXTRA.h);
  c.fillStyle = '#2a1d14';
  c.font = '700 40px Georgia, serif';
  c.textBaseline = 'middle';
  c.textAlign = 'center';
  c.fillText(name, 123, 40, 226);
  c.fillStyle = photo;
  c.fillRect(18, 74, 56, 58);
  c.fillStyle = 'rgba(42,29,20,.62)';
  for (let i = 0; i < 4; i++) c.fillRect(88, 78 + i * 15, [138, 110, 130, 84][i] as number, 6);
  for (let i = 0; i < 6; i++) c.fillRect(18, 152 + i * 16, [208, 190, 204, 150, 200, 120][i] as number, 6);
  c.restore();
};

export type Twin = 'a' | 'b' | 'truth';
/** One skin tone in every version: the light changes who they claim to be, never their colour. */
export const twin = (who: Twin, scale: number): Made => {
  const p = new Painter(low(SEATED), top(SEATED), scale);
  const head: BufferGeometry[] = [headGeometry(SEATED_R)];
  if (who === 'a') {
    swatches(p, COLOR.skinA, '#d9cfb9', COLOR.plasterIndigo, '#231a16', GOLD, '#1d1a1d', '#5b2420', '#39424f');
    p.band(-1, 2, '#d9cfb9');
    // Knitted vest
    p.band(-1, 0.5, '#9a3f1f');
    for (let i = 0; i < 7; i++) p.zigzag(0.04 + i * 0.062, 0.07 + i * 0.062, 34, i % 2 ? '#d99a3c' : '#5b2015');
    p.shape(
      [
        [-0.42, 0.62],
        [0, 0.36],
        [0.42, 0.62],
      ],
      '#d9cfb9',
      '#5b2015',
      9,
    );
    p.head({ skin: COLOR.skinA, hair: '#8a837a', mouth: 'calm', moustache: 'thin', hairline: 0.66, parting: true, brow: 0.08 });
    // The disguise is only a pair of glasses and grey hair. Nothing that marks a faith, a community or a caste.
    for (const x of [-1, 1]) {
      head.push(plain(new TorusGeometry(0.27 * SEATED_R, 0.028 * SEATED_R, 6, 22).translate(x * 0.41 * SEATED_R, 0, -1.03 * SEATED_R), 5));
      head.push(
        plain(
          new CylinderGeometry(0.022 * SEATED_R, 0.022 * SEATED_R, 0.95 * SEATED_R, 5)
            .rotateX(Math.PI / 2)
            .translate(x * 0.74 * SEATED_R, 0.02 * SEATED_R, -0.52 * SEATED_R),
          5,
        ),
      );
    }
    head.push(
      plain(
        new CylinderGeometry(0.024 * SEATED_R, 0.024 * SEATED_R, 0.3 * SEATED_R, 5)
          .rotateZ(Math.PI / 2)
          .translate(0, 0.05 * SEATED_R, -1.07 * SEATED_R),
        5,
      ),
    );
    paintCard(p, TWINS.a, '#9a3f1f');
  } else if (who === 'b') {
    swatches(p, COLOR.skinA, COLOR.lacquerMaroon, GOLD, '#15100e', GOLD, '#15100e', GOLD, '#b0681c');
    p.band(-1, 2, COLOR.lacquerMaroon);
    // Sari: a wide band across the chest and over the shoulder
    p.shape(
      [
        [-3.2, 0.26],
        [-1.2, 0.2],
        [0.4, 0.02],
        [3.2, 0],
        [3.2, -0.1],
        [-3.2, -0.1],
      ],
      '#c67a22',
    );
    p.shape(
      [
        [0.9, 0],
        [1.5, 0.12],
        [-0.55, 0.68],
        [-1.35, 0.68],
        [-1.0, 0.4],
      ],
      '#c67a22',
      GOLD,
      12,
    );
    for (let i = 0; i < 13; i++) p.dot(0.95 - i * 0.14, 0.12 + i * 0.043, 6, '#7a1d1a');
    p.dots(0.05, 40, 5, '#7a1d1a');
    p.head({
      skin: COLOR.skinA,
      hair: '#120c0b',
      mouth: 'calm',
      eyes: 1.12,
      brow: 0.2,
      browWidth: 0.04,
      parting: true,
      hairline: 0.7,
      noseRing: true,
      bindi: '#b3261b',
    });
    head.push(ball([0, -0.05 * SEATED_R, 1.02 * SEATED_R], [0.42 * SEATED_R, 0.42 * SEATED_R, 0.34 * SEATED_R], 3));
    for (const s of [-1, 1])
      head.push(ball([s * 1.04 * SEATED_R, -0.32 * SEATED_R, 0], [0.09 * SEATED_R, 0.13 * SEATED_R, 0.09 * SEATED_R], 4, 1, 8));
    paintCard(p, TWINS.b, '#c67a22');
  } else {
    // The same person twice, dressed: same shirt, same scarf, same face. Dark enough to keep its colours in the light.
    swatches(p, COLOR.skinA, '#2c4a78', '#8a2a1c', '#1d1512', '#c9a04a', '#1d1512', '#8a2a1c', '#4a2d1d');
    p.band(-1, 2, '#2c4a78');
    for (let i = 0; i < 6; i++) p.band(0.06 + i * 0.085, 0.072 + i * 0.085, '#1d3357');
    p.shape(
      [
        [-0.5, 0.64],
        [0, 0.4],
        [0.5, 0.64],
      ],
      '#8a2a1c',
      '#c9a04a',
      8,
    );
    p.shape(
      [
        [0, 0],
        [0, 0.42],
      ],
      null,
      '#16294a',
      7,
    );
    for (let i = 0; i < 4; i++) p.dot(0.05, 0.08 + i * 0.1, 7, '#c9a04a');
    p.head({ skin: COLOR.skinA, hair: '#1d1512', mouth: 'calm', hairline: 0.64, parting: true, eyes: 1, brow: 0.06 });
    paintCard(p, TWINS.truth, '#2c4a78');
  }
  const lap =
    who === 'b'
      ? [
          // A sari falls over both knees in one piece
          limb(
            [
              [0, 0.06, 0.02],
              [0, 0.085, -0.2],
              [0, 0.05, -0.37],
              [0, -0.12, -0.41],
              [0, -0.38, -0.41],
            ],
            [0.13, 0.115, 0.1, 0.098, 0.118],
            7,
            18,
          ).scale(1.72, 1, 1),
          limb(
            [
              [-0.17, -0.37, -0.42],
              [0, -0.375, -0.53],
              [0.17, -0.37, -0.42],
            ],
            [0.012, 0.012, 0.012],
            4,
            6,
          ),
          ...[-1, 1].map((s) => ball([s * 0.08, -0.42, -0.5], [0.045, 0.03, 0.07], 0)),
        ]
      : legs(7, 3);
  const body = merge([bodyGeometry(SEATED, 0.86), ...lap, ...holding(1), card()]);
  return { parts: { body, head: onNeck(SEATED_R, head), neck: [0, 0.66, 0] }, paint: p };
};

// ---------------------------------------------------------------- the postman

const POST: Profile = [
  [0, 0.14],
  [0.03, 0.17],
  [0.25, 0.165],
  [0.5, 0.18],
  [0.56, 0.225],
  [0.75, 0.215],
  [0.9, 0.22],
  [1.08, 0.215],
  [1.18, 0.15],
  [1.25, 0.075],
  [1.3, 0.062],
];
export const POST_R = 0.15;
/** His right hand, under the letter Chat A hangs in the air. */
export const POST_HAND: P3 = [0.29, 0.97, -0.27];
export const postman = (scale: number): Made & { cap: BufferGeometry; empty: BufferGeometry } => {
  const p = new Painter(low(POST), top(POST), scale);
  const khaki = '#a27a45';
  const dark = '#6d4c28';
  // Red band on the cap: post, not police
  swatches(p, COLOR.skinB, khaki, '#5a2f1a', '#1b1412', GOLD, '#8f6835', '#9c2318', dark);
  p.band(-1, 0.55, '#7f5c31');
  p.shape(
    [
      [0, 0],
      [0, 0.5],
    ],
    null,
    '#3d2814',
    10,
  );
  for (const s of [-1, 1])
    p.shape(
      [
        [s * 0.8, 0],
        [s * 0.8, 0.52],
      ],
      null,
      'rgba(40,24,10,.5)',
      5,
    );
  p.band(0.55, 1.5, khaki);
  p.band(0.69, 0.745, '#2b1a12');
  p.panel(-0.11, 0.11, 0.68, 0.755, GOLD);
  p.shape(
    [
      [0, 0.56],
      [0, 1.16],
    ],
    null,
    dark,
    6,
  );
  for (let i = 0; i < 4; i++) p.dot(0.05, 0.82 + i * 0.09, 8, GOLD);
  for (const s of [-1, 1]) {
    p.shape(
      [
        [s * 0.3, 1.0],
        [s * 0.82, 1.0],
        [s * 0.82, 0.86],
        [s * 0.56, 0.83],
        [s * 0.3, 0.86],
      ],
      '#8f6835',
      dark,
      5,
    );
    p.dot(s * 0.56, 0.965, 6, GOLD);
    p.shape(
      [
        [0, 1.13],
        [s * 0.42, 1.24],
        [s * 0.5, 1.09],
      ],
      '#8f6835',
      dark,
      5,
    );
  }
  p.head({ skin: COLOR.skinB, hair: '#1b1412', mouth: 'warm', moustache: 'thick', hairline: 0.55, brow: 0.16, browWidth: 0.065 });
  const [hx, hy, hz] = POST_HAND;
  const body = merge([
    bodyGeometry(POST, 0.84),
    limb(
      [
        [0.175, 1.095, 0],
        [0.32, 0.95, -0.01],
        [0.41, 0.95, -0.12],
        [hx, hy - 0.05, hz + 0.02],
      ],
      [0.066, 0.058, 0.05, 0.037],
      1,
    ),
    ...hand([hx, hy - 0.03, hz], 0, 1, [-0.02, 0.035, -0.02]),
    limb(
      [
        [-0.175, 1.095, 0],
        [-0.3, 0.92, 0.02],
        [-0.33, 0.78, -0.06],
        [-0.3, 0.7, -0.14],
      ],
      [0.066, 0.058, 0.05, 0.037],
      1,
    ),
    ...hand([-0.295, 0.665, -0.16], 0, 1),
    // Bag and strap
    ball([-0.27, 0.56, 0.03], [0.075, 0.13, 0.17], 2, 0.9, 16),
    ball([-0.315, 0.62, 0.03], [0.05, 0.085, 0.172], 7, 1, 14),
    ball([-0.366, 0.565, 0.03], [0.012, 0.018, 0.018], 4, 1, 8),
    limb(
      [
        [-0.27, 0.66, -0.08],
        [-0.13, 0.86, -0.195],
        [0.04, 1.06, -0.185],
        [0.135, 1.2, -0.04],
        [0.05, 1.12, 0.16],
        [-0.14, 0.88, 0.2],
        [-0.27, 0.66, 0.12],
      ],
      [0.013, 0.013, 0.013, 0.013, 0.013, 0.013, 0.013],
      2,
      6,
    ),
    ...[-1, 1].map((s) => ball([s * 0.08, 0.03, -0.14], [0.06, 0.04, 0.1], 3)),
  ]);
  const r = POST_R;
  // The cap belongs to nobody: it stays when the face is gone.
  const cap = merge([
    plain(new CylinderGeometry(1.0 * r, 1.03 * r, 0.3 * r, 30).translate(0, 0.62 * r, 0), 6),
    plain(new CylinderGeometry(1.22 * r, 1.0 * r, 0.3 * r, 30).translate(0, 0.9 * r, 0), 5),
    ball([0, 1.05 * r, 0], [1.2 * r, 0.16 * r, 1.2 * r], 5, 1, 24),
    ball([0, 0.5 * r, -0.82 * r], [0.78 * r, 0.05 * r, 0.55 * r], 3, 1, 18),
    ball([0, 0.84 * r, -1.08 * r], [0.15 * r, 0.17 * r, 0.05 * r], 4, 1, 12),
  ]).translate(0, r, 0);
  const empty = headGeometry(r * 0.985, { nose: false, ears: false }).translate(0, r, 0);
  return { parts: { body, head: onNeck(r, [headGeometry(r)]), neck: [0, 1.26, 0] }, paint: p, cap, empty };
};
