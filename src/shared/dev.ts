import type { DevFlags } from './api.ts';
import { LIE_IDS, PLACE_IDS } from './ids.ts';

const pick = <T extends string>(v: string | null, allowed: readonly T[]): T | null => (allowed.includes(v as T) ? (v as T) : null);

const num = (v: string | null): number | null => {
  if (v === null || v.trim() === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

/** Nothing here changes the site unless ?dev is in the address. */
export const parseDevFlags = (search: string): DevFlags => {
  const q = new URLSearchParams(search);
  const enabled = q.has('dev');
  const get = (k: string): string | null => (enabled ? q.get(k) : null);
  return {
    enabled,
    stub: pick(get('stub'), ['world', 'experience'] as const) ?? 'none',
    lab: get('lab'),
    shot: pick(get('shot'), [...PLACE_IDS, 'moon'] as const),
    aim: pick(get('aim'), [...LIE_IDS, 'door'] as const),
    raise: num(get('raise')),
    time: num(get('t')),
    tier: pick(get('tier'), ['low', 'medium', 'high'] as const),
    found: get('found') === 'all' ? 'all' : 'none',
    hud: get('hud') !== '0',
  };
};
