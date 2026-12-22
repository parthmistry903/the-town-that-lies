import { Vector3 } from 'three';
import type { PlayerPose } from '../../shared/api.ts';
import { PLACE_IDS, type PlaceId } from '../../shared/ids.ts';
import { BLOCK_CIRCLES, canStand, PLACE_RADIUS, PLAYER, placeAt, STAND } from '../../shared/layout.ts';
import { clamp, damp, dampAngle } from '../../shared/math.ts';
import { nearestPathS, PATH_LENGTH, pathPoint, STAND_S } from '../../shared/path.ts';
import type { Intent } from '../input/input.ts';

export const WALK_FEEL = {
  speedUp: 0.18,
  stop: 0.12,
  guidedMax: 5,
  /** The guided target never runs further ahead than this, so a wild scroll does not walk on for long. */
  lead: 7,
  stopZone: 0.8,
  /** A stand with something hidden holds the walk this long after arriving. */
  linger: 0.85,
  rejoin: 1.1,
  strideWalk: 0.62,
  strideRun: 0.85,
  placeSlack: 0.4,
} as const;

export interface WalkEvents {
  step(x: number, z: number, speed: number): void;
  place(id: PlaceId | null): void;
  /** Is there still something to find here? */
  hidden?(id: PlaceId): boolean;
}

const p = new Vector3();

/** Moves the visitor: freely with keys, or along the guided path with scroll and swipe. */
export class Walker {
  readonly pose: PlayerPose = { x: PLAYER.start[0], z: PLAYER.start[1], yaw: 0, speed: 0, raise: 0 };
  place: PlaceId | null = null;
  /** Metres walked since the start. */
  walked = 0;
  mode: 'free' | 'guided' = 'guided';
  private readonly events: WalkEvents;
  private vx = 0;
  private vz = 0;
  /** The camera's heading when the first key went down. */
  private basis: number | null = null;
  private s = 0;
  private target = 0;
  private vs = 0;
  private offX = 0;
  private offZ = 0;
  private rejoin = 0;
  private stride = 0;
  /** The stand that holds the walk, for how long still, and which ones have had their turn. */
  private caught: PlaceId | null = null;
  private linger = 0;
  private readonly greeted = new Set<PlaceId>();

  constructor(events: WalkEvents) {
    this.events = events;
  }

  /** Stand here at once. Used by the menu, the ending and the pictures. */
  put(x: number, z: number, yaw = 0): void {
    const o = this.pose;
    o.x = x;
    o.z = z;
    o.yaw = yaw;
    o.speed = 0;
    this.vx = this.vz = this.vs = 0;
    this.s = this.target = nearestPathS(x, z);
    pathPoint(this.s, p);
    // Not on the path: the next scroll walks back to it.
    this.mode = Math.hypot(p.x - x, p.z - z) < 0.12 ? 'guided' : 'free';
    this.offX = this.offZ = this.rejoin = 0;
    if (this.mode === 'guided') {
      this.offX = x - p.x;
      this.offZ = z - p.z;
      this.rejoin = 1;
    }
    this.basis = null;
    this.caught = null;
    this.greeted.clear();
    this.notePlace();
  }

  /**
   * @param cameraYaw where the camera looks, for the free walk
   * @param face the direction of the raised lantern, or null to look where you walk
   */
  update(dt: number, intent: Readonly<Intent>, cameraYaw: number, face: number | null): void {
    if (dt <= 0) return;
    const o = this.pose;
    const x0 = o.x;
    const z0 = o.z;
    const keys = intent.move.x !== 0 || intent.move.z !== 0;
    if (!keys) this.basis = null;
    else this.basis ??= cameraYaw;

    if (keys && this.mode === 'guided') {
      this.mode = 'free';
      this.vx = (o.x - x0) / dt;
      this.vz = 0;
      this.vs = 0;
    } else if (!keys && Math.abs(intent.along) > 1e-4 && this.mode === 'free') this.joinPath();

    if (this.mode === 'free') this.freeWalk(dt, intent);
    else this.guidedWalk(dt, intent.along);

    const dx = o.x - x0;
    const dz = o.z - z0;
    const moved = Math.hypot(dx, dz);
    o.speed = damp(o.speed, moved / dt, 18, dt);
    if (o.speed < 0.01) o.speed = 0;
    if (face !== null) o.yaw = dampAngle(o.yaw, face, 12, dt);
    else if (moved / dt > 0.35) o.yaw = dampAngle(o.yaw, Math.atan2(-dx, -dz), 9, dt);

    this.walked += moved;
    this.stride += moved;
    const stride = o.speed > 4 ? WALK_FEEL.strideRun : WALK_FEEL.strideWalk;
    if (this.stride >= stride) {
      this.stride %= stride;
      this.events.step(o.x, o.z, o.speed);
    }
    this.notePlace();
  }

  private freeWalk(dt: number, intent: Readonly<Intent>): void {
    const o = this.pose;
    const max = intent.run ? PLAYER.run : PLAYER.walk;
    const yaw = this.basis ?? 0;
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    const wx = (intent.move.x * c + intent.move.z * s) * max;
    const wz = (-intent.move.x * s + intent.move.z * c) * max;
    const moving = intent.move.x !== 0 || intent.move.z !== 0;
    const step = (PLAYER.walk / (moving ? WALK_FEEL.speedUp : WALK_FEEL.stop)) * dt;
    const gap = Math.hypot(wx - this.vx, wz - this.vz);
    const k = gap <= step ? 1 : step / gap;
    this.vx += (wx - this.vx) * k;
    this.vz += (wz - this.vz) * k;

    // Small pieces, one axis at a time: that is what makes the visitor slide along a wall.
    const n = Math.max(1, Math.ceil((Math.hypot(this.vx, this.vz) * dt) / 0.06));
    const mx = (this.vx * dt) / n;
    const mz = (this.vz * dt) / n;
    for (let i = 0; i < n; i++) {
      if (canStand(o.x + mx, o.z)) o.x += mx;
      else this.vx = 0;
      if (canStand(o.x, o.z + mz)) o.z += mz;
      else this.vz = 0;
    }
  }

  private joinPath(): void {
    const o = this.pose;
    this.mode = 'guided';
    this.s = this.target = nearestPathS(o.x, o.z);
    pathPoint(this.s, p);
    this.offX = o.x - p.x;
    this.offZ = o.z - p.z;
    this.rejoin = 1;
    this.vs = 0;
  }

  private guidedWalk(dt: number, along: number): void {
    const o = this.pose;
    if (this.caught) {
      // Arrived? Then wait a moment, whatever the wheel says. People arrive instead of passing.
      if (Math.abs(this.target - this.s) < 0.25) this.linger -= dt;
      if (this.linger <= 0) this.caught = null;
    } else if (along !== 0) {
      // Near a stand, scrolling takes twice the effort: people arrive instead of passing.
      let effort = 1;
      for (const id of PLACE_IDS) if (Math.abs(this.target - STAND_S[id]) < WALK_FEEL.stopZone) effort = 0.5;
      const from = this.target;
      this.target = clamp(this.target + along * effort, this.s - WALK_FEEL.lead, this.s + WALK_FEEL.lead);
      if (along > 0)
        for (const id of PLACE_IDS) {
          const at = STAND_S[id];
          if (from >= at || this.target < at || this.greeted.has(id) || !this.events.hidden?.(id)) continue;
          this.target = at;
          this.caught = id;
          this.linger = WALK_FEEL.linger;
          this.greeted.add(id);
          break;
        }
      this.target = clamp(this.target, 0, PATH_LENGTH);
    }
    const want = clamp((this.target - this.s) * 4.5, -WALK_FEEL.guidedMax, WALK_FEEL.guidedMax);
    this.vs = damp(this.vs, want, 14, dt);
    if (Math.abs(this.vs) < 0.004 && Math.abs(this.target - this.s) < 0.004) this.vs = 0;
    this.s = clamp(this.s + this.vs * dt, 0, PATH_LENGTH);
    pathPoint(this.s, p);
    if (this.rejoin > 0) this.rejoin = Math.max(0, this.rejoin - dt / WALK_FEEL.rejoin);
    const k = this.rejoin * this.rejoin * (3 - 2 * this.rejoin);
    o.x = p.x + this.offX * k;
    o.z = p.z + this.offZ * k;
    if (k > 0) this.stepAround();
  }

  /** On the way back to the path, walk around the round things, not through them. */
  private stepAround(): void {
    const o = this.pose;
    for (const c of BLOCK_CIRCLES) {
      const r = c.r + PLAYER.radius + 0.001;
      const dx = o.x - c.x;
      const dz = o.z - c.z;
      const d = Math.hypot(dx, dz);
      if (d >= r) continue;
      o.x = c.x + (d > 1e-4 ? dx / d : 1) * r;
      o.z = c.z + (d > 1e-4 ? dz / d : 0) * r;
    }
  }

  private notePlace(): void {
    const { x, z } = this.pose;
    const next = nextPlace(this.place, x, z);
    if (next === this.place) return;
    this.place = next;
    this.events.place(next);
  }
}

/** placeAt with some slack, so that standing on an edge does not flicker. */
export const nextPlace = (now: PlaceId | null, x: number, z: number): PlaceId | null => {
  const best = placeAt(x, z);
  if (now === null || best === now) return best;
  const d = Math.hypot(x - STAND[now][0], z - STAND[now][1]);
  if (d > PLACE_RADIUS[now] + WALK_FEEL.placeSlack) return best;
  if (best === null) return now;
  const b = Math.hypot(x - STAND[best][0], z - STAND[best][1]);
  return (b + WALK_FEEL.placeSlack) / PLACE_RADIUS[best] < d / PLACE_RADIUS[now] ? best : now;
};
