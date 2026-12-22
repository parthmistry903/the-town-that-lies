import { ConeGeometry, Mesh, MeshBasicMaterial, MeshStandardMaterial, SphereGeometry, Vector3 } from 'three';
import type { CreateExperience } from '../shared/api.ts';
import { LIE_COUNT, LIE_IDS, LIE_PLACE, type LieId, type Phase, type PlaceId } from '../shared/ids.ts';
import { DOOR_FOCUS, FOCUS, MOON_DIR, PLAYER, SHOTS, STAND } from '../shared/layout.ts';
import { applyReveal, revealAt } from '../shared/reveal.ts';
import { COLOR } from '../shared/tokens.ts';
import { Rig, type View } from './camera/rig.ts';
import { Finder, type Sight } from './finding/finder.ts';
import { bindInput } from './input/bind.ts';
import { aimFromCamera, createAim } from './lantern/aim.ts';
import { Beam, type BeamWish, type Target } from './lantern/beam.ts';
import { memory } from './memory.ts';
import { title } from './ui/title.ts';
import { Walker } from './walk/walker.ts';

/** What the lantern shows in a composed picture when nothing else is asked for. */
const SHOT_AIM: Readonly<Record<PlaceId | 'moon', Target>> = {
  gate: 'sign',
  house: 'heir',
  tea: 'coins',
  office: 'ink',
  bench: 'twins',
  chowk: 'street',
  post: 'face',
  door: 'door',
  moon: 'moon',
};
/** A good spot to look up from. */
const MOON_STAND = [0, -76] as const;

const p = new Vector3();
const MOON = new Vector3(...MOON_DIR);

export const createExperience: CreateExperience = async (ctx, world) => {
  const { scene, camera, events, progress, settings, dev, renderer } = ctx;
  const canvas = renderer.domElement;
  canvas.tabIndex = 0;

  settings.set(memory.data.settings);
  if (dev.tier) settings.set({ tier: dev.tier });
  settings.subscribe((now) => memory.save({ settings: { ...now } }));
  if (dev.found === 'none' && !dev.shot) progress.set({ found: [...memory.data.found], doorOpened: memory.data.doorOpened });

  const setPhase = (to: Phase): void => {
    const from = progress.get().phase;
    if (from === to) return;
    progress.set({ phase: to });
    events.emit('phase', { from, to });
  };

  const walker = new Walker({
    step: (x, z, speed) => events.emit('step', { x, z, speed, wet: world.wetness(x, z) }),
    place: (id) => events.emit('place', { id }),
  });
  const { pose } = walker;
  const beam = new Beam(ctx.quality.get().tier);
  ctx.quality.subscribe((now) => beam.setTier(now.tier));
  const rig = new Rig(camera);
  const aim = createAim();
  const { core } = bindInput(canvas);
  core.setActive(false);

  let tested = 0;
  const finder = new Finder(
    {
      focus: (id, amount) => events.emit('focus', { id, progress: amount }),
      found: (id, count) => {
        const found = [...progress.get().found, id];
        progress.set({ found });
        memory.save({ found });
        events.emit('found', { id, count, total: LIE_COUNT });
        if (id === 'moon') {
          p.copy(MOON).multiplyScalar(60).add(camera.position);
          events.emit('pulse', { x: p.x, y: p.y, z: p.z });
        }
      },
      doorTested: () => {
        tested++;
        events.emit('door', { stage: 'tested' });
      },
    },
    progress.get().found,
  );

  // A stand-in body until B2.1.
  const body = new Mesh(
    new ConeGeometry(0.3, PLAYER.height, 20).translate(0, PLAYER.height / 2, 0),
    applyReveal(new MeshStandardMaterial({ color: '#8C7B66', roughness: 0.95 }), 'neutral'),
  );
  body.castShadow = true;
  const flame = new Mesh(new SphereGeometry(0.045, 12, 8), new MeshBasicMaterial({ color: COLOR.lime }));
  flame.material.color.multiplyScalar(4);
  scene.add(body, flame, beam.group);

  const open: Target[] = [];
  const wish: BeamWish = {
    raise: false,
    byKey: false,
    touch: false,
    aimMoved: 0,
    aim,
    open,
    cameraYaw: 0,
    forced: null,
  };
  const view: View = { pose, aimX: 0, aimY: 0, touch: false, lookUp: 0, calm: false };
  const sight: Sight = {
    place: null,
    reveal: (id) => revealAt(p.set(...FOCUS[id])),
    moonAngle: Number.POSITIVE_INFINITY,
    door: 0,
  };
  /** Tests and pictures hold the lantern themselves. */
  let hold: { on: boolean; aim: Target | null } | null = null;

  const listOpen = (): void => {
    open.length = 0;
    const { found } = progress.get();
    for (const id of LIE_IDS) if (!found.includes(id) && (LIE_PLACE[id] === null || LIE_PLACE[id] === walker.place)) open.push(id);
    if (walker.place === 'door') open.push('door');
  };

  const place3d = (): void => {
    body.position.set(pose.x, 0, pose.z);
    body.rotation.y = pose.yaw;
    flame.position.copy(beam.flame);
  };

  const begin = (): void => {
    world.setLampFront(-100);
    core.setActive(true);
    canvas.focus({ preventScroll: true });
    setPhase('play');
  };

  const stand = (id: PlaceId): void => {
    walker.put(...STAND[id]);
    rig.cut();
  };

  if (dev.shot) {
    const shot = dev.shot;
    const target = dev.aim ?? SHOT_AIM[shot];
    const [x, z] = shot === 'moon' ? MOON_STAND : STAND[shot];
    const [tx, , tz] = target === 'moon' ? MOON_DIR : target === 'door' ? DOOR_FOCUS : FOCUS[target];
    walker.put(x, z, target === 'moon' ? Math.atan2(-tx, -tz) : Math.atan2(-(tx - x), -(tz - z)));
    hold = { on: true, aim: target };
    beam.setRaise(dev.raise ?? 1);
    world.setLampFront(-100);
    setPhase('play');
  } else {
    void world.sections[0]?.then(() => {
      setPhase('title');
      title.arm(begin);
    });
  }

  if (window.__town) {
    Object.assign(window.__town, {
      phase: () => progress.get().phase,
      pose: () => ({ ...pose }),
      found: () => progress.get().found,
      go: stand,
      /** Where a hidden thing is on the screen, in CSS pixels. For the browser tests. */
      where: (id: Target) => {
        if (id === 'moon') p.copy(MOON).multiplyScalar(60).add(camera.position);
        else p.set(...(id === 'door' ? DOOR_FOCUS : FOCUS[id]));
        p.project(camera);
        return [((p.x + 1) / 2) * canvas.clientWidth, ((1 - p.y) / 2) * canvas.clientHeight] as const;
      },
      doorTested: () => tested,
      raise: (on: boolean, target?: LieId | 'door') => {
        hold = on || target ? { on, aim: target ?? null } : null;
      },
    });
  }

  return {
    pose,
    begin,
    update(f) {
      const { phase } = progress.get();
      const { calm } = settings.get();
      if (dev.shot) {
        listOpen();
        wish.forced = hold?.aim ?? null;
        beam.update(0, pose, wish, true);
        place3d();
        if (dev.shot === 'moon') {
          view.lookUp = 1;
          rig.cut();
          rig.update(10, 0, view);
        } else rig.still(SHOTS[dev.shot]);
        return;
      }

      const intent = core.update(f.dt, performance.now());
      if (phase === 'play') walker.update(f.dt, intent, rig.yaw, beam.face);
      listOpen();
      aimFromCamera(camera, intent.aim.x, intent.aim.y, aim);
      wish.raise = hold ? hold.on : intent.raise;
      wish.byKey = intent.byKey;
      wish.touch = intent.touch;
      wish.aimMoved = intent.aimMoved;
      wish.cameraYaw = rig.yaw;
      wish.forced = hold?.aim ?? null;
      beam.update(f.dt, pose, wish);
      place3d();

      view.aimX = intent.aim.x;
      view.aimY = intent.aim.y;
      view.touch = intent.touch;
      view.lookUp = Math.max(beam.lookUp, hold?.aim === 'moon' ? 1 : 0);
      view.calm = calm;
      rig.update(f.dt, f.t, view);

      if (phase !== 'play') return;
      sight.place = walker.place;
      const up = pose.raise > 0.5;
      sight.moonAngle = up ? (Math.acos(Math.min(1, beam.dir.dot(MOON))) * 180) / Math.PI : Number.POSITIVE_INFINITY;
      sight.door = revealAt(p.set(...DOOR_FOCUS));
      finder.update(f.dt, sight);
    },
  };
};
