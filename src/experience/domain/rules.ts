/**
 * Could someone forge a letter from this domain? Pure rules, no network.
 * DMARC: RFC 7489 and its successor (the walk up the name, and t=y for "testing"). SPF: RFC 7208.
 */
export type Policy = 'none' | 'quarantine' | 'reject';
export interface Dmarc {
  p: Policy;
  /** The rule for names below this one, if it differs. */
  sp: Policy | null;
  pct: number;
  /** t=y asks mailboxes to act one level softer than written. */
  testing: boolean;
}
export type Spf = 'present' | 'missing' | 'open';
export type Verdict = 'strong' | 'partial' | 'watching' | 'none' | 'missing' | 'failed';

/** What the DNS said about one name. */
export type TxtReply = { state: 'ok'; records: readonly string[] } | { state: 'missing' } | { state: 'failed' };

const LABEL = /^(?!-)[a-z0-9-]{1,63}(?<!-)$/;

/** Turns whatever was typed or pasted into "example.com", or null. */
export const cleanDomain = (input: string): string | null => {
  let s = input.trim().toLowerCase();
  s = s.replace(/^mailto:/, '').replace(/^[a-z][a-z0-9+.-]*:\/\//, '');
  s = s.split(/[/?#]/, 1)[0] ?? '';
  s = s.slice(s.lastIndexOf('@') + 1).replace(/>$/, '');
  s = s
    .replace(/:\d+$/, '')
    .replace(/\.$/, '')
    .replace(/^www\.(?=[^.]+\.)/, '');
  if (s === '' || /[\s\\%:[\]]/.test(s)) return null;
  try {
    // The browser's own address parser turns other alphabets into punycode.
    s = new URL(`http://${s}`).hostname;
  } catch {
    return null;
  }
  const labels = s.split('.');
  if (s.length > 253 || labels.length < 2 || !labels.every((l) => LABEL.test(l))) return null;
  return /^[0-9]+$/.test(labels.at(-1) as string) ? null : s;
};

/** Names to ask for a DMARC rule, closest first, at most five. */
export const lookups = (domain: string): string[] => {
  const labels = domain.split('.');
  const names = [domain];
  for (let n = Math.min(labels.length - 1, 5); n >= 2; n--) names.push(labels.slice(-n).join('.'));
  return names.slice(0, 5).map((name) => `_dmarc.${name}`);
};

/** One TXT value: "abc" "def" means abcdef. Escapes are \" \\ and \123. */
const joinTxt = (data: string): string => {
  const parts = [...data.matchAll(/"((?:[^"\\]|\\.)*)"/g)].map((m) => m[1] as string);
  const text = parts.length > 0 ? parts.join('') : data;
  return text.replace(/\\(\d{3}|.)/g, (_, c: string) => (c.length === 3 ? String.fromCharCode(Number(c)) : c));
};

/** Reads the JSON answer of Cloudflare's DNS. Anything unexpected is "failed", never a guess. */
export const readTxt = (answer: unknown): TxtReply => {
  if (!answer || typeof answer !== 'object') return { state: 'failed' };
  const { Status, Answer } = answer as { Status?: unknown; Answer?: unknown };
  if (Status === 3) return { state: 'missing' };
  if (Status !== 0) return { state: 'failed' };
  const rows: unknown[] = Array.isArray(Answer) ? Answer : [];
  const records: string[] = [];
  for (const row of rows) {
    const { type, data } = (row ?? {}) as { type?: unknown; data?: unknown };
    if (type === 16 && typeof data === 'string') records.push(joinTxt(data));
  }
  return { state: 'ok', records };
};

const asPolicy = (v: string | undefined): Policy | null => (v === 'none' || v === 'quarantine' || v === 'reject' ? v : null);

/** Two rules on one name cancel each other, as the standard says. */
export const parseDmarc = (records: readonly string[]): Dmarc | null => {
  const own = records.filter((r) => /^\s*v\s*=\s*dmarc1\s*(;|$)/i.test(r));
  if (own.length !== 1) return null;
  const tags = new Map<string, string>();
  for (const part of (own[0] as string).split(';')) {
    const at = part.indexOf('=');
    if (at < 0) continue;
    const key = part.slice(0, at).trim().toLowerCase();
    if (!tags.has(key))
      tags.set(
        key,
        part
          .slice(at + 1)
          .trim()
          .toLowerCase(),
      );
  }
  // A broken p still counts as "watching" when it asks for reports.
  const p = asPolicy(tags.get('p')) ?? (tags.get('rua') ? 'none' : null);
  if (!p) return null;
  const pct = tags.get('pct') ?? '';
  return { p, sp: asPolicy(tags.get('sp')), pct: /^\d{1,3}$/.test(pct) ? Math.min(100, Number(pct)) : 100, testing: tags.get('t') === 'y' };
};

export const parseSpf = (records: readonly string[]): Spf => {
  const own = records.filter((r) => /^\s*v=spf1(\s|$)/i.test(r));
  // More than one list is an error in the standard: mailboxes ignore them all.
  if (own.length !== 1) return 'missing';
  const words = (own[0] as string).trim().toLowerCase().split(/\s+/);
  // The first "all" decides. Without a sign in front it means "+all".
  return /^\+?all$/.test(words.find((w) => /^[+?~-]?all$/.test(w)) ?? '') ? 'open' : 'present';
};

const judge = (rule: Policy, d: Dmarc): Verdict => {
  if (rule === 'none' || (d.testing && rule === 'quarantine')) return 'watching';
  return d.pct < 100 ? 'partial' : 'strong';
};

/**
 * @param dmarc answers for lookups(domain), in the same order
 * @param own the TXT answer for the domain itself. It also tells whether the domain exists.
 */
export const verdict = (dmarc: readonly TxtReply[], own: TxtReply): { result: Verdict; spf: Spf | null } => {
  if (own.state === 'missing') return { result: 'missing', spf: null };
  const spf = own.state === 'ok' ? parseSpf(own.records) : null;
  for (let i = 0; i < dmarc.length; i++) {
    const reply = dmarc[i] as TxtReply;
    // A closer rule may exist that we could not read. Do not judge by the parent then.
    if (reply.state === 'failed') return { result: 'failed', spf };
    const found = reply.state === 'ok' ? parseDmarc(reply.records) : null;
    if (found) return { result: judge(i > 0 ? (found.sp ?? found.p) : found.p, found), spf };
  }
  return { result: own.state === 'failed' || dmarc.length === 0 ? 'failed' : 'none', spf };
};
