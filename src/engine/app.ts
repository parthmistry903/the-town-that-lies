import { Color, FogExp2, PerspectiveCamera, Scene } from 'three';
import type { AppContext, CreateExperience, CreateLab, CreateWorld, DevFlags, Lab, World } from '../shared/api.ts';
import { Emitter } from '../shared/events.ts';
import { LIE_IDS } from '../shared/ids.ts';
import { revealUniforms } from '../shared/reveal.ts';
import { createStore } from '../shared/store.ts';
import { COLOR } from '../shared/tokens.ts';
import { startLoop } from './loop.ts';
import { createPost } from './post.ts';
import { startQuality, startTier } from './quality.ts';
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

export const startApp = async (stage: HTMLElement, dev: DevFlags): Promise<void> => {
  const renderer = createRenderer(stage);
  const scene = new Scene();
  scene.background = new Color(COLOR.skyTop);
  scene.fog = new FogExp2(COLOR.fog, 0.018);
  const camera = new PerspectiveCamera(46, 1, 0.1, 200);
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ctx: AppContext = {
    renderer,
    scene,
    camera,
    events: new Emitter(),
    settings: createStore({ sound: true, calm, tier: dev.tier ?? 'auto' }),
    quality: createStore(startQuality(dev.tier ?? startTier())),
    progress: createStore({ phase: 'boot', found: dev.found === 'all' ? LIE_IDS : [], doorOpened: false }),
    dev,
  };

  let composer = createPost(renderer, scene, camera, ctx.quality.get().tier);
  let width = 1;
  let height = 1;
  const resize = () => {
    renderer.setPixelRatio(ctx.quality.get().pixelRatio);
    composer.setSize(width, height, false);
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
    }
    resize();
  });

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

  const parts: Lab[] = [];
  let needed: readonly Promise<void>[] = [];
  if (dev.lab) {
    parts.push(await (await loadLab(dev.lab)).createLab(ctx));
  } else {
    const [createWorld, createExperience] = await Promise.all([loadWorld(dev), loadExperience(dev)]);
    const world: World = await createWorld(ctx);
    needed = world.sections;
    parts.push(await createExperience(ctx, world), world);
  }

  startLoop({
    frozen: dev.time,
    idle: () => ctx.progress.get().phase === 'room',
    frame(f, gap) {
      const t0 = performance.now();
      renderer.info.reset();
      revealUniforms.uTime.value = f.t;
      for (const part of parts) part.update(f);
      composer.render(f.dt);
      ms = performance.now() - t0;
      drawn++;
      void gap;
    },
  });

  await Promise.all(needed);
  await renderer.compileAsync(scene, camera);
  const from = drawn;
  const settle = () => {
    if (drawn < from + 3) requestAnimationFrame(settle);
    else if (window.__town) window.__town.ready = true;
  };
  settle();
};
