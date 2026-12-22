import { LIE_IDS, LIE_PLACE, type LieId, type PlaceId } from '../../shared/ids.ts';
import { MOON_ANGLE } from '../../shared/layout.ts';
import { TIME } from '../../shared/tokens.ts';

export const FIND = { mask: 0.6, drain: 2, focusEvery: 0.05 } as const;

export interface FinderEvents {
  focus(id: LieId | null, progress: number): void;
  found(id: LieId, count: number): void;
  doorTested(): void;
}

/** What the beam touches in this frame. */
export interface Sight {
  place: PlaceId | null;
  /** 0..1, how well the beam covers this lie's focus point. */
  reveal(id: Exclude<LieId, 'moon'>): number;
  /** Degrees between the beam and the moon. Infinity while the lantern is down. */
  moonAngle: number;
  /** 0..1 for the last door. */
  door: number;
}

/** Holding the light on something long enough finds it. No browser, no 3D. */
export class Finder {
  private readonly events: FinderEvents;
  private readonly done = new Set<LieId>();
  private readonly fill = new Map<LieId, number>();
  private doorFill = 0;
  private doorDone = false;
  private focused: LieId | null = null;
  private sinceFocus = 0;

  constructor(events: FinderEvents, found: readonly LieId[] = []) {
    this.events = events;
    this.reset(found);
  }

  /** How long the beam has rested on the door, 0..1. */
  get doorProgress(): number {
    return this.doorFill;
  }

  reset(found: readonly LieId[] = []): void {
    this.done.clear();
    for (const id of found) this.done.add(id);
    this.fill.clear();
    this.rearmDoor();
    if (this.focused) {
      this.focused = null;
      this.events.focus(null, 0);
    }
  }

  /** The door can be tried again after coming back outside. */
  rearmDoor(): void {
    this.doorFill = 0;
    this.doorDone = false;
  }

  update(dt: number, sight: Sight): void {
    let lit: LieId | null = null;
    let best = -1;
    for (const id of LIE_IDS) {
      if (this.done.has(id)) continue;
      const here = id === 'moon' || LIE_PLACE[id] === sight.place;
      const on = here && (id === 'moon' ? sight.moonAngle < MOON_ANGLE : sight.reveal(id) >= FIND.mask);
      const before = this.fill.get(id) ?? 0;
      if (!on && before === 0) continue;
      const now = Math.min(1, Math.max(0, before + (on ? dt : -dt * FIND.drain) / TIME.hold));
      this.fill.set(id, now);
      if (on && now > best) {
        best = now;
        lit = id;
      }
    }

    this.sinceFocus += dt;
    if (lit !== this.focused || (lit && (best >= 1 || this.sinceFocus >= FIND.focusEvery))) {
      this.focused = lit;
      this.sinceFocus = 0;
      this.events.focus(lit, lit ? best : 0);
    }
    if (lit && best >= 1) {
      this.done.add(lit);
      this.fill.delete(lit);
      this.focused = null;
      this.events.found(lit, this.done.size);
      this.events.focus(null, 0);
    }

    if (this.doorDone) return;
    const onDoor = sight.place === 'door' && sight.door >= FIND.mask;
    this.doorFill = Math.min(1, Math.max(0, this.doorFill + (onDoor ? dt : -dt * FIND.drain) / TIME.hold));
    if (this.doorFill >= 1) {
      this.doorDone = true;
      this.events.doorTested();
    }
  }
}
