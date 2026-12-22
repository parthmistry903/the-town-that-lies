import { describe, expect, it } from 'vitest';
import { Governor, type Machine, startQuality, startTier, topRatio } from '../../../src/engine/quality.ts';
import type { Quality } from '../../../src/shared/api.ts';

const laptop: Machine = { touch: false, cores: 8, memory: 8, devicePixelRatio: 2, area: 1280 * 720 };
const run = (g: Governor, ms: number, seconds: number, busy = false): Quality[] => {
  const out: Quality[] = [];
  for (let t = 0; t < seconds * 1000; t += ms) {
    const q = g.feed(ms, busy);
    if (q) out.push(q);
  }
  return out;
};
const governor = (tier: 'low' | 'medium' | 'high' = 'high') => new Governor(startQuality(tier, laptop), laptop);

describe('the first guess', () => {
  it('knows phones, small laptops and big ones', () => {
    expect(startTier({ ...laptop, touch: true })).toBe('low');
    expect(startTier({ ...laptop, cores: 4 })).toBe('low');
    expect(startTier({ ...laptop, memory: 4 })).toBe('low');
    expect(startTier({ ...laptop, cores: 6 })).toBe('medium');
    expect(startTier(laptop)).toBe('high');
    expect(startTier({ ...laptop, software: true })).toBe('low');
    expect(topRatio('low', { ...laptop, software: true })).toBeLessThan(0.5);
  });
  it('never draws more pixels than the screen has', () => {
    expect(topRatio('high', { ...laptop, area: 900_000, devicePixelRatio: 1 })).toBe(1);
    expect(topRatio('high', { ...laptop, area: 600_000 })).toBe(2);
    expect(topRatio('high', { ...laptop, area: 1440 * 900 })).toBe(1.5);
  });
});

describe('the governor', () => {
  it('leaves a fast machine alone', () => {
    expect(run(governor(), 16, 60)).toEqual([]);
  });
  it('ignores one hiccup', () => {
    const g = governor();
    run(g, 16, 3);
    expect(g.feed(400, false)).toBeNull();
    expect(run(g, 16, 5)).toEqual([]);
  });
  it('steps the pixels down, then the level, and never below the bottom', () => {
    const g = governor();
    const steps = run(g, 40, 200);
    expect(steps[0]).toEqual({ tier: 'high', pixelRatio: topRatio('high', laptop) - 0.15 });
    expect(steps.map((s) => s.tier)).toContain('medium');
    const last = steps.at(-1) as Quality;
    expect(last.tier).toBe('low');
    expect(last.pixelRatio).toBeCloseTo(0.8, 5);
    expect(run(g, 40, 60)).toEqual([]);
  });
  it('needs two slow seconds, not one', () => {
    const g = governor();
    run(g, 16, 3);
    expect(run(g, 30, 2.5)).toEqual([]);
    expect(run(g, 30, 4).length).toBeGreaterThan(0);
  });
  it('gives the pixels back after eight good seconds', () => {
    const g = governor();
    const low = run(g, 30, 5).at(-1) as Quality;
    const back = run(g, 10, 60);
    expect(back[0]?.pixelRatio).toBeGreaterThan(low.pixelRatio);
    expect(back.at(-1)).toEqual(startQuality('high', laptop));
  });
  it('goes up a level only once', () => {
    const g = governor('medium');
    expect(run(g, 10, 120).filter((q) => q.tier === 'high').length).toBeGreaterThan(0);
    expect(run(g, 40, 120).at(-1)?.tier).toBe('low');
    expect(run(g, 10, 120).some((q) => q.tier !== 'low')).toBe(false);
  });
  it('lets a phone stay a phone', () => {
    expect(run(governor('low'), 8, 120)).toEqual([]);
  });
  it('changes nothing while the beam rests on a lie', () => {
    const g = governor();
    expect(run(g, 40, 20, true)).toEqual([]);
    expect(g.feed(40, false)).not.toBeNull();
  });
});
