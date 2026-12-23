import { clamp, damp } from '../../shared/math.ts';

/** How the view follows the camera keys. Numbers are parts of the widest view, which the rig decides. */
export const LOOK = {
  /** From the middle to the edge while a key is held, in seconds. */
  sweep: 1.1,
  /** The view arrives softly. */
  soften: 5,
  /** Walking on without a camera key lets it drift back. */
  drift: 0.9,
  /** A step or two may pass before it does. */
  patience: 0.5,
} as const;

export interface LookWish {
  /** Camera keys that are held: x -1 left .. 1 right, y -1 down .. 1 up. */
  keyX: number;
  keyY: number;
  /** What a finger moved the view sideways in this frame, in the same parts. */
  by: number;
  walking: boolean;
  /** Walking towards the camera. */
  backing: boolean;
  calm: boolean;
}

/**
 * A look around on top of the composed picture. It stays where the visitor put it, and goes home once they walk on.
 * Whoever backs away while looking down behind themselves keeps that view: this is what it is for.
 */
export class Look {
  /** What the camera shows now. */
  x = 0;
  y = 0;
  /** Where it is going. */
  private goalX = 0;
  private goalY = 0;
  private walked = 0;
  /** Seconds of looking, for the hint that teaches it. */
  used = 0;

  home(): void {
    this.x = this.y = this.goalX = this.goalY = this.walked = 0;
  }

  /** For pictures and tests. */
  set(x: number, y: number): void {
    this.x = this.goalX = clamp(x, -1, 1);
    this.y = this.goalY = clamp(y, -1, 1);
  }

  update(dt: number, w: Readonly<LookWish>): void {
    const pace = (dt / LOOK.sweep) * (w.calm ? 0.55 : 1);
    const busy = w.keyX !== 0 || w.keyY !== 0 || w.by !== 0;
    this.goalX = clamp(this.goalX + w.keyX * pace + w.by, -1, 1);
    this.goalY = clamp(this.goalY + w.keyY * pace, -1, 1);
    if (busy) this.used += dt;

    this.walked = w.walking && !busy ? this.walked + dt : 0;
    if (this.walked > LOOK.patience) {
      this.goalX = damp(this.goalX, 0, LOOK.drift, dt);
      if (!(w.backing && this.goalY < 0)) this.goalY = damp(this.goalY, 0, LOOK.drift, dt);
      if (Math.abs(this.goalX) < 0.004) this.goalX = 0;
      if (Math.abs(this.goalY) < 0.004) this.goalY = 0;
    }
    const soft = LOOK.soften * (w.calm ? 0.6 : 1);
    this.x = damp(this.x, this.goalX, soft, dt);
    this.y = damp(this.y, this.goalY, soft, dt);
  }
}
