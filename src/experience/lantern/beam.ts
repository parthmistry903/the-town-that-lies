import { Color, Group, PointLight, SpotLight, Vector3 } from 'three';
import type { PlayerPose } from '../../shared/api.ts';
import type { LieId, Tier } from '../../shared/ids.ts';
import { DOOR_FOCUS, FOCUS, MOON_DIR, PLAYER, type V3 } from '../../shared/layout.ts';
import { angleDelta, clamp, damp, lerp, smoothstep } from '../../shared/math.ts';
import { BEAM, setBeam } from '../../shared/reveal.ts';
import { COLOR, TIME } from '../../shared/tokens.ts';
import type { Aim } from './aim.ts';

export type Target = LieId | 'door';
const RAD = Math.PI / 180;
const LIME = new Color(COLOR.lime);
const WARM = new Color(COLOR.lamp).lerp(new Color('#ffffff'), 0.25);
const GLOW = new Color(COLOR.lime).lerp(new Color(COLOR.lamp), 0.35);
export const HELP = { idle: 1.2, reach: 7, side: 75 * RAD, touch: 9 * RAD, pull: 0.6, lookUpAfter: 1.4 } as const;

const MOON = new Vector3(...MOON_DIR);
const UP = new Vector3(0, 1, 0);
const v = new Vector3();
const c = new Vector3();
const low = new Vector3();
const high = new Vector3();

export const pointOf = (id: Exclude<Target, 'moon'>): V3 => (id === 'door' ? DOOR_FOCUS : FOCUS[id]);

/** Where the flame hangs for a given pose. */
export const flameAt = (pose: Readonly<PlayerPose>, out: Vector3): Vector3 => {
  low.set(...PLAYER.lanternLow);
  high.set(...PLAYER.lanternHigh);
  out.lerpVectors(low, high, pose.raise).applyAxisAngle(UP, pose.yaw);
  out.x += pose.x;
  out.z += pose.z;
  return out;
};

export interface BeamWish {
  raise: boolean;
  /** Raised with the keyboard: the lantern may help. */
  byKey: boolean;
  touch: boolean;
  aimMoved: number;
  aim: Aim;
  /** Lies that are not found yet, in reach of this place, and the door while it is shut. */
  open: readonly Target[];
  cameraYaw: number;
  /** Tests, pictures and the ending aim at a named thing. */
  forced: Target | null;
}

/** The direction of the light, how far it is raised, and the light itself. */
export class Beam {
  readonly flame = new Vector3(0, -100, 0);
  readonly dir = new Vector3(0, 0, -1);
  readonly group = new Group();
  /** The visitor turns this way while the lantern is up. Null: look where you walk. */
  face: number | null = null;
  /** 0..1, the lantern asks the camera to look up at the sky. */
  lookUp = 0;
  /** Height of the floor under the visitor. */
  lift = 0;
  /** 0 lime, 1 an ordinary warm lamp. */
  plain = 0;
  /** What the keyboard help is turning to. */
  helped: Target | null = null;
  private linear = 0;
  private alone = 0;
  /** How far away the lit thing is. Close to a face the light is softer. */
  far = 5;
  private soft = 1;
  private readonly wish = new Vector3(0, 0, -1);
  private readonly spot = new SpotLight(COLOR.lime, 0, BEAM.range * 1.3, BEAM.outer * 1.02, 1, 1.6);
  private readonly glow = new PointLight(new Color(COLOR.lime).lerp(new Color(COLOR.lamp), 0.35), 1.2, 6, 2.5);

  constructor(tier: Tier) {
    const s = this.spot;
    s.castShadow = true;
    s.shadow.camera.near = 0.2;
    s.shadow.bias = -0.0006;
    s.shadow.normalBias = 0.02;
    this.setTier(tier);
    this.group.add(s, s.target, this.glow);
  }

  setTier(tier: Tier): void {
    const size = tier === 'low' ? 512 : 1024;
    const { shadow } = this.spot;
    if (shadow.mapSize.x === size) return;
    shadow.mapSize.setScalar(size);
    shadow.map?.dispose();
    shadow.map = null;
  }

  update(dt: number, pose: PlayerPose, w: Readonly<BeamWish>, snap = false): void {
    this.linear = snap ? this.linear : clamp(this.linear + (w.raise ? dt / TIME.raiseUp : -dt / TIME.raiseDown), 0, 1);
    pose.raise = smoothstep(0, 1, this.linear);
    flameAt(pose, this.flame);
    this.flame.y += this.lift;

    this.aimAt(dt, pose, w);
    if (snap) this.dir.copy(this.wish);
    else {
      const k = 1 - Math.exp(-14 * dt);
      this.dir.lerp(this.wish, k);
      if (this.dir.lengthSq() < 1e-4) this.dir.copy(this.wish);
      this.dir.normalize();
    }

    this.face = null;
    if (this.linear > 0.02 && w.raise) {
      const flat = Math.hypot(this.wish.x, this.wish.z);
      this.face = flat > 0.15 ? Math.atan2(-this.wish.x, -this.wish.z) : pose.yaw;
    }

    setBeam(this.flame, this.dir, pose.raise);
    this.spot.color.lerpColors(LIME, WARM, this.plain);
    this.glow.color.lerpColors(GLOW, WARM, this.plain);
    this.spot.position.copy(this.flame);
    this.spot.target.position.copy(this.flame).addScaledVector(this.dir, 5);
    const soft = clamp((this.far / 5.2) ** 1.7, 0.13, 1);
    this.soft = snap ? soft : damp(this.soft, soft, 6, dt);
    this.spot.intensity = 66 * pose.raise * this.soft * (1 - 0.82 * this.plain);
    // A dark lamp still counts as a light, so the shaders never change. Only its shadow picture sleeps.
    this.spot.shadow.autoUpdate = pose.raise > 0.01;
    // The pool lies on the stones ahead, not on the head right beside the lantern.
    this.glow.position.copy(this.flame).addScaledVector(this.dir, 0.55 * pose.raise);
    this.glow.position.y = lerp(this.flame.y, this.lift + 1.15, pose.raise);
    // Inside the last house the room has its own warm light. The lantern is not needed any more.
    this.glow.intensity =
      lerp(2.5, 7 + 24 * this.soft, pose.raise) * (1 - 0.72 * this.plain) * (1 - 0.85 * smoothstep(0.05, 0.45, this.lift));
  }

  /**
   * The light sits in the swinging flame: glow, pool and shadows go with it. The aim does not. What counts as lit and
   * found is measured from the steady place where the lantern rests, so swinging never hides or finds anything.
   */
  follow(burn: Vector3): void {
    this.spot.position.copy(burn);
    this.glow.position.add(v.copy(burn).sub(this.flame));
  }

  setRaise(raise: number): void {
    this.linear = clamp(raise, 0, 1);
  }

  private aimAt(dt: number, pose: PlayerPose, w: Readonly<BeamWish>): void {
    this.helped = null;
    let look = 0;
    if (w.forced) this.toward(w.forced);
    else if (w.byKey && w.aimMoved > HELP.idle) {
      const best = this.nearest(pose, w);
      this.helped = best;
      this.alone = best || !w.raise || pose.speed > 0.2 ? 0 : this.alone + dt;
      if (best) this.toward(best);
      else if (this.alone > HELP.lookUpAfter && w.open.includes('moon') && !w.open.includes('door')) {
        // Nothing hidden down here: look up for a while.
        look = 1;
        this.wish.copy(MOON);
      } else this.wish.set(-Math.sin(pose.yaw), -0.06, -Math.cos(pose.yaw)).normalize();
    } else {
      this.alone = 0;
      if (w.aim.sky) {
        this.wish.copy(w.aim.ray);
        this.far = 9;
      } else {
        this.wish.copy(this.reachFor(w)).sub(this.flame);
        const d = this.wish.length();
        this.far = d;
        // Something right in front of the flame would make the light spin. Look a bit further along the view.
        if (d < 1.5) this.wish.addScaledVector(w.aim.ray, 1.5 - d);
        this.wish.normalize();
      }
      if (w.touch) this.pull(w.open);
    }
    this.lookUp = damp(this.lookUp, look, 2, dt);
    if (this.wish.lengthSq() < 0.5) this.wish.set(0, 0, -1);
  }

  /**
   * The pointer covers a line, not a point. When something hidden lies along that line, the light goes there,
   * even if a person or a board stands a little in the way.
   */
  private reachFor(w: Readonly<BeamWish>): Vector3 {
    const { aim } = w;
    v.copy(aim.point);
    let best = 0;
    for (const id of w.open) {
      if (id === 'moon') continue;
      c.set(...pointOf(id)).sub(aim.origin);
      const along = c.dot(aim.ray);
      if (along <= 0) continue;
      const beside = Math.sqrt(Math.max(0, c.lengthSq() - along * along));
      const k = 1 - smoothstep(0.55, 0.95, beside);
      if (k <= best) continue;
      best = k;
      v.copy(aim.point).lerp(c.copy(aim.origin).addScaledVector(aim.ray, along), k);
    }
    return v;
  }

  private toward(id: Target): void {
    if (id === 'moon') {
      this.wish.copy(MOON);
      this.far = 9;
      return;
    }
    this.wish.set(...pointOf(id)).sub(this.flame);
    this.far = this.wish.length();
    this.wish.normalize();
  }

  /** The nearest hidden thing in front of the camera. */
  private nearest(pose: Readonly<PlayerPose>, w: Readonly<BeamWish>): Target | null {
    let best: Target | null = null;
    let bestD: number = HELP.reach;
    for (const id of w.open) {
      if (id === 'moon') continue;
      const [x, , z] = pointOf(id);
      const d = Math.hypot(x - pose.x, z - pose.z);
      if (d >= bestD) continue;
      if (Math.abs(angleDelta(w.cameraYaw, Math.atan2(-(x - pose.x), -(z - pose.z)))) > HELP.side) continue;
      best = id;
      bestD = d;
    }
    return best;
  }

  /** A finger is thick. Close to something hidden, the light leans towards it. */
  private pull(open: readonly Target[]): void {
    let best: Target | null = null;
    let bestDot = Math.cos(HELP.touch);
    for (const id of open) {
      if (id === 'moon') v.copy(MOON);
      else
        v.set(...pointOf(id))
          .sub(this.flame)
          .normalize();
      const dot = v.dot(this.wish);
      if (dot <= bestDot) continue;
      best = id;
      bestDot = dot;
    }
    if (!best) return;
    if (best === 'moon') v.copy(MOON);
    else
      v.set(...pointOf(best))
        .sub(this.flame)
        .normalize();
    this.wish.lerp(v, HELP.pull).normalize();
  }
}
