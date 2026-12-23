import { MENU, PLACES, TITLE } from '../../content/copy.ts';
import { LINKS } from '../../content/facts.ts';
import type { Settings } from '../../shared/api.ts';
import { LIE_IDS, LIE_PLACE, type LieId, PLACE_IDS, type PlaceId } from '../../shared/ids.ts';
import { prefs } from '../prefs.ts';
import { el, ICON, icon } from './dom.ts';
import { keyList } from './keys.ts';
import { privacy } from './notebook.ts';

export interface MenuHooks {
  found(): readonly LieId[];
  go(place: PlaceId): void;
  restart(): void;
  held(on: boolean): void;
}

/** Places, settings, and the way out. A real dialog: Escape closes it and the focus stays inside. */
export class Menu {
  readonly root: HTMLDialogElement;
  private readonly hooks: MenuHooks;
  private sure = false;
  private shown = false;

  constructor(hooks: MenuHooks) {
    this.hooks = hooks;
    this.root = el('dialog.menu', { 'aria-label': MENU.open });
    // Escape. The browser's own "close" event comes later, when somebody may already be back on the menu button.
    this.root.addEventListener('cancel', (e) => {
      e.preventDefault();
      this.close();
    });
    this.root.addEventListener('close', () => this.gone());
    // A click on the dark around it closes it too.
    this.root.addEventListener('click', (e) => e.target === this.root && this.close());
  }

  get isOpen(): boolean {
    return this.root.open;
  }

  open(): void {
    if (this.root.open) return;
    this.draw();
    this.root.showModal();
    this.shown = true;
    this.hooks.held(true);
  }
  close(): void {
    if (this.root.open) this.root.close();
    this.gone();
  }

  /** Once per closing, whoever closed it. A late event must not touch a menu that is open again. */
  private gone(): void {
    if (!this.shown || this.root.open) return;
    this.shown = false;
    this.sure = false;
    this.hooks.held(false);
  }

  private draw(): void {
    const { hooks } = this;
    const found = hooks.found();
    const go = (id: PlaceId) => {
      this.close();
      hooks.go(id);
    };
    const place = (id: PlaceId) => {
      const lies = LIE_IDS.filter((l) => LIE_PLACE[l] === id);
      const marks = el('span.marks', { 'aria-hidden': 'true' }, ...lies.map((l) => el(found.includes(l) ? 'i.lit' : 'i')));
      const n = lies.filter((l) => found.includes(l)).length;
      const b = el('button', { type: 'button' }, PLACES[id], marks, lies.length > 0 && el('span.sr', {}, `, ${n} of ${lies.length} found`));
      b.addEventListener('click', () => go(id));
      return el('li', {}, b);
    };

    const toggle = (key: 'sound' | 'calm', label: string) => {
      const box = el('input', { type: 'checkbox', role: 'switch', checked: prefs.get()[key] });
      box.addEventListener('change', () => prefs.set({ [key]: box.checked }));
      return el('label.row', {}, label, box);
    };
    const tiers: readonly [Settings['tier'], string][] = [
      ['auto', MENU.qualityAuto],
      ['low', MENU.qualityLow],
      ['medium', MENU.qualityMedium],
      ['high', MENU.qualityHigh],
    ];
    const quality = el('select', {}, ...tiers.map(([v, t]) => el('option', { value: v, selected: prefs.get().tier === v }, t)));
    quality.addEventListener('change', () => prefs.set({ tier: quality.value as Settings['tier'] }));

    const last = el('button.primary', { type: 'button' }, MENU.goDoor);
    last.addEventListener('click', () => go('door'));

    const restart = el('button.plain', { type: 'button' }, MENU.restart);
    restart.addEventListener('click', () => {
      // Asked once: the second press does it.
      if (!this.sure) {
        this.sure = true;
        restart.textContent = MENU.restartSure;
        return;
      }
      this.close();
      hooks.restart();
    });

    const x = el('button.x', { type: 'button', 'aria-label': MENU.close }, icon(ICON.close, 18));
    x.addEventListener('click', () => this.close());

    this.root.replaceChildren(
      el(
        'div.menu-sheet',
        {},
        el('h2', {}, MENU.map),
        el('ul.places', {}, ...PLACE_IDS.filter((id) => id !== 'door').map(place)),
        last,
        el('h2', {}, MENU.keys),
        keyList(matchMedia('(pointer: coarse)').matches).root,
        el('h2', {}, MENU.settings),
        toggle('sound', MENU.sound),
        toggle('calm', MENU.calm),
        el('label.row', {}, MENU.quality, quality),
        el('div.links', {}, restart, el('a', { href: '/text/' }, TITLE.text), el('a', { href: LINKS.portfolio }, TITLE.portfolio)),
        privacy(),
        x,
      ),
    );
  }
}
