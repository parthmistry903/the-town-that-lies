import { FALLBACK, MENU, NOTE, PAGES, type PageLink } from '../../content/copy.ts';
import { FACTS } from '../../content/facts.ts';
import stats from '../../content/townStats.json';
import { LIE_IDS, type LieId } from '../../shared/ids.ts';
import { el, fill, ICON, icon } from './dom.ts';

const round = (n: number): string => (n >= 1000 ? `${Math.round(n / 1000)},000` : String(n));

/** The moon's page speaks about this town itself, and only with measured numbers. */
export const builtText = (id: LieId): string => {
  if (id !== 'moon') return PAGES[id].built;
  const { triangles, kb } = stats as { triangles: number | null; kb: number | null };
  return triangles && kb ? fill(PAGES.moon.built, { triangles: round(triangles), kb: kb.toLocaleString('en') }) : NOTE.moonUnmeasured;
};

export const linkList = (links: readonly PageLink[]): HTMLElement =>
  el('div.links', {}, ...links.map((l) => el('a', { href: l.href, target: '_blank', rel: 'noopener' }, l.label)));

export interface NotebookHooks {
  found(): readonly LieId[];
  /** Opened or closed by hand: the street listens to the keys, or not. */
  held(on: boolean): void;
  /** One page may add something of its own, like the postman's check. */
  extra?(id: LieId): HTMLElement | null;
}

/** A sheet of paper. It comes by itself after a find, or by hand with all nine pages. */
export class Notebook {
  readonly root: HTMLElement;
  /** The page that is open, or null for the list or nothing. */
  page: LieId | null = null;
  isOpen = false;
  byHand = false;
  private readonly hooks: NotebookHooks;
  private back: HTMLElement | null = null;

  constructor(hooks: NotebookHooks) {
    this.hooks = hooks;
    this.root = el('aside.note', { 'aria-label': MENU.notebook, inert: true });
    this.root.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        this.close();
      }
    });
  }

  /** Slides in by itself. Takes no focus and blocks nothing. */
  show(id: LieId): void {
    if (this.byHand) return;
    this.fillPage(id, false);
    this.open(false);
  }

  /** The visitor asked for it: every page, with the focus inside. */
  showAll(): void {
    this.back = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    this.fillList();
    this.open(true);
    this.focusTitle();
  }

  close(): void {
    if (!this.isOpen) return;
    const held = this.byHand;
    const inside = this.root.contains(document.activeElement);
    this.isOpen = this.byHand = false;
    this.page = null;
    this.root.classList.remove('on', 'by-hand');
    this.root.setAttribute('inert', '');
    if (held) this.hooks.held(false);
    if (inside || held)
      (this.back?.isConnected ? this.back : document.querySelector<HTMLElement>('#stage canvas'))?.focus({ preventScroll: true });
    this.back = null;
  }

  private open(byHand: boolean): void {
    this.isOpen = true;
    this.byHand = byHand;
    this.root.removeAttribute('inert');
    this.root.classList.add('on');
    this.root.classList.toggle('by-hand', byHand);
    this.root.scrollTop = 0;
    if (byHand) this.hooks.held(true);
  }

  private focusTitle(): void {
    this.root.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true });
  }

  private closeButton(): HTMLElement {
    const b = el('button.x', { type: 'button', 'aria-label': NOTE.close }, icon(ICON.close, 18));
    b.addEventListener('click', () => this.close());
    return b;
  }

  private fillPage(id: LieId, fromList: boolean): void {
    const page = PAGES[id];
    this.page = id;
    const fact = page.fact ? FACTS[page.fact] : null;
    const extra = this.hooks.extra?.(id) ?? null;
    let again: HTMLElement | null = null;
    if (fromList) {
      again = el('button.again', { type: 'button' }, NOTE.all);
      again.addEventListener('click', () => {
        this.fillList();
        this.focusTitle();
      });
    }
    this.root.replaceChildren(
      el('h2', { tabindex: '-1' }, page.title),
      el('dl', {}, el('dt', {}, NOTE.looked), el('dd.looked', {}, page.looked), el('dt', {}, NOTE.truth), el('dd.truth', {}, page.truth)),
      el('p', {}, builtText(id)),
      ...(fact ? [el('p.note-fact', {}, el('b', {}, fact.big), el('span', {}, fact.text))] : []),
      ...(extra ? [extra] : []),
      ...(page.links.length > 0 ? [linkList(page.links)] : []),
      ...(again ? [again] : []),
      this.closeButton(),
    );
  }

  private fillList(): void {
    this.page = null;
    const found = this.hooks.found();
    const rows = LIE_IDS.map((id) => {
      if (!found.includes(id)) return el('li', {}, el('span.shut', {}, id === 'moon' ? MENU.moonHint : MENU.notFound));
      const b = el('button', { type: 'button' }, PAGES[id].title);
      b.addEventListener('click', () => {
        this.fillPage(id, true);
        this.root.scrollTop = 0;
        this.focusTitle();
      });
      return el('li', {}, b);
    });
    this.root.replaceChildren(el('h2', { tabindex: '-1' }, MENU.notebook), el('ul.pages', {}, ...rows), this.closeButton());
  }
}

export const privacy = (): HTMLElement => el('p.privacy', {}, FALLBACK.privacy);
