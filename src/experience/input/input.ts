import { clamp } from '../../shared/math.ts';

/** What the visitor wants, once per frame. The same object is reused: read it, do not keep it. */
export interface Intent {
  /** Free walking, in camera space: x right, z towards the viewer. Length 0..1. */
  move: { x: number; z: number };
  /** Guided walking, in metres along the path. Positive is forward. */
  along: number;
  /** Pointer on the screen, -1..1, y up. */
  aim: { x: number; y: number };
  /** Seconds since the pointer last moved. */
  aimMoved: number;
  /** Camera keys: x -1 left .. 1 right, y -1 down .. 1 up. */
  look: { x: number; y: number };
  /** A finger that swipes sideways turns the view, in parts of the widest view. */
  lookBy: number;
  raise: boolean;
  /** Raised with Space, not with a pointer. */
  byKey: boolean;
  run: boolean;
  touch: boolean;
}

export const INPUT = {
  metresPerWheelPixel: 0.0115,
  wheelMaxPerFrame: 140,
  /** 95 % of a wheel tick is walked after 120 ms. */
  wheelLambda: 25,
  metresPerSwipePixel: 0.021,
  /** A swipe over the whole width of the screen turns this many parts of the widest view. */
  turnPerWidth: 2.4,
  tapSlop: 10,
  holdMs: 180,
  /** A finger that was swiping and then rests this long raises the lantern. */
  restMs: 380,
  glideLambda: 3.2,
  glideMax: 5,
  /** The aim sits a little above the finger, so the finger does not cover it. */
  fingerLift: 44,
} as const;

type Key = 'up' | 'down' | 'left' | 'right' | 'lookUp' | 'lookDown' | 'lookLeft' | 'lookRight' | 'run' | 'raise';
const KEYS: Readonly<Record<string, Key>> = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
  KeyW: 'lookUp',
  KeyS: 'lookDown',
  KeyA: 'lookLeft',
  KeyD: 'lookRight',
  ShiftLeft: 'run',
  ShiftRight: 'run',
  Space: 'raise',
};
export const isTownKey = (code: string): boolean => code in KEYS;

type Finger = 'none' | 'undecided' | 'walk' | 'look' | 'raise';

/** All input rules without a browser: events go in, one Intent per frame comes out. Times in ms, positions in CSS pixels. */
export class InputCore {
  private readonly intent: Intent = {
    move: { x: 0, z: 0 },
    along: 0,
    aim: { x: 0, y: 0 },
    aimMoved: 1e3,
    look: { x: 0, y: 0 },
    lookBy: 0,
    raise: false,
    byKey: false,
    run: false,
    touch: false,
  };
  private readonly held = new Set<string>();
  private width = 1;
  private height = 1;
  private active = true;
  private mouseDown = false;
  private wheelFrame = 0;
  private wheelLeft = 0;

  private finger: Finger = 'none';
  private fingerId = -1;
  private startX = 0;
  private startY = 0;
  private startT = 0;
  private lastX = 0;
  private lastY = 0;
  private restX = 0;
  private restY = 0;
  private restT = 0;
  private swipe = 0;
  private turn = 0;
  private glide = 0;
  private swipeV = 0;
  private swipeT = 0;

  /** Before the first event: this device has a finger, not a mouse. */
  expectTouch(): void {
    this.intent.touch = true;
  }

  get usesTouch(): boolean {
    return this.intent.touch;
  }

  resize(width: number, height: number): void {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
  }

  /** While a panel has the focus, the street hears nothing. */
  setActive(on: boolean): void {
    if (this.active === on) return;
    this.active = on;
    this.releaseAll();
  }

  releaseAll(): void {
    this.held.clear();
    this.mouseDown = false;
    this.finger = 'none';
    this.fingerId = -1;
    this.wheelFrame = 0;
    this.wheelLeft = 0;
    this.swipe = 0;
    this.turn = 0;
    this.glide = 0;
  }

  /** True when the key belongs to the town. */
  keyDown(code: string): boolean {
    if (!this.active || !(code in KEYS)) return false;
    this.held.add(code);
    return true;
  }
  keyUp(code: string): void {
    this.held.delete(code);
  }

  /** deltaMode: 0 pixels, 1 lines, 2 pages. */
  wheel(deltaY: number, deltaMode: number): void {
    if (!this.active) return;
    this.wheelFrame += deltaY * (deltaMode === 1 ? 33 : deltaMode === 2 ? this.height : 1);
  }

  pointerDown(id: number, x: number, y: number, t: number, touch: boolean, button = 0): void {
    if (!this.active) return;
    this.intent.touch = touch;
    if (!touch) {
      if (button !== 0) return;
      this.mouseDown = true;
      this.pointTo(x, y);
      return;
    }
    if (this.finger !== 'none') return;
    this.finger = 'undecided';
    this.fingerId = id;
    this.startX = this.lastX = this.restX = x;
    this.startY = this.lastY = this.restY = y;
    this.startT = this.restT = this.swipeT = t;
    this.glide = 0;
    this.swipeV = 0;
  }

  pointerMove(id: number, x: number, y: number, t: number, touch: boolean): void {
    if (!this.active) return;
    if (!touch) {
      this.intent.touch = false;
      this.pointTo(x, y);
      return;
    }
    if (id !== this.fingerId) return;
    this.settleFinger(t);
    if (this.finger === 'undecided' && Math.hypot(x - this.startX, y - this.startY) > INPUT.tapSlop) {
      // Mostly sideways: the view turns. Anything else walks.
      this.finger = Math.abs(x - this.startX) > Math.abs(y - this.startY) * 1.5 ? 'look' : 'walk';
    }
    if (Math.hypot(x - this.restX, y - this.restY) > INPUT.tapSlop) {
      this.restX = x;
      this.restY = y;
      this.restT = t;
    }
    if (this.finger === 'walk') {
      const up = this.lastY - y;
      this.swipe += up;
      const dt = Math.max(1, t - this.swipeT) / 1000;
      this.swipeV += (up / dt - this.swipeV) * 0.45;
      this.swipeT = t;
    } else if (this.finger === 'look') this.turn += (this.lastX - x) * (INPUT.turnPerWidth / this.width);
    else if (this.finger === 'raise') this.pointTo(x, y - INPUT.fingerLift);
    this.lastX = x;
    this.lastY = y;
  }

  pointerUp(id: number, t: number, touch: boolean): void {
    if (!touch) {
      this.mouseDown = false;
      return;
    }
    if (id !== this.fingerId) return;
    if (this.finger === 'walk' && t - this.swipeT < 60) {
      this.glide = clamp(this.swipeV * INPUT.metresPerSwipePixel, -INPUT.glideMax, INPUT.glideMax);
    }
    this.finger = 'none';
    this.fingerId = -1;
  }

  /** Call once a frame. t uses the same clock as the events. */
  update(dt: number, t: number): Readonly<Intent> {
    const i = this.intent;
    this.settleFinger(t);

    let x = 0;
    let z = 0;
    const pointer = this.mouseDown || this.finger === 'raise';
    let key = false;
    let lx = 0;
    let ly = 0;
    i.run = false;
    for (const code of this.held) {
      const k = KEYS[code];
      if (k === 'up') z -= 1;
      else if (k === 'down') z += 1;
      else if (k === 'left') x -= 1;
      else if (k === 'right') x += 1;
      else if (k === 'lookLeft') lx -= 1;
      else if (k === 'lookRight') lx += 1;
      else if (k === 'lookUp') ly += 1;
      else if (k === 'lookDown') ly -= 1;
      else if (k === 'run') i.run = true;
      else key = true;
    }
    x = clamp(x, -1, 1);
    z = clamp(z, -1, 1);
    const long = Math.hypot(x, z) || 1;
    i.move.x = x / long;
    i.move.z = z / long;
    i.look.x = lx;
    i.look.y = ly;
    i.lookBy = this.turn;
    this.turn = 0;
    i.raise = pointer || key;
    i.byKey = key && !pointer;

    this.wheelLeft += clamp(this.wheelFrame, -INPUT.wheelMaxPerFrame, INPUT.wheelMaxPerFrame);
    this.wheelFrame = 0;
    const out = this.wheelLeft * (1 - Math.exp(-INPUT.wheelLambda * dt));
    this.wheelLeft = Math.abs(this.wheelLeft) < 0.05 ? 0 : this.wheelLeft - out;
    i.along = out * INPUT.metresPerWheelPixel + this.swipe * INPUT.metresPerSwipePixel + this.glide * dt;
    this.swipe = 0;
    this.glide *= Math.exp(-INPUT.glideLambda * dt);
    if (Math.abs(this.glide) < 0.05) this.glide = 0;

    i.aimMoved += dt;
    return i;
  }

  /** A resting finger becomes the lantern hand. */
  private settleFinger(t: number): void {
    const rested =
      (this.finger === 'undecided' && t - this.startT >= INPUT.holdMs) ||
      ((this.finger === 'walk' || this.finger === 'look') && t - this.restT >= INPUT.restMs);
    if (!rested) return;
    this.finger = 'raise';
    this.pointTo(this.lastX, this.lastY - INPUT.fingerLift);
  }

  private pointTo(x: number, y: number): void {
    const nx = clamp((x / this.width) * 2 - 1, -1, 1);
    const ny = clamp(1 - (y / this.height) * 2, -1, 1);
    if (nx === this.intent.aim.x && ny === this.intent.aim.y) return;
    this.intent.aim.x = nx;
    this.intent.aim.y = ny;
    this.intent.aimMoved = 0;
  }
}
