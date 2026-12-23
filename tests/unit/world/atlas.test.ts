import { describe, expect, it } from 'vitest';
import { arrange, ITEMS } from '../../../src/world/atlas/atlas.ts';

describe('the sign canvas', () => {
  it('has room for every sign', () => {
    const sizes = Object.values(ITEMS)
      .map(({ w, h }) => ({ w, h }))
      .sort((a, b) => b.h - a.h);
    expect(arrange(sizes).length).toBe(sizes.length);
  });
});
