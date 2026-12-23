import { KEYS, MENU } from '../../content/copy.ts';
import { el } from './dom.ts';

export type KeyId = 'walk' | 'look' | 'raise';
export interface KeySense {
  time: number;
  walked: number;
  looked: number;
  raised: number;
  touch: boolean;
}
const IDS = ['walk', 'look', 'raise'] as const;
/** The card leaves by itself after this many seconds. */
const LONG = 24;

/** Pictures of the keys and what they do. The menu shows the same list. */
export const keyList = (touch: boolean): { root: HTMLUListElement; rows: Record<KeyId, HTMLLIElement> } => {
  const words = touch ? KEYS.touch : KEYS.keyboard;
  const row = (id: KeyId): HTMLLIElement => {
    const { caps, name, does } = words[id];
    // Four keys are drawn the way they lie on the keyboard: one above three.
    const shape = caps.length === 4 ? 'span.caps.cross' : 'span.caps';
    return el(
      'li',
      {},
      el(shape, { 'aria-hidden': 'true' }, ...caps.map((c) => el('kbd', {}, c))),
      el('span.sr', {}, `${name}: `),
      el('span', {}, does),
    );
  };
  const rows = { walk: row('walk'), look: row('look'), raise: row('raise') };
  return { root: el('ul.keys', {}, rows.walk, rows.look, rows.raise), rows };
};

/** The short lesson at the start. A line dims once it was tried, and the card goes when all were, or after a while. */
export class KeysCard {
  readonly root = el('section.keys-card', { 'aria-label': MENU.keys });
  private rows: Record<KeyId, HTMLLIElement> | null = null;
  private touch: boolean | null = null;
  private left = 0;
  over: boolean;

  constructor(over: boolean) {
    this.over = over;
  }

  again(): void {
    this.over = false;
    this.left = 0;
  }

  /** True in the frame in which the lesson ends. */
  update(dt: number, s: Readonly<KeySense>): boolean {
    if (this.over) return false;
    if (s.touch !== this.touch) {
      this.touch = s.touch;
      const list = keyList(s.touch);
      this.rows = list.rows;
      this.root.replaceChildren(list.root);
    }
    const did: Record<KeyId, boolean> = { walk: s.walked > 1.5, look: s.looked > 0.35, raise: s.raised > 0.35 };
    for (const id of IDS) this.rows?.[id].classList.toggle('did', did[id]);
    this.root.classList.toggle('on', s.time > 0.3);
    // A moment to see the last line dim
    this.left = did.walk && did.look && did.raise ? this.left + dt : 0;
    if (this.left < 0.9 && s.time < LONG) return false;
    this.over = true;
    this.hide();
    return true;
  }

  hide(): void {
    this.root.classList.remove('on');
  }
}
