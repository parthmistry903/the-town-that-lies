import { describe, expect, it } from 'vitest';
import { PLAYER, STAND } from '../../../src/shared/layout.ts';
import { allow, apply, goodOrigin, inStreet, newVisitor, RULES, readMessage, snapshot } from '../../../worker/room.ts';

describe('messages', () => {
  it('reads the three that exist', () => {
    expect(readMessage('["p",120,-2420,157,1]')).toEqual({ kind: 'move', at: [120, -2420, 157, 1] });
    expect(readMessage('["f",8]')).toEqual({ kind: 'found', index: 8 });
    expect(readMessage('["d"]')).toEqual({ kind: 'room' });
  });
  it.each([
    '',
    'hello',
    '{}',
    'null',
    '[]',
    '["p"]',
    '["p",1,2,3]',
    '["p",1.5,-100,0,0]',
    '["p","1",-100,0,0]',
    '["p",0,-100,0,2]',
    '["p",0,-100,9999,0]',
    '["p",0,-100,0,0,"name"]',
    '["f",9]',
    '["f",-1]',
    '["f",1.2]',
    '["f"]',
    '["d",1]',
    '["x"]',
    `["p",0,-100,0,0]${' '.repeat(130)}`,
  ])('drops %j', (raw) => expect(readMessage(raw)).toBeNull());
  it('drops binary data', () => expect(readMessage(new ArrayBuffer(4))).toBeNull());
  it('drops places outside the street', () => {
    expect(readMessage('["p",2000,-2420,0,0]')).toBeNull();
    expect(readMessage('["p",0,99999,0,0]')).toBeNull();
    for (const [x, z] of [PLAYER.start, ...Object.values(STAND)]) expect(inStreet(Math.round(x * 100), Math.round(z * 100))).toBe(true);
  });
});

describe('the flood gate', () => {
  it('lets a burst of 16 through, then 8 a second', () => {
    const v = newVisitor(1, 0);
    let ok = 0;
    for (let i = 0; i < 100; i++) if (allow(v, 0)) ok++;
    expect(ok).toBe(RULES.burst);
    ok = 0;
    for (let t = 1; t <= 2000; t++) if (allow(v, t)) ok++;
    expect(ok).toBeGreaterThanOrEqual(15);
    expect(ok).toBeLessThanOrEqual(17);
    expect(v.ignored).toBeGreaterThan(RULES.patience);
  });
});

describe('counting', () => {
  it('counts each lie and the room once per visit', () => {
    const v = newVisitor(1, 0);
    expect(apply(v, { kind: 'found', index: 3 }).counter).toBe('f3');
    expect(apply(v, { kind: 'found', index: 3 }).counter).toBeNull();
    expect(apply(v, { kind: 'found', index: 8 }).counter).toBe('f8');
    expect(apply(v, { kind: 'room' }).counter).toBe('room');
    expect(apply(v, { kind: 'room' }).counter).toBeNull();
  });
  it('notices only real movement', () => {
    const v = newVisitor(1, 0);
    expect(apply(v, { kind: 'move', at: [0, 0, 0, 0] }).moved).toBe(true);
    expect(apply(v, { kind: 'move', at: [0, 0, 0, 0] }).moved).toBe(false);
    expect(apply(v, { kind: 'move', at: [0, 0, 0, 1] }).moved).toBe(true);
  });
});

it('shows everyone except yourself, and nobody who has not moved', () => {
  const [a, b, c] = [newVisitor(1, 0), newVisitor(2, 0), newVisitor(3, 0)];
  apply(a, { kind: 'move', at: [1, 2, 3, 0] });
  apply(b, { kind: 'move', at: [4, 5, 6, 1] });
  expect(snapshot([a, b, c], 1)).toBe('["s",[[2,4,5,6,1]]]');
  expect(snapshot([a, c], 1)).toBeNull();
});

it('only this site may connect', () => {
  expect(goodOrigin('https://town.parthmistry.me', 'town.parthmistry.me')).toBe(true);
  expect(goodOrigin('http://localhost:5184', 'localhost:8787')).toBe(true);
  expect(goodOrigin('https://evil.example', 'town.parthmistry.me')).toBe(false);
  expect(goodOrigin('http://localhost:5184', 'town.parthmistry.me')).toBe(false);
  expect(goodOrigin('null', 'town.parthmistry.me')).toBe(false);
  expect(goodOrigin(null, 'town.parthmistry.me')).toBe(false);
});
