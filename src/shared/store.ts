export interface Store<T extends object> {
  get(): Readonly<T>;
  /** Merges the patch. Subscribers run only when a value really changed. */
  set(patch: Partial<T>): void;
  subscribe(fn: (now: Readonly<T>, before: Readonly<T>) => void): () => void;
}

export const createStore = <T extends object>(initial: T): Store<T> => {
  let state: T = { ...initial };
  const subs = new Set<(now: Readonly<T>, before: Readonly<T>) => void>();
  return {
    get: () => state,
    set(patch) {
      const keys = Object.keys(patch) as (keyof T)[];
      if (!keys.some((k) => !Object.is(state[k], patch[k]))) return;
      const before = state;
      state = { ...state, ...patch };
      for (const fn of [...subs]) fn(state, before);
    },
    subscribe(fn) {
      subs.add(fn);
      return () => {
        subs.delete(fn);
      };
    },
  };
};
