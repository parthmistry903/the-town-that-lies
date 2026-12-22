import type { Quality } from '../shared/api.ts';
import type { Tier } from '../shared/ids.ts';

export const PIXEL_RATIO: Readonly<Record<Tier, number>> = { low: 1.25, medium: 1.5, high: 2 };

export const startTier = (): Tier => {
  const memory = (navigator as { deviceMemory?: number }).deviceMemory ?? 8;
  if (matchMedia('(pointer: coarse)').matches || navigator.hardwareConcurrency <= 4 || memory <= 4) return 'low';
  return 'high';
};

export const startQuality = (tier: Tier): Quality => ({ tier, pixelRatio: Math.min(devicePixelRatio, PIXEL_RATIO[tier]) });
