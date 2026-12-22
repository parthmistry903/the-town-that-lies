import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import { MENU, PLACES, ROOM, TITLE } from '../../src/content/copy.ts';
import { ready, start, watch } from './helpers.ts';

const clean = async (page: Page, where: string) => {
  // Fades would count as low contrast.
  await page.waitForTimeout(900);
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa', 'best-practice']).analyze();
  expect(violations.map((v) => `${where}: ${v.id} ${v.nodes.map((n) => `${n.target} ${n.failureSummary}`).join(' | ')}`)).toEqual([]);
};

test('axe finds nothing on any page, and everything works by keyboard', async ({ page }) => {
  const { problems } = watch(page);
  await ready(page);
  await clean(page, 'title');
  await start(page);
  await clean(page, 'street');

  // Notebook: opens with the focus inside, Escape gives it back
  await page.evaluate(() => window.__town?.raise?.(true, 'sign'));
  await expect(page.locator('.note.on')).toBeVisible({ timeout: 8000 });
  await page.evaluate(() => window.__town?.raise?.(false));
  await clean(page, 'note');
  const book = page.getByRole('button', { name: /^Notebook/ });
  await book.press('Enter');
  await expect(page.getByRole('heading', { name: MENU.notebook })).toBeFocused();
  await clean(page, 'notebook');
  await page.getByRole('button', { name: 'The welcome sign' }).press('Enter');
  await expect(page.getByRole('heading', { name: 'The welcome sign' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(book).toBeFocused();

  // Menu: a real dialog
  const menu = page.getByRole('button', { name: MENU.open });
  await menu.press('Enter');
  await clean(page, 'menu');
  await page.getByRole('switch', { name: MENU.calm }).press('Space');
  await expect(page.locator('html')).toHaveAttribute('data-calm', 'true');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();
  await menu.press('Enter');
  await page.getByRole('button', { name: PLACES.post }).press('Enter');
  await expect.poll(() => page.evaluate(() => window.__town?.pose?.().z)).toBeCloseTo(-65.4, 0);
  await expect(page.locator('#stage canvas')).toHaveAttribute('aria-label', new RegExp(PLACES.post));

  // The last door, skipped with Escape, and the room
  await page.evaluate(() => {
    window.__town?.go?.('door');
    window.__town?.raise?.(true, 'door');
  });
  await page.waitForFunction(() => window.__town?.phase?.() === 'door');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('heading', { name: ROOM.title })).toBeFocused();
  await clean(page, 'room');
  await page.getByRole('button', { name: ROOM.back }).press('Enter');
  await expect(page.getByRole('heading', { name: ROOM.title })).toBeHidden();
  expect(await page.evaluate(() => window.__town?.phase?.())).toBe('play');
  expect(problems).toEqual([]);
});

test('the text version stands on its own, without scripts', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto('/text/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.getByText('This one looks the same either way.')).toBeVisible();
  await expect(page.getByRole('heading', { name: ROOM.limitsHeading })).toBeVisible();
  await context.close();
  const scripted = await browser.newContext();
  const again = await scripted.newPage();
  await again.goto('/text/');
  await clean(again, 'text');
  await scripted.close();
});

test('the page works at 200 % zoom and on a very small phone', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await ready(page);
  const inside = async (name: string) => {
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    expect(wide, `${name} is wider than the screen`).toBeLessThanOrEqual(0);
  };
  await inside('title');
  for (const b of [page.getByRole('button', { name: TITLE.start }), page.getByRole('link', { name: TITLE.text })]) {
    await expect(b).toBeInViewport({ ratio: 1 });
    expect((await b.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  }
  await page.setViewportSize({ width: 640, height: 360 });
  await expect(page.getByRole('button', { name: TITLE.start })).toBeInViewport({ ratio: 1 });
  await start(page);
  await page.getByRole('button', { name: MENU.open }).click();
  const last = page.getByRole('button', { name: MENU.goDoor });
  await last.scrollIntoViewIfNeeded();
  await expect(last).toBeInViewport({ ratio: 1 });
});
