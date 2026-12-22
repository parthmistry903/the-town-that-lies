import { describe, expect, it } from 'vitest';
import { checkDomain } from '../../../src/experience/domain/check.ts';
import { Feed, Voice } from '../../../src/experience/net/feed.ts';

describe('other visitors', () => {
  it('appear, glide, and fade when they leave', () => {
    const f = new Feed();
    f.hear('["w",1]', 0);
    f.hear('["s",[[1,0,0,0,0],[2,100,-500,0,0]]]', 0);
    expect([...f.others.keys()]).toEqual([2]);
    let t = 0;
    const run = (s: number) => {
      let most = 0;
      for (const end = t + s; t < end; ) {
        const before = f.others.get(2)?.z ?? 0;
        t += 1 / 60;
        f.update(1 / 60, t);
        most = Math.max(most, Math.abs((f.others.get(2)?.z ?? before) - before));
      }
      return most;
    };
    run(1);
    expect(f.others.get(2)?.here).toBe(1);
    f.hear('["s",[[2,100,-575,0,1]]]', t);
    expect(run(0.25)).toBeLessThan(0.05);
    f.hear('["s",[[2,100,-650,0,1]]]', t);
    expect(run(1)).toBeLessThan(0.05);
    expect(f.others.get(2)?.z).toBeCloseTo(-6.5, 3);
    expect(f.others.get(2)?.raise).toBe(1);
    f.hear('["l",2]', t);
    run(1);
    expect(f.others.size).toBe(0);
  });
  it('ignores nonsense', () => {
    const f = new Feed();
    for (const raw of ['', '{', '[]', '["s"]', '["s",[[1,2]]]', '["s",[["a",1,2,3,4]]]', '["s",5]']) f.hear(raw, 0);
    expect(f.others.size).toBe(0);
  });
  it('hear from me at most four times a second, and only news', () => {
    const v = new Voice();
    let n = 0;
    for (let i = 0; i < 60; i++) if (v.say(1 / 60, i * 0.05, 0, 0, false)) n++;
    expect(n).toBeLessThanOrEqual(4);
    const quiet = new Voice();
    n = 0;
    for (let i = 0; i < 60; i++) if (quiet.say(0.1, 1, 2, 7, true)) n++;
    expect(n).toBe(1);
  });
});

describe('the postman asks the DNS', () => {
  const dns = (answers: Record<string, string | null>) =>
    (async (url: string) => {
      const name = new URL(url).searchParams.get('name') as string;
      const v = answers[name];
      return Response.json(v === undefined ? { Status: 3 } : { Status: 0, Answer: v === null ? [] : [{ type: 16, data: `"${v}"` }] });
    }) as unknown as typeof fetch;
  it('and gives an honest answer', async () => {
    expect(await checkDomain('a.co', dns({ 'a.co': 'v=spf1 -all', '_dmarc.a.co': 'v=DMARC1; p=reject' }))).toEqual({
      result: 'strong',
      spf: 'present',
    });
    expect(await checkDomain('m.a.co', dns({ 'm.a.co': null, '_dmarc.a.co': 'v=DMARC1; p=reject; sp=none' }))).toEqual({
      result: 'watching',
      spf: 'missing',
    });
    expect((await checkDomain('b.co', dns({}))).result).toBe('missing');
  });
  it('and never guesses without a line', async () => {
    const down = (async () => {
      throw new Error('offline');
    }) as unknown as typeof fetch;
    expect((await checkDomain('a.co', down)).result).toBe('failed');
  });
});
