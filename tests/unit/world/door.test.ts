import { describe, expect, it } from 'vitest';
import { DOOR } from '../../../src/shared/layout.ts';
import { noticeBoards, rackLetters, smallSheets, townBoards } from '../../../src/world/atlas/boards.ts';
import { buildTown } from '../../../src/world/build.ts';
import { STRIDE } from '../../../src/world/kit/builder.ts';
import { COIN, COINS } from '../../../src/world/places/tea.ts';

describe('the last door', () => {
  it('has no lie and no truth within six metres', () => {
    for (const b of buildTown())
      for (const part of b.parts.values()) {
        if (part.mode === 'neutral') continue;
        for (let i = 0; i < part.vertices.length; i += STRIDE) expect(part.vertices[i + 2] as number).toBeGreaterThan(DOOR.z + 6);
      }
    for (const b of [...townBoards(), ...[smallSheets, rackLetters, noticeBoards].flatMap((list) => [...list('lie'), ...list('truth')])])
      if (b.mode !== 'neutral') expect(b.pos[2], b.word).toBeGreaterThan(DOOR.z + 6);
  });
});

describe('the coins', () => {
  it('are fifty, and exactly one is real', () => {
    expect(COINS.length).toBe(50);
    expect(COIN.real).toBeLessThan(50);
    expect(new Set(COINS.map((c) => c.join())).size).toBe(50);
  });
});
