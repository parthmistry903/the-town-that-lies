import '@fontsource/shrikhand/400.css';
import { CanvasTexture, LinearFilter, LinearMipmapLinearFilter, SRGBColorSpace } from 'three';
import { SHEET, SIGNS, TWINS } from '../../content/signs.ts';
import type { Tier } from '../../shared/ids.ts';
import { mulberry32 } from '../../shared/math.ts';
import { COLOR } from '../../shared/tokens.ts';

/** Every painted word of the town on one canvas. */
type G = CanvasRenderingContext2D;
type Draw = (g: G, w: number, h: number, random: () => number) => void;
interface Item {
  w: number;
  h: number;
  draw: Draw;
}
const SIGN = '"Shrikhand", Georgia, serif';
const SMALL = '"Atkinson Hyperlegible Next Variable", "Helvetica Neue", Arial, sans-serif';

/** weight must be the one it is drawn with: bold letters are wider. */
const fit = (g: G, text: string, font: string, size: number, max: number, weight = 400): number => {
  g.font = `${weight} ${size}px ${font}`;
  const w = g.measureText(text).width;
  const s = w > max ? (size * max) / w : size;
  g.font = `${weight} ${s}px ${font}`;
  return s;
};

/** Planks with grain, old layers of paint, dirt at the edges. */
const board = (g: G, w: number, h: number, color: string, random: () => number, planks = 3): void => {
  g.fillStyle = color;
  g.fillRect(0, 0, w, h);
  for (let i = 0; i < 260; i++) {
    g.globalAlpha = 0.025 + random() * 0.045;
    g.fillStyle = random() < 0.5 ? '#000' : '#fff';
    g.fillRect(random() * w, random() * h, w * (0.05 + random() * 0.3), 1 + random() * 1.5);
  }
  for (let i = 1; i < planks; i++) {
    g.globalAlpha = 0.45;
    g.fillStyle = '#1a0e08';
    g.fillRect(0, (h * i) / planks - 1.5, w, 3);
  }
  g.globalAlpha = 1;
  const edge = g.createRadialGradient(w / 2, h / 2, h * 0.3, w / 2, h / 2, w * 0.62);
  edge.addColorStop(0, 'rgba(30,14,5,0)');
  edge.addColorStop(1, 'rgba(30,14,5,.5)');
  g.fillStyle = edge;
  g.fillRect(0, 0, w, h);
};
const chips = (g: G, w: number, h: number, random: () => number, amount: number, color = '#3a2115'): void => {
  g.fillStyle = color;
  for (let i = 0; i < amount; i++) {
    const x = random() * w;
    const y = random() < 0.4 ? (random() < 0.5 ? random() * h * 0.08 : h - random() * h * 0.08) : random() * h;
    g.globalAlpha = 0.5 + random() * 0.4;
    g.beginPath();
    const r = 0.8 + random() ** 4 * h * 0.035;
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * Math.PI * 2;
      const q = r * (0.5 + random() * 0.7);
      g.lineTo(x + Math.cos(a) * q * 1.6, y + Math.sin(a) * q);
    }
    g.fill();
  }
  g.globalAlpha = 1;
};
const border = (g: G, w: number, h: number, color: string, k = 0.055): void => {
  g.strokeStyle = color;
  g.lineWidth = h * 0.022;
  g.strokeRect(h * k, h * k, w - 2 * h * k, h - 2 * h * k);
  g.lineWidth = h * 0.008;
  g.strokeRect(h * k * 1.75, h * k * 1.75, w - 3.5 * h * k, h - 3.5 * h * k);
};
/** A line of letters with the drop shadow every sign painter in India adds. */
const painted = (g: G, text: string, x: number, y: number, size: number, max: number, ink: string, shadow: string): void => {
  const s = fit(g, text, SIGN, size, max);
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  g.fillStyle = shadow;
  for (let i = 1; i <= 5; i++) g.fillText(text, x + (s * 0.045 * i) / 5, y + (s * 0.045 * i) / 5);
  g.fillStyle = ink;
  g.fillText(text, x, y);
};
/** Letters of light on almost nothing. The material makes bright parts glow. */
const light = (g: G, text: string, x: number, y: number, size: number, max: number, font = SIGN): void => {
  const s = fit(g, text, font, size, max);
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  g.shadowColor = COLOR.lime;
  g.shadowBlur = s * 0.1;
  g.fillStyle = COLOR.lime;
  g.fillText(text, x, y);
  g.shadowBlur = 0;
  g.fillStyle = COLOR.limePale;
  g.fillText(text, x, y);
};
const dark = (g: G, w: number, h: number, random: () => number, line = true): void => {
  g.fillStyle = '#0d1208';
  g.fillRect(0, 0, w, h);
  for (let i = 0; i < 90; i++) {
    g.globalAlpha = 0.05;
    g.fillStyle = '#9fbf6a';
    g.fillRect(random() * w, random() * h, w * 0.2, 1);
  }
  g.globalAlpha = 1;
  if (line) {
    g.strokeStyle = '#7fae2c';
    g.lineWidth = h * 0.014;
    g.strokeRect(h * 0.06, h * 0.06, w - h * 0.12, h - h * 0.12);
  }
};
const twoLines =
  (sign: { gu?: string; en: string }, back: string, ink: string, second: string, shadow: string): Draw =>
  (g, w, h, random) => {
    board(g, w, h, back, random);
    border(g, w, h, second);
    if (sign.gu) {
      painted(g, sign.gu, w / 2, h * 0.53, h * 0.44, w * 0.84, ink, shadow);
      painted(g, sign.en, w / 2, h * 0.82, h * 0.21, w * 0.76, second, shadow);
    } else painted(g, sign.en, w / 2, h * 0.64, h * 0.42, w * 0.84, ink, shadow);
    chips(g, w, h, random, 90);
  };
const twoLinesOfLight =
  (sign: { gu?: string; en: string }): Draw =>
  (g, w, h, random) => {
    dark(g, w, h, random);
    if (sign.gu) {
      light(g, sign.gu, w / 2, h * 0.52, h * 0.44, w * 0.8);
      light(g, sign.en, w / 2, h * 0.84, h * 0.25, w * 0.76);
    } else light(g, sign.en, w / 2, h * 0.63, h * 0.36, w * 0.86);
  };

const paper = (g: G, w: number, h: number, random: () => number, color = '#EFE6D2'): void => {
  g.fillStyle = color;
  g.fillRect(0, 0, w, h);
  for (let i = 0; i < 160; i++) {
    g.globalAlpha = 0.03;
    g.fillStyle = random() < 0.6 ? '#7a5a30' : '#fff';
    g.fillRect(random() * w, random() * h, random() * w * 0.12, 1);
  }
  g.globalAlpha = 0.1;
  g.fillStyle = '#5a4020';
  g.fillRect(0, h * 0.333, w, 1.5);
  g.fillRect(0, h * 0.666, w, 1.5);
  g.globalAlpha = 1;
};

/** The big resume: the same page twice. In the light, something else is written between all the lines. */
const bigSheet =
  (truth: boolean): Draw =>
  (g, w, h, random) => {
    if (truth) {
      g.fillStyle = '#11160b';
      g.fillRect(0, 0, w, h);
    } else paper(g, w, h, random);
    const ink = truth ? '#55633c' : '#231A12';
    const soft = truth ? '#3a4528' : '#6b5b48';
    const left = w * 0.1;
    g.textAlign = 'left';
    g.textBaseline = 'alphabetic';
    const row = (n: number) => h * 0.105 + n * h * 0.0585;
    const write = (text: string, n: number, size: number, color: string, font = SMALL, weight = '') => {
      const s = fit(g, text, font, size, w * 0.8);
      g.font = `${weight} ${s}px ${font}`;
      g.fillStyle = color;
      g.fillText(text, left, row(n));
    };
    write(SHEET.name, 0.5, h * 0.072, ink, SMALL, '700');
    write(SHEET.role, 1.6, h * 0.036, soft);
    g.fillStyle = truth ? '#46572c' : '#a5482f';
    g.fillRect(left, row(2.1), w * 0.8, h * 0.004);
    SHEET.lines.forEach((line, i) => {
      write(line, 3.4 + i * 3, h * 0.041, ink, SMALL, '600');
      g.fillStyle = soft;
      for (let k = 0; k < (truth ? 0 : 1); k++) {
        g.globalAlpha = 0.45;
        g.fillRect(left, row(4.3 + i * 3 + k) - h * 0.008, w * (0.55 + random() * 0.24), h * 0.008);
      }
      g.globalAlpha = 1;
    });
    if (!truth) return;
    // Shouted between the lines, over and over
    const [first, second] = [SHEET.hidden.split(' ').slice(0, 3).join(' '), SHEET.hidden.split(' ').slice(3).join(' ')];
    const shout = (text: string, y: number, size: number, strength: number) => {
      const s = fit(g, text, SMALL, size, w * 0.76);
      g.font = `800 ${s}px ${SMALL}`;
      g.globalAlpha = strength;
      g.shadowColor = COLOR.lime;
      g.shadowBlur = s * 0.3;
      g.fillStyle = COLOR.lime;
      g.fillText(text, w * 0.07, y);
      g.shadowBlur = 0;
      g.fillStyle = COLOR.limePale;
      g.fillText(text, w * 0.07, y);
      g.globalAlpha = 1;
    };
    for (let i = 0; i < SHEET.lines.length; i++) {
      shout(first, row(4.55 + i * 3), h * 0.077, i === 0 ? 1 : 0.85);
      shout(second, row(5.65 + i * 3), h * 0.077, i === 0 ? 1 : 0.85);
    }
  };

/** Small resumes that nobody can read from below: bars instead of words, eight layouts. */
const smallSheet =
  (kind: number, truth: boolean): Draw =>
  (g, w, h, random) => {
    if (truth) {
      g.fillStyle = '#34331f';
      g.fillRect(0, 0, w, h);
    } else paper(g, w, h, random, ['#EFE6D2', '#E9DFC8', '#F1EADB'][kind % 3]);
    const ink = truth ? '#565638' : '#4a3d30';
    const x = kind % 2 ? w * 0.1 : w * 0.36;
    g.fillStyle = ink;
    if (!(kind % 2)) g.fillRect(w * 0.08, h * 0.08, w * 0.2, w * 0.24);
    if (kind === 4 || kind === 6) g.fillRect(0, 0, w, h * 0.045);
    g.fillRect(x, h * 0.09, w * 0.42, h * 0.032);
    g.globalAlpha = 0.6;
    g.fillRect(x, h * 0.145, w * 0.3, h * 0.014);
    for (let i = 0; i < 13; i++) {
      const y = h * (0.27 + i * 0.052);
      if (i % (3 + (kind % 3)) === 0) {
        g.globalAlpha = 0.95;
        g.fillRect(w * 0.1, y, w * 0.26, h * 0.018);
      } else {
        g.globalAlpha = 0.5;
        g.fillRect(w * 0.1, y, w * (0.45 + random() * 0.33), h * 0.01);
      }
    }
    g.globalAlpha = 1;
    if (!truth) return;
    g.textAlign = 'left';
    const words = SHEET.hidden.split(' ');
    const pair = [words.slice(0, 3).join(' '), words.slice(3).join(' ')] as const;
    const times = 2 + (kind % 2);
    for (let i = 0; i < times * 2; i++) {
      const s = fit(g, pair[i % 2] as string, SMALL, h * (times > 2 ? 0.115 : 0.15), w * 0.76);
      g.font = `800 ${s}px ${SMALL}`;
      g.fillStyle = COLOR.lime;
      g.fillText(pair[i % 2] as string, w * 0.06, h * (0.17 + (i + Math.floor(i / 2) * 0.55) * (times > 2 ? 0.128 : 0.17)));
    }
  };

/** Faded notices on a wall: a heading, a stamp, lines nobody reads any more, a corner that is gone. */
const notice =
  (kind: number): Draw =>
  (g, w, h, random) => {
    paper(g, w, h, random, ['#CDBb93', '#D8C9A4', '#C3AE82', '#D2C2A0'][kind]);
    g.fillStyle = kind % 2 ? '#7A3A2A' : '#4a3d30';
    g.globalAlpha = 0.75;
    g.fillRect(w * 0.12, h * 0.09, w * 0.76, h * (kind === 1 ? 0.13 : 0.075));
    if (kind === 2) g.fillRect(w * 0.3, h * 0.22, w * 0.4, h * 0.26);
    g.globalAlpha = 0.45;
    g.fillStyle = '#4a3d30';
    for (let i = 0; i < 9; i++) {
      const y = h * (0.28 + i * 0.062);
      if (kind === 2 && y < h * 0.54) continue;
      g.fillRect(w * 0.12, y, w * (0.42 + random() * 0.34), h * 0.018);
    }
    g.strokeStyle = '#7A1D1A';
    g.globalAlpha = 0.5;
    g.lineWidth = w * 0.022;
    g.beginPath();
    g.arc(w * 0.72, h * 0.82, w * 0.11, 0, 7);
    g.stroke();
    // Damp from above, and the missing corner shows the wall
    const wet = g.createLinearGradient(0, 0, 0, h * 0.5);
    wet.addColorStop(0, 'rgba(70,40,15,.5)');
    wet.addColorStop(1, 'rgba(70,40,15,0)');
    g.globalAlpha = 1;
    g.fillStyle = wet;
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#3a2415';
    g.beginPath();
    g.moveTo(kind % 2 ? 0 : w, h);
    g.lineTo(kind % 2 ? 0 : w, h * 0.86);
    g.lineTo(kind % 2 ? w * 0.09 : w * 0.92, h * 0.91);
    g.lineTo(kind % 2 ? w * 0.2 : w * 0.82, h);
    g.fill();
  };

/** What all of them are: one paper, printed again and again. */
const noticeTruth: Draw = (g, w, h, random) => {
  dark(g, w, h, random);
  TWINS.truth.split(' ').forEach((word, i) => {
    const s = fit(g, word, SMALL, h * 0.2, w * 0.78, 800);
    g.font = `800 ${s}px ${SMALL}`;
    g.textAlign = 'left';
    g.fillStyle = COLOR.limePale;
    g.fillText(word, w * 0.1, h * (0.25 + i * 0.19));
  });
  g.fillStyle = '#7fae2c';
  for (let i = 0; i < 4; i++) g.fillRect(w * 0.1, h * (0.73 + i * 0.055), w * [0.78, 0.66, 0.78, 0.4][i]!, h * 0.016);
};

const letter =
  (text: string, truth: boolean): Draw =>
  (g, w, h, random) => {
    if (truth) dark(g, w, h, random);
    else {
      paper(g, w, h, random, '#F0E8D6');
      g.strokeStyle = '#b9a98a';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(0, h * 0.94);
      g.lineTo(w, h * 0.94);
      g.stroke();
      g.fillStyle = '#7A1D1A';
      g.fillRect(w * 0.82, h * 0.1, w * 0.11, h * 0.24);
    }
    const [first, second] = text.split(': ') as [string, string];
    g.textAlign = 'left';
    const put = (t: string, y: number, size: number, weight: string) => {
      // The right edge stays free for the hand that holds it
      const s = fit(g, t, SMALL, size, w * 0.73);
      g.font = `${weight} ${s}px ${SMALL}`;
      g.fillStyle = truth ? COLOR.limePale : '#231A12';
      if (truth) {
        g.shadowColor = COLOR.lime;
        g.shadowBlur = s * 0.25;
      }
      g.fillText(t, w * 0.08, y);
      g.shadowBlur = 0;
    };
    put(`${first}:`, h * 0.33, h * 0.19, '400');
    // Long names get two lines, so both senders are equally loud
    const parts = second.length > 11 ? second.split(' ') : [second];
    if (parts.length === 1) put(second, h * 0.76, h * 0.34, '800');
    else for (const [i, part] of parts.entries()) put(part, h * (0.63 + i * 0.26), h * 0.27, '800');
  };

/** Senders everybody trusts. Behind all of them is the same one. The words move to content/signs.ts. */
export const SENDERS = ['Your bank', 'Tax office', 'The courier', 'Your boss', 'Your school', 'The landlord'] as const;
const FORGER = 'Somebody else';

/** One envelope in the rack: a coloured band, a stamp, the sender as large as it fits. */
const envelope =
  (kind: number, truth: boolean): Draw =>
  (g, w, h, random) => {
    if (truth) dark(g, w, h, random);
    else {
      paper(g, w, h, random, ['#F0E8D6', '#E3C99A', '#DAD6CC', '#F0E8D6', '#E6D3B8', '#DCD6E0'][kind]);
      g.fillStyle = ['#2F4B6E', '#7A1D1A', '#B5651D', '#53406B', '#2F4B6E', '#5a3a1c'][kind] as string;
      g.fillRect(0, 0, w, h * 0.13);
      g.fillStyle = '#7A1D1A';
      g.fillRect(w * 0.84, h * 0.2, w * 0.1, h * 0.2);
    }
    g.textAlign = 'left';
    const words = (truth ? FORGER : (SENDERS[kind] as string)).split(' ');
    words.forEach((word, i) => {
      const s = fit(g, word, SMALL, h * 0.4, w * (i ? 0.84 : 0.72), 800);
      g.font = `800 ${s}px ${SMALL}`;
      g.fillStyle = truth ? COLOR.limePale : '#1d150e';
      if (truth) {
        g.shadowColor = COLOR.lime;
        g.shadowBlur = s * 0.2;
      }
      g.fillText(word, w * 0.06, h * (0.5 + i * 0.37));
      g.shadowBlur = 0;
    });
  };

/** A small old brass plate, letters cut by hand: dark in the groove, a light edge below. */
const nameplate: Draw = (g, w, h, random) => {
  g.fillStyle = '#c0954a';
  g.fillRect(0, 0, w, h);
  for (let i = 0; i < 420; i++) {
    g.globalAlpha = 0.06;
    g.fillStyle = random() < 0.45 ? '#e6c680' : '#2e1d06';
    g.fillRect(random() * w * 0.4, random() * h, w * (0.2 + random() * 0.6), 1);
  }
  // Years of polishing: bright in the middle, dark in the corners
  const worn = g.createRadialGradient(w / 2, h / 2, h * 0.2, w / 2, h / 2, w * 0.6);
  worn.addColorStop(0, 'rgba(236,200,120,.35)');
  worn.addColorStop(1, 'rgba(30,18,4,.4)');
  g.globalAlpha = 1;
  g.fillStyle = worn;
  g.fillRect(0, 0, w, h);
  for (const x of [0.045, 0.955])
    for (const y of [0.14, 0.86]) {
      g.fillStyle = '#3a270a';
      g.beginPath();
      g.arc(x * w, y * h, h * 0.045, 0, 7);
      g.fill();
    }
  const s = fit(g, SIGNS.nameplate.en, SMALL, h * 0.52, w * 0.78);
  g.font = `700 ${s}px ${SMALL}`;
  g.textAlign = 'center';
  g.fillStyle = '#f0d493';
  g.fillText(SIGNS.nameplate.en, w / 2 + 0.8, h * 0.665 + 1.8);
  g.fillStyle = '#140b02';
  g.fillText(SIGNS.nameplate.en, w / 2, h * 0.665);
};
const tag: Draw = (g, w, h, random) => {
  g.fillStyle = '#11160b';
  g.fillRect(0, 0, w, h);
  dark(g, w, h, random);
  light(g, 'Loan', w / 2, h * 0.44, h * 0.36, w * 0.8);
  light(g, 'still open', w / 2, h * 0.8, h * 0.3, w * 0.82);
};
const engraved =
  (text: string): Draw =>
  (g, w, h) => {
    g.fillStyle = '#060905';
    g.fillRect(0, 0, w, h);
    light(g, text, w / 2, h * 0.7, h * 0.62, w * 0.9);
  };
/** A window that is only paint: flat colours, a wrong shadow, brush marks, and brick where the wall shows through. */
const fakeWindow: Draw = (g, w, h, random) => {
  // The wall it is painted on, the same dark rose as around it
  g.fillStyle = '#1f0e0b';
  g.fillRect(0, 0, w, h);
  for (let i = 0; i < 700; i++) {
    g.globalAlpha = 0.05;
    g.fillStyle = random() < 0.6 ? '#0f0605' : '#4a2620';
    g.fillRect(random() * w, random() * h, 2 + random() * 22, 1 + random() * 4);
  }
  g.globalAlpha = 1;
  /** One field of flat colour, pulled with a broad brush: solid inside, bristles at the ends. down = strokes run downwards. */
  const field = (color: string, x: number, y: number, a: number, b: number, down = true) => {
    g.fillStyle = color;
    const across = down ? a : b;
    const along = down ? b : a;
    const n = Math.max(3, Math.round((across * (down ? w : h)) / 2.4));
    for (let i = 0; i < n; i++) {
      const t = (i + random() * 0.4) / n;
      const from = -random() * 0.012;
      const to = along + random() ** 2 * 0.035;
      g.globalAlpha = 0.84 + random() * 0.16;
      if (down) g.fillRect((x + t * a) * w, (y + from) * h, (a / n) * w + 1.4, (to - from) * h);
      else g.fillRect((x + from) * w, (y + t * b) * h, (to - from) * w, (b / n) * h + 1.4);
    }
    // Thin and thick, as the brush ran dry
    for (let i = 0; i < n * 2; i++) {
      g.globalAlpha = 0.07;
      g.fillStyle = i % 2 ? '#000' : '#fff';
      const t = random();
      if (down) g.fillRect((x + t * a) * w, (y + random() * b * 0.6) * h, 1.5, b * h * (0.2 + random() * 0.4));
      else g.fillRect((x + random() * a * 0.6) * w, (y + t * b) * h, a * w * (0.2 + random() * 0.4), 1.5);
    }
    g.globalAlpha = 1;
  };
  field('#d8b04e', 0.28, 0.17, 0.47, 0.64);
  field('#c89a3a', 0.28, 0.6, 0.47, 0.21);
  field('#3b2a1e', 0.5, 0.17, 0.028, 0.64);
  for (const y of [0.37, 0.58]) field('#3b2a1e', 0.28, y, 0.47, 0.026, false);
  field('#46568e', 0.07, 0.15, 0.2, 0.68);
  field('#46568e', 0.76, 0.16, 0.2, 0.68);
  for (let i = 0; i < 7; i++) for (const x of [0.085, 0.775]) field('#2c3768', x, 0.21 + i * 0.086, 0.165, 0.016, false);
  field('#3b2a1e', 0.23, 0.83, 0.57, 0.042, false);
  g.fillStyle = '#d8b04e';
  for (const [x, l] of [
    [0.36, 0.1],
    [0.62, 0.14],
  ] as const)
    g.fillRect(x * w, h * 0.8, 2.5, h * l);
  // Where plaster and paint fell off together: a deep shaded upper edge, brick at the bottom of the hole
  const flake = (x: number, y: number, r: number) => {
    const edge = Array.from({ length: 19 }, (_, k) => {
      const a = (k / 19) * Math.PI * 2;
      const q = r * (0.6 + random() * 0.6);
      return [Math.cos(a) * q * w * 1.15, Math.sin(a) * q * h] as const;
    });
    const trace = (k: number, dx = 0, dy = 0) => {
      g.beginPath();
      for (const [a, b] of edge) g.lineTo(x * w + a * k + dx, y * h + b * k + dy);
      g.closePath();
    };
    // Only the lower right lip of the hole catches a little light
    trace(1.02, 1.6, 2.2);
    g.fillStyle = 'rgba(150,120,95,.45)';
    g.fill();
    g.save();
    trace(1);
    g.clip();
    g.fillStyle = '#1c0f0b';
    g.fillRect(0, 0, w, h);
    trace(1, 6, 8);
    g.clip();
    g.fillStyle = '#22130e';
    g.fillRect(0, 0, w, h);
    for (let row = 0; row < 30; row++)
      for (let c = -1; c < 16; c++) {
        g.fillStyle = ['#542a1e', '#452117', '#5e3123'][(row * 5 + c * 3 + 9) % 3] as string;
        g.fillRect((c + (row % 2) * 0.5) * w * 0.072 + 1, (row * h) / 30 + 1, w * 0.072 - 2.4, h / 30 - 2.4);
      }
    g.restore();
  };
  flake(0.7, 0.27, 0.1);
  flake(0.2, 0.74, 0.085);
  flake(0.9, 0.9, 0.09);
};

/** What children once drew on the wall by the gate: a house, a kite on its string, a moon with a face, somebody with a lantern. */
const chalk: Draw = (g, w, h, random) => {
  g.fillStyle = '#000';
  g.fillRect(0, 0, w, h);
  g.lineCap = g.lineJoin = 'round';
  const line = (color: string, ...p: number[]) => {
    for (let pass = 0; pass < 3; pass++) {
      g.strokeStyle = color;
      g.globalAlpha = 0.5;
      g.lineWidth = 4.4 + random() * 2.4;
      g.beginPath();
      for (let i = 0; i < p.length; i += 2)
        g.lineTo((p[i] as number) * w + (random() - 0.5) * 4, (p[i + 1] as number) * h + (random() - 0.5) * 4);
      g.stroke();
    }
    g.globalAlpha = 1;
  };
  const ring = (color: string, x: number, y: number, r: number) =>
    line(
      color,
      ...Array.from({ length: 17 }, (_, i) => [x + Math.cos((i / 16) * 6.4) * r, y + (Math.sin((i / 16) * 6.4) * r * w) / h]).flat(),
    );
  const [lime, pale] = [COLOR.lime, COLOR.limePale];
  line(pale, 0.03, 0.92, 0.97, 0.9);
  line(lime, 0.08, 0.91, 0.08, 0.55, 0.2, 0.38, 0.32, 0.55, 0.32, 0.91);
  line(pale, 0.17, 0.91, 0.17, 0.7, 0.24, 0.7, 0.24, 0.91);
  line(lime, 0.05, 0.56, 0.2, 0.36, 0.35, 0.56);
  ring(pale, 0.83, 0.2, 0.075);
  line(lime, 0.805, 0.17, 0.806, 0.18);
  line(lime, 0.85, 0.17, 0.851, 0.18);
  line(lime, 0.8, 0.225, 0.83, 0.255, 0.86, 0.225);
  // Somebody with a lantern
  ring(pale, 0.56, 0.52, 0.04);
  line(pale, 0.56, 0.58, 0.56, 0.76, 0.51, 0.91);
  line(pale, 0.56, 0.76, 0.61, 0.91);
  line(pale, 0.48, 0.66, 0.56, 0.62, 0.67, 0.55);
  line(lime, 0.67, 0.55, 0.67, 0.62);
  ring(lime, 0.67, 0.68, 0.03);
  for (let i = 0; i < 8; i++)
    line(
      lime,
      0.67 + Math.cos(i * 0.785) * 0.05,
      0.68 + Math.sin(i * 0.785) * 0.07,
      0.67 + Math.cos(i * 0.785) * 0.08,
      0.68 + Math.sin(i * 0.785) * 0.112,
    );
  // The kite, and its string to a small hand
  line(lime, 0.5, 0.1, 0.57, 0.2, 0.5, 0.33, 0.43, 0.2, 0.5, 0.1);
  line(pale, 0.5, 0.1, 0.5, 0.33);
  line(pale, 0.43, 0.2, 0.57, 0.2);
  line(pale, 0.5, 0.33, 0.45, 0.45, 0.41, 0.5, 0.4, 0.7);
  ring(pale, 0.4, 0.66, 0.026);
  line(pale, 0.4, 0.7, 0.4, 0.82, 0.375, 0.91);
  line(pale, 0.4, 0.82, 0.425, 0.91);
};

/** Pencil drawings on the wall of the last room: the town itself, as a plan. */
const sketch =
  (kind: number): Draw =>
  (g, w, h, random) => {
    paper(g, w, h, random, '#EDE3CC');
    g.strokeStyle = '#4b4238';
    g.lineCap = 'round';
    const line = (...p: number[]) => {
      for (let pass = 0; pass < 2; pass++) {
        g.globalAlpha = 0.55;
        g.lineWidth = 1.4;
        g.beginPath();
        for (let i = 0; i < p.length; i += 2)
          g.lineTo((p[i] as number) * w + (random() - 0.5) * 2.4, (p[i + 1] as number) * h + (random() - 0.5) * 2.4);
        g.stroke();
      }
      g.globalAlpha = 1;
    };
    const ring = (x: number, y: number, r: number) =>
      line(
        ...Array.from({ length: 21 }, (_, i) => [x + Math.cos((i / 20) * 6.283) * r, y + (Math.sin((i / 20) * 6.283) * r * w) / h]).flat(),
      );
    if (kind === 0) {
      line(0.1, 0.9, 0.1, 0.35, 0.5, 0.15, 0.9, 0.35, 0.9, 0.9, 0.1, 0.9);
      line(0.4, 0.9, 0.4, 0.55, 0.6, 0.55, 0.6, 0.9);
      line(0.1, 0.45, 0.9, 0.45);
    } else if (kind === 1) {
      ring(0.5, 0.45, 0.3);
      for (const k of [0.3, 0.45, 0.6]) line(0.5 - 0.3, k, 0.8, k);
      line(0.5, 0.2, 0.42, 0.45, 0.5, 0.7);
      line(0.5, 0.2, 0.58, 0.45, 0.5, 0.7);
    } else if (kind === 2) {
      line(0.2, 0.1, 0.2, 0.9);
      line(0.8, 0.1, 0.8, 0.9);
      for (let i = 0; i < 6; i++) line(0.2, 0.15 + i * 0.14, 0.06, 0.18 + i * 0.14);
      for (let i = 0; i < 6; i++) line(0.8, 0.12 + i * 0.14, 0.94, 0.16 + i * 0.14);
      line(0.5, 0.95, 0.45, 0.6, 0.55, 0.35, 0.5, 0.08);
    } else if (kind === 3) {
      for (let i = 0; i < 4; i++) {
        line(0.15, 0.15 + i * 0.2, 0.4, 0.15 + i * 0.2, 0.4, 0.27 + i * 0.2, 0.15, 0.27 + i * 0.2, 0.15, 0.15 + i * 0.2);
        line(0.4, 0.21 + i * 0.2, 0.62, 0.5);
      }
      ring(0.74, 0.5, 0.13);
    } else if (kind === 4) {
      line(0.35, 0.85, 0.65, 0.85, 0.62, 0.35, 0.38, 0.35, 0.35, 0.85);
      line(0.38, 0.35, 0.5, 0.18, 0.62, 0.35);
      ring(0.5, 0.6, 0.07);
      for (let i = 0; i < 7; i++)
        line(0.5 + Math.cos(i * 0.9) * 0.2, 0.6 + Math.sin(i * 0.9) * 0.16, 0.5 + Math.cos(i * 0.9) * 0.36, 0.6 + Math.sin(i * 0.9) * 0.3);
    } else {
      ring(0.32, 0.4, 0.16);
      ring(0.68, 0.4, 0.16);
      line(0.48, 0.4, 0.52, 0.4);
      line(0.2, 0.75, 0.5, 0.82, 0.8, 0.75);
    }
  };

export const ITEMS = {
  gateLie: { w: 896, h: 308, draw: twoLines(SIGNS.gateLie, '#7A1D1A', '#F4D789', '#F0B84A', '#2a0806') },
  gateTruth: { w: 896, h: 308, draw: twoLinesOfLight(SIGNS.gateTruth) },
  saleLie: { w: 640, h: 243, draw: twoLines(SIGNS.saleLie, '#E9D9B4', '#7A1D1A', '#2F4B6E', 'rgba(60,30,10,.35)') },
  saleTruth: { w: 640, h: 243, draw: twoLinesOfLight(SIGNS.saleTruth) },
  bigLie: { w: 560, h: 790, draw: bigSheet(false) },
  bigTruth: { w: 560, h: 790, draw: bigSheet(true) },
  tea: { w: 512, h: 160, draw: twoLines(SIGNS.tea, '#1F3A56', '#F4D789', '#F0EAD8', '#0b1520') },
  office: { w: 512, h: 160, draw: twoLines(SIGNS.office, '#E4D3AC', '#2F4B6E', '#7A1D1A', 'rgba(40,20,5,.4)') },
  post: { w: 512, h: 160, draw: twoLines(SIGNS.post, '#8E1F1A', '#F6E3B0', '#F6E3B0', '#2b0705') },
  letterLie: { w: 340, h: 240, draw: letter(SIGNS.letterLie.en, false) },
  letterTruth: { w: 340, h: 240, draw: letter(SIGNS.letterTruth.en, true) },
  nameplate: { w: 384, h: 128, draw: nameplate },
  noticeT: { w: 126, h: 170, draw: noticeTruth },
  rackT: { w: 190, h: 120, draw: envelope(0, true) },
  ...(Object.fromEntries(SENDERS.map((_, i) => [`rack${i}`, { w: 190, h: 120, draw: envelope(i, false) }])) as Record<
    `rack${number}`,
    Item
  >),
  fakeWindow: { w: 330, h: 306, draw: fakeWindow },
  chalk: { w: 420, h: 297, draw: chalk },
  loanTag: { w: 240, h: 150, draw: tag },
  queue: { w: 256, h: 72, draw: engraved(SIGNS.queue.en) },
  workers: { w: 256, h: 72, draw: engraved(SIGNS.workers.en) },
  ledger: { w: 256, h: 72, draw: engraved(SIGNS.ledger.en) },
  ...(Object.fromEntries(
    Array.from({ length: 8 }, (_, i) => [
      [`sheet${i}`, { w: 126, h: 180, draw: smallSheet(i, false) }],
      [`sheetT${i}`, { w: 126, h: 180, draw: smallSheet(i, true) }],
    ]).flat(),
  ) as Record<`sheet${number}` | `sheetT${number}`, Item>),
  ...(Object.fromEntries(Array.from({ length: 4 }, (_, i) => [`notice${i}`, { w: 126, h: 170, draw: notice(i) }])) as Record<
    `notice${number}`,
    Item
  >),
  ...(Object.fromEntries(Array.from({ length: 6 }, (_, i) => [`sketch${i}`, { w: 150, h: 190, draw: sketch(i) }])) as Record<
    `sketch${number}`,
    Item
  >),
} satisfies Record<string, Item>;
export type Word = keyof typeof ITEMS;

/** u0 v0 u1 v1, v upwards as three.js wants it. */
export type Spot = readonly [number, number, number, number];
export interface Atlas {
  texture: CanvasTexture;
  spot(name: Word): Spot;
}

const SIZE = 2048;
const GAP = 8;

/** Rows of falling height. Inside a row, smaller things stack below each other. Tallest first, please. */
export const arrange = (items: readonly { w: number; h: number }[]): (readonly [x: number, y: number])[] => {
  let rowY = GAP;
  let rowH = 0;
  // The open column of the row: where it begins, how wide it is, how far it is filled
  let column = { x: GAP, w: 0, y: GAP };
  return items.map(({ w, h }) => {
    if (w <= column.w && column.y + h <= rowY + rowH) {
      const at = [column.x, column.y] as const;
      column.y += h + GAP;
      return at;
    }
    let x = column.w === 0 ? GAP : column.x + column.w + GAP;
    if (rowH === 0) rowH = h;
    if (x + w + GAP > SIZE) {
      rowY += rowH + GAP;
      rowH = h;
      x = GAP;
    }
    if (rowY + h > SIZE) throw new Error('The sign canvas is full');
    column = { x, w, y: rowY + h + GAP };
    return [x, rowY] as const;
  });
};

/** Waits for the fonts, both halves: the Gujarati part is a separate file that loads only when asked for. */
export const createAtlas = async (tier: Tier): Promise<Atlas> => {
  await Promise.all([
    document.fonts.load('64px Shrikhand', 'ચા'),
    document.fonts.load('64px Shrikhand', 'Tea'),
    document.fonts.load(`64px ${SMALL}`, 'A. Rao').catch(() => []),
  ]);
  const scale = tier === 'low' ? 0.5 : 1;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE * scale;
  const g = canvas.getContext('2d') as G;
  g.scale(scale, scale);
  const spots = new Map<string, Spot>();
  const list = (Object.entries(ITEMS) as [Word, Item][]).sort((a, b) => b[1].h - a[1].h);
  const places = arrange(list.map(([, item]) => item));
  list.forEach(([name, item], i) => {
    const [x, y] = places[i] as readonly [number, number];
    g.save();
    g.translate(x, y);
    g.beginPath();
    g.rect(0, 0, item.w, item.h);
    g.clip();
    item.draw(g, item.w, item.h, mulberry32(100 + i));
    g.restore();
    spots.set(name, [x / SIZE, 1 - (y + item.h) / SIZE, (x + item.w) / SIZE, 1 - y / SIZE]);
  });
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;
  return { texture, spot: (name) => spots.get(name) as Spot };
};
