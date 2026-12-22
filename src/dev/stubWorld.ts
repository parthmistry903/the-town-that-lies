import {
  BoxGeometry,
  type BufferGeometry,
  CapsuleGeometry,
  Color,
  CylinderGeometry,
  Group,
  HemisphereLight,
  type Material,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  PointLight,
  SphereGeometry,
  TorusGeometry,
} from 'three';
import { SHEET, SIGNS } from '../content/signs.ts';
import type { CreateWorld } from '../shared/api.ts';
import { BOARDS, CAST, DOOR, FOCUS, GATE_Z, MOON_DIR, OTLA, type V3 } from '../shared/layout.ts';
import { applyReveal, markMesh, type RevealMode } from '../shared/reveal.ts';
import { COLOR } from '../shared/tokens.ts';
import { LAMPS, lampGain, lampLightAt } from '../world/lamps.ts';
import { CLUTTER, footprint, LOTS, PLASTER } from '../world/lots.ts';
import { wordTexture } from './words.ts';

/** The whole street in grey boxes. Same map, same promises as the real world, none of its beauty. */
export const createWorld: CreateWorld = async ({ scene, camera, dev }) => {
  const town = new Group();
  scene.add(town);
  const materials = new Map<string, MeshStandardMaterial>();
  const paint = (color: string, mode: RevealMode = 'neutral', rough = 0.8): MeshStandardMaterial => {
    const key = `${color}|${mode}|${rough}`;
    let m = materials.get(key);
    if (!m) {
      m = applyReveal(new MeshStandardMaterial({ color, roughness: rough }), mode);
      materials.set(key, m);
    }
    return m;
  };
  const put = (geo: BufferGeometry, mat: Material, at: V3, mode: RevealMode = 'neutral'): Mesh => {
    const mesh = new Mesh(geo, mat);
    mesh.position.set(...at);
    mesh.receiveShadow = true;
    if (mode === 'neutral') mesh.castShadow = true;
    else markMesh(mesh, mode);
    town.add(mesh);
    return mesh;
  };
  const box = (minX: number, maxX: number, y0: number, y1: number, minZ: number, maxZ: number, mat: Material) =>
    put(new BoxGeometry(maxX - minX, y1 - y0, maxZ - minZ), mat, [(minX + maxX) / 2, (y0 + y1) / 2, (minZ + maxZ) / 2]);

  const wood = paint(COLOR.woodMid);
  const pane = new MeshBasicMaterial({ color: new Color(COLOR.window).multiplyScalar(1.6) });
  for (const l of LOTS) {
    if (l.id === 'DOOR') continue;
    const r = footprint(l);
    const grey = paint(`#${new Color(PLASTER[l.palette]).lerp(new Color('#77716a'), 0.5).getHexString()}`);
    box(r.minX, r.maxX, 0, l.height, r.minZ, r.maxZ, grey);
    if (l.features.includes('otla')) {
      const o = footprint(l, true);
      if (l.side === 'left') box(r.maxX, o.maxX, 0, OTLA.height, r.minZ, r.maxZ, paint(COLOR.stone));
      else if (l.side === 'right') box(o.minX, r.minX, 0, OTLA.height, r.minZ, r.maxZ, paint(COLOR.stone));
      else box(r.minX, r.maxX, 0, OTLA.height, r.maxZ, o.maxZ, paint(COLOR.stone));
    }
    if (l.features.includes('lowWall') || l.side === 'end') continue;
    const s = l.side === 'left' ? 1 : -1;
    for (let z = l.from + 1.4; z < l.to - 0.8; z += 2.4)
      for (let y = 4.7; y < l.height - 0.6; y += 2.6) {
        const lit = l.features.includes('shut') ? false : Math.sin(z * 13 + y * 7) > 0.2;
        put(new BoxGeometry(0.1, 1.3, 0.9), lit ? pane : wood, [l.front + s * 0.03, y, z]);
      }
  }
  for (const r of Object.values(CLUTTER)) box(r.minX, r.maxX, 0, 1.1, r.minZ, r.maxZ, wood);

  // Ground, gate, bench, bird tower, letter box
  const floor = put(new PlaneGeometry(40, 120).rotateX(-Math.PI / 2), paint('#4d4a47', 'neutral', 0.45), [0, 0, -45]);
  floor.castShadow = false;
  for (const s of [-1, 1]) box(s * 2.4 - 0.2, s * 2.4 + 0.2, 0, 4.2, GATE_Z - 0.2, GATE_Z + 0.2, wood);
  box(-2.6, 2.6, 4.2, 4.7, GATE_Z - 0.3, GATE_Z + 0.3, wood);
  box(1.85, 2.4, 0.38, 0.45, -45.6, -43.4, wood);
  put(new CylinderGeometry(0.35, 0.5, 3.4, 8), wood, [-3.6, 2.3, -61]);
  put(new CylinderGeometry(1.5, 1.7, 0.6, 8), paint(COLOR.stone), [-3.6, 0.3, -61]);
  put(new CylinderGeometry(1.2, 0.9, 1.4, 8), wood, [-3.6, 4.7, -61]);
  put(new CylinderGeometry(0.3, 0.3, 1.3, 16), paint(COLOR.lacquerMaroon), [3.5, 0.65, -68.8]);

  // The last house, with a real opening and two leaves
  const white = paint('#b9b4aa');
  const half = DOOR.width / 2;
  box(-3, -half, 0, 4.9, DOOR.z - 0.3, DOOR.z, white);
  box(half, 3, 0, 4.9, DOOR.z - 0.3, DOOR.z, white);
  box(-half, half, DOOR.sill + DOOR.height, 4.9, DOOR.z - 0.3, DOOR.z, white);
  box(-1.1, 1.1, 0, DOOR.sill, DOOR.z - 4, DOOR.z + 0.7, paint(COLOR.stone));
  box(-2, 2, DOOR.sill, 3.3, DOOR.z - 4.2, DOOR.z - 4, new MeshBasicMaterial({ color: new Color(COLOR.lamp).multiplyScalar(0.7) }));
  const leaves = [-1, 1].map((s) => {
    const hinge = new Group();
    hinge.position.set(s * half, DOOR.sill, DOOR.z - 0.1);
    const leaf = new Mesh(new BoxGeometry(half, DOOR.height, 0.06).translate((-s * half) / 2, DOOR.height / 2, 0), wood);
    leaf.castShadow = leaf.receiveShadow = true;
    hinge.add(leaf);
    town.add(hinge);
    return { hinge, s };
  });

  // Boards: the lie and the truth in the same place
  const board = (b: { pos: V3; yaw: number; w: number; h: number }, lie: readonly string[], truth: readonly string[] | null) => {
    const geo = new BoxGeometry(b.w, b.h, 0.04).rotateY(Math.PI);
    const lieMat = new MeshStandardMaterial({ map: wordTexture(lie, '#e8d7b0', '#4a1510', b.w, b.h), roughness: 0.7 });
    put(geo, applyReveal(lieMat, truth ? 'lie' : 'neutral'), b.pos, truth ? 'lie' : 'neutral').rotation.y = b.yaw;
    if (!truth) return;
    const map = wordTexture(truth, '#10150a', COLOR.limePale, b.w, b.h);
    const m = new MeshStandardMaterial({ map, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0.9, roughness: 0.7 });
    put(geo, applyReveal(m, 'truth'), b.pos, 'truth').rotation.y = b.yaw;
  };
  board(BOARDS.gateSign, [SIGNS.gateLie.gu, SIGNS.gateLie.en], [SIGNS.gateTruth.gu, SIGNS.gateTruth.en]);
  board(BOARDS.saleBoard, [SIGNS.saleLie.en], [SIGNS.saleTruth.en]);
  board(BOARDS.bigSheet, [SHEET.name, SHEET.role, ...SHEET.lines], [SHEET.name, ...SHEET.lines.flatMap((l) => [l, SHEET.hidden])]);
  board(BOARDS.letter, [SIGNS.letterLie.en], [SIGNS.letterTruth.en]);
  board(BOARDS.nameplate, [SIGNS.nameplate.en], null);

  // Coins, chain, glass street, moon
  box(-2.65, -2.05, 0, 1.0, -34.1, -32.1, wood);
  const coin = new CylinderGeometry(0.03, 0.03, 0.012, 12);
  for (let i = 0; i < 50; i++) {
    const at: V3 = [FOCUS.coins[0] + ((i % 5) - 2) * 0.075, FOCUS.coins[1], FOCUS.coins[2] + (Math.floor(i / 5) - 4.5) * 0.075];
    if (i === 22) put(coin, paint(COLOR.brass, 'neutral', 0.3), at);
    else put(coin, paint(COLOR.brass, 'lie', 0.3), at, 'lie');
  }
  put(new TorusGeometry(0.3, 0.07, 10, 24).rotateY(Math.PI / 2), paint('#c9d0b8', 'truth'), FOCUS.loan, 'truth');
  const ring = put(new TorusGeometry(1.2, 0.06, 8, 40).rotateX(Math.PI / 2), paint(COLOR.limePale, 'truth'), FOCUS.street, 'truth');
  ring.position.y = 0.03;
  const moon = put(new SphereGeometry(5.6, 24, 16), new MeshBasicMaterial({ color: COLOR.moon, fog: false }), [0, 0, 0]);
  moon.castShadow = false;

  // People made of capsules, until Chat B's real ones stand there. Off with ?stub=world.
  if (dev.stub !== 'world') {
    const body = new CapsuleGeometry(0.2, 0.9, 6, 14).translate(0, 0.65, 0);
    const face = new SphereGeometry(0.17, 16, 12);
    const person = (id: keyof typeof CAST, mode: RevealMode, color: string) => {
      const { pos } = CAST[id];
      put(body, paint(color, mode, 0.4), pos, mode);
      if (id !== 'postman') put(face, paint(color, mode, 0.4), [pos[0], pos[1] + 1.42, pos[2]], mode);
    };
    person('seller', 'neutral', COLOR.lacquerMaroon);
    person('teaSeller', 'neutral', COLOR.lacquerOrange);
    person('postman', 'neutral', COLOR.lacquerGold);
    person('heir', 'truth', COLOR.limePale);
    for (const [id, color] of [
      ['twinA', COLOR.lacquerOrange],
      ['twinB', COLOR.lacquerMaroon],
    ] as const) {
      person(id, 'lie', color);
      person(id, 'truth', COLOR.limePale);
    }
    put(face, paint(COLOR.skinB, 'lie', 0.4), FOCUS.face, 'lie');
    put(face, paint('#050505', 'truth'), FOCUS.face, 'truth');
  }

  // Lamps
  scene.add(new HemisphereLight(COLOR.moonlight, '#1a120d', 0.8));
  let front = -100;
  const bulb = new SphereGeometry(0.08, 12, 8);
  const lights = LAMPS.map((lamp) => {
    const color = new Color(...lamp.color);
    const mat = new MeshBasicMaterial();
    if (lamp.kind !== 'glow') put(bulb, mat, lamp.pos).castShadow = false;
    // Only some of them really shine here, or the grey street would be slower than the real one.
    const shines = ['gateL', 'w1', 'e2', 'house', 'tea', 'bench', 'c1', 'c4', 'post', 'door'].includes(lamp.id);
    const light = shines ? new PointLight(color, 1, 10, 1.8) : null;
    if (light) {
      light.position.set(...lamp.pos);
      scene.add(light);
    }
    return { lamp, mat, light, color };
  });
  const applyFront = () => {
    for (const { lamp, mat, light, color } of lights) {
      const g = lampGain(lamp.pos[2], front);
      mat.color.copy(color).multiplyScalar(0.05 + g * 6);
      if (light) light.intensity = lamp.power * 1.6 * g;
    }
  };
  applyFront();

  return {
    sections: [Promise.resolve(), Promise.resolve(), Promise.resolve(), Promise.resolve()],
    loaded: 1,
    update() {
      moon.position
        .set(...MOON_DIR)
        .multiplyScalar(150)
        .add(camera.position);
    },
    setLampFront(z) {
      front = z;
      applyFront();
    },
    setDoor(open) {
      for (const { hinge, s } of leaves) hinge.rotation.y = s * open * 1.83;
    },
    wetness: (x, z) => 0.3 + 0.3 * Math.sin(x * 1.7 + Math.sin(z * 0.9)),
    lightAt: (x, y, z) => lampLightAt(x, y, z, (lampZ) => lampGain(lampZ, front)),
  };
};
