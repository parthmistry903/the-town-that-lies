import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Captions, type HintSense, Hints, readingTime } from '../../../src/experience/ui/captions.ts';
import { COLOR, UI } from '../../../src/shared/tokens.ts';

const run = (c: Captions, s: number) => {
  for (let i = 0; i < s * 20; i++) c.update(0.05);
};

describe('captions', () => {
  it('stay at least 2.6 seconds, longer when they are long', () => {
    expect(readingTime('Hi')).toBe(2.6);
    expect(readingTime('x'.repeat(70))).toBeGreaterThan(5);
  });
  it('a found line beats an arrival line, which waits its turn', () => {
    const c = new Captions();
    c.say('arrive', 'arrive');
    c.say('found', 'found');
    expect(c.text).toBe('found');
    c.say('next place', 'arrive');
    expect(c.text).toBe('found');
    run(c, 2.7);
    expect(c.text).toBe('next place');
    run(c, 2.7);
    expect(c.text).toBeNull();
  });
  it('two quick finds both get read', () => {
    const c = new Captions();
    c.say('one', 'found');
    run(c, 0.5);
    c.say('two', 'found');
    expect(c.text).toBe('one');
    run(c, 2.3);
    expect(c.text).toBe('two');
  });
});

describe('hints', () => {
  const s = (o: Partial<HintSense> = {}): HintSense => ({
    time: 1,
    raised: 0,
    walked: 0,
    looked: 0,
    found: 0,
    pull: 0,
    atDoor: false,
    ...o,
  });
  it('teach raising, then walking, then the flame, each once', () => {
    const h = new Hints([]);
    h.update(0.1, s());
    expect(h.now).toBe('raise');
    h.update(0.1, s({ raised: 1 }));
    expect(h.now).toBeNull();
    h.update(0.1, s({ raised: 1, found: 1 }));
    expect(h.now).toBe('walk');
    h.update(0.1, s({ raised: 1, found: 1, walked: 4, pull: 0.5 }));
    expect(h.now).toBe('lean');
    for (let i = 0; i < 60; i++) h.update(0.1, s({ raised: 1, found: 1, walked: 4, pull: 0.5 }));
    expect(h.now).toBeNull();
    expect([...h.done].sort()).toEqual(['lean', 'raise', 'walk']);
    const again = new Hints([...h.done]);
    again.update(0.1, s({ pull: 1 }));
    expect(again.now).toBeNull();
  });
  it('say at the door that the flame stands still', () => {
    const h = new Hints(['raise', 'walk', 'lean']);
    h.update(0.1, s({ atDoor: true }));
    expect(h.now).toBe('still');
  });
});

it('the style sheet repeats the shared colours exactly', () => {
  const css = readFileSync('src/styles/base.css', 'utf8').toLowerCase();
  for (const c of [COLOR.lime, COLOR.limePale, COLOR.onLime, COLOR.night, UI.ink, UI.copy, UI.muted, UI.panel, UI.paper, UI.paperInk])
    expect(css).toContain(c.toLowerCase());
});
