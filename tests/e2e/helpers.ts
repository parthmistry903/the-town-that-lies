import { expect, type Page } from '@playwright/test';
import { TITLE } from '../../src/content/copy.ts';

/** Collects everything that must not happen: console errors, crashes and requests to other hosts. */
export const watch = (page: Page): { problems: string[] } => {
  const problems: string[] = [];
  page.on('console', (m) => {
    // The live server is optional. Without it, the browser reports a failed connection, and that is fine.
    if (m.type() === 'error' && !/\/api\/|WebSocket/.test(`${m.text()} ${m.location().url}`)) problems.push(m.text());
  });
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('request', (r) => {
    const url = new URL(r.url());
    if (/^(https?|wss?):$/.test(url.protocol) && url.hostname !== 'localhost') problems.push(`request to ${url.hostname}`);
  });
  return { problems };
};

export const ready = async (page: Page, query = 'dev&stub=world'): Promise<void> => {
  await page.goto(`/?${query}`);
  await page.waitForFunction(() => window.__town?.ready === true);
};

/** Opens the page and lights the lantern with the keyboard. crane: false starts like a second visit, which is quicker. */
export const start = async (page: Page, query?: string, crane = false): Promise<void> => {
  await ready(page, query);
  if (!crane) await page.evaluate(() => sessionStorage.setItem('town.seen', '1'));
  const button = page.getByRole('button', { name: TITLE.start });
  await expect(button).toBeEnabled();
  await button.press('Enter');
  await page.waitForFunction(() => window.__town?.phase?.() === 'play', undefined, { timeout: 12_000 });
};

export const found = (page: Page): Promise<readonly string[]> => page.evaluate(() => window.__town?.found?.() ?? []);
