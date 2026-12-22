import { expect, type Page, test } from '@playwright/test';
import { LIE_IDS, LIE_PLACE, type LieId, type PlaceId } from '../../src/shared/ids.ts';
import { found, start, watch } from './helpers.ts';

type Handle = NonNullable<Window['__town']> & { where(id: LieId | 'door'): readonly [number, number]; doorTested(): number };
const where = (page: Page, id: LieId | 'door') => page.evaluate((i) => (window.__town as Handle).where(i), id);
const go = async (page: Page, id: LieId | 'door') => {
  const place: PlaceId = id === 'door' ? 'door' : (LIE_PLACE[id] ?? 'gate');
  await page.evaluate((x) => window.__town?.go?.(x), place);
  await page.waitForTimeout(250);
};
const done = async (page: Page, id: LieId | 'door') => {
  const tested = () => page.evaluate(() => (window.__town as Handle).doorTested());
  if (id === 'door') await expect.poll(tested, { intervals: [100] }).toBeGreaterThan(0);
  else await expect.poll(() => found(page), { intervals: [100], message: id, timeout: 7000 }).toContain(id);
};

const ALL = [...LIE_IDS, 'door'] as const;

test('all nine lies and the door by keyboard', async ({ page, isMobile }) => {
  test.skip(isMobile, 'no keyboard');
  const { problems } = watch(page);
  await start(page);
  for (const id of ALL) {
    await go(page, id);
    await page.keyboard.down('Space');
    await done(page, id);
    await page.keyboard.up('Space');
  }
  expect(problems).toEqual([]);
});

test('all nine lies and the door by mouse', async ({ page, isMobile }) => {
  test.skip(isMobile, 'no mouse');
  await start(page);
  for (const id of ALL) {
    await go(page, id);
    if (id === 'moon') {
      await page.mouse.move(640, 4);
      await page.waitForTimeout(1800);
    }
    await page.mouse.move(...(await where(page, id)));
    await page.mouse.down();
    // The picture moves a little with the pointer, so point again, as a hand does.
    await page.waitForTimeout(350);
    await page.mouse.move(...(await where(page, id)));
    await done(page, id);
    await page.mouse.up();
  }
});

test('all nine lies and the door by touch', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'no finger');
  await start(page);
  const cdp = await page.context().newCDPSession(page);
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', at?: readonly [number, number]) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: at ? [{ x: at[0], y: at[1] }] : [] });
  const under = async (id: LieId | 'door'): Promise<[number, number]> => {
    const [x, y] = await where(page, id);
    return [x, Math.max(2, y + 44)];
  };
  for (const id of ALL) {
    await go(page, id);
    await touch('touchStart', await under(id));
    await page.waitForTimeout(300);
    // The picture moves with the finger, so the finger follows, as a hand does.
    for (let i = 0; i < (id === 'moon' ? 12 : 1); i++) {
      await touch('touchMove', await under(id));
      await page.waitForTimeout(100);
    }
    await done(page, id);
    await touch('touchEnd');
  }
});
