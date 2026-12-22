import { Color, FogExp2, PerspectiveCamera, Scene, type WebGLRenderer } from 'three';
import type { AppContext, CreateExperience, CreateLab, CreateWorld, DevFlags, Lab, World } from '../shared/api.ts';
import { Emitter } from '../shared/events.ts';
import { LIE_IDS } from '../shared/ids.ts';
import { revealUniforms } from '../shared/reveal.ts';
import { createStore } from '../shared/store.ts';
import { COLOR } from '../shared/tokens.ts';
import { startLoop } from './loop.ts';
import { createMirror, NO_MIRROR_LAYER } from './mirror.ts';
import { createPost } from './post.ts';
import { Governor, type Machine, startQuality, startTier } from './quality.ts';
import { createRenderer, watchSize } from './renderer.ts';

const labs = import.meta.glob<{ createLab: CreateLab }>(['../dev/labs/*.ts', '../experience/labs/*.ts']);

const loadWorld = async (dev: DevFlags): Promise<CreateWorld> =>
  (dev.stub === 'world' ? await import('../dev/stubWorld.ts') : await import('../world/index.ts')).createWorld;

const loadExperience = async (dev: DevFlags): Promise<CreateExperience> =>
  (dev.stub === 'experience' ? await import('../dev/stubExperience.ts') : await import('../experience/index.ts')).createExperience;

const loadLab = (name: string): Promise<{ createLab: CreateLab }> => {
  const load = labs[`../dev/labs/${name}.ts`] ?? labs[`../experience/labs/${name}.ts`];
  if (!load) throw new Error(`There is no lab called "${name}"`);
  return load();
};

const cardName = (renderer: WebGLRenderer): string => {
  const gl = renderer.getContext();
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  return info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '';
};

const readMachine = (stage: HTMLElement, renderer: WebGLRenderer): Machine => ({
  software: /swiftshader|llvmpipe|software|basic render/i.test(cardName(renderer)),
  touch: matchMedia('(pointer: coarse)').matches,
  cores: navigator.hardwareConcurrency || 4,
  memory: (navigator as { deviceMemory?: number }).deviceMemory ?? 8,
  devicePixelRatio,
  area: stage.clientWidth * stage.clientHeight,
});

export const startApp = async (stage: HTMLElement, dev: DevFlags): Promise<void> => {
  const renderer = createRenderer(stage);
  const machine = readMachine(stage, renderer);
  const scene = new Scene();
  scene.background = new Color(COLOR.skyTop);
  scene.fog = new FogExp2(COLOR.fog, 0.018);
  const camera = new PerspectiveCamera(46, 1, 0.1, 200);
  camera.layers.enable(NO_MIRROR_LAYER);
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ctx: AppContext = {
    renderer,
    scene,
    camera,
    events: new Emitter(),
    settings: createStore({ sound: true, calm, tier: dev.tier ?? 'auto' }),
    quality: createStore(startQuality(dev.tier ?? startTier(machine), machine)),
    progress: createStore({ phase: 'boot', found: dev.found === 'all' ? LIE_IDS : [], doorOpened: false }),
    dev,
  };

  let composer = createPost(renderer, scene, camera, ctx.quality.get().tier);
  let mirror = createMirror(renderer, scene, camera, ctx.quality.get().tier);
  let width = 1;
  let height = 1;
  const resize = () => {
    renderer.setPixelRatio(ctx.quality.get().pixelRatio);
    renderer.setSize(width, height, false);
    composer.setSize(width, height, ctx.quality.get().pixelRatio);
    mirror.resize(width, height, ctx.quality.get().pixelRatio);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  };
  watchSize(stage, (w, h) => {
    width = w;
    height = h;
    resize();
  });
  ctx.quality.subscribe((now, before) => {
    if (now.tier !== before.tier) {
      composer.dispose();
      composer = createPost(renderer, scene, camera, now.tier);
      mirror.dispose();
      mirror = createMirror(renderer, scene, camera, now.tier);
    }
    resize();
  });

  let governor = new Governor(ctx.quality.get(), machine);
  ctx.settings.subscribe((now, before) => {
    if (now.tier === before.tier) return;
    const next = startQuality(now.tier === 'auto' ? startTier(machine) : now.tier, machine);
    governor = new Governor(next, machine);
    ctx.quality.set(next);
  });
  let holding = false;
  ctx.events.on('focus', ({ id }) => {
    holding = id !== null;
  });
  const governs = () => ctx.settings.get().tier === 'auto' && dev.time === null && !dev.shot && ctx.progress.get().phase === 'play';

  let drawn = 0;
  let ms = 0;
  if (dev.enabled) {
    window.__town = {
      ready: false,
      stats: () => ({
        calls: renderer.info.render.calls,
        triangles: renderer.info.render.triangles,
        programs: renderer.info.programs?.length ?? 0,
        ms,
        tier: ctx.quality.get().tier,
      }),
    };
  }

  /** Compile everything for the composer's buffer, then draw one frame nobody sees with the lantern up. */
  const warmUp = async (): Promise<void> => {
    renderer.setRenderTarget(composer.inputBuffer);
    const compiled = renderer.compileAsync(scene, camera);
    renderer.setRenderTarget(null);
    await compiled;
    const beam = revealUniforms.uBeam.value;
    const { x, y, z, w } = beam;
    beam.set(-1.1, -1, 1e4, 1);
    composer.render();
    beam.set(x, y, z, w);
  };

  const parts: Lab[] = [];
  let needed: readonly Promise<void>[] = [];
  let warm: Promise<void>;
  if (dev.lab) {
    parts.push(await (await loadLab(dev.lab)).createLab(ctx));
    warm = warmUp();
  } else {
    const [createWorld, createExperience] = await Promise.all([loadWorld(dev), loadExperience(dev)]);
    const world: World = await createWorld(ctx);
    // The experience gets a first section that also waits for the shaders, so the first raise never stutters.
    let ready: () => void = () => {};
    const gate = new Promise<void>((done) => {
      ready = done;
    });
    const [first = Promise.resolve(), ...rest] = world.sections;
    const guarded: World = Object.create(world, { sections: { value: [gate, ...rest] } });
    const experience = await createExperience(ctx, guarded);
    parts.push(experience, world);
    needed = world.sections;
    warm = first.then(warmUp).then(ready);
  }

  startLoop({
    frozen: dev.time,
    // The room covers the street, and behind the title little moves
    pause: () => {
      const { phase } = ctx.progress.get();
      return phase === 'room' ? 0.1 : phase === 'title' && !dev.enabled ? 1 / 30 : 0;
    },
    frame(f, gap) {
      const t0 = performance.now();
      renderer.info.reset();
      revealUniforms.uTime.value = f.t;
      for (const part of parts) part.update(f);
      mirror.render();
      composer.render();
      ms = performance.now() - t0;
      drawn++;
      if (governs()) {
        const next = governor.feed(gap, holding);
        if (next) ctx.quality.set(next);
      }
    },
  });

  await Promise.all([warm, ...needed]);
  const from = drawn;
  const settle = () => {
    if (drawn < from + 3) requestAnimationFrame(settle);
    else if (window.__town) window.__town.ready = true;
  };
  settle();
};
