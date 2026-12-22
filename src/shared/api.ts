import type { PerspectiveCamera, Scene, WebGLRenderer } from 'three';
import type { Emitter, TownEvents } from './events.ts';
import type { LieId, Phase, PlaceId, Tier } from './ids.ts';
import type { Store } from './store.ts';

/** dt is in seconds and never above 0.05. t is seconds since the start and can be frozen for screenshots. */
export interface Frame {
  dt: number;
  t: number;
}

/** What the visitor chose. Saved in localStorage by Chat B. */
export interface Settings {
  sound: boolean;
  /** Less motion. Starts true when the system asks for reduced motion. */
  calm: boolean;
  tier: Tier | 'auto';
}

/** What the machine can take. Written only by the quality governor (Chat A). */
export interface Quality {
  tier: Tier;
  pixelRatio: number;
}

/** What the visitor has done so far. Written only by Chat B. */
export interface Progress {
  phase: Phase;
  found: readonly LieId[];
  doorOpened: boolean;
}

/** Parsed from the address bar. See PLAN/02_CONTRACTS.md, "Address flags". */
export interface DevFlags {
  enabled: boolean;
  /** Use the stand-in for the other chat's half. */
  stub: 'none' | 'world' | 'experience';
  /** Open one small test scene instead of the town. */
  lab: string | null;
  /** Freeze on a composed picture. */
  shot: PlaceId | 'moon' | null;
  aim: LieId | 'door' | null;
  raise: number | null;
  time: number | null;
  tier: Tier | null;
  found: 'none' | 'all';
  hud: boolean;
}

export interface AppContext {
  renderer: WebGLRenderer;
  scene: Scene;
  /** Created by the engine. Moved only by the experience. */
  camera: PerspectiveCamera;
  events: Emitter<TownEvents>;
  settings: Store<Settings>;
  quality: Store<Quality>;
  progress: Store<Progress>;
  dev: DevFlags;
}

/** Warm light reaching a point from the street lamps. Chat B lights the people with it, because they are not baked. */
export interface LampLight {
  /** Linear RGB, already weakened by distance. */
  color: readonly [r: number, g: number, b: number];
  /** Unit vector from the point towards the strongest lamp. */
  dir: readonly [x: number, y: number, z: number];
}

/** CHAT A builds this: every place, surface, light and piece of weather. */
export interface World {
  /** One promise per section, in walking order. The title button waits for the first. */
  readonly sections: readonly Promise<void>[];
  /** 0..1 over all sections, for the loading text. */
  readonly loaded: number;
  update(f: Frame): void;
  /** Street lamps south of this z are lit. The intro sweeps it from +5 to -100. */
  setLampFront(z: number): void;
  /** 0 shut, 1 wide open. */
  setDoor(open: number): void;
  /** 0 dry .. 1 puddle. For footsteps. */
  wetness(x: number, z: number): number;
  lightAt(x: number, y: number, z: number): LampLight;
}

export interface PlayerPose {
  x: number;
  z: number;
  yaw: number;
  speed: number;
  /** 0 lowered .. 1 raised */
  raise: number;
}

/** CHAT B builds this: the visitor, the people, the camera, the words, the sound and the other lanterns. */
export interface Experience {
  readonly pose: Readonly<PlayerPose>;
  /** Called by the title button. */
  begin(): void;
  update(f: Frame): void;
}

export type CreateWorld = (ctx: AppContext) => Promise<World>;
export type CreateExperience = (ctx: AppContext, world: World) => Promise<Experience>;

/** One small test scene, opened with ?dev&lab=<file name>. Put it in src/dev/labs/ (A) or src/experience/labs/ (B). */
export interface Lab {
  update(f: Frame): void;
}
/** Export this as `createLab`. The engine gives an empty scene and draws it with the full picture pipeline. */
export type CreateLab = (ctx: AppContext) => Promise<Lab> | Lab;

/** window.__town, only with ?dev. A provides ready and stats, B adds the rest with Object.assign. */
export interface TownTestHandle {
  ready: boolean;
  phase(): Phase;
  pose(): PlayerPose;
  found(): readonly LieId[];
  go(place: PlaceId): void;
  raise(on: boolean, aim?: LieId | 'door'): void;
  stats(): { calls: number; triangles: number; programs: number; ms: number; tier: Tier };
}

declare global {
  interface Window {
    __town?: Partial<TownTestHandle>;
  }
}
