import { describe, expect, it } from 'vitest';
import { cleanDomain, lookups, parseDmarc, parseSpf, readTxt, type TxtReply, verdict } from '../../../src/experience/domain/rules.ts';

const ok = (...records: string[]): TxtReply => ({ state: 'ok', records });
const gone: TxtReply = { state: 'missing' };
const failed: TxtReply = { state: 'failed' };

describe('cleanDomain', () => {
  it.each([
    ['example.com', 'example.com'],
    ['  Example.COM  ', 'example.com'],
    ['https://Mail.Example.com/path', 'mail.example.com'],
    ['someone@example.com', 'example.com'],
    ['Bank <info@example.com>', 'example.com'],
    ['mailto:info@example.com?subject=x', 'example.com'],
    ['www.example.com', 'example.com'],
    ['http://user:pw@example.com:8080/a?b#c', 'example.com'],
    ['example.com.', 'example.com'],
    ['www.com', 'www.com'],
    ['bücher.example', 'xn--bcher-kva.example'],
    ['xn--bcher-kva.example', 'xn--bcher-kva.example'],
    ['my-bank.co.in', 'my-bank.co.in'],
  ])('%s becomes %s', (input, want) => expect(cleanDomain(input)).toBe(want));
  it.each([
    '',
    '   ',
    'example',
    'exa mple.com',
    '-bad.com',
    'bad-.com',
    'a..com',
    '.com',
    '127.0.0.1',
    '[::1]',
    `${'a'.repeat(64)}.com`,
    'under_score.com',
    `${'a.'.repeat(130)}com`,
    'ex%61mple.com',
  ])('refuses %j', (input) => expect(cleanDomain(input)).toBeNull());
});

describe('lookups', () => {
  it('asks a plain domain once', () => expect(lookups('example.com')).toEqual(['_dmarc.example.com']));
  it('walks up to two labels', () =>
    expect(lookups('a.b.example.com')).toEqual(['_dmarc.a.b.example.com', '_dmarc.b.example.com', '_dmarc.example.com']));
  it('asks at most five names, the full one first and the shortest last', () => {
    const names = lookups('1.2.3.4.5.6.example.com');
    expect(names).toHaveLength(5);
    expect(names[0]).toBe('_dmarc.1.2.3.4.5.6.example.com');
    expect(names[4]).toBe('_dmarc.example.com');
  });
});

describe('readTxt', () => {
  it('joins long records', () =>
    expect(readTxt({ Status: 0, Answer: [{ type: 16, data: '"v=DMARC1; p=re" "ject"' }] })).toEqual(ok('v=DMARC1; p=reject')));
  it('reads values without quotes', () =>
    expect(readTxt({ Status: 0, Answer: [{ type: 16, data: 'v=spf1 -all' }] })).toEqual(ok('v=spf1 -all')));
  it('undoes escapes', () => expect(readTxt({ Status: 0, Answer: [{ type: 16, data: '"a\\"b\\\\c\\059"' }] })).toEqual(ok('a"b\\c;')));
  it('skips the alias rows', () =>
    expect(readTxt({ Status: 0, Answer: [{ type: 5, data: 'other.example.' }, { type: 16, data: '"x"' }, null] })).toEqual(ok('x')));
  it('knows an empty answer from a name that does not exist', () => {
    expect(readTxt({ Status: 0 })).toEqual(ok());
    expect(readTxt({ Status: 3 })).toEqual(gone);
  });
  it.each([null, 'x', {}, { Status: 2 }, { Status: '0' }])('calls %j a failure', (a) => expect(readTxt(a)).toEqual(failed));
});

describe('parseDmarc', () => {
  it('reads a full record in any case and spacing', () =>
    expect(parseDmarc([' V=dmarc1 ; P = Reject;sp=NONE; pct=50 ; rua=mailto:a@b.c; zz=1;; '])).toEqual({
      p: 'reject',
      sp: 'none',
      pct: 50,
      testing: false,
    }));
  it('ignores other text records', () => expect(parseDmarc(['hello', 'v=DMARC1; p=none'])?.p).toBe('none'));
  it('counts two records as none', () => expect(parseDmarc(['v=DMARC1; p=none', 'v=DMARC1; p=reject'])).toBeNull());
  it('refuses other versions', () => expect(parseDmarc(['v=DMARC10; p=reject'])).toBeNull());
  it('refuses a record without a rule', () => expect(parseDmarc(['v=DMARC1'])).toBeNull());
  it('reads a broken rule that asks for reports as watching', () =>
    expect(parseDmarc(['v=DMARC1; p=block; rua=mailto:a@b.c'])?.p).toBe('none'));
  it.each([['pct=abc'], ['pct='], ['pct=-5']])('takes a broken %s as 100', (pct) =>
    expect(parseDmarc([`v=DMARC1; p=reject; ${pct}`])?.pct).toBe(100),
  );
});

describe('parseSpf', () => {
  it.each([
    [['v=spf1 include:_spf.example.com ~all'], 'present'],
    [['V=SPF1 -ALL'], 'present'],
    [['v=spf1 +all'], 'open'],
    [['v=spf1 mx all'], 'open'],
    [['v=spf1 ip4:1.2.3.4'], 'present'],
    [['v=spf10 -all'], 'missing'],
    [['v=spf1 -all', 'v=spf1 ~all'], 'missing'],
    [['google-site-verification=1'], 'missing'],
    [[], 'missing'],
  ] as const)('%j is %s', (records, want) => expect(parseSpf(records)).toBe(want));
});

describe('verdict', () => {
  const own = ok('v=spf1 -all');
  const of = (...replies: TxtReply[]) => verdict(replies, own).result;
  it.each([
    ['v=DMARC1; p=reject', 'strong'],
    ['v=DMARC1; p=quarantine', 'strong'],
    ['v=DMARC1; p=quarantine; pct=99', 'partial'],
    ['v=DMARC1; p=reject; pct=0', 'partial'],
    ['v=DMARC1; p=none', 'watching'],
    ['v=DMARC1; p=quarantine; t=y', 'watching'],
    ['v=DMARC1; p=reject; t=y', 'strong'],
    ['nothing useful', 'none'],
  ])('%s is %s', (record, want) => expect(of(ok(record))).toBe(want));
  it('uses sp from a parent before p', () => expect(of(gone, ok('v=DMARC1; p=reject; sp=none'))).toBe('watching'));
  it('uses p from a parent without sp', () => expect(of(gone, ok('v=DMARC1; p=reject'))).toBe('strong'));
  it('ignores sp on the domain itself', () => expect(of(ok('v=DMARC1; p=reject; sp=none'))).toBe('strong'));
  it('lets the closest rule win', () => expect(of(ok('v=DMARC1; p=none'), ok('v=DMARC1; p=reject'))).toBe('watching'));
  it('does not guess when a closer name gave no answer', () => expect(of(failed, ok('v=DMARC1; p=reject'))).toBe('failed'));
  it('knows a domain that does not exist', () => expect(verdict([gone], gone)).toEqual({ result: 'missing', spf: null }));
  it('answers with the rule even when the domain itself did not answer', () =>
    expect(verdict([ok('v=DMARC1; p=reject')], failed)).toEqual({ result: 'strong', spf: null }));
  it('does not say "no rule" when half the answers are missing', () => expect(verdict([gone], failed).result).toBe('failed'));
  it('adds the list of senders as a side note', () => expect(verdict([gone], ok('v=spf1 +all'))).toEqual({ result: 'none', spf: 'open' }));
});
