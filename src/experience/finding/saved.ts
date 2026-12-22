import type { Settings } from '../../shared/api.ts';
import { LIE_IDS, type LieId } from '../../shared/ids.ts';

/** What this device remembers. Nothing here ever leaves it. */
export interface Saved {
  found: LieId[];
  doorOpened: boolean;
  /** Seconds spent in control. */
  time: number;
  hints: string[];
  settings: Partial<Settings>;
}

const KEY = 'town.v1';
type Box = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

/** Storage may be blocked. Then the town simply forgets. */
export const safeBox = (kind: 'localStorage' | 'sessionStorage'): Box | null => {
  try {
    const box = globalThis[kind];
    box.getItem(KEY);
    return box;
  } catch {
    return null;
  }
};

const empty = (): Saved => ({ found: [], doorOpened: false, time: 0, hints: [], settings: {} });
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

/** Believes nothing it reads. */
export const parseSaved = (text: string | null): Saved => {
  const out = empty();
  let raw: Record<string, unknown>;
  try {
    const v: unknown = JSON.parse(text ?? 'null');
    if (!v || typeof v !== 'object') return out;
    raw = v as Record<string, unknown>;
  } catch {
    return out;
  }
  // In the order they were found, each once.
  out.found = [...new Set(list(raw['found']))].filter((id): id is LieId => LIE_IDS.includes(id as LieId));
  out.doorOpened = raw['doorOpened'] === true;
  const time = raw['time'];
  if (typeof time === 'number' && Number.isFinite(time) && time > 0) out.time = Math.min(time, 1e6);
  out.hints = list(raw['hints']).filter((h): h is string => typeof h === 'string' && h.length < 20);
  const s = (raw['settings'] ?? {}) as Record<string, unknown>;
  if (s && typeof s === 'object') {
    if (typeof s['sound'] === 'boolean') out.settings.sound = s['sound'];
    if (typeof s['calm'] === 'boolean') out.settings.calm = s['calm'];
    const tier = s['tier'];
    if (tier === 'auto' || tier === 'low' || tier === 'medium' || tier === 'high') out.settings.tier = tier;
  }
  return out;
};

/** One shared memory for the title (before 3D exists) and the town. */
export class Memory {
  readonly data: Saved;
  private readonly box: Box | null;
  constructor(box: Box | null = safeBox('localStorage')) {
    this.box = box;
    let text: string | null = null;
    try {
      text = box?.getItem(KEY) ?? null;
    } catch {
      // Blocked: start empty.
    }
    this.data = parseSaved(text);
  }
  save(patch: Partial<Saved> = {}): void {
    Object.assign(this.data, patch);
    try {
      this.box?.setItem(KEY, JSON.stringify(this.data));
    } catch {
      // Full or blocked: the town works, it only forgets.
    }
  }
  /** "Start again": forget the walk, keep the settings. */
  restart(): void {
    this.save({ found: [], doorOpened: false, time: 0, hints: [] });
  }
}
