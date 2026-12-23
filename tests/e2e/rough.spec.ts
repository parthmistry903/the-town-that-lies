import { expect, test } from '@playwright/test';
import { FALLBACK, MENU, ROOM, TITLE } from '../../src/content/copy.ts';
import { found, ready, start, watch } from './helpers.ts';

test('a reload keeps what was found, and "start again" forgets it', async ({ page }) => {
  await start(page);
  await page.evaluate(() => window.__town?.raise?.(true, 'sign'));
  await expect.poll(() => found(page)).toContain('sign');
  await page.reload();
  await page.waitForFunction(() => window.__town?.ready === true);
  expect(await found(page)).toEqual(['sign']);
  // The second start skips the crane.
  const t = Date.now();
  await page.getByRole('button', { name: TITLE.start }).click();
  await page.waitForFunction(() => window.__town?.phase?.() === 'play');
  expect(Date.now() - t).toBeLessThan(3500);
  await page.getByRole('button', { name: MENU.open }).click();
  await page.getByRole('button', { name: MENU.restart }).click();
  await page.getByRole('button', { name: MENU.restartSure }).click();
  await expect.poll(() => found(page)).toEqual([]);
});

test('no WebGL: the title offers the words', async ({ page }) => {
  await page.addInitScript(() => {
    const real = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
      return type === 'webgl2' ? null : real.call(this, type as '2d', ...(rest as []));
    } as typeof real;
  });
  await page.goto('/');
  await expect(page.getByText(FALLBACK.noWebgl)).toBeVisible();
  await expect(page.getByRole('link', { name: TITLE.text }).first()).toHaveAttribute('href', '/text/');
});

test('blocked storage, less motion, no sound, and a window that changes during the intro', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => {
    for (const box of ['localStorage', 'sessionStorage'])
      Object.defineProperty(window, box, {
        get() {
          throw new DOMException('blocked', 'SecurityError');
        },
      });
    Object.defineProperty(window, 'AudioContext', { value: undefined });
  });
  const { problems } = watch(page);
  await ready(page);
  await expect(page.locator('html')).toHaveAttribute('data-calm', 'true');
  await page.getByRole('button', { name: TITLE.start }).click();
  await page.setViewportSize({ width: 700, height: 500 });
  await page.waitForFunction(() => window.__town?.phase?.() === 'play');
  await page.evaluate(() => window.__town?.raise?.(true, 'sign'));
  await expect.poll(() => found(page)).toContain('sign');
  expect(problems).toEqual([]);
});

test('the room opens directly, with everything a recruiter needs', async ({ page }) => {
  await page.goto('/#room');
  await expect(page.getByRole('heading', { name: ROOM.title })).toBeVisible();
  for (const name of [ROOM.portfolio, ROOM.resume, ROOM.github, ROOM.linkedin, ROOM.email])
    await expect(page.getByRole('link', { name }).first()).toBeVisible();
  await expect(page.getByRole('heading', { name: ROOM.visitHeading })).toBeHidden();
  await page.getByRole('button', { name: ROOM.back }).click();
  await expect(page.getByRole('heading', { name: ROOM.title })).toBeHidden();
  await expect(page.locator('.title-start')).toBeVisible();
  expect(new URL(page.url()).hash).toBe('');
});
