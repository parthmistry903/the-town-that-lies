import type { LightFn } from './kit/pack.ts';
import { LAMP_REACH, LAMPS, type Lamp, lampFalloff } from './lamps.ts';

/** Lamp light without shadows or bounces. For test scenes, and for the street while there is no bake file. */
export const liveLight =
  (lamps: readonly Lamp[] = LAMPS): LightFn =>
  (x, y, z, nx, ny, nz, out, at) => {
    let r = 0;
    let g = 0;
    let b = 0;
    let dx = 0;
    let dy = 0;
    let dz = 0;
    for (const lamp of lamps) {
      const lx = lamp.pos[0] - x;
      const ly = lamp.pos[1] - y;
      const lz = lamp.pos[2] - z;
      const d2 = lx * lx + ly * ly + lz * lz;
      if (d2 > LAMP_REACH * LAMP_REACH) continue;
      const d = Math.sqrt(d2) || 1;
      const facing = (lx * nx + ly * ny + lz * nz) / d;
      const light = lamp.power * lampFalloff(d2) * Math.max(0, facing);
      r += lamp.color[0] * light;
      g += lamp.color[1] * light;
      b += lamp.color[2] * light;
      dx += (lx / d) * light;
      dy += (ly / d) * light;
      dz += (lz / d) * light;
    }
    const l = Math.hypot(dx, dy, dz);
    out[at] = r;
    out[at + 1] = g;
    out[at + 2] = b;
    out[at + 3] = 0.55 + 0.45 * Math.min(1, Math.max(0, y));
    out[at + 4] = l > 0 ? dx / l : nx;
    out[at + 5] = l > 0 ? dy / l : ny;
    out[at + 6] = l > 0 ? dz / l : nz;
  };
