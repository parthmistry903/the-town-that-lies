import {
  type BufferGeometry,
  Group,
  HemisphereLight,
  InstancedMesh,
  Matrix4,
  type Mesh,
  PlaneGeometry,
  RingGeometry,
  type Sphere,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { NO_MIRROR_LAYER } from '../engine/mirror.ts';
import type { CreateWorld, World } from '../shared/api.ts';
import { BOARDS, DOOR, FOCUS, type V3 } from '../shared/layout.ts';
import { damp, mulberry32, smoothstep } from '../shared/math.ts';
import { revealAt, revealUniforms } from '../shared/reveal.ts';
import { COLOR } from '../shared/tokens.ts';
import { createDust } from './air/dust.ts';
import { createGlint } from './air/glint.ts';
import { allBulbs, createGlow } from './air/glow.ts';
import { createMist } from './air/mist.ts';
import { createMoths } from './air/moths.ts';
import { createDrips } from './air/rain.ts';
import { createSteam } from './air/steam.ts';
import { createAtlas } from './atlas/atlas.ts';
import { CHALK, rackLetters, smallSheets, townBoards } from './atlas/boards.ts';
import { signMaterial, signMesh } from './atlas/signs.ts';
import { groundMaterial, groundUniforms, STREAKS } from './ground/material.ts';
import { wetness } from './ground/puddles.ts';
import { MeshBuilder } from './kit/builder.ts';
import { type Chunk, cut, packLive, sectionOf } from './kit/pack.ts';
import { LAMPS, lampGain, lampLightAt } from './lamps.ts';
import { liveLight } from './live.ts';
import { loadSection } from './load.ts';
import { withForce } from './materials/force.ts';
import { LAMP_GAIN, townMaterial, townUniforms } from './materials/town.ts';
import { truthLine, truthText } from './materials/truth.ts';
import { chunkMesh } from './mesh.ts';
import { lastLeaf } from './places/door.ts';
import { FAKE_WINDOW, gateBroken, gateSignFrame, gateWhole, gateWindow, SIGN_HINGE } from './places/gate.ts';
import { firstLaneLife, OIL_LAMPS } from './places/life.ts';
import { BALCONY_STRING } from './places/sale.ts';
import { STRINGS } from './places/square.ts';
import { COIN, COINS, KETTLE } from './places/tea.ts';
import { createSky } from './sky/sky.ts';
import { createUnderground } from './underground/scene.ts';

/** Size of the four files together, for the loading text. */
const TOWN_BYTES = 2_450_000;

/** The real street. */
export const createWorld: CreateWorld = async (ctx): Promise<World> => {
  const { scene, camera, quality, events } = ctx;
  scene.background = null;
  const town = new Group();
  scene.add(town, createSky());

  // The sign at the gate is wider than the beam. It turns as a whole while the light is on it, and the gate with it
  const welcome = { value: 0 };
  const materials = () => {
    const { tier } = quality.get();
    return {
      neutral: townMaterial('neutral', tier),
      lie: townMaterial('lie', tier),
      truth: townMaterial('truth', tier),
      chain: townMaterial('truth', tier, true),
      coins: townMaterial('lie', tier, true),
      gateLie: withForce(townMaterial('lie', tier), welcome, 'gate:lie'),
      gateTruth: withForce(townMaterial('truth', tier), welcome, 'gate:truth'),
      ground: groundMaterial(tier),
      square: groundMaterial(tier, true),
    };
  };
  let paint = materials();
  const chunks: Mesh[] = [];
  const dress = (mesh: Mesh) => {
    const [, mode, surface] = mesh.name.split('|') as [string, 'neutral' | 'lie' | 'truth', string];
    mesh.material =
      surface === 'gate'
        ? mode === 'lie'
          ? paint.gateLie
          : paint.gateTruth
        : surface === 'chain'
          ? mode === 'lie'
            ? paint.coins
            : paint.chain
          : surface === 'town'
            ? paint[mode]
            : surface === 'square'
              ? paint.square
              : paint.ground;
    if (surface === 'square') mesh.renderOrder = -10;
  };

  const fresh: Mesh[] = [];
  let pass = 0;
  const show = (list: readonly Chunk[]) => {
    for (const c of list) {
      const mesh = chunkMesh(c, paint.neutral);
      dress(mesh);
      if (c.surface === 'ground' || c.surface === 'square') mesh.layers.set(NO_MIRROR_LAYER);
      // Drawn once near and once far, wherever the camera looks, so that no later frame has to wait for the upload
      mesh.frustumCulled = false;
      fresh.push(mesh);
      pass = 0;
      chunks.push(mesh);
      town.add(mesh);
    }
  };
  // The baked files. While working on shapes there may be none, or an old one: then the street is built here, with flat light.
  let bytes = 0;
  const live = ctx.dev.enabled && new URLSearchParams(location.search).get('bake') === '0';
  let whole: Promise<Chunk[]> | null = null;
  const build = async (section: number): Promise<Chunk[]> => {
    whole ??= import('./build.ts').then(({ buildTown }) =>
      cut(buildTown())
        .filter((raw) => raw.surface !== 'blocker')
        .map((raw) => packLive(raw, liveLight())),
    );
    return (await whole).filter((c) => sectionOf(c.slot) === section);
  };
  const section = (i: number): Promise<void> =>
    (live
      ? build(i)
      : loadSection(i, (n) => {
          bytes += n;
        }).catch((error: unknown) => {
          if (!import.meta.env.DEV) throw error;
          return build(i);
        })
    ).then(show);
  const first = section(0);
  const second = first.then(() => section(1));
  const third = second.then(() => section(2));
  const sections = [first, second, third, third.then(() => section(3))];

  // Painted signs. The one at the gate hangs on chains and swings.
  const atlas = await createAtlas(quality.get().tier);
  const boards = townBoards();
  for (const mode of ['neutral', 'lie', 'truth'] as const) {
    const list = boards.filter((b) => b.mode === mode);
    if (list.length > 0) town.add(signMesh(atlas, list, mode));
  }
  town.add(signMesh(atlas, [CHALK], 'truth', truthText(atlas.texture, 3.2)));
  // The small resumes light up in a wave once the big one is read
  const ink = { value: 0 };
  for (const mode of ['lie', 'truth'] as const) town.add(signMesh(atlas, smallSheets(mode), mode, signMaterial(atlas, mode, ink, true)));
  const page = new Vector3(...FOCUS.ink);
  // Forty-nine coins that were never there: thin rings of light
  // Broken outlines, each turned its own way
  const ring = mergeGeometries([0, 1, 2].map((k) => new RingGeometry(0.0365, 0.0435, 9, 1, k * 2.1, 1.5))).rotateX(-Math.PI / 2);
  const rings = new InstancedMesh(ring, truthLine(1.25), COINS.length - 1);
  COINS.filter((_, i) => i !== COIN.real).forEach(([x, y, z], i) => {
    rings.setMatrixAt(i, new Matrix4().makeRotationY(i * 2.4).setPosition(x, y + 0.004, z));
  });
  // Forty-nine threads into the one that counts
  const real = COINS[COIN.real] as V3;
  const threads = new InstancedMesh(new PlaneGeometry(1, 1).rotateX(-Math.PI / 2), truthLine(0.5), COINS.length - 1);
  const way = new Vector3();
  COINS.filter((_, i) => i !== COIN.real).forEach(([x, y, z], i) => {
    way.set(real[0] - x, 0, real[2] - z);
    const long = Math.max(0.01, way.length() - 0.044);
    const middle = 0.5 + 0.022 / way.length();
    const m = new Matrix4().makeRotationY(-Math.atan2(way.z, way.x));
    threads.setMatrixAt(
      i,
      m.multiply(new Matrix4().makeScale(long, 1, 0.0032)).setPosition(x + way.x * middle, y + 0.003, z + way.z * middle),
    );
  });
  town.add(threads);
  town.add(createGlint([COINS[COIN.real]?.[0] ?? 0, 1.17, COINS[COIN.real]?.[2] ?? 0]));
  town.add(rings, createSteam(KETTLE), createSteam([-2.33, 1.12, -32.3], 3, 0.07, 0.3));

  // The machine under the square. Only there when somebody looks through the stone.
  let below = createUnderground(atlas, quality.get().tier);
  below.group.visible = false;
  town.add(below.group);
  const middle = new Vector3(...FOCUS.street);

  const extras = new MeshBuilder(mulberry32(33));
  firstLaneLife(extras);
  extras.mode('lie').surface('gate');
  gateWindow(extras);
  gateWhole(extras);
  extras.mode('truth');
  gateBroken(extras);
  extras.mode('neutral').surface('town');
  town.add(
    signMesh(
      atlas,
      [{ word: 'fakeWindow', mode: 'truth', pos: FAKE_WINDOW.pos, yaw: Math.PI, w: FAKE_WINDOW.w, h: FAKE_WINDOW.h }],
      'truth',
      signMaterial(atlas, 'truth', welcome, false, 0.12),
    ),
  );
  show(cut([extras]).map((raw) => packLive(raw, liveLight())));

  // The two leaves of the last door
  const leaves = [-1, 1].map((side) => {
    const hinge = new Group();
    hinge.position.set((side * DOOR.width) / 2, DOOR.sill, DOOR.z - 0.1);
    const b = new MeshBuilder(mulberry32(21));
    // Built where it stands, so that the lamp above it lights it
    b.at(...(hinge.position.toArray() as [number, number, number]), () => lastLeaf(b), { mirrorX: side > 0 });
    const back = new Group();
    back.position.copy(hinge.position).negate();
    for (const raw of cut([b])) {
      const mesh = chunkMesh(packLive(raw, liveLight()), paint.neutral);
      chunks.push(mesh);
      back.add(mesh);
    }
    hinge.add(back);
    town.add(hinge);
    return { hinge, side };
  });
  let doorOpen = 0;

  // The wave of lines that runs down the street from the moon
  let pulseFrom = -1;
  events.on('pulse', ({ x, y, z }) => {
    pulseFrom = time;
    revealUniforms.uPulse.value.set(x, y, z, 0);
  });
  const wave = (t: number) => {
    const pulse = revealUniforms.uPulse.value;
    const age = t - pulseFrom;
    if (pulseFrom < 0 || age > 2.6) {
      if (pulseFrom >= 0) pulse.w = pulseFrom = -1;
      return;
    }
    if (ctx.settings.get().calm) {
      // Less motion: the lines appear around you and fade, nothing moves
      pulse.set(eye.x, eye.y, eye.z, 14);
      townUniforms.uPulsePower.value = Math.sin((age / 2.6) * Math.PI) * 0.6;
    } else {
      pulse.w = age * 45;
      townUniforms.uPulsePower.value = 1;
    }
  };

  // The sale board tells the truth as soon as the heir does.
  const board = { value: 0 };
  town.add(
    signMesh(atlas, [{ word: 'saleLie', mode: 'lie', ...BOARDS.saleBoard }], 'lie', signMaterial(atlas, 'lie', board)),
    signMesh(atlas, [{ word: 'saleTruth', mode: 'truth', ...BOARDS.saleBoard }], 'truth', signMaterial(atlas, 'truth', board)),
  );
  // The letter turns together with the face of the man who holds it
  const forged = { value: 0 };
  town.add(
    signMesh(atlas, [{ word: 'letterLie', mode: 'lie', ...BOARDS.letter }], 'lie', signMaterial(atlas, 'lie', forged)),
    signMesh(atlas, [{ word: 'letterTruth', mode: 'truth', ...BOARDS.letter }], 'truth', signMaterial(atlas, 'truth', forged)),
  );
  // Behind him a whole rack of trusted senders, and all of them are the same one
  const rack = { value: 0 };
  for (const mode of ['lie', 'truth'] as const) town.add(signMesh(atlas, rackLetters(mode), mode, signMaterial(atlas, mode, rack, true)));
  const face = new Vector3(...FOCUS.face);
  const heir = new Vector3(...FOCUS.heir);
  const sign = new Vector3(...FOCUS.sign);
  const gateSign = new Group();
  gateSign.position.set(0, SIGN_HINGE, BOARDS.gateSign.pos[2]);
  const inner = new Group();
  inner.position.copy(gateSign.position).negate();
  gateSign.add(inner);
  const frame = new MeshBuilder(mulberry32(9));
  gateSignFrame(frame);
  for (const raw of cut([frame])) {
    const mesh = chunkMesh(packLive(raw, liveLight()), paint.neutral);
    chunks.push(mesh);
    inner.add(mesh);
  }
  for (const mode of ['lie', 'truth'] as const)
    inner.add(
      signMesh(
        atlas,
        [{ word: mode === 'lie' ? 'gateLie' : 'gateTruth', mode, ...BOARDS.gateSign }],
        mode,
        signMaterial(atlas, mode, welcome),
      ),
    );
  town.add(gateSign);

  let rattled = -1;
  events.on('found', ({ id }) => {
    if (id === 'loan' || id === 'coins') rattled = time;
  });

  let dust = createDust(quality.get().tier);
  const drips = createDrips();
  const strings: V3[] = BALCONY_STRING.flatMap((line) => line.slice(1, -1).map((p) => [p[0], p[1] - 0.05, p[2]] as const));
  for (const line of STRINGS) for (const p of line.slice(1, -1)) strings.push([p[0], p[1] - 0.05, p[2]]);
  strings.push([-2.55, 1.46, -2.35]);
  for (const [x, y, z] of OIL_LAMPS) strings.push([x, y + 0.075, z + 0.045]);
  scene.add(
    createMoths(),
    createMist(),
    ...createGlow(allBulbs(strings)),
    dust,
    drips.mesh,
    new HemisphereLight(COLOR.moonlight, '#1a120d', 0.5),
  );
  events.on('step', ({ x, z, wet }) => {
    if (wet > 0.15) drips.ring(x, z, time, 1);
  });

  quality.subscribe((now, before) => {
    if (now.tier === before.tier) return;
    const old = paint;
    paint = materials();
    chunks.forEach(dress);
    for (const mesh of chunks) if (mesh.userData['far']) mesh.layers.set(0);
    for (const m of Object.values(old)) m.dispose();
    scene.remove(dust);
    dust.geometry.dispose();
    town.remove(below.group);
    below = createUnderground(atlas, now.tier);
    town.add(below.group);
    dust = createDust(now.tier);
    scene.add(dust);
  });

  let front = -200;
  let time = 0;
  const eye = new Vector3();
  const near = LAMPS.filter((l) => !l.inside).map((lamp) => ({ lamp, d: 0 }));
  /** The street holds its breath while the lantern is up: its lamps go down to three quarters. */
  let hush = 1;
  const gain = (lampZ: number) => lampGain(lampZ, front) * hush;

  /** The painted streaks of the low level need the nearest lamps ahead. */
  const streaks = () => {
    for (const n of near) n.d = Math.hypot(n.lamp.pos[0] - eye.x, n.lamp.pos[2] - eye.z) + (n.lamp.pos[2] > eye.z ? 50 : 0);
    near.sort((a, b) => a.d - b.d);
    for (let i = 0; i < STREAKS; i++) {
      const { lamp } = near[i] as (typeof near)[number];
      const g = lamp.power * gain(lamp.pos[2]) * 0.55;
      groundUniforms.uStreakPos.value[i]?.set(...lamp.pos);
      groundUniforms.uStreakColor.value[i]?.set(lamp.color[0] * g, lamp.color[1] * g, lamp.color[2] * g);
    }
  };

  /** Burns a whole board over, and back. */
  const turn = (u: { value: number }, to: number, dt: number) => {
    u.value = dt === 0 ? to : damp(u.value, to, to ? 5 : 8, dt);
    if (Math.abs(u.value - to) < 0.012) u.value = to;
  };

  return {
    sections,
    get loaded() {
      return Math.min(1, bytes / TOWN_BYTES);
    },
    update(f) {
      time = f.t;
      eye.setFromMatrixPosition(camera.matrixWorld);
      const reach = quality.get().tier === 'low' ? 5 : 26;
      for (const mesh of chunks) {
        const far = mesh.userData['far'] as BufferGeometry | undefined;
        if (!far) continue;
        const sphere = far.boundingSphere as Sphere;
        const away = Math.abs(mesh.position.z - eye.z) - sphere.radius * mesh.scale.x * 0.55;
        // On phones only what is near gets a reflection
        if (quality.get().tier === 'low') mesh.layers.set(away > 12 ? NO_MIRROR_LAYER : 0);
        // A little slack, so that standing on the line does not make it flicker
        const now = mesh.geometry === far;
        if (away > (now ? reach - 3 : reach)) mesh.geometry = far;
        else mesh.geometry = mesh.userData['near'] as BufferGeometry;
      }
      // Behind the title everything new is drawn twice, first its far version, then its near one, so that no later frame
      // waits for an upload. Once the street can be seen this would flash, so there each piece arrives by itself.
      if (fresh.length > 0) {
        const { phase } = ctx.progress.get();
        const hidden = phase === 'boot' || phase === 'title';
        for (const mesh of fresh) {
          const far = mesh.userData['far'] as BufferGeometry | undefined;
          if (hidden && far && pass === 0) mesh.geometry = far;
          else if (hidden && far && pass === 1) mesh.geometry = mesh.userData['near'] as BufferGeometry;
          if (!hidden || pass === 2) mesh.frustumCulled = true;
        }
        if (!hidden || pass === 2) fresh.length = pass = 0;
        else pass++;
      }
      // Not at the last door: nothing changes there
      hush = 1 - 0.25 * revealUniforms.uBeam.value.w * smoothstep(-88, -80, eye.z);
      townUniforms.uLampGain.value = LAMP_GAIN * hush;
      const told = ctx.progress.get().found.includes('heir') ? 1 : revealAt(heir);
      board.value = f.dt === 0 ? told : damp(board.value, told, 5, f.dt);
      turn(welcome, revealAt(sign) > 0.9 ? 1 : 0, f.dt);
      turn(forged, revealAt(face) > 0.8 ? 1 : 0, f.dt);
      if (told === 1 && board.value > 0.985) board.value = 1;
      // Seconds of ink, running back faster than it came
      rack.value = revealAt(face) > 0.8 ? Math.min(2.4, rack.value + (f.dt || 9)) : Math.max(0, rack.value - f.dt * 4);
      ink.value = revealAt(page) > 0.6 ? Math.min(1.4, ink.value + (f.dt || 9)) : Math.max(0, ink.value - f.dt * 3);
      // The light rests on the stone, and the stone gives way, further and further
      const raised = revealUniforms.uBeam.value.w;
      const glass = groundUniforms.uGlass;
      const inSquare = eye.z < -46 && eye.z > -68;
      const known = ctx.progress.get().found.includes('street');
      const opens = inSquare && raised > 0.3 && (revealAt(middle) > 0.5 || (known && glass.value > 0.4));
      const wide = opens ? 5.7 : 0;
      glass.value = f.dt === 0 ? wide : damp(glass.value, wide, opens ? 1.5 : 4, f.dt);
      below.group.visible = inSquare && (raised > 0.02 || glass.value > 0.05);
      if (below.group.visible) below.update(f);
      wave(f.t);
      const calm = ctx.settings.get().calm ? 0.25 : 1;
      gateSign.rotation.x = Math.sin(f.t * 0.9) * 0.014 * calm;
      // Never quite level, and worse once the beam above it has snapped
      gateSign.rotation.z = 0.017 - welcome.value * 0.05 + Math.sin(f.t * 0.63 + 1) * 0.004 * calm;
      townUniforms.uRattle.value = rattled < 0 || f.t - rattled > 1.2 ? -1 : f.t - rattled;
      drips.update(f.t, eye.x, eye.z - 4);
      streaks();
    },
    setLampFront(z) {
      front = z;
      townUniforms.uLampFront.value = z;
    },
    setDoor(open) {
      doorOpen = Math.min(1, Math.max(0, open));
      for (const { hinge, side } of leaves) hinge.rotation.y = -side * doorOpen * 1.83;
      townUniforms.uDoorLight.value = doorOpen;
    },
    wetness,
    lightAt(x, y, z) {
      const light = lampLightAt(x, y, z, gain);
      if (doorOpen > 0 && z > DOOR.z - 4) {
        // People in front of the open door stand in the light of the room
        const d = z - (DOOR.z - 2.4);
        const k = (doorOpen * 16 * smoothstep(1.6, 0.5, Math.abs(x) / (1 + Math.max(0, z - DOOR.z) * 0.12))) / (d * d + 1);
        const c = light.color as [number, number, number];
        c[0] += k;
        c[1] += k * 0.66;
        c[2] += k * 0.34;
      }
      return light;
    },
  };
};
