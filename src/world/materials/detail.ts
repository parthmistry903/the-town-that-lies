import { mulberry32 } from '../../shared/math.ts';

export const DETAIL_SIZE = 256;

/** Smooth noise that repeats after px, py cells, on a 0..1 square. */
const tiledNoise = (seed: number, px: number, py: number) => {
  const random = mulberry32(seed);
  const values = Float32Array.from({ length: px * py }, () => random());
  const get = (x: number, y: number) => values[(((y % py) + py) % py) * px + (((x % px) + px) % px)] as number;
  return (u: number, v: number): number => {
    const x = u * px;
    const y = v * py;
    const i = Math.floor(x);
    const j = Math.floor(y);
    let f = x - i;
    let g = y - j;
    f = f * f * (3 - 2 * f);
    g = g * g * (3 - 2 * g);
    const a = get(i, j) + (get(i + 1, j) - get(i, j)) * f;
    const b = get(i, j + 1) + (get(i + 1, j + 1) - get(i, j + 1)) * f;
    return a + (b - a) * g;
  };
};
const layered = (seed: number, px: number, py: number, octaves: number, gain = 0.5) => {
  const layers = Array.from({ length: octaves }, (_, o) => tiledNoise(seed + o * 101, px << o, py << o));
  return (u: number, v: number): number => {
    let sum = 0;
    let weight = 0;
    let a = 1;
    for (const layer of layers) {
      sum += layer(u, v) * a;
      weight += a;
      a *= gain;
    }
    return sum / weight;
  };
};
const sharpen = (x: number, by: number) => Math.min(1, Math.max(0, (x - 0.5) * by + 0.5));

/**
 * The only texture on walls and wood, made here instead of downloaded.
 * r fine grain, g long wood grain along u, b pores and cracks, a large stains.
 */
export const detailPixels = (): Uint8Array => {
  const S = DETAIL_SIZE;
  const fine = layered(11, 24, 24, 3, 0.7);
  const warp = layered(23, 3, 3, 2);
  const rings = layered(31, 2, 26, 3, 0.62);
  const fibre = tiledNoise(37, 6, 128);
  const crackA = layered(41, 5, 5, 3);
  const crackB = layered(43, 7, 7, 3);
  const pores = tiledNoise(47, 96, 96);
  const stain = layered(53, 3, 3, 4, 0.55);
  const out = new Uint8Array(S * S * 4);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const u = x / S;
      const v = y / S;
      const o = (y * S + x) * 4;
      const bend = (warp(u, v) - 0.5) * 0.09;
      const wood = sharpen(rings(u, v + bend), 2.2) * 0.7 + fibre(u, v + bend * 0.5) * 0.3;
      const crack = Math.min(Math.abs(crackA(u, v) - 0.5), Math.abs(crackB(u, v) - 0.5)) * 2;
      const lines = Math.min(1, crack * 14);
      out[o] = sharpen(fine(u, v), 1.7) * 255;
      out[o + 1] = wood * 255;
      out[o + 2] = (lines * 0.75 + (pores(u, v) > 0.2 ? 0.25 : 0)) * 255;
      out[o + 3] = sharpen(stain(u, v), 2.4) * 255;
    }
  return out;
};
