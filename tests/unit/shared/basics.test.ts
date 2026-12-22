import { InstancedMesh, MeshStandardMaterial } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { ARRIVE, PAGES, REVEALED } from '../../../src/content/copy.ts';
import { FACTS } from '../../../src/content/facts.ts';
import { parseDevFlags } from '../../../src/shared/dev.ts';
import { Emitter, type TownEvents } from '../../../src/shared/events.ts';
import { LIE_IDS, PLACE_IDS } from '../../../src/shared/ids.ts';
import { angleDelta, damp, mulberry32 } from '../../../src/shared/math.ts';
import { applyReveal, REVEAL_GLSL, revealUniforms } from '../../../src/shared/reveal.ts';
import { createStore } from '../../../src/shared/store.ts';

describe('shared basics', () => {
  it('delivers events and lets handlers leave', () => {
    const bus = new Emitter<TownEvents>();
    const fn = vi.fn();
    const off = bus.on('found', fn);
    bus.emit('found', { id: 'heir', count: 1, total: 9 });
    off();
    bus.emit('found', { id: 'loan', count: 2, total: 9 });
    expect(fn).toHaveBeenCalledTimes(1);
  });
  it('tells subscribers only about real changes', () => {
    const s = createStore({ a: 1, b: 2 });
    const fn = vi.fn();
    s.subscribe(fn);
    s.set({ a: 1 });
    s.set({ a: 3 });
    expect(fn).toHaveBeenCalledTimes(1);
    expect(s.get()).toEqual({ a: 3, b: 2 });
  });
  it('moves the same distance at any frame rate', () => {
    let slow = 0;
    let fast = 0;
    for (let i = 0; i < 30; i++) slow = damp(slow, 1, 5, 1 / 30);
    for (let i = 0; i < 120; i++) fast = damp(fast, 1, 5, 1 / 120);
    expect(slow).toBeCloseTo(fast, 6);
  });
  it('turns the short way round', () => {
    expect(angleDelta(3, -3)).toBeCloseTo(Math.PI * 2 - 6, 6);
  });
  it('builds the same town every time', () => {
    const a = mulberry32(7);
    const b = mulberry32(7);
    for (let i = 0; i < 100; i++) expect(a()).toBe(b());
  });
  it('ignores address flags unless ?dev is there', () => {
    expect(parseDevFlags('?shot=house&raise=1')).toMatchObject({ enabled: false, shot: null, raise: null });
    expect(parseDevFlags('?dev&shot=house&aim=heir&raise=1&t=2.5&hud=0')).toMatchObject({
      enabled: true,
      shot: 'house',
      aim: 'heir',
      raise: 1,
      time: 2.5,
      hud: false,
    });
    expect(parseDevFlags('?dev&shot=nowhere').shot).toBeNull();
  });
  it('has words for every place and every lie, and real facts behind them', () => {
    for (const id of PLACE_IDS) expect(ARRIVE[id].length).toBeGreaterThan(5);
    for (const id of LIE_IDS) {
      expect(REVEALED[id].length).toBeGreaterThan(5);
      const fact = PAGES[id].fact;
      if (fact) expect(FACTS[fact].source).toContain('code.parthmistry.me');
    }
  });
});

describe('applyReveal', () => {
  const chunks = '#include <common>\n#include <project_vertex>\n#include <clipping_planes_fragment>\n#include <emissivemap_fragment>';
  const compile = (m: MeshStandardMaterial) => {
    const shader = { uniforms: {} as Record<string, unknown>, vertexShader: chunks, fragmentShader: chunks };
    m.onBeforeCompile(shader as never, null as never);
    return shader;
  };
  it('patches both shaders and shares the uniforms by reference', () => {
    const s = compile(applyReveal(new MeshStandardMaterial(), 'lie'));
    expect(s.vertexShader).toContain('vRevealPos = (modelMatrix * rvWorld).xyz');
    expect(s.fragmentShader).toContain(REVEAL_GLSL);
    expect(s.fragmentShader).toContain('if (rvMask > .5) discard;');
    expect(s.uniforms['uBeam']).toBe(revealUniforms.uBeam);
  });
  it('keeps an earlier hook and gives each mode its own program', () => {
    const m = new MeshStandardMaterial();
    m.onBeforeCompile = (shader) => {
      shader.fragmentShader += '\n// mine';
    };
    applyReveal(m, 'truth');
    expect(compile(m).fragmentShader).toContain('// mine');
    const lie = applyReveal(new MeshStandardMaterial(), 'lie');
    const neutral = applyReveal(new MeshStandardMaterial(), 'neutral');
    expect(new Set([m, lie, neutral].map((x) => x.customProgramCacheKey())).size).toBe(3);
    expect(InstancedMesh).toBeDefined();
  });
});
