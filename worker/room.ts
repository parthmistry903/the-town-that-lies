import { LIE_COUNT } from '../src/shared/ids.ts';
import { WALK } from '../src/shared/layout.ts';

/** Every rule of the live street, as plain functions. No sockets, no storage, no names. */
export const RULES = {
  maxBytes: 128,
  perSecond: 8,
  burst: 16,
  visitors: 120,
  /** A visitor who keeps flooding is let go after this many ignored messages. */
  patience: 200,
  tickMs: 250,
  /** The timer stops after this long without movement, so the street can sleep and cost nothing. */
  sleepMs: 5000,
} as const;

/** Kept with the socket while it sleeps. Gone when the visitor leaves. */
export interface Visitor {
  id: number;
  /** Centimetres and hundredths of a radian. null until the first step. */
  at: readonly [x: number, z: number, yaw: number, raised: 0 | 1] | null;
  /** One bit per lie. */
  found: number;
  room: boolean;
  tokens: number;
  last: number;
  ignored: number;
}

export type Message = { kind: 'move'; at: NonNullable<Visitor['at']> } | { kind: 'found'; index: number } | { kind: 'room' };

export const newVisitor = (id: number, now: number): Visitor => ({
  id,
  at: null,
  found: 0,
  room: false,
  tokens: RULES.burst,
  last: now,
  ignored: 0,
});

/** Is this point (in centimetres) somewhere a visitor can stand? With half a metre of kindness. */
export const inStreet = (x: number, z: number): boolean =>
  WALK.some((r) => x >= r.minX * 100 - 50 && x <= r.maxX * 100 + 50 && z >= r.minZ * 100 - 50 && z <= r.maxZ * 100 + 50);

const whole = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v);

/** Anything that is not exactly one of the three messages is null. */
export const readMessage = (raw: string | ArrayBuffer): Message | null => {
  if (typeof raw !== 'string' || raw.length > RULES.maxBytes) return null;
  let m: unknown;
  try {
    m = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!Array.isArray(m)) return null;
  if (m[0] === 'd' && m.length === 1) return { kind: 'room' };
  if (m[0] === 'f' && m.length === 2) return whole(m[1]) && m[1] >= 0 && m[1] < LIE_COUNT ? { kind: 'found', index: m[1] } : null;
  if (m[0] !== 'p' || m.length !== 5) return null;
  const [, x, z, yaw, raised] = m as unknown[];
  if (!whole(x) || !whole(z) || !whole(yaw) || (raised !== 0 && raised !== 1)) return null;
  if (Math.abs(yaw) > 700 || !inStreet(x, z)) return null;
  return { kind: 'move', at: [x, z, yaw, raised] };
};

/** Eight messages a second, sixteen at once. Changes the visitor. */
export const allow = (v: Visitor, now: number): boolean => {
  v.tokens = Math.min(RULES.burst, v.tokens + (Math.max(0, now - v.last) / 1000) * RULES.perSecond);
  v.last = now;
  if (v.tokens < 1) {
    v.ignored++;
    return false;
  }
  v.tokens -= 1;
  return true;
};

/** What a message changes. counter: the number in the database that goes up by one, or null. */
export const apply = (v: Visitor, m: Message): { moved: boolean; counter: string | null } => {
  if (m.kind === 'move') {
    const moved = v.at === null || v.at.some((n, i) => n !== m.at[i]);
    v.at = m.at;
    return { moved, counter: null };
  }
  if (m.kind === 'room') {
    const first = !v.room;
    v.room = true;
    return { moved: false, counter: first ? 'room' : null };
  }
  const bit = 1 << m.index;
  const first = (v.found & bit) === 0;
  v.found |= bit;
  return { moved: false, counter: first ? `f${m.index}` : null };
};

/** Everyone except the reader. null when there is nobody to show. */
export const snapshot = (all: readonly Visitor[], reader: number): string | null => {
  const others = all.filter((v) => v.id !== reader && v.at !== null).map((v) => [v.id, ...(v.at as readonly number[])]);
  return others.length > 0 ? JSON.stringify(['s', others]) : null;
};

/** Only this site may open the live street. On this Mac, any local port may. */
export const goodOrigin = (origin: string | null, host: string): boolean => {
  if (!origin) return false;
  try {
    const from = new URL(origin);
    const local = (h: string) => h === 'localhost' || h === '127.0.0.1';
    const [name = ''] = host.split(':');
    return from.host === host || (local(from.hostname) && local(name));
  } catch {
    return false;
  }
};
