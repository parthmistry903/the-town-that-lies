import type { World } from '../shared/api.ts';
import { DOOR, SHOTS, STAND } from '../shared/layout.ts';
import { clamp, lerp, smoothstep } from '../shared/math.ts';
import type { Rig } from './camera/rig.ts';

/** Seconds after the beam has rested on the door. */
export const ENDING = {
  /** Nothing at all, not even the drips. */
  silence: 2.5,
  nothing: 0.9,
  same: 3.3,
  open: 7.3,
  opening: 3,
  walk: 8.7,
  speed: 1.75,
  enter: 12.4,
} as const;

export interface EndingHooks {
  hush(seconds: number): void;
  melody(): void;
  creak(): void;
  say(line: 'tested' | 'opening'): void;
  stage(stage: 'opening' | 'entered'): void;
  lower(): void;
}

/** The last door. The visitor holds the light on it, nothing changes, and then it opens. */
export class Ending {
  active = false;
  /** Height of the floor under the visitor: three steps up into the house. */
  lift = 0;
  /** Where the visitor walks. */
  z: number = STAND.door[1];
  speed = 0;
  private time = 0;
  private readonly hooks: EndingHooks;

  constructor(hooks: EndingHooks) {
    this.hooks = hooks;
  }

  /** again: the door is open already, so walk straight in. */
  start(z: number, again: boolean): void {
    this.active = true;
    this.time = again ? ENDING.walk : 0;
    this.z = z;
    this.lift = 0;
    if (!again) this.hooks.hush(ENDING.silence);
    else {
      this.hooks.lower();
      this.hooks.stage('opening');
    }
  }

  stop(rig: Rig): void {
    this.active = false;
    this.speed = 0;
    this.lift = 0;
    rig.script.k = 0;
  }

  /** Returns true when the room should appear. */
  update(dt: number, world: World, rig: Rig): boolean {
    const before = this.time;
    this.time += dt;
    const passed = (at: number) => before < at && this.time >= at;
    if (passed(ENDING.nothing)) this.hooks.say('tested');
    if (passed(ENDING.silence)) this.hooks.melody();
    if (passed(ENDING.same)) this.hooks.say('opening');
    if (passed(ENDING.open)) {
      this.hooks.creak();
      this.hooks.lower();
      this.hooks.stage('opening');
    }
    if (this.time >= ENDING.open) {
      const p = clamp((this.time - ENDING.open) / ENDING.opening, 0, 1);
      world.setDoor(p * p * (3 - 2 * p));
    }

    // In: the visitor first, the camera a few steps behind.
    const going = smoothstep(ENDING.walk, ENDING.walk + 0.7, this.time);
    this.speed = this.z > DOOR.z - 2.6 ? ENDING.speed * going : 0;
    this.z -= this.speed * dt;
    this.lift = DOOR.sill * smoothstep(DOOR.z + 1.15, DOOR.z + 0.35, this.z);
    const inside = smoothstep(ENDING.walk, ENDING.enter, this.time);
    const { script } = rig;
    script.k = smoothstep(0, 0.25, inside);
    script.pos.set(0, lerp(SHOTS.door.pos[1], 2.15, inside), lerp(SHOTS.door.pos[2], DOOR.z + 1.6, inside));
    script.target.set(0, lerp(SHOTS.door.target[1], 1.5, inside), DOOR.z - 2);
    script.fov = SHOTS.door.fov;
    if (this.time < ENDING.enter) return false;
    this.stop(rig);
    world.setDoor(1);
    this.hooks.stage('entered');
    return true;
  }
}
