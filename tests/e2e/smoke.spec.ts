import { expect, test } from '@playwright/test';
import { found, start, watch } from './helpers.ts';

test('open, start, and find the gate sign with the keyboard only', async ({ page }) => {
  const { problems } = watch(page);
  await start(page, undefined, true);
  await page.keyboard.down('KeyW');
  await page.waitForFunction(() => (window.__town?.pose?.().z ?? 9) < -0.5);
  await page.keyboard.up('KeyW');
  await page.keyboard.down('Space');
  await expect.poll(() => found(page)).toContain('sign');
  await page.keyboard.up('Space');
  expect(problems).toEqual([]);
});
