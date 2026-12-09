import { expect, test } from '@playwright/test';
import { asAdmin } from './front';
import { slow } from './slow';

test('Lore and Content: Lines and World categories exist, and search filters', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-chromium', 'one run is enough');
  test.setTimeout(slow(120_000));
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => false });
    sessionStorage.setItem('stickman-arena.no-shell', '1');
    localStorage.setItem('stickman-arena.test-hooks', '1');
  });
  await asAdmin(page);
  await page.goto('/?mute');
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
  await page.locator('[data-nav="admin-console"]').click();
  await page.locator('.ac-tab', { hasText: 'Lore & Content' }).click();
  for (const c of ['Lines', 'World']) await expect(page.locator('.ac-chip', { hasText: c })).toBeVisible();

  await page.locator('.ac-chip', { hasText: 'Lines' }).click();
  const search = page.locator('[data-lore="search"]');
  const before = await page.locator('.ac-group').count();
  expect(before).toBeGreaterThan(3);
  await search.fill('inferno');
  await expect.poll(() => page.locator('.ac-group').count()).toBe(1);
  await search.fill('');
  await page.locator('.ac-chip', { hasText: 'World' }).click();
  await expect(page.locator('.ac-group', { hasText: 'World notes' })).toHaveCount(1);
});
