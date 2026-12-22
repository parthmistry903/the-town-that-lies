import type { PlayerPose } from '../../shared/api.ts';
import type { Emitter, TownEvents } from '../../shared/events.ts';
import type { LieId, PlaceId } from '../../shared/ids.ts';
import { clamp, smoothstep } from '../../shared/math.ts';
import { LAMPS } from '../../world/lamps.ts';
import * as make from './synth.ts';

type Bus = 'night' | 'drone' | 'lantern' | 'melody' | 'places' | 'steps';
const LEVEL: Readonly<Record<Bus, number>> = { night: 0.5, drone: 0.17, lantern: 0.5, melody: 0.62, places: 0.5, steps: 0.4 };
/** How much of each goes into the space between the houses. */
const SPACE: Readonly<Record<Bus, number>> = { night: 0.25, drone: 0.3, lantern: 0.25, melody: 0.55, places: 0.3, steps: 0.22 };

/** Sounds with a place: louder when you are near, to the left or right of the picture. */
const SPOTS = [
  { id: 'kettle', x: -2.9, z: -34.2, reach: 7, gain: 0.32 },
  { id: 'machine', x: 1.4, z: -59.2, reach: 11, gain: 0.9 },
] as const;
type Spot = (typeof SPOTS)[number]['id'];

const VARIANTS = 4;
const SCALE = [0, 2, 4, 6, 7, 9, 11] as const;
/** When each note of the whole phrase falls, in seconds. The last one rests. */
const PHRASE_AT = [0, 0.62, 1.2, 1.82, 2.35, 2.95, 3.6, 4.3, 5.15] as const;
const STREET_LAMPS: readonly number[] = LAMPS.filter((l) => l.kind !== 'glow')
  .map((l) => l.pos[2])
  .sort((a, b) => b - a);

const many = (name: string, n: number, fn: (i: number) => make.Samples): Record<string, () => make.Samples> =>
  Object.fromEntries(Array.from({ length: n }, (_, i) => [`${name}${i}`, () => fn(i)] as const));

/** Every sound by name, in the order it is needed. */
export const SOUNDS: Readonly<Record<string, () => make.Samples>> = {
  match: make.match,
  ...many('lamp', 7, (i) => make.lampNote(make.semitone(SCALE[i] as number))),
  cricketA: () => make.cricket(4300, 3),
  cricketB: () => make.cricket(4800, 8),
  wind: make.wind,
  // Two of the four strings are the same Sa, so three sounds are enough.
  drone0: () => make.tanpura(make.DRONE[0]),
  drone1: () => make.tanpura(make.DRONE[1]),
  drone3: () => make.tanpura(make.DRONE[3]),
  breathUp: () => make.breath(true),
  breathDown: () => make.breath(false),
  ...many('dry', VARIANTS, (i) => make.step(100 + i, false)),
  ...many('wet', VARIANTS, (i) => make.step(200 + i, true)),
  ...many('struck', make.PHRASE.length, (i) => make.struck(make.semitone(make.PHRASE[i] as number))),
  ...many('drip', VARIANTS, (i) => make.drip(300 + i)),
  bell: make.bell,
  ...many('paper', 2, (i) => make.paper(400 + i)),
  ...many('glass', 2, (i) => make.glass(500 + i)),
  ...many('wood', 2, (i) => make.wood(600 + i)),
  kettle: make.kettle,
  machine: make.machine,
  door: make.doorCreak,
};

const pick = (n: number): number => Math.floor(Math.random() * n);

/** All sound. Made on the first click, asleep when it is off or the tab is hidden. Nothing depends on it. */
export class Sound {
  private ctx: AudioContext | null = null;
  private on: boolean;
  private started = false;
  private readonly buffers = new Map<string, AudioBuffer>();
  private readonly buses = new Map<Bus, GainNode>();
  private readonly loops = new Map<Spot, { gain: GainNode; pan: StereoPannerNode }>();
  private hum: { gain: GainNode; filter: BiquadFilterNode } | null = null;
  private windGain: GainNode | null = null;

  private focus = 0;
  private place: PlaceId | null = null;
  /** Seconds since the ground of the square opened. */
  private opened = 0;
  private notes: number;
  private droneOn = false;
  private pluck = 0;
  private nextPluck = 0;
  private nextDrip = 0;
  private nextBell = 0;
  private nextTap = 0;
  private hushUntil = 0;
  private foot = 1;
  private lamp = 0;

  constructor(events: Emitter<TownEvents>, on: boolean, already: readonly LieId[]) {
    this.on = on;
    this.notes = already.length;
    events.on('raise', ({ on: up }) => this.play(up ? 'breathUp' : 'breathDown', 'lantern', 0.5));
    events.on('focus', ({ progress }) => {
      this.focus = progress;
    });
    events.on('found', ({ id }) => {
      this.play(`struck${Math.min(this.notes, make.PHRASE.length - 1)}`, 'melody', 0.9, 0, 0.12);
      this.notes++;
      if (id === 'moon') this.play('bell', 'melody', 0.5, 0.1, 0.5);
      if (id === 'coins') for (let i = 0; i < 5; i++) this.play(`glass${i % 2}`, 'places', 0.25, -0.3, 0.1 + i * 0.07);
    });
    events.on('place', ({ id }) => {
      this.place = id;
      if (id === 'office') for (let i = 0; i < 3; i++) this.play(`paper${i % 2}`, 'places', 0.3, i * 0.4 - 0.4, 0.2 + i * 0.55);
    });
    events.on('step', ({ speed, wet }) => {
      this.foot *= -1;
      const loud = 0.35 + clamp(speed / 5, 0, 1) * 0.4;
      this.play(`${wet > 0.45 ? 'wet' : 'dry'}${pick(VARIANTS)}`, 'steps', loud, this.foot * 0.12, 0, 0.92 + Math.random() * 0.16);
    });
    document.addEventListener('visibilitychange', () => this.sleepOrWake());
  }

  /** Called inside the click that lights the lantern, or the browser would not allow sound. */
  start(): void {
    this.started = true;
    if (!this.on) return;
    this.create();
    this.play('match', 'lantern', 0.8, 0, 0.02);
  }

  setOn(on: boolean): void {
    this.on = on;
    if (on && this.started) this.create();
    this.sleepOrWake();
  }

  startAgain(): void {
    this.notes = 0;
  }

  /** The lamps of the intro: one soft note each, rising. */
  lampFront(z: number): void {
    if (z > 0) this.lamp = 0;
    while (this.lamp < STREET_LAMPS.length && (STREET_LAMPS[this.lamp] as number) > z) {
      const n = this.lamp++;
      this.play(`lamp${n % SCALE.length}`, 'melody', 0.2 * (1 - n / 40), n % 2 ? 0.35 : -0.35, 0, 2 ** Math.floor(n / SCALE.length));
    }
  }

  beginDrone(): void {
    this.droneOn = true;
  }

  /** Complete silence, drips and drone included. That is the loudest moment. */
  hush(seconds: number): void {
    const { ctx } = this;
    if (!ctx) return;
    this.hushUntil = ctx.currentTime + seconds;
    for (const [name, bus] of this.buses) {
      if (name === 'melody') continue;
      bus.gain.cancelScheduledValues(ctx.currentTime);
      bus.gain.setTargetAtTime(0, ctx.currentTime, 0.09);
      bus.gain.setTargetAtTime(LEVEL[name], this.hushUntil, 1.4);
    }
  }

  /** The whole phrase, resting on the high Sa. Takes 7 seconds. */
  wholeMelody(): void {
    PHRASE_AT.forEach((at, i) => {
      this.play(`struck${i}`, 'melody', i === 8 ? 1 : 0.8, (i - 4) * 0.06, at);
    });
    this.play('drone1', 'melody', 0.35, 0, PHRASE_AT[8]);
  }

  door(): void {
    this.play('door', 'places', 0.5);
  }

  /** camX: where the camera is, for left and right. */
  update(dt: number, pose: Readonly<PlayerPose>, camX: number): void {
    const { ctx } = this;
    if (ctx?.state !== 'running') return;
    const now = ctx.currentTime;
    if (this.hum) {
      this.hum.gain.gain.setTargetAtTime(pose.raise * (0.05 + this.focus * 0.09), now, 0.07);
      this.hum.filter.frequency.setTargetAtTime(240 + pose.raise * 260 + this.focus * 2300, now, 0.06);
    }

    // The square is silent for a breath before the machine is heard.
    const looking = this.place === 'chowk' && pose.raise > 0.5 && this.focus > 0.05;
    if (this.place !== 'chowk') this.opened = 0;
    else if (looking || this.opened > 0) this.opened = Math.min(3, this.opened + dt);
    for (const s of SPOTS) {
      const l = this.loops.get(s.id);
      if (!l) continue;
      let g = s.gain * (1 - smoothstep(1, s.reach, Math.hypot(pose.x - s.x, pose.z - s.z)));
      if (s.id === 'machine') g *= smoothstep(0.6, 1.8, this.opened) * (0.35 + 0.65 * pose.raise);
      l.gain.gain.setTargetAtTime(g, now, 0.2);
      l.pan.pan.setTargetAtTime(clamp((s.x - camX) / 6, -0.7, 0.7), now, 0.2);
    }

    if (now < this.hushUntil) return;
    const breathless = this.opened > 0 && this.opened < 0.7;
    this.buses.get('night')?.gain.setTargetAtTime(breathless ? 0.02 : LEVEL.night, now, breathless ? 0.08 : 0.9);
    this.windGain?.gain.setTargetAtTime(0.32 + 0.14 * Math.sin(now * 0.13) + 0.06 * Math.sin(now * 0.41), now, 0.8);
    this.scatter(now);
    if (this.droneOn) this.drone(now);
  }

  /** Small things at random times: a drop, a far bell, somebody moving. */
  private scatter(now: number): void {
    if (now > this.nextDrip) {
      this.nextDrip = now + 0.5 + Math.random() ** 2 * 3.4;
      this.play(`drip${pick(VARIANTS)}`, 'night', 0.12 + Math.random() * 0.2, Math.random() * 1.6 - 0.8, 0, 0.8 + Math.random() * 0.5);
    }
    if (now > this.nextBell) {
      if (this.nextBell > 0) this.play('bell', 'night', 0.16, 0.5);
      this.nextBell = now + 60 + Math.random() * 30;
    }
    if (now > this.nextTap) {
      this.nextTap = now + 1.6 + Math.random() * 3.5;
      if (this.place === 'tea') this.play(`glass${pick(2)}`, 'places', 0.12, -0.4);
      else if (this.place === 'office') this.play(`paper${pick(2)}`, 'places', 0.16, Math.random() - 0.5);
      else if (this.place === 'house' || this.place === 'bench' || this.place === 'post') this.play(`wood${pick(2)}`, 'places', 0.14, 0.35);
    }
  }

  private drone(now: number): void {
    if (this.nextPluck < now) this.nextPluck = now + 0.1;
    while (this.nextPluck < now + 0.35) {
      const string = this.pluck++ % 4;
      this.play(`drone${string === 2 ? 1 : string}`, 'drone', string === 3 ? 0.95 : 0.75, string % 2 ? 0.12 : -0.12, this.nextPluck - now);
      this.nextPluck += 1.1;
    }
  }

  /** Plays a rendered sound once. Silent when it is not ready yet. */
  play(name: string, bus: Bus, gain: number, pan = 0, delay = 0, rate = 1): void {
    const { ctx } = this;
    const buffer = this.buffers.get(name);
    const out = this.buses.get(bus);
    if (!ctx || !buffer || !out || !this.on || document.hidden) return;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = rate;
    const g = ctx.createGain();
    g.gain.value = gain;
    const p = ctx.createStereoPanner();
    p.pan.value = clamp(pan, -1, 1);
    src.connect(g).connect(p).connect(out);
    src.start(ctx.currentTime + Math.max(0, delay));
  }

  /** Off means off: the whole context sleeps, not only the volume. */
  private sleepOrWake(): void {
    const { ctx } = this;
    if (!ctx) return;
    if (this.on && !document.hidden) void ctx.resume();
    else void ctx.suspend();
  }

  /** A browser that refuses sound still gets the whole town. */
  private create(): void {
    if (this.ctx) return;
    try {
      this.ctx = new AudioContext({ latencyHint: 'interactive' });
      this.build(this.ctx);
    } catch (error) {
      console.warn('No sound here:', error);
      this.on = false;
    }
  }

  private build(ctx: AudioContext): void {
    void ctx.resume();

    const squeeze = (threshold: number, ratio: number, attack: number, release: number) => {
      const c = ctx.createDynamicsCompressor();
      c.threshold.value = threshold;
      c.ratio.value = ratio;
      c.attack.value = attack;
      c.release.value = release;
      return c;
    };
    const master = ctx.createGain();
    master.gain.value = 1.5;
    master
      .connect(squeeze(-20, 2.2, 0.02, 0.3))
      .connect(squeeze(-4, 18, 0.002, 0.12))
      .connect(ctx.destination);

    const space = ctx.createConvolver();
    const [l, r] = make.impulse().map((x) => make.resample(x, ctx.sampleRate)) as [make.Samples, make.Samples];
    const ir = ctx.createBuffer(2, l.length, ctx.sampleRate);
    ir.copyToChannel(l, 0);
    ir.copyToChannel(r, 1);
    space.buffer = ir;
    space.connect(master);
    for (const name of Object.keys(LEVEL) as Bus[]) {
      const g = ctx.createGain();
      g.gain.value = LEVEL[name];
      const send = ctx.createGain();
      send.gain.value = SPACE[name];
      g.connect(master);
      g.connect(send).connect(space);
      this.buses.set(name, g);
    }

    // The hum of the raised lantern: triangles on Sa and Pa that rub against each other
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 240;
    filter.Q.value = 1.4;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    for (const f of [138.59, 138.95, 207.65, 208.1]) {
      const o = ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.value = f;
      o.connect(filter);
      o.start();
    }
    filter.connect(gain).connect(this.buses.get('lantern') as GainNode);
    this.hum = { gain, filter };
    void this.render(ctx);
  }

  /** The match at once, everything else one by one in the gaps between frames. */
  private async render(ctx: AudioContext): Promise<void> {
    for (const [name, fn] of Object.entries(SOUNDS)) {
      if (this.buffers.size > 0) await new Promise((ok) => setTimeout(ok, 4));
      const x = fn();
      const b = ctx.createBuffer(1, x.length, make.RATE);
      b.copyToChannel(x, 0);
      this.buffers.set(name, b);
      if (name === 'wind') this.startNight(ctx);
      else if (name === 'kettle' || name === 'machine') this.startSpot(ctx, name);
    }
  }

  private loop(ctx: AudioContext, name: string, level: number, pan: number, bus: Bus): { gain: GainNode; pan: StereoPannerNode } {
    const src = ctx.createBufferSource();
    src.buffer = this.buffers.get(name) ?? null;
    src.loop = true;
    const gain = ctx.createGain();
    gain.gain.value = level;
    const side = ctx.createStereoPanner();
    side.pan.value = pan;
    src
      .connect(gain)
      .connect(side)
      .connect(this.buses.get(bus) as GainNode);
    src.start(0, Math.random() * (src.buffer?.duration ?? 1));
    return { gain, pan: side };
  }

  private startNight(ctx: AudioContext): void {
    this.windGain = this.loop(ctx, 'wind', 0, 0, 'night').gain;
    this.loop(ctx, 'cricketA', 0.05, -0.75, 'night');
    this.loop(ctx, 'cricketB', 0.038, 0.8, 'night');
  }

  private startSpot(ctx: AudioContext, name: Spot): void {
    this.loops.set(name, this.loop(ctx, name, 0, 0, 'places'));
  }
}
