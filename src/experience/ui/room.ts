import { MENU, PLACES, ROOM } from '../../content/copy.ts';
import { FACTS, type FactId, LIMITS, LINKS } from '../../content/facts.ts';
import { LIE_COUNT, LIE_IDS, LIE_PLACE, type LieId, PLACE_IDS } from '../../shared/ids.ts';
import { el, fill, lower, minutes } from './dom.ts';

/** The last room: everything a recruiter needs, on one page. No three.js, so /#room works without the town. */
export interface Visit {
  found: readonly LieId[];
  seconds: number;
}

export interface RoomHooks {
  visit(): Visit;
  back(): void;
}

const HASH = '#room';
/** Other visitors' numbers appear only when they mean something. */
const ENOUGH = 50;

const facts = (ids: readonly FactId[]): HTMLElement =>
  el('ul.results', {}, ...ids.map((id) => el('li', {}, el('strong', {}, FACTS[id].big), ` ${FACTS[id].text}.`)));
const links = (list: readonly (readonly [string, string])[]): HTMLElement =>
  el(
    'p.links',
    {},
    ...list.map(([label, href]) => el('a', { href, ...(href.startsWith('http') ? { target: '_blank', rel: 'noopener' } : {}) }, label)),
  );

/** Where something is still hidden, in walking order. */
const hiding = (found: readonly LieId[]): string => {
  const list = PLACE_IDS.flatMap((place) => {
    const all = LIE_IDS.filter((id) => LIE_PLACE[id] === place);
    const left = all.filter((id) => !found.includes(id)).length;
    if (left === 0) return [];
    const name = lower(PLACES[place]);
    return [left < all.length ? fill(ROOM.second, { place: name }) : name];
  });
  if (!found.includes('moon')) list.push(lower(MENU.moonHint));
  return list.join(', ');
};

const others = async (): Promise<string | null> => {
  try {
    const r = await fetch('/api/stats', { signal: AbortSignal.timeout(4000) });
    if (!r.ok) return null;
    const s = (await r.json()) as { visits?: unknown; found?: Record<string, unknown> };
    const visits = Number(s.visits);
    const moon = Number(s.found?.['moon']);
    if (!(visits >= ENOUGH) || !(moon >= 0) || moon > visits) return null;
    return fill(ROOM.others, { percent: Math.round((moon / visits) * 100) });
  } catch {
    return null;
  }
};

export class Room {
  private root: HTMLElement | null = null;
  private readonly hooks: RoomHooks;
  private pushed = false;
  private readonly onPop = () => {
    if (this.root && location.hash !== HASH) this.leave();
  };

  constructor(hooks: RoomHooks) {
    this.hooks = hooks;
  }

  static wanted(): boolean {
    return location.hash === HASH;
  }

  open(): void {
    if (this.root) return;
    // The browser's Back button leaves the room, as on any page.
    if (location.hash !== HASH) {
      history.pushState(null, '', HASH);
      this.pushed = true;
    }
    addEventListener('popstate', this.onPop);
    const { found, seconds } = this.hooks.visit();
    const n = found.length;

    const copyButton = el('button.plain', { type: 'button' }, ROOM.copy);
    const said = el('span', { role: 'status' });
    copyButton.addEventListener('click', async () => {
      const text = `${fill(ROOM.share, { n, total: LIE_COUNT })} ${location.origin}/`;
      try {
        await navigator.clipboard.writeText(text);
        said.textContent = ROOM.copied;
      } catch {
        said.textContent = `${ROOM.resultCopyFailed} ${text}`;
      }
    });
    const backButton = el('button.primary', { type: 'button' }, ROOM.back);
    backButton.addEventListener('click', () => this.close());
    const crowd = el('p', { hidden: true });
    void others().then((line) => {
      if (!line) return;
      crowd.textContent = line;
      crowd.hidden = false;
    });

    const visit = el(
      'section',
      { 'aria-labelledby': 'room-visit' },
      el('h2', { id: 'room-visit' }, ROOM.visitHeading),
      el(
        'p',
        {},
        fill(ROOM.visit, { n, total: LIE_COUNT, time: minutes(seconds) }),
        n === LIE_COUNT && ` ${fill(ROOM.allFound, { total: LIE_COUNT })}`,
      ),
      n < LIE_COUNT && el('p', {}, fill(ROOM.missing, { places: hiding(found) })),
      crowd,
      el('p.copy', {}, copyButton, said),
    );
    const title = el('h1', { tabindex: '-1' }, ROOM.title);
    this.root = el(
      'main.room',
      {},
      el(
        'div.room-page',
        {},
        title,
        el('p.lead', {}, ROOM.intro),
        links([
          [ROOM.portfolio, LINKS.portfolio],
          [ROOM.resume, LINKS.resume],
          [ROOM.github, LINKS.github],
          [ROOM.linkedin, LINKS.linkedin],
          [ROOM.email, LINKS.email],
        ]),
        el(
          'section',
          { 'aria-labelledby': 'room-built' },
          el('h2', { id: 'room-built' }, ROOM.builtHeading),
          el('h3', {}, 'Pramaan'),
          el('p', {}, ROOM.pramaan),
          facts(['titleDefects', 'onePayment']),
          links([
            [ROOM.story, LINKS.pramaanStory],
            [ROOM.demo, LINKS.pramaanDemo],
            [ROOM.code, LINKS.pramaanCode],
          ]),
          el('h3', {}, 'Inference'),
          el('p', {}, ROOM.inference),
          facts(['hiddenWords', 'falseAlarms', 'copies']),
          links([
            [ROOM.story, LINKS.inferenceStory],
            [ROOM.demo, LINKS.inferenceDemo],
            [ROOM.code, LINKS.inferenceCode],
          ]),
        ),
        el(
          'section',
          { 'aria-labelledby': 'room-limits' },
          el('h2', { id: 'room-limits' }, ROOM.limitsHeading),
          el('ul.results', {}, ...LIMITS.map((l) => el('li', {}, l))),
        ),
        // Somebody who came here directly has not walked, so there is no visit to show.
        seconds > 0 && visit,
        el(
          'section',
          { 'aria-labelledby': 'room-hello' },
          el('h2', { id: 'room-hello' }, ROOM.contactHeading),
          links([
            [ROOM.email, LINKS.email],
            [ROOM.linkedin, LINKS.linkedin],
            [ROOM.github, LINKS.github],
            [ROOM.resume, LINKS.resume],
            [ROOM.portfolio, LINKS.portfolio],
          ]),
        ),
        backButton,
      ),
    );
    this.root.addEventListener('keydown', (e) => e.key === 'Escape' && this.close());
    // The hand is still scrolling from the walk through the door. The page must start at its beginning.
    this.root.style.overflow = 'hidden';
    const page = this.root;
    setTimeout(() => {
      page.style.overflow = '';
    }, 900);
    document.body.append(this.root);
    title.focus({ preventScroll: true });
  }

  close(): void {
    if (!this.root) return;
    if (this.pushed) {
      history.back(); // comes back through popstate
      return;
    }
    history.replaceState(null, '', location.pathname + location.search);
    this.leave();
  }

  private leave(): void {
    removeEventListener('popstate', this.onPop);
    this.pushed = false;
    this.root?.remove();
    this.root = null;
    this.hooks.back();
  }
}
