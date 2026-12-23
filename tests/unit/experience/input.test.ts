import { beforeEach, describe, expect, it } from 'vitest';
import { INPUT, InputCore } from '../../../src/experience/input/input.ts';

let core: InputCore;
let now: number;
const FRAME = 1 / 60;
/** Runs frames for some milliseconds and returns the metres walked. */
const run = (ms: number): number => {
  let sum = 0;
  for (const end = now + ms; now < end - 0.01; ) {
    now += 1000 / 60;
    sum += core.update(FRAME, now).along;
  }
  return sum;
};
const intent = () => core.update(0, now);

beforeEach(() => {
  core = new InputCore();
  core.resize(400, 800);
  now = 1000;
});

describe('keys', () => {
  it('walk, run and raise', () => {
    core.keyDown('ArrowUp');
    core.keyDown('ArrowRight');
    core.keyDown('ShiftLeft');
    core.keyDown('Space');
    const i = intent();
    expect(i.move.x).toBeCloseTo(Math.SQRT1_2);
    expect(i.move.z).toBeCloseTo(-Math.SQRT1_2);
    expect(i.run && i.raise).toBe(true);
  });
  it('W A S D look around and never walk', () => {
    for (const [key, x, y] of [
      ['KeyW', 0, 1],
      ['KeyS', 0, -1],
      ['KeyA', -1, 0],
      ['KeyD', 1, 0],
    ] as const) {
      core.keyDown(key);
      const i = intent();
      expect([i.look.x, i.look.y], key).toEqual([x, y]);
      expect([i.move.x, i.move.z], key).toEqual([0, 0]);
      core.keyUp(key);
    }
  });
  it('look, walk and raise at the same time', () => {
    core.keyDown('KeyD');
    core.keyDown('ArrowDown');
    core.keyDown('Space');
    const i = intent();
    expect(i.look.x).toBe(1);
    expect(i.move.z).toBe(1);
    expect(i.raise).toBe(true);
  });
  it('are all released when the window loses focus', () => {
    core.keyDown('ArrowUp');
    core.keyDown('Space');
    core.releaseAll();
    expect(intent().move.z).toBe(0);
    expect(intent().raise).toBe(false);
  });
  it('ignores keys that are not ours', () => expect(core.keyDown('KeyQ')).toBe(false));
});

describe('the wheel', () => {
  it('walks 1.15 m for 100 pixels, softly', () => {
    core.wheel(100, 0);
    const first = run(16);
    expect(first).toBeLessThan(0.6);
    expect(first + run(120)).toBeGreaterThan(1.1);
    run(500);
    expect(run(100)).toBe(0);
  });
  it('understands lines and pages', () => {
    core.wheel(3, 1);
    expect(run(600)).toBeCloseTo(99 * INPUT.metresPerWheelPixel, 1);
    core.wheel(1, 2);
    expect(run(600)).toBeCloseTo(INPUT.wheelMaxPerFrame * INPUT.metresPerWheelPixel, 1);
  });
  it('never takes more than its limit in one frame', () => {
    core.wheel(-5000, 0);
    expect(run(900)).toBeCloseTo(-INPUT.wheelMaxPerFrame * INPUT.metresPerWheelPixel, 1);
  });
});

describe('the mouse', () => {
  it('raises while the left button is held, and aims', () => {
    core.pointerDown(1, 300, 200, now, false, 0);
    expect(intent().raise).toBe(true);
    expect(intent().aim).toEqual({ x: 0.5, y: 0.5 });
    core.pointerUp(1, now, false);
    expect(intent().raise).toBe(false);
  });
  it('ignores the right button', () => {
    core.pointerDown(1, 0, 0, now, false, 2);
    expect(intent().raise).toBe(false);
  });
  it('knows how long the pointer has been still', () => {
    core.pointerMove(1, 10, 10, now, false);
    expect(intent().aimMoved).toBe(0);
    run(500);
    expect(intent().aimMoved).toBeCloseTo(0.5, 1);
  });
});

describe('one finger', () => {
  const swipe = (pixels: number, ms: number) => {
    let sum = 0;
    core.pointerDown(7, 200, 600, now, true);
    const steps = Math.round(ms / 16);
    for (let i = 1; i <= steps; i++) {
      core.pointerMove(7, 200, 600 - (pixels * i) / steps, now + 16, true);
      sum += run(16);
    }
    return sum;
  };
  it('walks forward when it swipes up, then glides a little', () => {
    const walked = swipe(200, 160);
    expect(walked).toBeCloseTo(200 * INPUT.metresPerSwipePixel, 1);
    expect(intent().raise).toBe(false);
    core.pointerUp(7, now, true);
    const glide = run(2000);
    expect(glide).toBeGreaterThan(0.3);
    expect(glide).toBeLessThan(2);
  });
  it('walks back when it swipes down', () => expect(swipe(-200, 160)).toBeLessThan(-2));
  it('raises the lantern when it rests, then aims just above the finger', () => {
    core.pointerDown(7, 200, 444, now, true);
    run(120);
    expect(intent().raise).toBe(false);
    run(120);
    expect(intent().raise).toBe(true);
    expect(intent().aim.x).toBe(0);
    expect(intent().aim.y).toBeCloseTo(0);
    core.pointerMove(7, 300, 444, now, true);
    expect(intent().aim.x).toBeCloseTo(0.5);
    expect(run(100)).toBe(0);
    core.pointerUp(7, now, true);
    expect(intent().raise).toBe(false);
  });
  it('that swipes and then rests raises the lantern', () => {
    swipe(120, 160);
    run(500);
    expect(intent().raise).toBe(true);
    core.pointerUp(7, now, true);
    expect(run(500)).toBeCloseTo(0, 3);
  });
  it('a small tremble is still a hold', () => {
    core.pointerDown(7, 200, 400, now, true);
    core.pointerMove(7, 204, 396, now + 50, true);
    run(200);
    expect(intent().raise).toBe(true);
  });
  it('a second finger changes nothing', () => {
    core.pointerDown(7, 200, 400, now, true);
    run(200);
    core.pointerDown(8, 10, 10, now, true);
    core.pointerMove(8, 10, 300, now, true);
    core.pointerUp(8, now, true);
    expect(intent().raise).toBe(true);
    expect(run(50)).toBe(0);
  });
  it('a lost touch lowers the lantern', () => {
    core.pointerDown(7, 200, 400, now, true);
    run(200);
    core.releaseAll();
    expect(intent().raise).toBe(false);
  });
});

it('hears nothing while a panel is open', () => {
  core.keyDown('Space');
  core.setActive(false);
  core.keyDown('ArrowUp');
  core.wheel(100, 0);
  core.pointerDown(1, 5, 5, now, false, 0);
  const i = intent();
  expect(i.raise || i.move.z !== 0 || run(200) !== 0).toBe(false);
  core.setActive(true);
  expect(intent().raise).toBe(false);
});

describe('a finger that swipes', () => {
  const swipe = (dx: number, dy: number) => {
    const c = new InputCore();
    c.setActive(true);
    c.resize(400, 800);
    c.pointerDown(1, 200, 400, 0, true);
    for (let i = 1; i <= 10; i++) c.pointerMove(1, 200 + (dx * i) / 10, 400 + (dy * i) / 10, i * 10, true);
    return c.update(1 / 60, 101);
  };
  it('sideways turns the view and does not walk', () => {
    const i = swipe(-120, 10);
    expect(i.lookBy).toBeGreaterThan(0.5);
    expect(i.along).toBe(0);
  });
  it('up walks and does not turn', () => {
    const i = swipe(20, -150);
    expect(i.along).toBeGreaterThan(1);
    expect(i.lookBy).toBe(0);
  });
});
