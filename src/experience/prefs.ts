import type { Settings } from '../shared/api.ts';
import { createStore } from '../shared/store.ts';
import { memory } from './memory.ts';

const quiet = (): boolean => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** The visitor's choices. They exist from the first second, long before the 3D part. */
export const prefs = createStore<Settings>({ sound: true, calm: quiet(), tier: 'auto', ...memory.data.settings });

const apply = (calm: boolean): void => {
  if (typeof document !== 'undefined') document.documentElement.dataset['calm'] = String(calm);
};
apply(prefs.get().calm);
prefs.subscribe((now) => {
  memory.save({ settings: { ...now } });
  apply(now.calm);
});
