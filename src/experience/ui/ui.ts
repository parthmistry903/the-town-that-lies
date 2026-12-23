import { ARRIVE, DOOR, HINTS, MENU, PLACES, REVEALED, SPOKEN } from '../../content/copy.ts';
import { LINKS } from '../../content/facts.ts';
import { LIE_COUNT, type LieId, type PlaceId } from '../../shared/ids.ts';
import { prefs } from '../prefs.ts';
import { Captions, type HintSense, Hints } from './captions.ts';
import { el, fill, ICON, icon } from './dom.ts';
import { KeysCard } from './keys.ts';
import { Menu } from './menu.ts';
import { Notebook } from './notebook.ts';

export interface UiHooks {
  found(): readonly LieId[];
  go(place: PlaceId): void;
  restart(): void;
  /** False while a panel has the focus. */
  street(on: boolean): void;
  remember(hints: string[]): void;
  extra?(id: LieId): HTMLElement | null;
}

export interface UiSense extends HintSense {
  touch: boolean;
  /** Started with the keyboard, and no pointer has moved since. */
  keys: boolean;
}

const ROUND = 2 * Math.PI * 38;
/** The note comes a little after the find, so the change itself is seen first. */
const NOTE_DELAY = 0.9;
const NOTE_WALK = 4;

/** Everything on top of the picture. Plain HTML at the edges, gone when it is not needed. */
export class TownUi {
  readonly notebook: Notebook;
  readonly menu: Menu;
  readonly captions = new Captions();
  private readonly hints: Hints;
  private readonly keys: KeysCard;
  private readonly hooks: UiHooks;
  private readonly root: HTMLElement;
  private readonly line = el('p.caption-text', { role: 'status', 'aria-live': 'polite' });
  private readonly hint = el('p.caption-hint', { role: 'status', 'aria-live': 'polite' });
  private readonly count = el('span.hud-count', { 'aria-hidden': 'true' });
  private readonly bookButton: HTMLButtonElement;
  private readonly soundButton: HTMLButtonElement;
  private readonly ringNode: SVGSVGElement;
  private readonly arc: SVGCircleElement;
  private readonly canvas: HTMLCanvasElement;
  private shownLine: string | null = null;
  private shownHint: string | null = null;
  private coming: { id: LieId; wait: number } | null = null;
  private noteAt = 0;
  private walked = 0;
  private told = false;

  constructor(parent: HTMLElement, canvas: HTMLCanvasElement, doneHints: readonly string[], hooks: UiHooks) {
    this.hooks = hooks;
    this.canvas = canvas;
    this.hints = new Hints(doneHints);
    this.keys = new KeysCard(doneHints.includes('keys'));
    const held = () => hooks.street(!this.menu.isOpen && !this.notebook.byHand);
    this.notebook = new Notebook({ found: hooks.found, go: hooks.go, held, ...(hooks.extra ? { extra: hooks.extra } : {}) });
    this.menu = new Menu({
      found: hooks.found,
      go: hooks.go,
      restart: hooks.restart,
      held: () => {
        held();
        if (!this.menu.isOpen) canvas.focus({ preventScroll: true });
      },
    });

    this.bookButton = el('button', { type: 'button' }, icon(ICON.book), this.count);
    this.bookButton.addEventListener('click', () => {
      if (this.notebook.byHand) this.notebook.close();
      else this.notebook.showAll();
    });
    this.soundButton = el('button', { type: 'button' });
    this.soundButton.addEventListener('click', () => prefs.set({ sound: !prefs.get().sound }));
    const menuButton = el('button', { type: 'button', 'aria-label': MENU.open, 'aria-haspopup': 'dialog' }, icon(ICON.menu));
    menuButton.addEventListener('click', () => {
      this.notebook.close();
      this.menu.open();
    });

    const ns = 'http://www.w3.org/2000/svg';
    this.ringNode = document.createElementNS(ns, 'svg');
    this.ringNode.setAttribute('class', 'ring');
    this.ringNode.setAttribute('viewBox', '0 0 84 84');
    this.ringNode.setAttribute('aria-hidden', 'true');
    const circle = (name: string) => {
      const c = document.createElementNS(ns, 'circle');
      c.setAttribute('cx', '42');
      c.setAttribute('cy', '42');
      c.setAttribute('r', '38');
      c.setAttribute('class', name);
      this.ringNode.append(c);
      return c;
    };
    circle('ring-bed');
    this.arc = circle('ring-arc');
    this.arc.style.strokeDasharray = `${ROUND}`;

    this.root = el(
      'div.hud',
      { inert: true },
      el('nav.hud-name', {}, el('a', { href: LINKS.portfolio }, 'Parth Mistry')),
      el('div.hud-buttons', {}, this.bookButton, this.soundButton, menuButton),
      this.ringNode,
      this.keys.root,
      el('div.caption', {}, this.hint, this.line),
      this.notebook.root,
    );
    parent.append(this.root, this.menu.root);

    const sound = () => {
      const { sound: on } = prefs.get();
      this.soundButton.replaceChildren(icon(on ? ICON.sound : ICON.mute));
      this.soundButton.setAttribute('aria-label', MENU.sound);
      this.soundButton.setAttribute('aria-pressed', String(on));
    };
    prefs.subscribe(sound);
    sound();
    this.recount(false);
    this.describe(null);
  }

  show(on: boolean): void {
    this.root.classList.remove('quiet');
    this.root.classList.toggle('on', on);
    this.root.toggleAttribute('inert', !on);
    if (!on) {
      this.notebook.close();
      this.menu.close();
      this.ring(0, 0, 0);
    }
  }

  arrive(id: PlaceId | null): void {
    this.describe(id);
    if (id) this.captions.say(ARRIVE[id], 'arrive');
  }

  found(id: LieId): void {
    // After the very first find, the hint how to walk must come soon.
    this.captions.say(REVEALED[id], 'found', id === 'sign' ? 2.8 : undefined);
    this.recount(true);
    this.coming = { id, wait: NOTE_DELAY };
  }

  door(line: keyof typeof DOOR): void {
    this.captions.say(DOOR[line], 'door');
  }

  /** Position in CSS pixels. progress 0 hides it. */
  ring(x: number, y: number, progress: number): void {
    const on = progress > 0.02;
    this.ringNode.classList.toggle('on', on);
    if (!on) return;
    this.ringNode.style.translate = `${x.toFixed(1)}px ${y.toFixed(1)}px`;
    this.arc.style.strokeDashoffset = `${(ROUND * (1 - progress)).toFixed(1)}`;
  }

  recount(isNew: boolean): void {
    const n = this.hooks.found().length;
    this.count.textContent = `${n} / ${LIE_COUNT}`;
    this.bookButton.setAttribute('aria-label', fill(SPOKEN.count, { n, total: LIE_COUNT }));
    if (!isNew) return;
    this.bookButton.classList.remove('new');
    void this.bookButton.offsetWidth;
    this.bookButton.classList.add('new');
  }

  /** Start again: nothing found, nothing learned. */
  reset(): void {
    this.hints.done.clear();
    this.keys.again();
    this.captions.clear();
    this.coming = null;
    this.notebook.close();
    this.recount(false);
  }

  update(dt: number, s: Readonly<UiSense>): void {
    this.walked = s.walked;
    this.captions.update(dt);
    if (this.keys.update(dt, s)) this.hints.done.add('keys');
    if (this.hints.update(dt, s) || (this.keys.over && !this.told)) this.hooks.remember([...this.hints.done]);
    this.told = this.keys.over;

    if (this.coming) {
      this.coming.wait -= dt;
      if (this.coming.wait <= 0) {
        this.notebook.show(this.coming.id);
        this.noteAt = s.walked;
        this.coming = null;
      }
    }
    if (
      this.notebook.isOpen &&
      !this.notebook.byHand &&
      this.walked - this.noteAt > NOTE_WALK &&
      !this.notebook.root.contains(document.activeElement)
    )
      this.notebook.close();

    this.write();
    // The two hints that teach a move may stand under a line. The others wait.
    const must = this.hints.now === 'raise' || this.hints.now === 'walk';
    // While the card with the keys is there, it says the same.
    const twice = must && !this.keys.over;
    const hint = twice || (this.captions.text && !must) ? null : this.hintText(s);
    if (hint !== this.shownHint) {
      this.shownHint = hint;
      if (hint) this.hint.textContent = hint;
      this.hint.classList.toggle('on', hint !== null);
    }
  }

  /** The note that came by itself leaves. One that was opened by hand stays. */
  putAway(): void {
    this.coming = null;
    if (!this.notebook.byHand) this.notebook.close();
  }

  /** Nothing but the picture and one line: for the last door. */
  quiet(): void {
    this.keys.hide();
    this.root.classList.add('quiet');
    this.notebook.close();
    this.coming = null;
    this.captions.clear();
    this.ring(0, 0, 0);
    this.shownHint = null;
    this.hint.classList.remove('on');
  }

  /** Puts the current caption on the screen. */
  write(): void {
    const { text } = this.captions;
    if (text !== this.shownLine) {
      this.shownLine = text;
      // The old words stay while they fade out.
      if (text) this.line.textContent = text;
      this.line.classList.toggle('on', text !== null);
    }
  }

  private hintText(s: Readonly<UiSense>): string | null {
    switch (this.hints.now) {
      case 'raise':
        return s.touch ? HINTS.raiseTouch : s.keys ? HINTS.raiseKey : HINTS.raiseMouse;
      case 'walk':
        return s.touch ? HINTS.walkTouch : HINTS.walkMouse;
      case 'lean':
        return HINTS.lean;
      case 'still':
        return HINTS.still;
      default:
        return null;
    }
  }

  private describe(id: PlaceId | null): void {
    const at = id ? ` ${fill(SPOKEN.at, { place: PLACES[id] })} ${ARRIVE[id]}` : '';
    this.canvas.setAttribute('role', 'application');
    this.canvas.setAttribute('aria-label', `${SPOKEN.street}${at}`);
  }
}
