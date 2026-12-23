import {
  type BufferGeometry,
  CapsuleGeometry,
  CatmullRomCurve3,
  Color,
  CylinderGeometry,
  Float32BufferAttribute,
  Quaternion,
  SphereGeometry,
  TorusGeometry,
  TubeGeometry,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { lerp } from '../../shared/math.ts';

/** The hook reaches this far towards the body, so the lantern hangs free beside the pole. */
export const HOOK = 0.15;
export const POLE = 1.2;
/** Raised, the lantern is held out to the side, clear of the head. */
const SIDE = 0.08;
/** The leather lies where the hand holds, low and raised. */
const GRIP = [0.36, 0.72] as const;
const BLACK = '#26272b';
const WOOD = '#33251b';
const LEATHER = '#6a3a22';
const BRASS = '#a8803a';

export const tinted = (g: BufferGeometry, color: string): BufferGeometry => {
  const n = g.index ? g.toNonIndexed() : g;
  const c = new Color(color);
  const count = n.getAttribute('position').count;
  n.setAttribute('color', new Float32BufferAttribute(Array.from({ length: count }, () => [c.r, c.g, c.b]).flat(), 3));
  return n;
};

/** A slim, straight pole of dark wood: metal foot, wrapped leather grip, brass ring, clean black hook. Stands on the origin. */
export const poleGeometry = (sides = 10): BufferGeometry => {
  const rod = (r: number, from: number, to: number) => new CylinderGeometry(r, r, to - from, sides).translate(0, (from + to) / 2, 0);
  const hook = new CatmullRomCurve3(
    [
      [0, POLE - 0.07, 0],
      [0, POLE - 0.01, 0],
      [-0.022, POLE + 0.026, 0],
      [-0.075, POLE + 0.034, 0],
      [-0.127, POLE + 0.024, 0],
      [-HOOK - 0.002, POLE - 0.001, 0],
      [-HOOK + 0.016, POLE - 0.014, 0],
    ].map(([x, y, z]) => new Vector3(x, y, z)),
  );
  return mergeGeometries([
    tinted(rod(0.0115, 0.03, POLE - 0.06), WOOD),
    tinted(rod(0.0135, 0, 0.035), BLACK),
    tinted(rod(0.0165, GRIP[0], GRIP[1]), LEATHER),
    tinted(rod(0.018, GRIP[0] - 0.008, GRIP[0]), BRASS),
    tinted(rod(0.018, GRIP[1], GRIP[1] + 0.008), BRASS),
    tinted(rod(0.0145, POLE - 0.085, POLE - 0.055), BRASS),
    tinted(new TubeGeometry(hook, sides * 3, 0.0068, Math.max(5, sides - 3)), BLACK),
  ]);
};

/** Paint for the pole: grain on wood, a turned strap on leather, wear on metal. Needs NOISE. */
export const POLE_LOOK = /* glsl */ `
  float strap = step(${GRIP[0].toFixed(2)}, vObj.y) * step(vObj.y, ${GRIP[1].toFixed(2)});
  float around = atan(vObj.z, vObj.x) / 6.2832;
  float turn = fract(vObj.y * 42. + around);
  diffuseColor.rgb *= mix(.7 + .6 * ltNoise(vec2(around * 26., vObj.y * 7.)), .45 + .75 * smoothstep(0., .2, turn) * smoothstep(1., .82, turn), strap);`;

/** Fingers that close around the pole (along Y). The palm is on the side of the body. */
export const fistGeometry = (): BufferGeometry => {
  const parts: BufferGeometry[] = [];
  for (let i = 0; i < 4; i++) {
    const size = 1 - Math.abs(i - 1.2) * 0.06;
    // From the palm around the far side and back: three quarters of a ring
    parts.push(
      new TorusGeometry(0.0262, 0.0098 * size, 7, 14, Math.PI * 1.45)
        .rotateZ(-Math.PI * 0.72)
        .rotateX(Math.PI / 2)
        .translate(0, 0.03 - i * 0.0198, 0),
    );
  }
  // Back of the hand, ball of the thumb, and the thumb over the first two fingers
  parts.push(new SphereGeometry(1, 12, 9).scale(0.021, 0.044, 0.031).translate(-0.03, 0.001, 0.006));
  parts.push(new SphereGeometry(1, 10, 8).scale(0.017, 0.022, 0.019).translate(-0.026, 0.022, -0.02));
  parts.push(new CapsuleGeometry(0.0098, 0.03, 4, 8).rotateZ(1.05).translate(-0.004, 0.034, -0.0345));
  return mergeGeometries(parts.map((g) => g.toNonIndexed()));
};

/** The other hand hangs loosely, fingers a little bent. */
export const openHandGeometry = (): BufferGeometry => {
  const parts: BufferGeometry[] = [new SphereGeometry(1, 12, 9).scale(0.019, 0.034, 0.032).translate(0, -0.022, 0)];
  for (let i = 0; i < 4; i++) {
    const z = -0.021 + i * 0.014;
    const long = [0.026, 0.031, 0.029, 0.021][i] as number;
    parts.push(new CapsuleGeometry(0.0082, long, 3, 7).rotateZ(0.22).translate(0.006, -0.058 - long * 0.25, z));
  }
  parts.push(new CapsuleGeometry(0.0092, 0.022, 3, 7).rotateX(-0.6).rotateZ(0.25).translate(0.012, -0.026, -0.032));
  return mergeGeometries(parts.map((g) => g.toNonIndexed()));
};

const UP = new Vector3(0, 1, 0);
const foot = new Vector3();
const along = new Vector3();

export interface Held {
  /** Where the chain hangs. */
  tip: Vector3;
  foot: Vector3;
  turn: Quaternion;
  hand: Vector3;
}
export const held = (): Held => ({ tip: new Vector3(), foot: new Vector3(), turn: new Quaternion(), hand: new Vector3() });

/**
 * Where pole and hand are when the flame has to be there. The pole stands outside of the body.
 * Low, its foot trails behind; raised, it leaves the ground.
 * @param bob steps shake the hook a little, and that is what makes the lantern swing
 */
export const carry = (flame: Vector3, hang: number, raise: number, out: Held, bob?: Vector3): Held => {
  const tip = out.tip.set(flame.x + SIDE * raise, flame.y + hang, flame.z);
  if (bob) tip.add(bob);
  foot.set(tip.x + HOOK + lerp(0.02, -0.03, raise), 0, lerp(0.34, 0.02, raise));
  // Keep the length: find the height of the foot.
  const flat = (tip.x + HOOK - foot.x) ** 2 + (tip.z - foot.z) ** 2;
  foot.y = tip.y - Math.sqrt(Math.max(0.2, POLE ** 2 - flat));
  along
    .set(tip.x + HOOK, tip.y, tip.z)
    .sub(foot)
    .normalize();
  out.foot.copy(foot);
  out.turn.setFromUnitVectors(UP, along);
  out.hand.copy(foot).addScaledVector(along, lerp(0.64, 0.42, raise));
  return out;
};
