import { LIE_COUNT } from '../../shared/ids.ts';
import { angleDelta, clamp, lerp } from '../../shared/math.ts';

/** What we know about the other visitors, from the messages of the server. No socket in here. */
export const DELAY = 0.3;

interface Point {
  t: number;
  x: number;
  z: number;
  yaw: number;
  raised: number;
}
export interface Other {
  id: number;
  x: number;
  z: number;
  yaw: number;
  raise: number;
  /** 0..1, appears and disappears softly. */
  here: number;
}
interface Track extends Other {
  a: Point;
  b: Point;
  left: boolean;
}

const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

export class Feed {
  readonly others = new Map<number, Track>();
  private me = -1;

  /** t in seconds, any steady clock. */
  hear(raw: unknown, t: number): void {
    let m: unknown;
    try {
      m = JSON.parse(String(raw));
    } catch {
      return;
    }
    if (!Array.isArray(m)) return;
    if (m[0] === 'w' && num(m[1])) this.me = m[1];
    else if (m[0] === 'l' && num(m[1])) {
      const o = this.others.get(m[1]);
      if (o) o.left = true;
    } else if (m[0] === 's' && Array.isArray(m[1])) for (const row of m[1] as unknown[]) this.place(row, t);
  }

  private place(row: unknown, t: number): void {
    if (!Array.isArray(row) || row.length !== 5 || !row.every(num)) return;
    const [id, x, z, yaw, raised] = row as [number, number, number, number, number];
    if (id === this.me) return;
    const to: Point = { t: t + DELAY, x: x / 100, z: z / 100, yaw: yaw / 100, raised };
    const o = this.others.get(id);
    if (!o) {
      this.others.set(id, { id, x: to.x, z: to.z, yaw: to.yaw, raise: raised, here: 0, a: to, b: to, left: false });
      return;
    }
    o.left = false;
    // From where they are drawn now to the new place, arriving a little late. So they glide instead of jump.
    o.a = { t, x: o.x, z: o.z, yaw: o.yaw, raised: o.raise };
    o.b = to;
  }

  update(dt: number, t: number): void {
    for (const o of this.others.values()) {
      const k = clamp((t - o.a.t) / Math.max(0.05, o.b.t - o.a.t), 0, 1);
      o.x = lerp(o.a.x, o.b.x, k);
      o.z = lerp(o.a.z, o.b.z, k);
      o.yaw = o.a.yaw + angleDelta(o.a.yaw, o.b.yaw) * k;
      o.raise = lerp(o.a.raised, o.b.raised, k);
      o.here = clamp(o.here + (o.left ? -dt : dt) / 0.8, 0, 1);
      if (o.left && o.here === 0) this.others.delete(o.id);
    }
  }

  /** The connection is gone, so everyone fades. */
  lose(): void {
    for (const o of this.others.values()) o.left = true;
  }
}

/** Says where I am: at most four times a second, only when something changed. */
export class Voice {
  private last = '';
  private wait = 0;

  say(dt: number, x: number, z: number, yaw: number, raised: boolean): string | null {
    this.wait -= dt;
    if (this.wait > 0) return null;
    const turned = Math.atan2(Math.sin(yaw), Math.cos(yaw));
    const text = JSON.stringify(['p', Math.round(x * 100), Math.round(z * 100), Math.round(turned * 100), raised ? 1 : 0]);
    this.wait = 0.25;
    if (text === this.last) return null;
    this.last = text;
    return text;
  }

  /** A new line knows nothing about me yet. */
  forget(): void {
    this.last = '';
  }
}

export const findMessage = (index: number): string | null => (index >= 0 && index < LIE_COUNT ? JSON.stringify(['f', index]) : null);
