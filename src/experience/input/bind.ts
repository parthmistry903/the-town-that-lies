import { InputCore, isTownKey } from './input.ts';

const TYPING = 'input, textarea, select, [contenteditable]';
const PRESSABLE = 'button, a, summary, input, select, textarea';

const inside = (e: Event, selector: string): boolean => e.target instanceof Element && e.target.closest(selector) !== null;

/** Connects the browser to the input rules. The canvas is the only thing that reacts to the pointer. */
export const bindInput = (canvas: HTMLCanvasElement): { core: InputCore; dispose(): void } => {
  const core = new InputCore();
  const off = new AbortController();
  const on = <K extends keyof WindowEventMap>(type: K, fn: (e: WindowEventMap[K]) => void, passive = true) =>
    window.addEventListener(type, fn, { signal: off.signal, passive });
  const onCanvas = <K extends keyof HTMLElementEventMap>(type: K, fn: (e: HTMLElementEventMap[K]) => void, passive = true) =>
    canvas.addEventListener(type, fn, { signal: off.signal, passive });

  const size = () => core.resize(window.innerWidth, window.innerHeight);
  size();
  on('resize', size);

  on(
    'keydown',
    (e) => {
      // Shortcuts belong to the browser. On a Mac, keys held with Cmd never send their "up".
      if (e.metaKey || e.ctrlKey || e.altKey) return core.releaseAll();
      if (!isTownKey(e.code) || inside(e, TYPING) || (e.code === 'Space' && inside(e, PRESSABLE))) return;
      if (core.keyDown(e.code) && !e.code.startsWith('Shift')) e.preventDefault();
    },
    false,
  );
  on('keyup', (e) => core.keyUp(e.code));
  on('blur', () => core.releaseAll());
  document.addEventListener('visibilitychange', () => document.hidden && core.releaseAll(), { signal: off.signal });

  onCanvas(
    'wheel',
    (e) => {
      if (e.ctrlKey) return; // pinch to zoom
      e.preventDefault();
      if (Math.abs(e.deltaY) >= Math.abs(e.deltaX)) core.wheel(e.deltaY, e.deltaMode);
    },
    false,
  );
  onCanvas('pointerdown', (e) => {
    const touch = e.pointerType !== 'mouse';
    core.pointerDown(e.pointerId, e.clientX, e.clientY, performance.now(), touch, e.button);
    canvas.focus({ preventScroll: true });
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      // A pointer that is already gone cannot be captured. Nothing is lost.
    }
  });
  on('pointermove', (e) => core.pointerMove(e.pointerId, e.clientX, e.clientY, performance.now(), e.pointerType !== 'mouse'));
  const up = (e: PointerEvent) => core.pointerUp(e.pointerId, performance.now(), e.pointerType !== 'mouse');
  on('pointerup', up);
  on('pointercancel', up);

  // Holding must never select, magnify, drag or open a menu. Safari needs the touch events too.
  for (const type of ['contextmenu', 'dragstart', 'selectstart', 'touchstart', 'touchmove'] as const) {
    onCanvas(type, (e) => e.cancelable && e.preventDefault(), false);
  }
  return { core, dispose: () => off.abort() };
};
