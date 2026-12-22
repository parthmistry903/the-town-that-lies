import { describe, expect, it } from 'vitest';
import { LEASE, MAX_ATTEMPTS, Machine } from '../../../src/world/underground/sim.ts';

const run = (size: number, seed: number, seconds: number) => {
  const m = new Machine(size, seed);
  const ends = new Map<number, number>();
  const tried = new Map<number, number>();
  let states = '';
  m.onEnd = (job) => {
    ends.set(job.id, (ends.get(job.id) ?? 0) + 1);
    tried.set(job.id, job.attempt);
    states = job.state;
  };
  let mostWaiting = 0;
  for (let t = 0; t < seconds; t += 1 / 30) {
    m.step(1 / 30);
    mostWaiting = Math.max(mostWaiting, m.queued);
  }
  return { m, ends, tried, mostWaiting, states };
};

describe('the machine under the street', () => {
  for (const [size, seed] of [
    [20, 5],
    [40, 8],
    [60, 13],
  ] as const)
    it(`${size} jobs, 10,000 seconds: every job ends exactly once`, () => {
      const { m, ends, tried, mostWaiting } = run(size, seed, 10_000);
      expect(m.created).toBeGreaterThan(8000);
      expect(m.crashes).toBeGreaterThan(900);
      expect(m.retries).toBeGreaterThan(700);
      // Not twice
      expect([...ends.values()].every((n) => n === 1)).toBe(true);
      // Not lost: what has not ended is still here
      const here = m.jobs.filter((j) => j.state === 'queued' || j.state === 'leased').length;
      expect(ends.size + here).toBe(m.created);
      expect(m.ledger + m.tray).toBe(ends.size);
      // Some jobs always fail. They get three tries and then the tray, so they cannot block the belt
      expect(m.tray).toBeGreaterThan(20);
      expect(Math.max(...tried.values())).toBe(MAX_ATTEMPTS);
      expect(mostWaiting).toBeLessThanOrEqual(m.beltSize);
    });
  it('gives a job back only after its lease, never earlier', () => {
    const m = new Machine(20, 3);
    const before = new Map<number, { state: string; since: number }>();
    for (let t = 0; t < 600; t += 0.05) {
      m.step(0.05);
      m.jobs.forEach((j) => {
        const was = before.get(j.id);
        if (was?.state === 'leased' && j.state === 'queued') expect(j.since - was.since).toBeGreaterThanOrEqual(LEASE - 0.001);
        before.set(j.id, { state: j.state, since: j.since });
      });
    }
  });
  it('does the same thing for everybody', () => {
    const a = run(40, 5, 300).m;
    const b = run(40, 5, 300).m;
    expect([a.ledger, a.crashes, a.created]).toEqual([b.ledger, b.crashes, b.created]);
  });
});
