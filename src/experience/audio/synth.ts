import { mulberry32, smoothstep } from '../../shared/math.ts';

/**
 * Every sound of the town, computed. Pure functions: numbers in, samples out, so they can be tested without a browser.
 * All pitches come from Sa = C sharp.
 */
export const RATE = 32_000;
const TAU = Math.PI * 2;

/** Sa in the melody's octave, C sharp 4. */
export const SA = 277.18;
export const semitone = (n: number): number => SA * 2 ** (n / 12);
/** One phrase in Raag Yaman: Ni Re Ga Ma(sharp) Pa Dha Ni Re Sa. It always grows in this order. */
export const PHRASE = [-1, 2, 4, 6, 7, 9, 11, 14, 12] as const;
/** Pa, Sa, Sa, low Sa: the four strings of the tanpura. */
export const DRONE = [103.83, 138.59, 138.59, 69.3] as const;

export type Samples = Float32Array<ArrayBuffer>;
const make = (seconds: number): Samples => new Float32Array(Math.ceil(seconds * RATE));
const add = (x: Samples, i: number, v: number): void => {
  x[i] = (x[i] as number) + v;
};

/** Scales to a peak and lets the last milliseconds run to zero, so nothing clicks. */
const finish = (x: Samples, peak: number, fade = 0.012): Samples => {
  let top = 0;
  for (const v of x) top = Math.max(top, Math.abs(v));
  const k = top > 0 ? peak / top : 0;
  const n = Math.min(x.length, Math.round(fade * RATE));
  for (let i = 0; i < x.length; i++) {
    const left = x.length - 1 - i;
    x[i] = (x[i] as number) * k * (left < n ? left / n : 1);
  }
  return x;
};

/**
 * Adds a decaying sine. A rotating pair of numbers is much cheaper than Math.sin per sample.
 * swell: the overtone comes a little later than the pluck. That is the buzz of a tanpura.
 */
const partial = (x: Samples, freq: number, amp: number, decay: number, attack = 0.002, phase = 0, swell = 0): void => {
  if (freq > RATE * 0.46) return;
  const w = (TAU * freq) / RATE;
  const c = Math.cos(w);
  const s = Math.sin(w);
  let re = Math.sin(phase);
  let im = Math.cos(phase);
  const fall = Math.exp(-1 / (decay * RATE));
  let env = amp;
  for (let i = 0; i < x.length; i++) {
    const t = i / RATE;
    const rise = t < attack ? t / attack : 1;
    const late = swell > 0 ? 0.25 + 0.75 * smoothstep(0, swell, t) : 1;
    add(x, i, re * env * rise * late);
    const r = re * c + im * s;
    im = im * c - re * s;
    re = r;
    env *= fall;
  }
};
type Partials = readonly (readonly [ratio: number, amp: number, decay: number])[];
const chord = (x: Samples, freq: number, parts: Partials, attack: number): void => {
  for (const [n, a, d] of parts) partial(x, freq * n, a, d, attack);
};

interface Hiss {
  seed: number;
  /** Pitch of the filter in Hz over the length of the sound, 0..1. */
  f: (p: number) => number;
  q: number;
  /** Loudness by position 0..1 and by seconds. */
  env: (p: number, t: number) => number;
  low?: boolean;
}
/** Noise through one resonant filter whose pitch may move. */
const hiss = (x: Samples, h: Hiss): void => {
  const r = mulberry32(h.seed);
  let low = 0;
  let band = 0;
  for (let i = 0; i < x.length; i++) {
    const p = i / x.length;
    const k = 2 * Math.sin((Math.PI * Math.min(h.f(p), RATE / 6.5)) / RATE);
    low += k * band;
    band += k * (r() * 2 - 1 - low - band / h.q);
    add(x, i, (h.low ? low : band) * h.env(p, i / RATE));
  }
};

/** Makes the end run into the beginning. */
const loop = (x: Samples, seconds: number): Samples => {
  const n = Math.round(seconds * RATE);
  const out = new Float32Array(x.length - n);
  out.set(x.subarray(0, out.length));
  for (let i = 0; i < n; i++) {
    const k = i / n;
    out[i] = (x[i] as number) * Math.sqrt(k) + (x[out.length + i] as number) * Math.sqrt(1 - k);
  }
  return out;
};

export const tanpura = (freq: number): Samples => {
  const x = make(5.5);
  const r = mulberry32(Math.round(freq * 10));
  for (let n = 1; n <= 26; n++) {
    const amp = ((n > 3 && n < 15 ? 1.35 : 1) / n ** 0.82) * (0.8 + r() * 0.4);
    partial(x, freq * n * (1 + n * n * 0.000018), amp, 2.5 / (1 + n * 0.055), 0.006, r() * TAU, n > 2 ? 0.05 + n * 0.028 : 0);
  }
  return finish(x, 0.5, 0.6);
};

const STRING: Partials = [
  [1, 1, 1.5],
  [2.002, 0.55, 1.1],
  [3.007, 0.32, 0.75],
  [4.016, 0.2, 0.5],
  [5.03, 0.12, 0.34],
  [6.05, 0.09, 0.22],
  [8.1, 0.05, 0.12],
];
/** A struck string with a long tail, two strings per note, almost in tune. */
export const struck = (freq: number): Samples => {
  const x = make(4.2);
  chord(x, freq * 0.9994, STRING, 0.0016);
  chord(x, freq * 1.0007, STRING, 0.0016);
  hiss(x, { seed: 3, f: () => 2400, q: 1.4, env: (_, t) => (t < 0.03 ? 0.5 * (1 - t / 0.03) ** 3 : 0) });
  return finish(x, 0.6, 0.5);
};

/** One street lamp coming on: a soft glassy note. */
export const lampNote = (freq: number): Samples => {
  const x = make(1.6);
  partial(x, freq, 1, 0.42, 0.012);
  partial(x, freq * 2.76, 0.3, 0.2, 0.006);
  partial(x, freq * 5.4, 0.1, 0.09, 0.003);
  return finish(x, 0.4, 0.2);
};

const BELL: Partials = [
  [0.5, 0.5, 2.6],
  [1, 1, 2.1],
  [1.19, 0.55, 1.6],
  [1.5, 0.3, 1.2],
  [2, 0.5, 1.1],
  [2.74, 0.28, 0.7],
  [3.76, 0.16, 0.4],
];
export const bell = (): Samples => {
  const x = make(6);
  chord(x, 415.3, BELL, 0.004);
  return finish(x, 0.5, 0.9);
};

/** A drop closes behind itself: the tone falls first, then jumps up. */
export const drip = (seed: number): Samples => {
  const r = mulberry32(seed);
  const x = make(0.24);
  const f0 = 900 + r() * 900;
  const jump = 0.018;
  let phase = 0;
  for (let i = 0; i < x.length; i++) {
    const t = i / RATE;
    const f = t < jump ? f0 * (1 - t * 14) : f0 * (0.82 + 2.1 * (t - jump));
    phase += (TAU * f) / RATE;
    const second = t > jump ? 0.6 * Math.exp(-(t - jump) * 26) * Math.min(1, (t - jump) / 0.002) : 0;
    x[i] = Math.sin(phase) * (Math.min(1, t / 0.0015) * Math.exp(-t * 34) + second);
  }
  return finish(x, 0.4);
};

/** Eight seconds of one cricket: groups of three short pulses, with pauses. */
export const cricket = (freq: number, seed: number): Samples => {
  const x = make(8);
  const r = mulberry32(seed);
  const n = Math.round(0.021 * RATE);
  for (let at = 0.1; at < 7.4; at += r() < 0.16 ? 0.9 + r() * 0.8 : 0.36 + r() * 0.07) {
    const loud = 0.75 + r() * 0.25;
    for (let k = 0; k < 3; k++) {
      const from = Math.round((at + k * 0.034) * RATE);
      for (let i = 0; i < n && from + i < x.length; i++) {
        const p = i / n;
        x[from + i] = Math.sin((TAU * freq * (1 - p * 0.012) * i) / RATE) * Math.sin(Math.PI * p) ** 1.5 * loud;
      }
    }
  }
  return finish(x, 0.3);
};

export const wind = (): Samples => {
  const x = make(14);
  const wave = (p: number, n: number, shift = 0) => Math.sin(p * TAU * n + shift);
  hiss(x, { seed: 11, f: (p) => 260 + 130 * wave(p, 2) + 70 * wave(p, 5), q: 1.1, env: (p) => 0.6 + 0.4 * wave(p, 3, 1), low: true });
  hiss(x, { seed: 12, f: (p) => 620 + 200 * wave(p, 3, 2), q: 5, env: (p) => 0.025 * (1 + wave(p, 2, 4)) });
  return finish(loop(x, 2), 0.5, 0);
};

/** Scratch, catch, burn. */
export const match = (): Samples => {
  const x = make(1.5);
  const scratch = (t: number) => (t < 0.16 ? (0.35 + 0.65 * Math.abs(Math.sin(t * 210))) * smoothstep(0, 0.02, t) : 0);
  hiss(x, { seed: 21, f: (p) => 1500 + 3200 * smoothstep(0, 0.13, p), q: 1.2, env: (_, t) => scratch(t) });
  hiss(x, {
    seed: 22,
    f: (p) => 3600 - 2700 * p,
    q: 0.8,
    env: (_, t) => 1.2 * smoothstep(0.14, 0.2, t) * Math.exp(-Math.max(0, t - 0.2) * 5.2),
  });
  hiss(x, {
    seed: 23,
    f: () => 420,
    q: 0.9,
    env: (_, t) => 0.5 * smoothstep(0.18, 0.4, t) * Math.exp(-Math.max(0, t - 0.4) * 2.6),
    low: true,
  });
  return finish(x, 0.55, 0.3);
};

export const breath = (up: boolean): Samples => {
  const x = make(up ? 0.55 : 0.7);
  hiss(x, {
    seed: up ? 31 : 32,
    f: (p) => (up ? 380 + 1000 * p : 1000 - 700 * p),
    q: 1.3,
    env: (p) => Math.sin(Math.PI * p ** (up ? 0.7 : 0.5)) ** 2,
  });
  return finish(x, 0.3, 0.05);
};

/** Cloth and a bare foot on stone. wet adds a small splash. */
export const step = (seed: number, wet: boolean): Samples => {
  const x = make(wet ? 0.3 : 0.2);
  hiss(x, { seed, f: () => 150 + (seed % 7) * 5, q: 1, env: (_, t) => Math.min(1, t / 0.004) * Math.exp(-t * 46) * 2.4, low: true });
  hiss(x, { seed: seed + 50, f: (p) => 1500 - 700 * p, q: 0.9, env: (_, t) => Math.min(1, t / 0.01) * Math.exp(-t * 30) * 0.24 });
  const splash = (t: number) => (t > 0.02 ? Math.min(1, (t - 0.02) / 0.012) * Math.exp(-(t - 0.02) * 19) * 0.62 : 0);
  if (wet) hiss(x, { seed: seed + 90, f: (p) => 1900 + 1500 * p, q: 1.6, env: (_, t) => splash(t) });
  return finish(x, 0.4, 0.03);
};

export const paper = (seed: number): Samples => {
  const r = mulberry32(seed);
  const x = make(0.7);
  const bumps = Array.from({ length: 7 }, () => [r() * 0.55, 18 + r() * 40, 0.4 + r()] as const);
  const env = (t: number) => {
    let s = 0;
    for (const [at, d, a] of bumps) if (t > at) s += a * Math.exp(-(t - at) * d) * Math.min(1, (t - at) / 0.004);
    return s;
  };
  hiss(x, { seed: seed + 7, f: (p) => 2600 + 900 * Math.sin(p * 9), q: 0.8, env: (_, t) => env(t) });
  return finish(x, 0.3, 0.05);
};

export const kettle = (): Samples => {
  const x = make(7);
  const r = mulberry32(5);
  hiss(x, { seed: 41, f: () => 3400, q: 0.7, env: (p) => 0.22 + 0.05 * Math.sin(p * TAU * 4) });
  for (let bubble = 0; bubble < 150; bubble++) {
    const at = Math.floor(r() * (x.length - 1400));
    const f = 240 + r() * 520;
    const a = 0.1 + r() * 0.22;
    for (let k = 0; k < 1200; k++) add(x, at + k, Math.sin((TAU * f * (1 + k / 5200) * k) / RATE) * a * Math.sin((Math.PI * k) / 1200));
  }
  return finish(loop(x, 1), 0.3, 0);
};

export const glass = (seed: number): Samples => {
  const x = make(0.7);
  chord(
    x,
    2100 + mulberry32(seed)() * 700,
    [
      [1, 1, 0.12],
      [2.32, 0.6, 0.08],
      [4.25, 0.3, 0.05],
      [0.51, 0.3, 0.05],
    ],
    0.0008,
  );
  return finish(x, 0.3, 0.1);
};

/** Two pieces of turned wood touching. */
export const wood = (seed: number): Samples => {
  const x = make(0.16);
  chord(
    x,
    520 + mulberry32(seed)() * 260,
    [
      [1, 1, 0.018],
      [2.7, 0.6, 0.011],
      [5.1, 0.3, 0.006],
    ],
    0.0006,
  );
  return finish(x, 0.35);
};

/** The machine under the square: a slow pulse, a belt, small clicks. Exactly one bar, so it loops. */
export const machine = (): Samples => {
  const beat = 0.75;
  const x = make(beat * 4);
  const put = (at: number, y: Samples, k: number) => {
    const from = Math.round(at * RATE);
    for (let i = 0; i < y.length; i++) add(x, (from + i) % x.length, (y[i] as number) * k);
  };
  const thump = make(0.5);
  partial(thump, 69.3, 1, 0.11, 0.01);
  partial(thump, 138.6, 0.5, 0.06, 0.006);
  finish(thump, 1, 0.1);
  const tick = make(0.06);
  partial(tick, 1660, 1, 0.007, 0.0004);
  partial(tick, 2490, 0.5, 0.004, 0.0004);
  for (let b = 0; b < 4; b++) {
    put(b * beat, thump, b % 2 ? 0.55 : 0.9);
    put(b * beat + beat * 0.5, tick, 0.16);
    put(b * beat + beat * 0.75, tick, 0.09);
  }
  const belt = make(beat * 4 + 0.4);
  hiss(belt, { seed: 61, f: () => 340, q: 2.2, env: (_, t) => 0.09 * (0.7 + 0.3 * Math.sin((TAU * t) / beat)) });
  put(0, loop(belt, 0.4), 1);
  return finish(x, 0.5, 0);
};

/** The heavy last door on its hinges: stick and slip, short pulses through a wooden body. */
export const doorCreak = (): Samples => {
  const x = make(2.8);
  const r = mulberry32(77);
  let phase = 0;
  for (let i = 0; i < x.length; i++) {
    const p = i / x.length;
    phase += (74 + 46 * Math.sin(p * 5.2) + r() * 5) / RATE;
    if (phase < 1) continue;
    phase -= 1;
    const a = Math.sin(Math.PI * p) ** 1.4 * (0.6 + 0.4 * r());
    for (let k = 0; k < 420 && i + k < x.length; k++) add(x, i + k, Math.sin((TAU * 430 * k) / RATE) * Math.exp(-k / 90) * a);
  }
  return finish(x, 0.3, 0.2);
};

/** The space between the houses: 1.6 s, darker towards the end, two early echoes. Stereo. */
export const impulse = (): [Samples, Samples] => {
  const side = (seed: number, first: number, second: number): Samples => {
    const x = make(1.6);
    const r = mulberry32(seed);
    let soft = 0;
    for (let i = 0; i < x.length; i++) {
      const t = i / RATE;
      soft += (r() * 2 - 1 - soft) * (0.62 * Math.exp(-t * 2.4) + 0.035);
      x[i] = t < 0.012 ? 0 : soft * Math.exp(-t * 4.1);
    }
    add(x, Math.round(first * RATE), 0.8);
    add(x, Math.round(second * RATE), 0.45);
    return finish(x, 0.7, 0.2);
  };
  return [side(1, 0.017, 0.041), side(2, 0.021, 0.036)];
};

/** The reverb only accepts the browser's own sample rate. Straight lines between samples are good enough for an echo. */
export const resample = (x: Samples, to: number): Samples => {
  if (to === RATE) return x;
  const out = new Float32Array(Math.floor((x.length * to) / RATE));
  for (let i = 0; i < out.length; i++) {
    const at = (i * RATE) / to;
    const k = Math.floor(at);
    out[i] = (x[k] ?? 0) + ((x[k + 1] ?? 0) - (x[k] ?? 0)) * (at - k);
  }
  return out;
};
