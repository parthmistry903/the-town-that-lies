import { expect, test } from '@playwright/test';
import { found, start, watch } from './helpers.ts';

test('open, start, and find the gate sign with the keyboard only', async ({ page }) => {
  const { problems } = watch(page);
  // The real street, not the grey one, with the whole opening shot
  await start(page, 'dev', true);
  await page.keyboard.down('ArrowUp');
  await page.waitForFunction(() => (window.__town?.pose?.().z ?? 9) < -0.5);
  await page.keyboard.up('ArrowUp');
  await page.keyboard.down('Space');
  await expect.poll(() => found(page)).toContain('sign');
  await page.keyboard.up('Space');
  expect(problems).toEqual([]);
});
