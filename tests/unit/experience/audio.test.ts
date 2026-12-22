import { describe, expect, it } from 'vitest';
import { SOUNDS } from '../../../src/experience/audio/sound.ts';
import { impulse, PHRASE, RATE, semitone, struck } from '../../../src/experience/audio/synth.ts';

const LOOPS = ['wind', 'kettle', 'machine', 'cricketA', 'cricketB'];

describe('every sound', () => {
  const all = Object.entries(SOUNDS).map(([name, fn]) => [name, fn()] as const);
  it.each(all)('%s is audible, clean and starts and ends quietly', (name, x) => {
    let peak = 0;
    let sum = 0;
    let bias = 0;
    for (const v of x) {
      if (!Number.isFinite(v)) throw new Error(`${name} is broken`);
      peak = Math.max(peak, Math.abs(v));
      sum += v * v;
      bias += v;
    }
    expect(peak).toBeGreaterThan(0.1);
    expect(peak).toBeLessThanOrEqual(0.75);
    expect(Math.sqrt(sum / x.length)).toBeGreaterThan(0.002);
    expect(Math.abs(bias / x.length)).toBeLessThan(0.02);
    if (LOOPS.includes(name)) expect(Math.abs((x[0] as number) - (x.at(-1) as number)), 'the seam of the loop').toBeLessThan(0.12);
    else expect(Math.abs(x.at(-1) as number)).toBeLessThan(0.001);
  });
  // Work and memory grow with the samples. Two minutes of sound are about 15 MB and well under a second of work.
  it('all together stay small enough for a phone', () => expect(all.reduce((n, [, x]) => n + x.length, 0) / RATE).toBeLessThan(125));
});

it('the phrase has one note for each lie, and rests on the high Sa', () => {
  expect(PHRASE).toHaveLength(9);
  expect(semitone(PHRASE[8])).toBeCloseTo(554.36, 1);
});

it('a struck note really has its pitch', () => {
  const x = struck(277.18).subarray(RATE * 0.3, RATE * 1.3);
  // How much of one frequency is in the sound?
  const level = (f: number) => {
    let re = 0;
    let im = 0;
    x.forEach((v, i) => {
      re += v * Math.cos((2 * Math.PI * f * i) / RATE);
      im += v * Math.sin((2 * Math.PI * f * i) / RATE);
    });
    return Math.hypot(re, im);
  };
  for (const n of [-2, -1, 1, 2]) expect(level(277.18)).toBeGreaterThan(20 * level(277.18 * 2 ** (n / 12)));
});

it('the space is stereo and dies away', () => {
  const [l, r] = impulse();
  const energy = (x: Float32Array, from: number, to: number) => x.subarray(from * RATE, to * RATE).reduce((a, v) => a + v * v, 0);
  expect(energy(l, 0, 0.3)).toBeGreaterThan(energy(l, 1.2, 1.5) * 100);
  expect(l.some((v, i) => Math.abs(v - (r[i] as number)) > 0.01)).toBe(true);
});
