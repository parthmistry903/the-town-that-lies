import { BufferGeometry, Color, Float32BufferAttribute, Matrix4, SphereGeometry, Vector3 } from 'three';
import { PLAYER } from '../../shared/layout.ts';
import { HANG, LANTERN_SIZE, lanternGeometry } from '../lantern/lantern.ts';
import {
  ArmPart,
  COLORS,
  collarGeometry,
  HEAD_Y,
  HIP,
  hairGeometry,
  headGeometry,
  jacketGeometry,
  kurtaGeometry,
  LEG_X,
  legGeometry,
  REST,
  SHOULDER,
  shoeGeometry,
} from './figure.ts';
import { carry, held, poleGeometry } from './pole.ts';

/**
 * Somebody else in the street: the same kind of person in one piece, with the same lantern, few triangles.
 * "aJacket" says where the jacket is, so everyone can have another colour. "aUp" is the way every point goes when the
 * lantern is raised: only the arm, the pole and the lantern move.
 */
export const somebodyGeometry = (): BufferGeometry => {
  const pos: number[] = [];
  const nor: number[] = [];
  const tint: number[] = [];
  const where: number[] = [];
  const up: number[] = [];
  const c = new Color();
  const put = (low: BufferGeometry, color: string | null, jacket = false, high: BufferGeometry | null = null): void => {
    const g = low.index ? low.toNonIndexed() : low;
    const h = high?.index ? high.toNonIndexed() : high;
    const at = g.getAttribute('position');
    const to = g.getAttribute('normal');
    const own = color === null ? g.getAttribute('color') : null;
    const end = h?.getAttribute('position');
    if (color) c.set(color);
    for (let i = 0; i < at.count; i++) {
      pos.push(at.getX(i), at.getY(i), at.getZ(i));
      nor.push(to.getX(i), to.getY(i), to.getZ(i));
      if (own) tint.push(own.getX(i), own.getY(i), own.getZ(i));
      else tint.push(c.r, c.g, c.b);
      where.push(jacket ? 1 : 0);
      if (end) up.push(end.getX(i) - at.getX(i), end.getY(i) - at.getY(i), end.getZ(i) - at.getZ(i));
      else up.push(0, 0, 0);
    }
  };
  put(jacketGeometry(12, 18), '#ffffff', true);
  put(collarGeometry(12), '#ffffff', true);
  put(kurtaGeometry(6, 16), COLORS.kurta);
  put(headGeometry(10, 0).translate(0, HEAD_Y, 0), COLORS.skin);
  put(hairGeometry(9, 12, 0).translate(0, HEAD_Y, 0), COLORS.hair);

  const low = carry(new Vector3(...PLAYER.lanternLow), HANG, 0, held());
  const high = carry(new Vector3(...PLAYER.lanternHigh), HANG, 1, held());
  const one = new Vector3(1, 1, 1);
  const rod = poleGeometry(5);
  put(
    rod.clone().applyMatrix4(new Matrix4().compose(low.foot, low.turn, one)),
    null,
    false,
    rod.clone().applyMatrix4(new Matrix4().compose(high.foot, high.turn, one)),
  );
  const lamp = lanternGeometry(7).scale(LANTERN_SIZE, LANTERN_SIZE, LANTERN_SIZE);
  put(lamp.clone().translate(...low.tip.toArray()), null, false, lamp.clone().translate(...high.tip.toArray()));

  for (const x of [-1, 1]) {
    put(legGeometry(8).translate(x * LEG_X, HIP, 0), COLORS.jeans);
    put(shoeGeometry(6).translate(x * LEG_X, HIP, 0), COLORS.sneakers);
    const from = new Vector3(x * SHOULDER[0], SHOULDER[1], SHOULDER[2]);
    const elbow = new Vector3(x * 0.4, -0.6, 0.6);
    const rest = x < 0 ? new Vector3(...REST.left) : low.hand;
    for (const kind of ['sleeve', 'forearm'] as const) {
      const [a, b] = [new ArmPart(kind, 6), new ArmPart(kind, 6)];
      a.lay(from, rest, elbow);
      b.lay(from, x < 0 ? rest : high.hand, elbow);
      put(a.geometry, kind === 'sleeve' ? '#ffffff' : COLORS.skin, kind === 'sleeve', b.geometry);
    }
    const hand = new SphereGeometry(0.036, 7, 5);
    put(
      hand.clone().translate(rest.x, rest.y, rest.z),
      COLORS.skin,
      false,
      x < 0 ? null : hand.clone().translate(high.hand.x, high.hand.y, high.hand.z),
    );
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new Float32BufferAttribute(tint, 3));
  g.setAttribute('aJacket', new Float32BufferAttribute(where, 1));
  g.setAttribute('aUp', new Float32BufferAttribute(up, 3));
  return g;
};
