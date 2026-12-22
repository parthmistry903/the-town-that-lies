import { Color, HemisphereLight, InstancedMesh, Matrix4, MeshBasicMaterial, SphereGeometry } from 'three';
import type { CreateLab } from '../../shared/api.ts';
import { mulberry32 } from '../../shared/math.ts';
import { COLOR } from '../../shared/tokens.ts';
import { MeshBuilder } from '../../world/kit/builder.ts';
import * as F from '../../world/kit/facade.ts';
import { cut, packLive } from '../../world/kit/pack.ts';
import * as S from '../../world/kit/street.ts';
import type { Lamp } from '../../world/lamps.ts';
import { liveLight } from '../../world/live.ts';
import { MAT } from '../../world/materials/ids.ts';
import { townMaterial } from '../../world/materials/town.ts';
import { chunkMesh } from '../../world/mesh.ts';

/** Every part of the kit on one stage. &view=parts | props | wall */
export const createLab: CreateLab = ({ scene, camera, quality }) => {
  const view = new URLSearchParams(location.search).get('view') ?? 'parts';
  const b = new MeshBuilder(mulberry32(5));
  const warm = [1, 0.62, 0.3] as const;
  const lamps: Lamp[] = [
    { id: 'a', pos: [-3.2, 3.6, 2.4], kind: 'bulb', color: warm, power: 8 },
    { id: 'b', pos: [1.4, 3.4, 2.2], kind: 'bulb', color: warm, power: 7 },
    { id: 'c', pos: [5, 3.0, 2.6], kind: 'bulb', color: warm, power: 6 },
  ];
  b.paint(MAT.stone, COLOR.stone, 0.05);
  b.plane([-9, 0, 7], [18, 0, 0], [0, 0, -9]);
  camera.position.set(0, 2.1, 9.2);
  camera.lookAt(0, 1.75, 0);
  if (view === 'wall') {
    const colors = [
      COLOR.plasterTurmeric,
      COLOR.woodMid,
      COLOR.woodRed,
      COLOR.stone,
      COLOR.terracotta,
      COLOR.brass,
      COLOR.iron,
      COLOR.lacquerMaroon,
      COLOR.window,
      '#E9DFC8',
    ];
    colors.forEach((color, i) => {
      b.paint(i as 0, color, 0);
      const x = -4.4 + (i % 5) * 2.2;
      b.at(x, i < 5 ? 1.95 : 0.1, 0, () => {
        b.box(1.7, 1.7, 0.3, { bevel: 0.03 });
        b.at(0.55, 0.2, 0.5, () =>
          b.lathe(
            [
              [0, 0],
              [0.2, 0.02],
              [0.28, 0.2],
              [0.2, 0.38],
              [0, 0.42],
            ],
            20,
            60,
          ),
        );
      });
    });
  } else if (view === 'props') {
    const place = (x: number, z: number, fn: () => void, y = 0, turn = 0) => b.at(x, y, z, fn, { y: turn });
    F.wall(b, { w: 14, h: 4.5, color: COLOR.plasterRose });
    place(-5.2, 1.1, () => S.pot(b, 0.24));
    place(-4.75, 1.4, () => S.pot(b, 0.17));
    place(-4.1, 0.8, () => S.crate(b));
    place(-3.4, 0.9, () => S.sack(b));
    place(-2.95, 1.1, () => S.sack(b, 0.55, 0.23), 0, 1);
    place(-2.1, 0.55, () => b.at(0, 0, 0, () => S.ladder(b), { x: -0.16 }));
    place(-0.6, 0.9, () => S.bicycle(b), 0, 0.2);
    place(1.5, 1.2, () => S.cot(b));
    place(2.9, 1.0, () => S.bucket(b));
    place(4.6, 1.6, () => S.handcart(b), 0, 0.4);
    place(3.6, 0.4, () => S.dish(b), 2.4);
    place(-5.4, 0.9, () => S.lampArm(b, 0.9), 3.1);
    place(0.2, 0, () => S.awning(b, { w: 2.6, d: 1.3, poles: 0 }), 3.4);
    S.washing(b, [-4.8, 3.3, 1.2], [-1.6, 3.4, 1.2], [COLOR.plasterCream, COLOR.lacquerMaroon, COLOR.plasterIndigo]);
    place(3, 1, () => S.kite(b, COLOR.lacquerMaroon), 3.3);
    place(6.2, 0.6, () => S.tree(b));
  } else {
    F.wall(b, {
      w: 13,
      h: 4.6,
      color: COLOR.plasterTurmeric,
      openings: [
        { x: -4.6, y: 0.47, w: 1.3, h: 2.3 },
        { x: -2.2, y: 1.3, w: 0.95, h: 1.35 },
        { x: 4.6, y: 1.2, w: 1.0, h: 1.4 },
      ],
    });
    F.otla(b, { w: 13, door: -4.6 });
    b.at(-4.6, 0.45, 0, () => F.door(b, { w: 1.3, h: 2.3 }));
    b.at(-4.6, 2.72, 0.12, () => F.toran(b, { w: 1.4 }));
    b.at(-2.2, 1.3, 0, () => F.shutters(b, { w: 0.95, h: 1.35 }));
    b.at(4.6, 1.2, 0, () => F.lattice(b, { w: 1.0, h: 1.4, pattern: 1 }));
    b.at(5.9, 1.2, 0.02, () => F.lattice(b, { w: 0.7, h: 1.4, pattern: 0 }));
    b.at(1.2, 1.35, 0, () => F.jharokha(b, { w: 2.6 }));
    for (const x of [-3.4, -0.9]) {
      b.at(x, 0.45, 0.5, () => F.column(b));
      b.at(x, 2.2, 0.02, () => F.bracket(b, { out: 0.5 }));
    }
    b.at(-2.2, 2.9, 0.5, () => F.beam(b, { w: 3 }));
    b.at(-3.6, 3.6, 0, () => F.cornice(b, { w: 5.2 }));
    b.at(-3.6, 4.0, 0, () => F.tileRoof(b, { w: 5.4, d: 1.1, rise: 0.55 }));
    b.at(3.6, 0.45, 0.3, () => F.finial(b));
  }
  const materials = { neutral: townMaterial('neutral', quality.get().tier) };
  let triangles = 0;
  for (const raw of cut([b])) {
    triangles += raw.index.length / 3;
    scene.add(chunkMesh(packLive(raw, liveLight(lamps)), materials.neutral));
  }
  console.info(`${triangles} triangles`);
  const bulbs = new InstancedMesh(
    new SphereGeometry(0.05, 12, 8),
    new MeshBasicMaterial({ color: new Color(...warm).multiplyScalar(6) }),
    3,
  );
  lamps.forEach((l, i) => {
    bulbs.setMatrixAt(i, new Matrix4().makeTranslation(...l.pos));
  });
  scene.add(bulbs, new HemisphereLight(COLOR.moonlight, '#1a120d', 0.55));
  return { update() {} };
};
