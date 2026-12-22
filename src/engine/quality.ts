import type { Quality } from '../shared/api.ts';
import type { Tier } from '../shared/ids.ts';

/** What the browser tells about the machine. */
export interface Machine {
  touch: boolean;
  cores: number;
  /** GB, 8 when the browser does not say. */
  memory: number;
  devicePixelRatio: number;
  /** No working graphics card: the processor draws every pixel. */
  software?: boolean;
  /** Size of the picture in CSS pixels. */
  area: number;
}

const TOP: Readonly<Record<Tier, number>> = { low: 1.25, medium: 1.5, high: 2 };
const FLOOR: Readonly<Record<Tier, number>> = { low: 0.8, medium: 1, high: 1.25 };
const BELOW: Readonly<Record<Tier, Tier | null>> = { low: null, medium: 'low', high: 'medium' };
const ABOVE: Readonly<Record<Tier, Tier | null>> = { low: 'medium', medium: 'high', high: null };

export const startTier = (m: Machine): Tier => {
  if (m.software || m.touch || m.cores <= 4 || m.memory <= 4) return 'low';
  return m.cores <= 6 ? 'medium' : 'high';
};

export const topRatio = (tier: Tier, m: Machine): number => {
  if (m.software) return 0.4;
  const top = tier === 'high' && m.area * 4 > 2_500_000 ? 1.5 : TOP[tier];
  return Math.min(m.devicePixelRatio, top);
};

export const startQuality = (tier: Tier, m: Machine): Quality => ({ tier, pixelRatio: topRatio(tier, m) });

const WINDOW = 90;
const SLOW_MS = 1000 / 45;
const FAST_MS = 1000 / 58;
const SLOW_FOR = 2000;
const FAST_FOR = 8000;
const STEP = 0.15;

/**
 * Watches the 75th percentile of the last 90 frames and answers with a new quality, or null.
 * One slow frame changes nothing. Pure: frame times in, decisions out.
 */
export class Governor {
  private readonly times = new Float32Array(WINDOW);
  private readonly sorted = new Float32Array(WINDOW);
  private count = 0;
  private slowFor = 0;
  private fastFor = 0;
  private wentUp = false;
  private wentDown = false;
  private now: Quality;
  private readonly machine: Machine;

  constructor(start: Quality, machine: Machine) {
    this.now = start;
    this.machine = machine;
  }

  /** busy: the beam rests on a lie, so the picture must not change. */
  feed(ms: number, busy: boolean): Quality | null {
    this.times[this.count % WINDOW] = Math.min(ms, 250);
    this.count++;
    if (this.count < WINDOW) return null;
    this.sorted.set(this.times);
    this.sorted.sort();
    const p75 = this.sorted[Math.floor(WINDOW * 0.75)] as number;
    this.slowFor = p75 > SLOW_MS ? this.slowFor + ms : 0;
    this.fastFor = p75 < FAST_MS ? this.fastFor + ms : 0;
    if (busy) return null;
    if (this.slowFor >= SLOW_FOR) return this.change(this.down());
    if (this.fastFor >= FAST_FOR) return this.change(this.up());
    return null;
  }

  private down(): Quality | null {
    const { tier, pixelRatio } = this.now;
    const floor = this.machine.software ? 0.25 : Math.min(FLOOR[tier], this.machine.devicePixelRatio);
    if (pixelRatio > floor + 0.001) return { tier, pixelRatio: Math.max(floor, pixelRatio - STEP) };
    const lower = BELOW[tier];
    if (!lower) return null;
    this.wentDown = true;
    return { tier: lower, pixelRatio: topRatio(lower, this.machine) };
  }

  private up(): Quality | null {
    const { tier, pixelRatio } = this.now;
    const top = topRatio(tier, this.machine);
    if (pixelRatio < top - 0.001) return { tier, pixelRatio: Math.min(top, pixelRatio + STEP) };
    const higher = ABOVE[tier];
    // A level goes up at most once, and a machine that started low stays there: it is a phone, and phones get hot.
    if (!higher || this.wentUp || (tier === 'low' && !this.wentDown)) return null;
    this.wentUp = true;
    return { tier: higher, pixelRatio: Math.min(FLOOR[higher], this.machine.devicePixelRatio) };
  }

  private change(next: Quality | null): Quality | null {
    this.slowFor = this.fastFor = 0;
    if (!next) return null;
    // Judge the new setting by its own frames.
    this.count = 0;
    this.now = next;
    return next;
  }
}
