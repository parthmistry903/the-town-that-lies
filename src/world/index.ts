import { type BufferGeometry, Group, HemisphereLight, type Mesh, type Sphere, Vector3 } from 'three';
import { NO_MIRROR_LAYER } from '../engine/mirror.ts';
import type { CreateWorld, World } from '../shared/api.ts';
import { BOARDS, FOCUS, type V3 } from '../shared/layout.ts';
import { damp, mulberry32 } from '../shared/math.ts';
import { revealAt, revealUniforms } from '../shared/reveal.ts';
import { COLOR } from '../shared/tokens.ts';
import { createDust } from './air/dust.ts';
import { allBulbs, createGlow } from './air/glow.ts';
import { createDrips } from './air/rain.ts';
import { createAtlas } from './atlas/atlas.ts';
import { type Board, signMaterial, signMesh } from './atlas/signs.ts';
import { groundMaterial, groundUniforms, STREAKS } from './ground/material.ts';
import { wetness } from './ground/puddles.ts';
import { MeshBuilder } from './kit/builder.ts';
import { type Chunk, cut, packLive, sectionOf } from './kit/pack.ts';
import { LAMPS, lampGain, lampLightAt } from './lamps.ts';
import { liveLight } from './live.ts';
import { loadSection } from './load.ts';
import { LAMP_GAIN, townMaterial, townUniforms } from './materials/town.ts';
import { chunkMesh } from './mesh.ts';
import { LOCK } from './places/chain.ts';
import { gateSignFrame, SIGN_HINGE } from './places/gate.ts';
import { BALCONY_STRING } from './places/sale.ts';
import { createSky } from './sky/sky.ts';

/** Size of the four files together, for the loading text. */
const TOWN_BYTES = 2_450_000;

/** Everything flat that carries words, except the sign at the gate. */
const townBoards = (): Board[] => [
  {
    word: 'loanTag',
    mode: 'truth',
    pos: [LOCK[0] - 0.1, LOCK[1] - 0.5, LOCK[2] + 0.02],
    yaw: Math.PI / 2 + 0.25,
    w: 0.44,
    h: 0.275,
    tilt: 0.06,
  },
  { word: 'bigLie', mode: 'lie', ...BOARDS.bigSheet },
  { word: 'bigTruth', mode: 'truth', ...BOARDS.bigSheet },
  { word: 'letterLie', mode: 'lie', ...BOARDS.letter },
  { word: 'letterTruth', mode: 'truth', ...BOARDS.letter },
  { word: 'nameplate', mode: 'neutral', ...BOARDS.nameplate },
];

/** The real street. */
export const createWorld: CreateWorld = async (ctx): Promise<World> => {
  const { scene, camera, quality, events } = ctx;
  scene.background = null;
  const town = new Group();
  scene.add(town, createSky());

  const materials = () => {
    const { tier } = quality.get();
    return {
      neutral: townMaterial('neutral', tier),
      lie: townMaterial('lie', tier),
      truth: townMaterial('truth', tier),
      chain: townMaterial('truth', tier, true),
      ground: groundMaterial(tier),
    };
  };
  let paint = materials();
  const chunks: Mesh[] = [];
  const dress = (mesh: Mesh) => {
    const [, mode, surface] = mesh.name.split('|') as [string, 'neutral' | 'lie' | 'truth', string];
    mesh.material = surface === 'chain' ? paint.chain : surface === 'town' ? paint[mode] : paint.ground;
  };

  const show = (list: readonly Chunk[]) => {
    for (const c of list) {
      const mesh = chunkMesh(c, paint.neutral);
      dress(mesh);
      if (c.surface === 'ground' || c.surface === 'square') mesh.layers.set(NO_MIRROR_LAYER);
      chunks.push(mesh);
      town.add(mesh);
    }
  };
  // The baked files. While working on shapes there may be none, or an old one: then the street is built here, with flat light.
  let bytes = 0;
  const live = ctx.dev.enabled && new URLSearchParams(location.search).get('bake') === '0';
  let whole: Promise<Chunk[]> | null = null;
  const build = async (section: number): Promise<Chunk[]> => {
    whole ??= import('./build.ts').then(({ buildTown }) => cut(buildTown()).map((raw) => packLive(raw, liveLight())));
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
  // The sale board tells the truth as soon as the heir does.
  const board = { value: 0 };
  town.add(
    signMesh(atlas, [{ word: 'saleLie', mode: 'lie', ...BOARDS.saleBoard }], 'lie', signMaterial(atlas, 'lie', board)),
    signMesh(atlas, [{ word: 'saleTruth', mode: 'truth', ...BOARDS.saleBoard }], 'truth', signMaterial(atlas, 'truth', board)),
  );
  const heir = new Vector3(...FOCUS.heir);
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
    inner.add(signMesh(atlas, [{ word: mode === 'lie' ? 'gateLie' : 'gateTruth', mode, ...BOARDS.gateSign }], mode));
  town.add(gateSign);

  let rattled = -1;
  events.on('found', ({ id }) => {
    if (id === 'loan') rattled = time;
  });

  let dust = createDust(quality.get().tier);
  const drips = createDrips();
  const strings: V3[] = BALCONY_STRING.flatMap((line) => line.slice(1, -1).map((p) => [p[0], p[1] - 0.05, p[2]] as const));
  strings.push([-2.55, 1.46, -2.35], [2.55, 1.46, -2.5]);
  scene.add(...createGlow(allBulbs(strings)), dust, drips.mesh, new HemisphereLight(COLOR.moonlight, '#1a120d', 0.5));
  events.on('step', ({ x, z, wet }) => {
    if (wet > 0.15) drips.ring(x, z, time, 1);
  });

  quality.subscribe((now, before) => {
    if (now.tier === before.tier) return;
    const old = paint;
    paint = materials();
    chunks.forEach(dress);
    for (const m of Object.values(old)) m.dispose();
    scene.remove(dust);
    dust.geometry.dispose();
    dust = createDust(now.tier);
    scene.add(dust);
  });

  let front = -200;
  let time = 0;
  const eye = new Vector3();
  const near = LAMPS.map((lamp) => ({ lamp, d: 0 }));
  /** The street holds its breath while the lantern is up: its lamps go down to a little more than half. */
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

  return {
    sections,
    get loaded() {
      return Math.min(1, bytes / TOWN_BYTES);
    },
    update(f) {
      time = f.t;
      eye.setFromMatrixPosition(camera.matrixWorld);
      for (const mesh of chunks) {
        const far = mesh.userData['far'] as BufferGeometry | undefined;
        if (!far) continue;
        const sphere = far.boundingSphere as Sphere;
        const away = Math.abs(mesh.position.z - eye.z) - sphere.radius * mesh.scale.x * 0.55;
        // A little slack, so that standing on the line does not make it flicker
        const now = mesh.geometry === far;
        if (away > (now ? 26 : 29)) mesh.geometry = far;
        else mesh.geometry = mesh.userData['near'] as BufferGeometry;
      }
      hush = 1 - 0.42 * revealUniforms.uBeam.value.w;
      townUniforms.uLampGain.value = LAMP_GAIN * hush;
      const told = ctx.progress.get().found.includes('heir') ? 1 : revealAt(heir);
      board.value = f.dt === 0 ? told : damp(board.value, told, 5, f.dt);
      if (told === 1 && board.value > 0.985) board.value = 1;
      const calm = ctx.settings.get().calm ? 0.25 : 1;
      gateSign.rotation.x = Math.sin(f.t * 0.9) * 0.014 * calm;
      gateSign.rotation.z = Math.sin(f.t * 0.63 + 1) * 0.004 * calm;
      townUniforms.uRattle.value = rattled < 0 || f.t - rattled > 1.2 ? -1 : f.t - rattled;
      drips.update(f.t, eye.x, eye.z - 4);
      if (quality.get().tier === 'low') streaks();
    },
    setLampFront(z) {
      front = z;
      townUniforms.uLampFront.value = z;
    },
    setDoor() {},
    wetness,
    lightAt: (x, y, z) => lampLightAt(x, y, z, gain),
  };
};
