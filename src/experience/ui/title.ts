import { FALLBACK, TITLE } from '../../content/copy.ts';
import { parseDevFlags } from '../../shared/dev.ts';
import { memory } from '../memory.ts';
import { prefs } from '../prefs.ts';
import { el } from './dom.ts';

/** The first second. The words are already in index.html; this makes the light move. It must never import three.js. */
const BURN = 0.95;
let onStart: ((byKey: boolean) => void) | null = null;
let root: HTMLElement | null = null;
let button: HTMLButtonElement | null = null;
let progress = 0;

const showReady = (): void => {
  if (!button || !onStart) return;
  button.disabled = false;
  button.classList.add('ready');
  button.textContent = TITLE.start;
  root?.classList.add('street');
};

export const title = {
  /** 0 the name lies .. 1 it is true. The street behind the words follows it. */
  truth: 0,
  /** 0..1 while the street loads. */
  progress(p: number): void {
    progress = Math.max(progress, p);
    button?.style.setProperty('--p', progress.toFixed(3));
  },
  /** The first part of the street is ready. The callback runs at the click, before the words have burned away. */
  arm(start: (byKey: boolean) => void): void {
    onStart = start;
    showReady();
  },
  /** Straight into the street, for tests and links. */
  drop(): void {
    root?.remove();
    root = null;
  },
};

const problem = (): void => {
  if (!root || !button) return;
  button.replaceWith(el('p.title-problem', { role: 'alert' }, FALLBACK.noWebgl), el('a.title-instead', { href: '/text/' }, TITLE.text));
  button = null;
};

export const mountTitle = (): void => {
  root = document.querySelector<HTMLElement>('#title');
  if (!root) return;
  if (parseDevFlags(location.search).shot) {
    title.drop();
    return;
  }
  const page = root;
  // /#room opens the last room at once. The town loads behind it.
  if (location.hash === '#room') {
    page.setAttribute('inert', '');
    void import('./room.ts').then(({ Room }) =>
      new Room({
        visit: () => ({ found: memory.data.found, seconds: memory.data.time }),
        back: () => page.removeAttribute('inert'),
      }).open(),
    );
  }
  button = page.querySelector<HTMLButtonElement>('.title-start');
  const words = page.querySelector<HTMLElement>('.title-words');
  const sound = page.querySelector<HTMLButtonElement>('.title-sound');

  const showSound = () => {
    if (sound) sound.textContent = prefs.get().sound ? TITLE.soundOn : TITLE.soundOff;
  };
  sound?.addEventListener('click', () => prefs.set({ sound: !prefs.get().sound }));
  const offPrefs = prefs.subscribe(showSound);
  showSound();

  // The light: follows the pointer with a small delay, or wanders when there is none.
  let px = 0;
  let py = 0;
  let pointer = false;
  let x = innerWidth * 0.3;
  let y = innerHeight * 0.45;
  const listening = new AbortController();
  const follow = (e: PointerEvent) => {
    // A finger only taps here, the light keeps drifting.
    if (e.pointerType === 'touch') return;
    px = e.clientX;
    py = e.clientY;
    pointer = true;
  };
  addEventListener('pointermove', follow, { signal: listening.signal, passive: true });

  let burning = -1;
  const born = performance.now();
  let grown = 0;
  let still = 0;
  let last = performance.now();
  // The one loop outside the engine: the engine does not exist yet. It ends with the title.
  const frame = (now: number) => {
    if (!root) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const { calm } = prefs.get();
    const box = words?.getBoundingClientRect();
    if (box && burning < 0) {
      let tx = px;
      let ty = py;
      if (!pointer) {
        // Resting at the beginning of the words. In calm mode it stands still.
        tx = box.left + box.width * (calm ? 0.35 : 0.1 + 0.07 * Math.sin(now / 1300));
        ty = box.top + box.height * (calm ? 0.5 : 0.06 + 0.04 * Math.sin(now / 900));
      }
      // A light that rests grows, until the whole name is true. That is the one move of the town, already here.
      const speed = Math.hypot(tx - x, ty - y);
      still = speed < 40 ? still + dt : 0;
      const over = Math.abs(ty - (box.top + box.height / 2)) < box.height;
      // Alone, the light grows and shrinks: first the lie, then the truth, each long enough to read.
      const cycle = ((now - born) % 7000) / 7000;
      const full = pointer ? still > 0.35 && over : calm || (cycle > 0.24 && cycle < 0.7);
      grown += ((full ? 1 : 0) - grown) * (calm ? 1 : 1 - Math.exp(-(full ? 7 : 9) * dt));
      title.truth = grown;
      const small = Math.min(200, Math.max(104, innerWidth * 0.13)) * (pointer ? 1 : 0);
      page.style.setProperty('--r', `${(small + grown * Math.hypot(box.width, box.height)).toFixed(0)}px`);
      const k = calm && !pointer ? 1 : 1 - Math.exp(-(pointer ? 13 : 5) * dt);
      x += (tx - x) * k;
      y += (ty - y) * k;
      page.style.setProperty('--x', `${x.toFixed(1)}px`);
      page.style.setProperty('--y', `${(y + page.scrollTop).toFixed(1)}px`);
      words?.style.setProperty('--wx', `${(x - box.left).toFixed(1)}px`);
      words?.style.setProperty('--wy', `${(y - box.top).toFixed(1)}px`);
    }
    if (burning >= 0) {
      burning += dt / BURN;
      if (burning >= 1) {
        listening.abort();
        offPrefs();
        title.drop();
        return;
      }
      const far = Math.hypot(innerWidth, innerHeight) + 60;
      page.style.setProperty('--burn', `${(burning ** 1.7 * far).toFixed(0)}px`);
      page.style.setProperty('--glow', (1 - burning ** 3).toFixed(2));
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);

  button?.addEventListener('click', (e) => {
    if (burning >= 0 || !onStart) return;
    const at = button?.getBoundingClientRect();
    if (e.detail > 0) {
      page.style.setProperty('--x', `${e.clientX}px`);
      page.style.setProperty('--y', `${e.clientY + page.scrollTop}px`);
    } else if (at) {
      page.style.setProperty('--x', `${at.left + at.width / 2}px`);
      page.style.setProperty('--y', `${at.top + page.scrollTop}px`);
    }
    burning = 0;
    page.classList.add('burn');
    page.style.pointerEvents = 'none';
    page.setAttribute('inert', '');
    onStart(e.detail === 0);
  });
  title.progress(progress);
  showReady();

  const state = document.documentElement;
  const look = () => state.dataset['webgl'] && problem();
  new MutationObserver(look).observe(state, { attributeFilter: ['data-webgl'] });
  look();
};
