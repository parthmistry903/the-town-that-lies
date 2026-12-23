import { Euler, type PerspectiveCamera, Vector3 } from 'three';
import type { PlayerPose } from '../../shared/api.ts';
import { PLACE_IDS, type PlaceId } from '../../shared/ids.ts';
import { FOLLOW, fovFor, LOOK_UP_MAX, PLACE_RADIUS, SHOTS, type Shot, SQUARE, STAND } from '../../shared/layout.ts';
import { clamp, damp, lerp, smoothstep } from '../../shared/math.ts';

const RAD = Math.PI / 180;
export const CAM = { pos: 3.2, target: 4, shift: 0.25, turn: 2 * RAD, closer: 0.06, most: 0.9, moonPitch: 9 * RAD } as const;

const pos = new Vector3();
const target = new Vector3();
const sumPos = new Vector3();
const sumTarget = new Vector3();
const euler = new Euler(0, 0, 0, 'YXZ');

/** On tall screens the board of the house would be cut off, so the picture turns towards it. */
const TALL_HOUSE: Shot = { pos: [-1.95, 2.6, -17.6], target: [3.05, 2.0, -23.9], fov: 46 };
/** From here the raised lantern stands beside the two people, not in front of one of them. */
const BENCH: Shot = { pos: [-0.2, 1.8, -40.6], target: [1.62, 0.82, -44.9], fov: 36 };
/** More from the front than the plan's picture: the heir stands free in the doorway, and the puddle mirrors it. */
const HOUSE: Shot = { pos: [-2.6, 2.4, -20.3], target: [2.95, 1.42, -24.9], fov: 47 };
/** From the south, so that the lantern hangs between the visitor and the counter in both states. High enough to see the coins. */
const TEA: Shot = { pos: [0.95, 2.2, -30.35], target: [-1.86, 0.98, -33.25], fov: 36 };
const TALL_TEA: Shot = { pos: [1.5, 2.35, -29.3], target: [-1.62, 0.92, -33.3], fov: 31 };
/** From the right: the lantern does not cover the letter, and the puddle mirrors the man and what he holds. */
const POST: Shot = { pos: [7.0, 1.85, -62.75], target: [4.45, 1.12, -68.4], fov: 41 };
/** Lower and closer than the plan's picture, with the visitor off the middle, so that nobody stands in front of the machine. */
const CHOWK: Shot = { pos: [0.9, 3.1, -50.6], target: [2.3, 0.3, -60], fov: 45 };
const TALL_POST: Shot = { pos: [6.7, 1.9, -62.15], target: [4.5, 1.2, -68.5], fov: 44 };
const TALL_BENCH: Shot = { pos: [-0.75, 1.95, -39.3], target: [1.62, 0.95, -44.9], fov: 40 };
export const shotFor = (id: PlaceId, aspect: number): Shot => {
  const tall = aspect < 0.8;
  if (id === 'house') return tall ? TALL_HOUSE : HOUSE;
  if (id === 'post') return tall ? TALL_POST : POST;
  if (id === 'bench') return tall ? TALL_BENCH : BENCH;
  if (id === 'tea') return tall ? TALL_TEA : TEA;
  if (id === 'chowk' && !tall) return CHOWK;
  return SHOTS[id];
};

/** Behind the title: the visitor whole and clear, the words beside or above. */
export const TITLE_SHOT: Readonly<Record<'wide' | 'tall', Shot>> = {
  wide: { pos: [-1.6, 1.4, 5.5], target: [-1.62, 1.72, -5], fov: 44 },
  tall: { pos: [0.1, 2.35, 8.4], target: [0, 2.8, -5], fov: 46 },
};

/** Always looking north. Between places the camera follows, at a place it drifts into the composed picture. Returns the lens. */
export const wantedView = (x: number, z: number, outPos: Vector3, outTarget: Vector3, aspect = 1.6): number => {
  outPos.set(x, FOLLOW.up, z + FOLLOW.back);
  outTarget.set(x * 0.7, FOLLOW.lookUp, z - FOLLOW.ahead);
  let fov: number = FOLLOW.fov;
  let sum = 0;
  let sumFov = 0;
  sumPos.set(0, 0, 0);
  sumTarget.set(0, 0, 0);
  for (const id of PLACE_IDS) {
    const r = PLACE_RADIUS[id];
    const d = Math.hypot(x - STAND[id][0], z - STAND[id][1]);
    const w = 1 - smoothstep(r * 0.35, r, d);
    if (w <= 0) continue;
    const s = shotFor(id, aspect);
    sumPos.x += s.pos[0] * w;
    sumPos.y += s.pos[1] * w;
    sumPos.z += s.pos[2] * w;
    sumTarget.x += s.target[0] * w;
    sumTarget.y += s.target[1] * w;
    sumTarget.z += s.target[2] * w;
    sumFov += s.fov * w;
    sum += w;
  }
  if (sum > 0) {
    const k = Math.min(1, sum) * CAM.most;
    outPos.lerp(sumPos.divideScalar(sum), k);
    outTarget.lerp(sumTarget.divideScalar(sum), k);
    fov = lerp(fov, sumFov / sum, k);
  }
  // Off the middle of the square, the corner houses would stand between camera and visitor.
  if (z < SQUARE.maxZ) {
    const side = smoothstep(1.2, 2, Math.abs(x));
    if (outPos.z > -52.8) outPos.z = lerp(outPos.z, -52.8, side);
  }
  return fov;
};

/** Keeps the camera out of the walls. */
export const keepInside = (p: Vector3): void => {
  const inSquare = p.z < -52.5 && p.z > SQUARE.minZ + 0.6;
  p.x = clamp(p.x, inSquare ? -7.5 : -1.95, inSquare ? 7.5 : 1.95);
};

/**
 * The widest look around. The town is built for eyes that look north, so these are the angles that were checked in
 * pictures at every place: no hole, no missing wall. Looking down also rises and pulls back, to show the ground behind.
 */
export const WIDE = { turn: 34 * RAD, side: 0.55, up: 20 * RAD, down: 24 * RAD, rise: 1.5, back: 1.7 } as const;

const between = (z: number, from: number, to: number, soft = 1.2): number =>
  smoothstep(from - soft, from, z) * (1 - smoothstep(to, to + soft, z));

/**
 * How much of the widest view there is room for, 0..1. Under the gate sign and among the hanging resumes the camera may
 * not rise. Behind the garden wall there is no ground, and beside the house for sale there is a gap to the sky.
 * @param z the visitor, @param camZ the camera before the look
 */
export const roomFor = (z: number, camZ: number): { left: number; right: number; low: number } => {
  const sign = between(z, -12.6, -5.2);
  const sheets = between(camZ, -48.5, -33);
  const garden = between(camZ, -31, -14.5);
  return {
    left: 1 - 0.45 * between(camZ, -29, -18.5),
    right: 1 - 0.88 * between(camZ, -21.5, -17.8),
    low: 1 - Math.max(sign, sheets, garden),
  };
};

export interface View {
  pose: Readonly<PlayerPose>;
  /** Pointer, -1..1. */
  aimX: number;
  aimY: number;
  touch: boolean;
  /** 0..1 from the lantern: look at the sky. */
  lookUp: number;
  calm: boolean;
  /** The visitor's own look around, -1..1. */
  lookX: number;
  lookY: number;
  /** The notebook covers a part of the picture: slide the subject out from under it. */
  aside: boolean;
}

/** The only thing that moves the camera. */
export class Rig {
  /** Heading of the camera. */
  yaw = 0;
  /** Heading without the look around: walking keeps its directions when the view is turned. */
  heading = 0;
  /** The crane shot and the ending drive the camera themselves. The street view blends in where k is below 1. */
  readonly script = { k: 0, pos: new Vector3(), target: new Vector3(), fov: 46 };
  private readonly camera: PerspectiveCamera;
  private readonly pos = new Vector3();
  private readonly target = new Vector3();
  private fov: number = FOLLOW.fov;
  private px = 0;
  private py = 0;
  private up = 0;
  private skyward = false;
  private near = 0;
  private aside = 0;
  private walkerZ = 0;
  private lookX = 0;
  private lookY = 0;
  private fresh = true;

  constructor(camera: PerspectiveCamera) {
    this.camera = camera;
  }

  /** How far the picture has slid for the notebook, in screen units of -1..1: x to the left, y up. */
  get slidX(): number {
    return this.camera.aspect > 1 ? this.aside * 0.26 : 0;
  }
  get slidY(): number {
    return this.camera.aspect > 1 ? 0 : this.aside * 0.46;
  }

  /** The next frame jumps to where the camera should be. */
  cut(): void {
    this.fresh = true;
  }

  /** Exactly the composed picture, nothing added. */
  still(id: PlaceId): void {
    const shot = shotFor(id, this.camera.aspect);
    this.pos.set(...shot.pos);
    this.target.set(...shot.target);
    this.fov = shot.fov;
    this.write(0, 0, 0);
  }

  update(dt: number, t: number, view: Readonly<View>): void {
    const { pose, calm } = view;
    const fov = wantedView(pose.x, pose.z, pos, target, this.camera.aspect);
    keepInside(pos);
    const slow = calm ? 0.5 : 1;
    if (this.fresh) {
      this.pos.copy(pos);
      this.target.copy(target);
      this.fov = fov;
      this.fresh = false;
    } else {
      this.pos.lerp(pos, 1 - Math.exp(-CAM.pos * slow * dt));
      this.target.lerp(target, 1 - Math.exp(-CAM.target * slow * dt));
      this.fov = damp(this.fov, fov, 3 * slow, dt);
      keepInside(this.pos);
    }

    // A finger only moves the camera while it holds the lantern.
    const live = !view.touch || pose.raise > 0.5;
    // While the light is up the picture holds still, or things would slide away from under the pointer.
    if (pose.raise < 0.4 || view.touch) {
      this.px = damp(this.px, live ? view.aimX : 0, 4, dt);
      this.py = damp(this.py, live ? view.aimY : 0, 4, dt);
    }
    // At the top edge the camera looks up, and stays up while the pointer moves onto the moon.
    if (!live || view.aimY < 0.12) this.skyward = false;
    else if (view.aimY > 0.94) this.skyward = true;
    const up = Math.max(view.lookUp, this.skyward ? 1 : live ? smoothstep(0.84, 0.98, view.aimY) : 0);
    this.up = damp(this.up, up, 2.6 * slow, dt);
    this.walkerZ = pose.z;
    this.lookX = view.lookX;
    this.lookY = view.lookY;
    this.near = calm ? 0 : damp(this.near, pose.raise, 1.5, dt);
    this.aside = damp(this.aside, view.aside ? 1 : 0, 3.2, dt);
    this.write(calm ? 0 : 1, this.up, calm ? 0 : Math.sin(t * 0.55) * 0.016);
  }

  private write(play: number, up: number, sway: number): void {
    const cam = this.camera;
    const { script } = this;
    pos.copy(this.pos).lerp(script.pos, script.k);
    target.copy(this.target).lerp(script.target, script.k);
    const free = (1 - script.k) * play;
    pos.lerp(target, CAM.closer * this.near * free);
    const dx = target.x - pos.x;
    const dy = target.y - pos.y;
    const dz = target.z - pos.z;
    let yaw = Math.atan2(-dx, -dz);
    let pitch = Math.atan2(dy, Math.hypot(dx, dz));
    pos.x += Math.cos(yaw) * CAM.shift * this.px * free;
    pos.z += -Math.sin(yaw) * CAM.shift * this.px * free;
    pos.y += CAM.shift * 0.45 * this.py * free + sway * free;
    yaw -= CAM.turn * this.px * free;
    pitch += CAM.turn * this.py * free;
    pitch = lerp(pitch, Math.max(pitch + LOOK_UP_MAX * RAD, CAM.moonPitch), up * (1 - script.k));
    this.heading = yaw;
    const mine = 1 - script.k;
    if (mine > 0 && (this.lookX !== 0 || this.lookY !== 0)) {
      const room = roomFor(this.walkerZ, this.pos.z);
      const x = this.lookX * mine * (this.lookX < 0 ? room.left : room.right);
      const high = Math.max(0, this.lookY) * mine;
      const low = Math.max(0, -this.lookY) * mine;
      // A step to the other side keeps the visitor in the picture while it turns.
      pos.x -= Math.cos(yaw) * WIDE.side * x;
      pos.z += Math.sin(yaw) * WIDE.side * x + WIDE.back * low * room.low;
      pos.y += WIDE.rise * low * room.low;
      keepInside(pos);
      yaw -= WIDE.turn * x;
      pitch += WIDE.up * high - WIDE.down * low * lerp(0.6, 1, room.low);
    }
    this.yaw = yaw;
    cam.position.copy(pos);
    cam.quaternion.setFromEuler(euler.set(pitch, yaw, 0));
    const fov = fovFor(lerp(this.fov, script.fov, script.k), cam.aspect);
    const slide = this.aside > 0.002;
    if (Math.abs(cam.fov - fov) > 0.001 || slide || cam.view?.enabled) {
      cam.fov = fov;
      // Tall screens have the note at the bottom, wide ones at the right.
      if (slide)
        cam.setViewOffset(
          cam.aspect,
          1,
          cam.aspect > 1 ? this.aside * 0.13 * cam.aspect : 0,
          cam.aspect > 1 ? 0 : this.aside * 0.23,
          cam.aspect,
          1,
        );
      else {
        cam.clearViewOffset();
        cam.updateProjectionMatrix();
      }
    }
    cam.updateMatrixWorld();
  }
}
