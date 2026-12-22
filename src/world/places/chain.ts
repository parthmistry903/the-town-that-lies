import { CatmullRomCurve3, Vector3 } from 'three';
import type { V3 } from '../../shared/layout.ts';
import { COLOR } from '../../shared/tokens.ts';
import type { MeshBuilder, P3 } from '../kit/builder.ts';
import { MAT } from '../materials/ids.ts';

/** Right around the house and above the door, so that it never hides the heir. */
const LINE: readonly V3[] = [
  [4.1, 3.9, -28.7],
  [3.4, 2.7, -27.9],
  [3.36, 1.92, -27.2],
  [3.4, 2.9, -25.9],
  [3.4, 3.2, -24.5],
  [3.4, 3.0, -23.2],
  [3.38, 1.6, -21.5],
  [4.3, 1.2, -20.2],
];
export const LOCK: V3 = [3.32, 1.62, -27.2];

/** One long rounded link, lying along x. */
const link = (b: MeshBuilder, long: number, wide: number, thick: number) => {
  const path: P3[] = [];
  const r = wide / 2 - thick / 2;
  const half = long / 2 - r - thick / 2;
  for (let i = 0; i < 12; i++) {
    const a = ((i + 0.5) / 12) * Math.PI * 2;
    path.push([Math.cos(a) * r + (Math.cos(a) > 0 ? half : -half), Math.sin(a) * r, 0]);
  }
  b.tube(path, thick / 2, 7, { closed: true });
};

/** Every link knows where on the chain it is (0..1), stored as sway, so the rattle can run along it. */
export const loanChain = (b: MeshBuilder): void => {
  const curve = new CatmullRomCurve3(
    LINE.map((p) => new Vector3(...p)),
    false,
    'centripetal',
  );
  curve.arcLengthDivisions = 600;
  const pitch = 0.185;
  const n = Math.floor(curve.getLength() / pitch);
  const p = new Vector3();
  const t = new Vector3();
  b.mode('truth');
  b.paint(MAT.iron, '#565B66', 0.14);
  for (let i = 0; i < n; i++) {
    const s = (i + 0.5) / n;
    curve.getPointAt(s, p);
    curve.getTangentAt(s, t);
    const yaw = Math.atan2(-t.z, t.x);
    const pitchUp = Math.asin(t.y);
    b.sway(() => s);
    b.at(
      p.x,
      p.y,
      p.z,
      () => b.at(0, 0, 0, () => b.at(0, 0, 0, () => link(b, 0.26, 0.15, 0.045), { x: i % 2 ? Math.PI / 2 : 0 }), { z: pitchUp }),
      { y: yaw },
    );
  }
  // The padlock, as big as a head
  b.sway(() => 0.2);
  b.at(
    LOCK[0],
    LOCK[1] - 0.32,
    LOCK[2],
    () => {
      b.paint(MAT.brass, COLOR.brass, 0.05);
      b.box(0.36, 0.32, 0.13, { bevel: 0.03, maxEdge: 0.2 });
      b.at(0, 0.02, 0.065, () => b.box(0.3, 0.28, 0.012, { bevel: 0.005, skip: ['back'] }));
      b.paint(MAT.iron, '#23262c', 0.05);
      b.at(
        0,
        0.17,
        0.076,
        () =>
          b.lathe(
            [
              [0.042, 0],
              [0.042, 0.008],
              [0.02, 0.01],
              [0, 0.002],
            ],
            14,
          ),
        { x: Math.PI / 2 },
      );
      b.at(0, 0.085, 0.075, () => b.box(0.028, 0.08, 0.008, { skip: ['back'] }));
      b.paint(MAT.iron, '#7a808b', 0.08);
      b.tube(
        Array.from({ length: 13 }, (_, i): P3 => {
          const a = (i / 12) * Math.PI;
          return [Math.cos(a) * 0.115, 0.31 + (i > 0 && i < 12 ? 0.08 : 0) + Math.sin(a) * 0.13, 0];
        }),
        0.026,
        8,
      );
    },
    { y: -Math.PI / 2 + 0.25 },
  );
  b.sway(null);
  b.mode('neutral');
};
