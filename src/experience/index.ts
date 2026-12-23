import { Vector3 } from 'three';
import { MORE } from '../content/copy.ts';
import type { CreateExperience } from '../shared/api.ts';
import { LIE_COUNT, LIE_IDS, LIE_PLACE, type LieId, type Phase, type PlaceId } from '../shared/ids.ts';
import { BOARDS, DOOR_FOCUS, FOCUS, MOON_DIR, PLAYER, SQUARE, STAND, type V3 } from '../shared/layout.ts';
import { damp, smoothstep } from '../shared/math.ts';
import { revealAt } from '../shared/reveal.ts';
import { Sound } from './audio/sound.ts';
import { Look } from './camera/look.ts';
import { Rig, TITLE_SHOT, type View } from './camera/rig.ts';
import { Cast } from './characters/cast.ts';
import { sampleLamps } from './characters/lit.ts';
import { Others } from './characters/others.ts';
import { Pigeons } from './characters/pigeons.ts';
import { Visitor } from './characters/visitor.ts';
import { Ending } from './ending.ts';
import { Finder, type Sight } from './finding/finder.ts';
import { Marks } from './finding/marks.ts';
import { safeBox } from './finding/saved.ts';
import { bindInput } from './input/bind.ts';
import { Intro } from './intro.ts';
import { aimFromCamera, createAim } from './lantern/aim.ts';
import { Beam, type BeamWish, type Target } from './lantern/beam.ts';
import { type FlameSense, HANG, Lantern } from './lantern/lantern.ts';
import { memory } from './memory.ts';
import { Client } from './net/client.ts';
import { findMessage } from './net/feed.ts';
import { prefs } from './prefs.ts';
import { domainForm } from './ui/domainForm.ts';
import { Room } from './ui/room.ts';
import { title } from './ui/title.ts';
import { TownUi, type UiSense } from './ui/ui.ts';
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
/** The board and the letter change in the light too. Whoever lights them has found the lie. */
const ALSO: Partial<Record<LieId, V3>> = { heir: BOARDS.saleBoard.pos, face: BOARDS.letter.pos };
/** A good spot to look up from. */
const MOON_STAND = [0, -76] as const;
const MOON = new Vector3(...MOON_DIR);
/** Standing beside something hidden, the visitor turns halfway towards it. */
const HALF = 0.5;
/** Fade of the dark when the menu carries you to another place. */
const HOP = 0.25;

const p = new Vector3();
const inSquare = (v: Vector3): boolean => v.z < SQUARE.maxZ - 1 && v.z > SQUARE.minZ && Math.abs(v.x) < SQUARE.maxX;

export const createExperience: CreateExperience = async (ctx, world) => {
  const { scene, camera, events, progress, settings, dev, renderer } = ctx;
  const canvas = renderer.domElement;
  canvas.tabIndex = 0;

  // The choices were made before the 3D part existed. From here on both stores say the same.
  settings.set(prefs.get());
  if (dev.tier) settings.set({ tier: dev.tier });
  prefs.subscribe((now) => settings.set(now));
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
    hidden: (id) => LIE_IDS.some((l) => LIE_PLACE[l] === id && !progress.get().found.includes(l)),
  });
  const { pose } = walker;
  const beam = new Beam(ctx.quality.get().tier);
  ctx.quality.subscribe((now) => beam.setTier(now.tier));
  const rig = new Rig(camera);
  const look = new Look();
  const aim = createAim();
  const { core } = bindInput(canvas);
  core.setActive(false);
  if (matchMedia('(pointer: coarse)').matches) core.expectTouch();

  let tested = 0;
  let focused: LieId | null = null;
  let focusAmount = 0;
  const finder = new Finder(
    {
      focus: (id, amount) => {
        focused = id;
        focusAmount = amount;
        events.emit('focus', { id, progress: amount });
      },
      found: (id, count) => {
        const found = [...progress.get().found, id];
        progress.set({ found });
        memory.save({ found });
        events.emit('found', { id, count, total: LIE_COUNT });
        if (id !== 'moon') return;
        p.copy(MOON).multiplyScalar(60).add(camera.position);
        events.emit('pulse', { x: p.x, y: p.y, z: p.z });
      },
      doorTested: () => {
        tested++;
        events.emit('door', { stage: 'tested' });
        enterDoor();
      },
    },
    progress.get().found,
  );

  const visitor = new Visitor();
  const here = new Vector3();
  let glass = 0;
  const lantern = new Lantern(visitor.lamp);
  const cast = new Cast(world, ctx.quality.get().tier === 'low');
  const marks = new Marks();
  const pigeons = new Pigeons(world);
  const others = new Others(world);
  const client = new Client();
  scene.add(visitor.group, lantern.swing, lantern.cone, beam.group, cast.group, marks.group, others.group, pigeons.mesh);
  if (progress.get().found.includes('heir')) cast.heirFound();
  if (!dev.shot) marks.set(progress.get().found);

  const sound = new Sound(events, prefs.get().sound, progress.get().found);
  prefs.subscribe((now, before) => {
    if (now.sound !== before.sound) sound.setOn(now.sound);
  });

  // ------------------------------------------------------------ words on top

  const intro = new Intro();
  let hop: { to: PlaceId; time: number } | null = null;
  const ui = new TownUi(document.querySelector<HTMLElement>('#ui') ?? document.body, canvas, memory.data.hints, {
    found: () => progress.get().found,
    go: (to) => {
      hop = { to, time: 0 };
    },
    restart: () => {
      memory.restart();
      progress.set({ found: [], doorOpened: false });
      finder.reset();
      marks.set([]);
      world.setDoor(0);
      ui.reset();
      sound.startAgain();
      hop = { to: 'gate', time: 0 };
    },
    street: (on) => core.setActive(on && progress.get().phase === 'play'),
    remember: (hints) => memory.save({ hints }),
    // The postman's answer paints his face: a strong rule, a face. No rule, nobody.
    extra: (id) =>
      id === 'face' ? domainForm((v) => cast.setPostman(v === 'strong' ? 1 : v === 'partial' || v === 'watching' ? 0.5 : 0)) : null,
  });
  events.on('place', ({ id }) => {
    if (progress.get().phase === 'play') ui.arrive(id);
  });
  // For the visit counter, if there is one: what was reached in the street
  const visit = (detail: string): boolean => document.dispatchEvent(new CustomEvent('visit', { detail }));
  events.on('phase', ({ to }) => {
    if (to === 'play') visit('town-start');
  });
  events.on('door', ({ stage }) => {
    if (stage === 'entered') visit('town-door');
  });
  events.on('found', ({ id }) => {
    visit(`lie-${id}`);
    ui.found(id);
    const twin = id === 'heir' ? 'loan' : id === 'loan' ? 'heir' : null;
    if (twin && !progress.get().found.includes(twin)) ui.captions.say(MORE, 'arrive');
    marks.set(progress.get().found);
    if (id === 'heir') cast.heirFound();
    client.tell(findMessage(LIE_IDS.indexOf(id)));
    // A small tap in the hand, on phones that can.
    if (core.usesTouch) navigator.vibrate?.(12);
  });

  // ------------------------------------------------------------ helpers for a frame

  const open: Target[] = [];
  const wish: BeamWish = { raise: false, byKey: false, touch: false, aimMoved: 0, aim, open, cameraYaw: 0, forced: null };
  const view: View = { pose, aimX: 0, aimY: 0, touch: false, lookUp: 0, calm: false, lookX: 0, lookY: 0, aside: false };
  const sight: Sight = {
    place: null,
    reveal: (id) => {
      // Anywhere on the ground of the square is good enough: the whole ground is the lie.
      if (id === 'street' && pose.raise > 0.8 && !hold && !aim.sky && aim.point.y < 0.05 && inSquare(aim.point)) return 1;
      const also = ALSO[id];
      const direct = revealAt(p.set(...FOCUS[id]));
      return also ? Math.max(direct, revealAt(p.set(...also))) : direct;
    },
    moonAngle: Number.POSITIVE_INFINITY,
    door: 0,
  };
  const sense: FlameSense = { x: 0, z: -1, pull: 0, still: 0, plain: 0 };
  const uiSense: UiSense = { time: 0, raised: 0, walked: 0, looked: 0, found: 0, pull: 0, atDoor: false, touch: false, keys: true };
  const flameHere = new Vector3();
  const hook = new Vector3();
  /** Tests and pictures hold the lantern themselves. */
  let hold: { on: boolean; aim: Target | null } | null = null;

  const listOpen = (): void => {
    open.length = 0;
    const { found } = progress.get();
    for (const id of LIE_IDS) if (!found.includes(id) && (LIE_PLACE[id] === null || LIE_PLACE[id] === walker.place)) open.push(id);
    if (walker.place === 'door') open.push('door');
  };

  /** The flame leans towards the nearest hidden thing. At the last door nothing is hidden, so it stands still. */
  const feel = (): void => {
    sense.pull = 0;
    sense.still = walker.place === 'door' ? 1 : 0;
    // Here the light has nothing to show. It is only a lamp.
    sense.plain = beam.plain = smoothstep(-85.5, -89.5, pose.z);
    if (sense.still) return;
    const { found } = progress.get();
    let best = 8;
    for (const id of LIE_IDS) {
      if (id === 'moon' || found.includes(id)) continue;
      const [x, , z] = FOCUS[id];
      const d = Math.hypot(x - pose.x, z - pose.z);
      if (d >= best) continue;
      best = d;
      sense.x = (x - pose.x) / Math.max(d, 0.01);
      sense.z = (z - pose.z) / Math.max(d, 0.01);
      sense.pull = 1 - smoothstep(2.2, 8, d);
    }
  };

  const dress = (dt: number, t: number, ease: number): void => {
    feel();
    // The street dims while the lantern is up. Whoever holds it must not go dark with it.
    sampleLamps(visitor.lamp, world, pose.x, 0.8, pose.z, ease, { gain: 1 + 0.8 * pose.raise * (1 - sense.plain) });
    const c = Math.cos(pose.yaw);
    const s = Math.sin(pose.yaw);
    const dx = beam.flame.x - pose.x;
    const dz = beam.flame.z - pose.z;
    flameHere.set(dx * c - dz * s, beam.flame.y - beam.lift, dx * s + dz * c);
    visitor.update(dt, t, pose, flameHere, HANG, beam.lift);
    here.set(pose.x, 0, pose.z);
    const down = hold?.aim ? hold.aim === 'street' : !aim.sky && aim.point.y < 0.05 && inSquare(aim.point);
    const over = down && inSquare(here);
    const wet = over ? smoothstep(0.5, 1, pose.raise) : 0;
    glass = dt > 0 ? damp(glass, wet, 6, dt) : wet;
    visitor.onGlass(glass);
    // The lantern hangs from the end of the staff, wherever the arm holds it.
    hook.copy(visitor.tip);
    hook.set(pose.x + hook.x * c + hook.z * s, hook.y + beam.lift, pose.z - hook.x * s + hook.z * c);
    cast.update(dt, t, pose.x, pose.z, camera.position.x, camera.position.z);
    marks.update(t);
    pigeons.update(dt, t, pose.x, pose.z);
    lantern.reach = lantern.reach + (beam.far - lantern.reach) * (dt > 0 ? 1 - Math.exp(-8 * dt) : 1);
    lantern.update(dt, t, hook, beam.dir, pose.raise, sense, settings.get().calm);
    beam.follow(lantern.burn);
  };

  /** Pixels on the screen, into p. False when it is behind the camera. */
  const onScreen = (id: Target): boolean => {
    if (id === 'moon') p.copy(MOON).multiplyScalar(60).add(camera.position);
    else p.set(...(id === 'door' ? DOOR_FOCUS : FOCUS[id]));
    p.project(camera);
    const ahead = p.z < 1;
    p.set(((p.x + 1) / 2) * canvas.clientWidth, ((1 - p.y) / 2) * canvas.clientHeight, 0);
    return ahead;
  };

  // ------------------------------------------------------------ the parts of a visit

  const takeControl = (): void => {
    setPhase('play');
    core.setActive(true);
    ui.show(dev.hud);
    ui.arrive(walker.place);
    canvas.focus({ preventScroll: true });
  };

  let startedByKey = true;
  let wasUp = false;
  // ------------------------------------------------------------ the last door and the room behind it

  const room = new Room({
    visit: () => ({ found: progress.get().found, seconds: memory.data.time }),
    back: () => {
      setPhase('play');
      events.emit('door', { stage: 'left' });
      walker.put(...STAND.door, Math.PI);
      look.home();
      rig.cut();
      core.setActive(true);
      ui.show(true);
      canvas.focus({ preventScroll: true });
    },
  });
  const ending = new Ending({
    hush: (s) => sound.hush(s),
    melody: () => sound.wholeMelody(),
    creak: () => sound.door(),
    say: (line) => ui.door(line),
    lower: () => {
      hold = { on: false, aim: 'door' };
    },
    stage: (stage) => events.emit('door', { stage }),
  });
  const enterDoor = (): void => {
    setPhase('door');
    core.setActive(false);
    ui.quiet();
    hold = { on: true, aim: 'door' };
    ending.start(pose.z, progress.get().doorOpened);
  };
  const enterRoom = (): void => {
    ending.stop(rig);
    hold = null;
    beam.lift = 0;
    world.setDoor(1);
    progress.set({ doorOpened: true });
    memory.save({ doorOpened: true });
    ui.show(false);
    setPhase('room');
    client.tell('["d"]');
    room.open();
  };
  // The ending can be skipped at any time.
  const skip = (e: Event): void => {
    if (progress.get().phase !== 'door') return;
    if (e instanceof KeyboardEvent && e.key !== 'Escape') return;
    events.emit('door', { stage: 'entered' });
    enterRoom();
  };
  addEventListener('keydown', skip);
  canvas.addEventListener('pointerdown', skip);
  canvas.addEventListener('pointerdown', (e) => {
    // On a phone the note covers half the street. Touching the street puts it away.
    if (e.pointerType !== 'mouse' && innerWidth <= 720) ui.putAway();
  });
  if (progress.get().doorOpened) world.setDoor(1);
  events.on('place', ({ id }) => {
    if (id !== 'door') finder.rearmDoor();
  });

  const session = safeBox('sessionStorage');
  const begin = (): void => {
    if (progress.get().phase === 'intro' || progress.get().phase === 'play') return;
    setPhase('intro');
    rig.script.k = 0;
    hold = null;
    rig.cut();
    intro.start(world, settings.get().calm || session?.getItem('town.seen') === '1', (z) => sound.lampFront(z));
    sound.start();
    sound.beginDrone();
    client.start();
    try {
      session?.setItem('town.seen', '1');
    } catch {
      // Blocked storage: the crane simply runs again next time.
    }
  };

  const stand = (id: PlaceId): void => {
    ui.putAway();
    walker.put(...STAND[id]);
    look.home();
    rig.cut();
  };

  if (dev.shot) {
    const shot = dev.shot;
    const target = dev.aim ?? SHOT_AIM[shot];
    const [x, z] = shot === 'moon' ? MOON_STAND : STAND[shot];
    const [tx, , tz] = target === 'moon' ? MOON_DIR : target === 'door' ? DOOR_FOCUS : FOCUS[target];
    // With the lantern down the visitor has just arrived and has only half turned to it.
    const arrived = dev.raise !== null && dev.raise < 0.5;
    walker.put(
      x,
      z,
      arrived ? HALF * Math.atan2(-(tx - x), -(tz - z)) : target === 'moon' ? Math.atan2(-tx, -tz) : Math.atan2(-(tx - x), -(tz - z)),
    );
    hold = { on: true, aim: target };
    beam.setRaise(dev.raise ?? 1);
    if ((dev.raise ?? 1) > 0.5) cast.heirFound();
    world.setLampFront(-100);
    setPhase('play');
    if (dev.hud) ui.show(true);
  } else {
    // On the title the visitor stands turned a little, so that the lantern can be seen.
    walker.put(...PLAYER.start, -0.62);
    void world.sections[0]?.then(() => {
      setPhase('title');
      title.arm((byKey) => {
        startedByKey = byKey;
        begin();
      });
    });
  }

  if (window.__town) {
    Object.assign(window.__town, {
      phase: () => progress.get().phase,
      pose: () => ({ ...pose }),
      found: () => progress.get().found,
      go: stand,
      raise: (on: boolean, target?: LieId | 'door') => {
        hold = on || target ? { on, aim: target ?? null } : null;
      },
      /** Where a hidden thing is on the screen, in CSS pixels. For the browser tests. */
      where: (id: Target) => {
        onScreen(id);
        return [p.x, p.y] as const;
      },
      doorTested: () => tested,
      look: (x: number, y: number) => look.set(x, y),
      stand: (x: number, z: number) => {
        walker.put(x, z);
        rig.cut();
      },
      camera: () => ({ x: camera.position.x, y: camera.position.y, z: camera.position.z, yaw: rig.yaw }),
    });
  }

  const still = (t: number): void => {
    listOpen();
    wish.forced = hold?.aim ?? null;
    beam.update(0, pose, wish, true);
    if (dev.shot === 'moon') {
      view.lookUp = 1;
      rig.cut();
      rig.update(10, 0, view);
    } else if (dev.shot) rig.still(dev.shot);
    dress(0, t, 1);
  };

  const changePlace = (dt: number): void => {
    if (!hop) return;
    const before = hop.time;
    hop.time += dt;
    if (before < HOP && hop.time >= HOP) stand(hop.to);
    intro.dark(hop.time < HOP ? hop.time / HOP : Math.max(0, 1 - (hop.time - HOP) / (HOP * 1.6)));
    if (hop.time > HOP * 2.6) hop = null;
  };

  let anchorX = 0;
  let anchorY = 0;
  let saveIn = 5;
  return {
    pose,
    begin,
    update(f) {
      if (dev.shot) return still(f.t);
      const { phase } = progress.get();
      const { calm } = settings.get();
      if (phase === 'boot' || phase === 'title') {
        title.progress(world.loaded);
        const shot = TITLE_SHOT[camera.aspect < 0.9 ? 'tall' : 'wide'];
        rig.script.k = 1;
        rig.script.pos.set(...shot.pos);
        rig.script.target.set(...shot.target);
        rig.script.fov = shot.fov;
        // The words and the street change together: when the name turns true, the lantern goes up and the sign turns.
        hold = { on: title.truth > 0.4, aim: 'sign' };
      }
      if (phase === 'intro' && intro.update(f.dt, world, rig)) takeControl();

      const intent = core.update(f.dt, performance.now());
      const playing = phase === 'play';
      if (playing && !hop)
        walker.update(
          f.dt,
          intent,
          rig.heading,
          beam.face ?? (pose.speed < 0.05 && sense.pull > 0.45 ? HALF * Math.atan2(-sense.x, -sense.z) : null),
        );
      changePlace(f.dt);
      if (phase === 'door') {
        const arrived = ending.update(f.dt, world, rig);
        pose.x *= Math.exp(-3 * f.dt);
        pose.z = ending.z;
        pose.yaw *= Math.exp(-4 * f.dt);
        pose.speed = ending.speed;
        beam.lift = ending.lift;
        ui.captions.update(f.dt);
        ui.write();
        if (arrived) enterRoom();
      }

      listOpen();
      // The picture slides for the notebook. A resting hand keeps lighting the same thing until it moves again.
      if (intent.aimMoved < 0.1) {
        // A finger that lands points exactly. A moving mouse catches up softly.
        const k = intent.touch || (intent.raise && !wasUp) ? 1 : 1 - Math.exp(-7 * f.dt);
        anchorX += (rig.slidX - anchorX) * k;
        anchorY += (rig.slidY - anchorY) * k;
      }
      aimFromCamera(camera, intent.aim.x - rig.slidX + anchorX, intent.aim.y + rig.slidY - anchorY, aim);
      wish.raise = hold ? hold.on : intent.raise;
      wish.byKey = intent.byKey;
      wish.touch = intent.touch;
      wish.aimMoved = intent.aimMoved;
      wish.cameraYaw = rig.yaw;
      wish.forced = hold?.aim ?? null;
      beam.update(f.dt, pose, wish);
      if (wish.raise !== wasUp) {
        wasUp = wish.raise;
        if (playing) events.emit('raise', { on: wasUp });
      }

      view.aimX = intent.aim.x;
      view.aimY = intent.aim.y;
      view.touch = intent.touch;
      view.lookUp = Math.max(beam.lookUp, hold?.aim === 'moon' ? 1 : 0);
      view.calm = calm;
      view.aside = ui.notebook.isOpen;
      // At the last door the keys are off, and a turned view drifts home while the ending begins.
      if (playing || phase === 'door')
        look.update(f.dt, {
          keyX: intent.look.x,
          keyY: intent.look.y,
          by: intent.lookBy,
          walking: phase === 'door' || pose.speed > 0.4,
          backing: Math.cos(pose.yaw) < -0.3,
          calm,
        });
      view.lookX = look.x;
      view.lookY = look.y;
      rig.update(f.dt, f.t, view);
      dress(f.dt, f.t, 1 - Math.exp(-6 * f.dt));
      sound.update(f.dt, pose, camera.position.x);
      if (phase !== 'boot' && phase !== 'title') {
        client.update(f.dt, pose.x, pose.z, pose.yaw, pose.raise > 0.5);
        others.update(client.feed.others, pose.x, pose.z);
      }
      if (!playing) return;

      sight.place = walker.place;
      const up = pose.raise > 0.5;
      // The moon counts only when nothing stands between: from the gate, the sign hangs right in front of it.
      const toSky = hold ? hold.aim === 'moon' : aim.sky || beam.lookUp > 0.5;
      sight.moonAngle = up && toSky ? (Math.acos(Math.min(1, beam.dir.dot(MOON))) * 180) / Math.PI : Number.POSITIVE_INFINITY;
      sight.door = Math.max(revealAt(p.set(...DOOR_FOCUS)), revealAt(p.set(...BOARDS.nameplate.pos)));
      finder.update(f.dt, sight);
      // The last door has just begun: from here on it is quiet.
      if (progress.get().phase !== 'play') return;

      if (focused && onScreen(focused)) ui.ring(p.x, p.y, focusAmount);
      else ui.ring(0, 0, 0);
      uiSense.time += f.dt;
      if (up) uiSense.raised += f.dt;
      uiSense.walked = walker.walked;
      uiSense.looked = look.used;
      uiSense.found = progress.get().found.length;
      uiSense.pull = sense.pull;
      uiSense.atDoor = walker.place === 'door';
      uiSense.touch = intent.touch;
      uiSense.keys = startedByKey && intent.aimMoved > 60;
      ui.update(f.dt, uiSense);

      memory.data.time += f.dt;
      saveIn -= f.dt;
      if (saveIn > 0) return;
      saveIn = 5;
      memory.save();
    },
  };
};
