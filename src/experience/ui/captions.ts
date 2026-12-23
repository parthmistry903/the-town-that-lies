/** Which line is on screen. One at a time; a found line beats an arrival line. No browser in here. */
export type LineKind = 'arrive' | 'found' | 'door';
const RANK: Readonly<Record<LineKind, number>> = { arrive: 0, found: 1, door: 2 };

export const readingTime = (text: string): number => Math.max(2.6, 1.3 + text.length * 0.062);

interface Line {
  text: string;
  kind: LineKind;
  left: number;
}

export class Captions {
  /** The text to show now, or null. */
  text: string | null = null;
  private now: Line | null = null;
  private next: Line | null = null;

  say(text: string, kind: LineKind, seconds = readingTime(text)): void {
    const line = { text, kind, left: seconds };
    if (!this.now || RANK[kind] >= RANK[this.now.kind]) {
      // Two lies found quickly: the first line gets its minimum time.
      if (this.now && kind === this.now.kind && kind === 'found' && this.now.left > readingTime(this.now.text) - 1.6) {
        this.next = line;
        return;
      }
      this.show(line);
      if (this.next && RANK[this.next.kind] <= RANK[kind]) this.next = null;
    } else this.next = line;
  }

  update(dt: number): void {
    if (!this.now) return;
    this.now.left -= dt;
    if (this.now.left > 0) return;
    this.show(this.next);
    this.next = null;
  }

  clear(): void {
    this.next = null;
    this.show(null);
  }

  private show(line: Line | null): void {
    this.now = line;
    this.text = line?.text ?? null;
  }
}

export type HintId = 'raise' | 'walk' | 'lean' | 'still';
export interface HintSense {
  /** Seconds in control. */
  time: number;
  /** Seconds the lantern has been up, in all. */
  raised: number;
  walked: number;
  /** Seconds the camera keys were used. */
  looked: number;
  found: number;
  /** 0..1, how strongly the flame leans. */
  pull: number;
  atDoor: boolean;
}

/** Teaches one thing at a time and never repeats itself. */
export class Hints {
  readonly done: Set<string>;
  now: HintId | null = null;
  private shown = 0;

  constructor(done: readonly string[]) {
    this.done = new Set(done);
  }

  /** Returns true when a hint was finished and should be remembered. */
  update(dt: number, s: Readonly<HintSense>): boolean {
    const before = this.done.size;
    if (s.raised > 0.35) this.done.add('raise');
    if (s.walked > 3) this.done.add('walk');
    let want: HintId | null = null;
    if (s.atDoor && !this.done.has('still')) want = 'still';
    else if (!this.done.has('raise')) want = s.time > 0.4 ? 'raise' : null;
    // Walking is taught after the sign, or when nothing happens for a while.
    else if (!this.done.has('walk')) want = s.found > 0 || s.raised > 4 || s.time > 14 ? 'walk' : null;
    else if (!this.done.has('lean') && s.pull > 0.25 && s.found < 3) want = 'lean';
    if (want !== this.now) {
      this.now = want;
      this.shown = 0;
    } else if (want === 'lean' || want === 'still') {
      this.shown += dt;
      if (this.shown > 5) {
        this.done.add(want);
        this.now = null;
      }
    }
    return this.done.size !== before;
  }
}
