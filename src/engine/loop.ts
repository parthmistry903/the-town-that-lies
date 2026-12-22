import type { Frame } from '../shared/api.ts';

export const MAX_DT = 0.05;
const ROOM_INTERVAL = 0.1;

interface LoopOptions {
  /** ms is the time since the last drawn frame, for the quality governor. */
  frame(f: Frame, ms: number): void;
  /** True while the HTML room covers the street. */
  idle(): boolean;
  /** Seconds to freeze the clock at, or null. */
  frozen: number | null;
}

/** The only requestAnimationFrame of the project. Stops while the tab is hidden. */
export const startLoop = ({ frame, idle, frozen }: LoopOptions): void => {
  const f: Frame = { dt: 0, t: frozen ?? 0 };
  let last = 0;
  let handle = 0;
  const tick = (now: number) => {
    handle = requestAnimationFrame(tick);
    const gap = last === 0 ? 1 / 60 : (now - last) / 1000;
    if (idle() && gap < ROOM_INTERVAL) return;
    last = now;
    if (frozen === null) {
      f.dt = Math.min(MAX_DT, gap);
      f.t += f.dt;
    }
    frame(f, gap * 1000);
  };
  const wake = () => {
    cancelAnimationFrame(handle);
    last = 0;
    if (!document.hidden) handle = requestAnimationFrame(tick);
  };
  document.addEventListener('visibilitychange', wake);
  wake();
};
