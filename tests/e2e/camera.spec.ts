import { expect, test } from '@playwright/test';

type Town = {
  pose(): { x: number; z: number };
  camera(): { x: number; y: number; z: number; yaw: number };
  phase(): string;
  ready: boolean;
};
const town = <T>(page: import('@playwright/test').Page, read: (t: Town) => T) =>
  page.evaluate(`(${read.toString()})(window.__town)`) as Promise<T>;

test('arrows walk, W A S D look around, and the view comes home', async ({ page, isMobile }) => {
  test.skip(isMobile, 'keys');
  await page.addInitScript(() => sessionStorage.setItem('town.seen', '1'));
  await page.goto('/?dev');
  await page.waitForFunction(() => window.__town?.ready);
  await page.locator('.title-start').press('Enter');
  await expect.poll(() => town(page, (t) => t.phase())).toBe('play');
  const card = page.locator('.keys-card.on');
  await expect(card).toBeVisible();

  // Looking never walks
  const start = await town(page, (t) => ({ pose: t.pose(), cam: t.camera() }));
  await page.keyboard.down('KeyD');
  await expect.poll(async () => start.cam.yaw - (await town(page, (t) => t.camera().yaw))).toBeGreaterThan(0.4);
  await page.keyboard.up('KeyD');
  expect(await town(page, (t) => t.pose())).toMatchObject({ x: start.pose.x, z: start.pose.z });

  // It stays while the visitor stands still, and the lantern goes up without moving it home
  await page.keyboard.down('Space');
  await page.waitForTimeout(1200);
  await page.keyboard.up('Space');
  expect(start.cam.yaw - (await town(page, (t) => t.camera().yaw))).toBeGreaterThan(0.4);

  // Walking on: straight north although the view was turned, and the view drifts back
  await page.keyboard.down('ArrowUp');
  await expect.poll(async () => start.cam.yaw - (await town(page, (t) => t.camera().yaw)), { timeout: 15_000 }).toBeLessThan(0.06);
  await page.keyboard.up('ArrowUp');
  const after = await town(page, (t) => t.pose());
  expect(after.z).toBeLessThan(start.pose.z - 2);
  expect(Math.abs(after.x - start.pose.x)).toBeLessThan(0.5);
  await expect(card).toBeHidden();

  // Backing away with S: the camera rises
  const low = await town(page, (t) => t.camera().y);
  await page.evaluate(() => (window.__town as unknown as { stand(x: number, z: number): void }).stand(0, -80));
  await page.keyboard.down('KeyS');
  await page.keyboard.down('ArrowDown');
  await expect.poll(() => town(page, (t) => t.camera().y)).toBeGreaterThan(low + 0.8);
  await page.keyboard.up('ArrowDown');
  await page.keyboard.up('KeyS');
});
