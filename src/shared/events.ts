import type { LieId, Phase, PlaceId } from './ids.ts';

/** The only channel between modules that do not import each other. */
export interface TownEvents {
  phase: { from: Phase; to: Phase };
  /** The lantern goes up or down. */
  raise: { on: boolean };
  /** The beam rests on an unfound lie. progress runs 0..1 while it is held. id is null when it leaves. */
  focus: { id: LieId | null; progress: number };
  /** A lie was found for the first time. count includes this one. */
  found: { id: LieId; count: number; total: number };
  /** The visitor walked into a place (or out of all places, id null). */
  place: { id: PlaceId | null };
  /** tested = the beam rested on the last door, opening = it swings, entered = the room is open, left = back outside. */
  door: { stage: 'tested' | 'opening' | 'entered' | 'left' };
  /** Start the wireframe wave at this point (the moon). */
  pulse: { x: number; y: number; z: number };
  /** One footstep touched the ground. wet: 0 dry .. 1 puddle. */
  step: { x: number; z: number; speed: number; wet: number };
}

type Handler<T> = (payload: T) => void;

export class Emitter<M extends object> {
  private readonly handlers = new Map<keyof M, Set<Handler<never>>>();

  /** Returns the function that removes the handler. */
  on<K extends keyof M>(type: K, fn: Handler<M[K]>): () => void {
    let set = this.handlers.get(type);
    if (!set) {
      set = new Set();
      this.handlers.set(type, set);
    }
    set.add(fn as Handler<never>);
    return () => {
      this.handlers.get(type)?.delete(fn as Handler<never>);
    };
  }

  emit<K extends keyof M>(type: K, payload: M[K]): void {
    const set = this.handlers.get(type);
    if (!set) return;
    for (const fn of [...set]) (fn as Handler<M[K]>)(payload);
  }
}
