import { beforeEach, describe, expect, it } from 'vitest';
import { Finder, type Sight } from '../../../src/experience/finding/finder.ts';
import { Memory, parseSaved } from '../../../src/experience/finding/saved.ts';
import type { LieId } from '../../../src/shared/ids.ts';

let found: LieId[];
let focus: [LieId | null, number][];
let tested: number;
let finder: Finder;
const make = (already: LieId[] = []) =>
  new Finder(
    {
      found: (id) => found.push(id),
      focus: (id, p) => focus.push([id, p]),
      doorTested: () => tested++,
    },
    already,
  );
const sight = (o: Partial<Omit<Sight, 'reveal'>> & { lit?: LieId[] } = {}): Sight => ({
  place: 'house',
  moonAngle: Number.POSITIVE_INFINITY,
  door: 0,
  ...o,
  reveal: (id) => (o.lit?.includes(id) ? 1 : 0),
});
const hold = (seconds: number, s: Sight) => {
  for (let i = 0; i < Math.round(seconds * 60); i++) finder.update(1 / 60, s);
};
beforeEach(() => {
  found = [];
  focus = [];
  tested = 0;
  finder = make();
});

describe('finding', () => {
  it('takes 0.9 seconds and happens once', () => {
    hold(0.85, sight({ lit: ['heir'] }));
    expect(found).toEqual([]);
    hold(3, sight({ lit: ['heir'] }));
    expect(found).toEqual(['heir']);
    expect(focus.at(-1)).toEqual([null, 0]);
  });
  it('drains twice as fast', () => {
    hold(0.8, sight({ lit: ['heir'] }));
    hold(0.4, sight());
    hold(0.85, sight({ lit: ['heir'] }));
    expect(found).toEqual([]);
    hold(0.1, sight({ lit: ['heir'] }));
    expect(found).toEqual(['heir']);
  });
  it('keeps two lies at one place apart', () => {
    hold(1, sight({ lit: ['loan'] }));
    hold(1, sight({ lit: ['heir'] }));
    expect(found).toEqual(['loan', 'heir']);
  });
  it('needs the right place', () => {
    hold(2, sight({ lit: ['heir'], place: 'tea' }));
    hold(2, sight({ lit: ['heir'], place: null }));
    expect(found).toEqual([]);
  });
  it('finds the moon from anywhere', () => {
    hold(1, sight({ place: null, moonAngle: 4 }));
    expect(found).toEqual(['moon']);
  });
  it('speaks at most 20 times a second', () => {
    hold(0.8, sight({ lit: ['heir'] }));
    expect(focus.length).toBeLessThanOrEqual(17);
    expect(focus.length).toBeGreaterThan(10);
  });
  it('tests the door once, only at the door', () => {
    hold(2, sight({ door: 1 }));
    expect(tested).toBe(0);
    hold(5, sight({ door: 1, place: 'door' }));
    expect(tested).toBe(1);
    finder.rearmDoor();
    hold(1, sight({ door: 1, place: 'door' }));
    expect(tested).toBe(2);
  });
  it('does not find again what was found before, until it is reset', () => {
    finder = make(['heir']);
    hold(2, sight({ lit: ['heir'] }));
    expect(found).toEqual([]);
    finder.reset();
    hold(1, sight({ lit: ['heir'] }));
    expect(found).toEqual(['heir']);
  });
});

describe('memory', () => {
  const box = () => {
    const m = new Map<string, string>();
    return {
      getItem: (k: string) => m.get(k) ?? null,
      setItem: (k: string, v: string) => void m.set(k, v),
      removeItem: (k: string) => void m.delete(k),
    };
  };
  it('survives a reload', () => {
    const b = box();
    new Memory(b).save({ found: ['ink', 'sign'], time: 12.5, settings: { calm: true } });
    expect(new Memory(b).data).toEqual({ found: ['ink', 'sign'], doorOpened: false, time: 12.5, hints: [], settings: { calm: true } });
  });
  it('starts again but keeps the settings', () => {
    const b = box();
    const m = new Memory(b);
    m.save({ found: ['ink'], settings: { sound: false } });
    m.restart();
    expect(new Memory(b).data.found).toEqual([]);
    expect(new Memory(b).data.settings.sound).toBe(false);
  });
  it('works without storage, or with one that throws', () => {
    const m = new Memory(null);
    m.save({ found: ['sign'] });
    expect(m.data.found).toEqual(['sign']);
    const boom = () => {
      throw new Error('blocked');
    };
    expect(() => new Memory({ getItem: boom, setItem: boom, removeItem: boom }).save()).not.toThrow();
  });
  it.each(['', '{', 'null', '5', '[]', '{"found":"x","time":"y","settings":null,"hints":{}}'])('ignores broken text %j', (t) =>
    expect(parseSaved(t).found).toEqual([]),
  );
  it('drops unknown and repeated lies', () => expect(parseSaved('{"found":["moon","moon","nope",3]}').found).toEqual(['moon']));
});
