import { Vector3 } from 'three';
import type { World } from '../shared/api.ts';
import { clamp, lerp, smoothstep } from '../shared/math.ts';
import { TIME } from '../shared/tokens.ts';
import type { Rig } from './camera/rig.ts';

const FROM = new Vector3(0, 9.5, 9);
const LOOK = new Vector3(0, 0.6, -50);
const FADE = 1.6;

/** From black: high above the street, the lamps come on one after another, the camera sinks down behind the visitor. */
export class Intro {
  private time = 0;
  private running = false;
  private short = false;
  private readonly veil = document.querySelector<HTMLElement>('#veil');
  private onLamp: ((z: number) => void) | null = null;

  get active(): boolean {
    return this.running;
  }

  /** short: no crane, only a slow fade. For less motion and for a second visit. */
  start(world: World, short: boolean, onLamp: (z: number) => void): void {
    this.time = 0;
    this.running = true;
    this.short = short;
    this.onLamp = onLamp;
    world.setLampFront(short ? -100 : 5);
    this.dark(1);
  }

  dark(k: number): void {
    if (this.veil) this.veil.style.opacity = k.toFixed(3);
  }

  /** Returns true in the frame where control goes to the visitor. */
  update(dt: number, world: World, rig: Rig): boolean {
    if (!this.running) return false;
    this.time += dt;
    const t = this.time - TIME.introDark;
    if (this.short) {
      this.dark(1 - smoothstep(0, FADE, t));
      if (t < FADE * 0.6) return false;
      this.running = false;
      this.dark(0);
      return true;
    }
    const p = clamp(t / TIME.introCrane, 0, 1);
    this.dark(1 - smoothstep(-0.25, 0.7, t));
    const front = lerp(5, -100, clamp(t / (TIME.introCrane * 0.86), 0, 1));
    world.setLampFront(front);
    this.onLamp?.(front);
    const { script } = rig;
    script.k = 1 - smoothstep(0.1, 1, p);
    script.pos.copy(FROM);
    script.pos.y -= p * 0.8;
    script.pos.z -= p * 0.6;
    script.target.copy(LOOK);
    script.fov = 50;
    if (p < 1) return false;
    script.k = 0;
    this.running = false;
    this.dark(0);
    return true;
  }
}
