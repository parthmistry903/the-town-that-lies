import { describe, expect, it } from 'vitest';
import * as copy from '../../../src/content/copy.ts';
import { FACTS, LIMITS, LINKS } from '../../../src/content/facts.ts';
import { SHEET, SIGNS } from '../../../src/content/signs.ts';
import { LIE_IDS } from '../../../src/shared/ids.ts';

const within = (group: Readonly<Record<string, string>>, max: number) => {
  for (const [key, text] of Object.entries(group)) expect(text.length, `${key}: ${text}`).toBeLessThanOrEqual(max);
};
const strings = (value: unknown): string[] =>
  typeof value === 'string' ? [value] : value && typeof value === 'object' ? Object.values(value).flatMap(strings) : [];
const holes = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe('the words', () => {
  it('fit where they are shown', () => {
    within(copy.ARRIVE, 60);
    within(copy.REVEALED, 70);
    within(copy.HINTS, 48);
    for (const id of LIE_IDS) {
      const page = copy.PAGES[id];
      expect(page.looked.length, `${id} looked`).toBeLessThanOrEqual(60);
      expect(page.truth.length, `${id} truth`).toBeLessThanOrEqual(110);
      expect(page.built.length, `${id} built`).toBeLessThanOrEqual(190);
    }
  });
  it('keep their placeholders', () => {
    expect(holes(copy.PAGES.moon.built)).toEqual(['kb', 'triangles']);
    for (const key of ['strong', 'partial', 'watching', 'none'] as const) expect(holes(copy.DOMAIN_CHECK[key]), key).toEqual(['domain']);
    expect(holes(copy.ROOM.visit)).toEqual(['n', 'time', 'total']);
    expect(holes(copy.ROOM.allFound)).toEqual(['total']);
    expect(holes(copy.ROOM.others)).toEqual(['percent']);
    expect(holes(copy.ROOM.share)).toEqual(['n', 'total']);
  });
  it('have no unknown placeholder anywhere', () => {
    const known = ['triangles', 'kb', 'domain', 'n', 'total', 'time', 'percent', 'place', 'places'];
    for (const text of strings(copy)) for (const hole of holes(text)) expect(known, text).toContain(hole);
  });
  it('stay calm: no exclamation marks, no long dashes', () => {
    for (const text of [...strings(copy), ...strings(SIGNS), ...strings(FACTS), ...LIMITS]) expect(text).not.toMatch(/[!—]/);
  });
  it('say on paper what the sign and the sheet say in the street', () => {
    expect(copy.PAGES.sign.looked).toBe(`${SIGNS.gateLie.en}.`);
    expect(copy.PAGES.sign.truth).toBe(`${SIGNS.gateTruth.en}.`);
    expect(copy.REVEALED.ink).toContain(SHEET.hidden);
  });
  it('name a source for every number, and only link to safe addresses', () => {
    for (const fact of Object.values(FACTS)) expect(fact.source).toContain('code.parthmistry.me');
    for (const link of Object.values(LINKS)) expect(link).toMatch(/^(https:\/\/|mailto:)/);
  });
});
