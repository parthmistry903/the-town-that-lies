import { SENDERS } from '../../content/signs.ts';
import { BOARDS, FOCUS } from '../../shared/layout.ts';
import { LOCK } from '../places/chain.ts';
import { SKETCHES } from '../places/door.ts';
import { NOTICES, SHEETS } from '../places/office.ts';
import { RACK } from '../places/square.ts';
import type { Word } from './atlas.ts';
import type { Board } from './signs.ts';

const EAST = -Math.PI / 2;
const WEST = Math.PI / 2;
const SOUTH = Math.PI;

/** Everything flat that carries words, except the sign at the gate, the sale board and the letter, which change as a whole. */
export const townBoards = (): Board[] => [
  { word: 'loanTag', mode: 'truth', pos: [LOCK[0] - 0.1, LOCK[1] - 0.5, LOCK[2] + 0.02], yaw: WEST + 0.25, w: 0.44, h: 0.275, tilt: 0.06 },
  { word: 'bigLie', mode: 'lie', ...BOARDS.bigSheet, sway: 0.35 },
  { word: 'bigTruth', mode: 'truth', ...BOARDS.bigSheet, sway: 0.35 },
  { word: 'nameplate', mode: 'neutral', ...BOARDS.nameplate },
  { word: 'tea', mode: 'neutral', pos: [-2.6 + 0.1, 2.58, -30.1], yaw: EAST, w: 1.56, h: 0.47 },
  { word: 'office', mode: 'neutral', pos: [-3.8 + 0.535, 3.18, -41.4], yaw: EAST, w: 2.46, h: 0.75 },
  { word: 'post', mode: 'neutral', pos: [6.15, 3.1, -70 + 0.535], yaw: SOUTH, w: 2.46, h: 0.75 },
  ...SKETCHES.map(
    (s, i): Board => ({
      word: `sketch${i}` as Word,
      mode: 'neutral',
      pos: s.pos,
      yaw: SOUTH,
      w: 0.32,
      h: 0.405,
      tilt: s.tilt,
      inside: true,
    }),
  ),
];

/** A secret without a page: children drew on the wall by the gate, and somebody painted over it. Only lines, the wall stays. */
export const CHALK: Board = { word: 'chalk', mode: 'truth', pos: [-2.5, 1.72, 0.15], yaw: EAST, w: 2.1, h: 1.485, tilt: 0.02 };

/** The notices behind the bench. Six different papers, and in the light every one says what the two resumes say. */
export const noticeBoards = (mode: 'lie' | 'truth'): Board[] =>
  NOTICES.map((n, i) => ({
    word: (mode === 'lie' ? `notice${n.kind % 4}` : 'noticeT') as Word,
    mode,
    pos: n.pos,
    yaw: WEST,
    w: n.big ? 0.36 : 0.3,
    h: n.big ? 0.46 : 0.4,
    tilt: n.tilt,
    lag: 0.1 + i * 0.09,
  }));

/** The rack in the post office. When the big letter turns, these turn too, from the postman outwards. */
export const rackLetters = (mode: 'lie' | 'truth'): Board[] =>
  Array.from({ length: RACK.across * RACK.rows }, (_, i) => {
    const [c, r] = [i % RACK.across, Math.floor(i / RACK.across)];
    const x = RACK.x + (c - (RACK.across - 1) / 2) * RACK.stepX;
    return {
      word: (mode === 'lie' ? `rack${(i * 5 + r) % SENDERS.length}` : 'rackT') as Word,
      mode,
      pos: [x + Math.sin(i * 5.1) * 0.012, RACK.y + r * RACK.stepY + 0.175, -70 - RACK.deep + 0.17 + Math.sin(i * 3.3) * 0.02],
      yaw: SOUTH + Math.sin(i * 2.7) * 0.07,
      w: 0.46,
      h: 0.29,
      tilt: Math.sin(i * 7.7) * 0.05,
      lag: 0.15 + 0.07 * (Math.abs(x - 4.8) * 4 + r),
    };
  });

/** The small resumes. Once the beam rests on the big one, they light up one after another, 40 ms apart, from the middle outwards. */
export const smallSheets = (mode: 'lie' | 'truth'): Board[] => {
  const [fx, , fz] = FOCUS.ink;
  const order = SHEETS.map((s, i) => ({ i, d: Math.hypot(s.pos[0] - fx, s.pos[2] - fz) })).sort((a, b) => a.d - b.d);
  const lag = new Map(order.map((o, n) => [o.i, 0.05 + n * 0.04]));
  return SHEETS.map((s, i) => ({
    word: `${mode === 'lie' ? 'sheet' : 'sheetT'}${s.kind}` as Word,
    mode,
    pos: s.pos,
    yaw: SOUTH,
    w: 0.42,
    h: 0.6,
    sway: 1,
    tilt: s.tilt,
    lag: lag.get(i) as number,
  }));
};
