import { expect, test } from '@playwright/test';
import { UPDATES } from '../../src/data/presentation/updates';

/** Owner, 17/12/2026: the menu's update bar lists every update, newest first, marks unseen ones NEW and remembers what was seen across a refresh. */
test('the update bar lists every update newest first and remembers what was opened', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-chromium', 'one run is enough');
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => false });
    sessionStorage.setItem('stickman-arena.no-shell', '1');
    localStorage.setItem('stickman-arena.player-name.v1', 'Katim');
  });
  await page.goto('/?mute');
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: 60_000 });
  const bar = page.locator('.fe-updates');
  await expect(bar.locator('.fe-updates-tag')).toHaveText('NEW');
  await bar.locator('.fe-updates-head').click();
  const ids = await bar.locator('.fe-update').evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.updateId));
  expect(ids).toEqual(UPDATES.map((u) => u.id));
  await expect(bar.locator('.fe-update-new').first()).toBeVisible();
  await page.reload();
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: 60_000 });
  await expect(page.locator('.fe-updates .fe-updates-tag')).toHaveText('UPDATED');
  await expect(page.locator('.fe-updates .fe-update-new')).toHaveCount(0);
  await expect(page.locator('.fe-updates .fe-update')).toHaveCount(UPDATES.length);
});
