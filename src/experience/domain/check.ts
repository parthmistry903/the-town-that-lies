import { lookups, readTxt, type Spf, type TxtReply, type Verdict, verdict } from './rules.ts';

const DNS = 'https://cloudflare-dns.com/dns-query';
/** Some name servers really take more than four seconds. A slow true answer is better than "try again". */
const LIMIT_MS = 8000;

const ask = async (name: string, get: typeof fetch): Promise<TxtReply> => {
  try {
    const r = await get(`${DNS}?name=${encodeURIComponent(name)}&type=TXT`, {
      headers: { accept: 'application/dns-json' },
      signal: AbortSignal.timeout(LIMIT_MS),
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
    });
    return r.ok ? readTxt(await r.json()) : { state: 'failed' };
  } catch {
    return { state: 'failed' };
  }
};

/** Asks the public DNS, only when the visitor pressed the button. domain comes from cleanDomain(). */
export const checkDomain = async (domain: string, get: typeof fetch = fetch): Promise<{ result: Verdict; spf: Spf | null }> => {
  const [own, ...rules] = await Promise.all([ask(domain, get), ...lookups(domain).map((n) => ask(n, get))]);
  return verdict(rules, own as TxtReply);
};
