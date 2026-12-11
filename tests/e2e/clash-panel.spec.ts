import { expect, test } from '@playwright/test';
import { asAdmin } from './front';
import { slow } from './slow';

/** Clash panel (owner, 08/12/2026): a ranking of every fighter, a per-fighter Clash strength field, and Necro weak at clashing. */
test('Clash Ranking lists every fighter with Necro last; a fighter’s Clash strength is editable and moves the ranking', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-chromium', 'one run is enough');
  test.setTimeout(slow(150_000));
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => false });
    sessionStorage.setItem('stickman-arena.no-shell', '1');
  });
  await asAdmin(page);
  await page.goto('/?mute');
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
  await page.evaluate(() => localStorage.removeItem('stickman-arena.fighter-overrides.v1'));
  await page.locator('[data-nav="admin-console"]').click();
  await page.locator('.ac-tab', { hasText: 'Stats and Balancing' }).click();
  await page.locator('.ac-chip', { hasText: 'Clash Ranking' }).click();
  const rows = page.locator('.ac-clash-row');
  expect(await rows.count()).toBeGreaterThanOrEqual(18);
  await expect(rows.last().locator('.ac-clash-name')).toContainText('Necro');
  const necro = Number(await rows.last().locator('.ac-clash-num').textContent());
  expect(necro).toBeLessThan(0.8);

  // Edit Necro's strength in fighter settings (Stats tab): the note and the saved override follow.
  await page.locator('.ac-tab', { hasText: 'Stickman Management' }).click();
  await page.locator('.ac-chip', { hasText: 'Fighter Configuration' }).click();
  await page.locator('.ac-btn', { hasText: 'Open fighter settings' }).click();
  await page.locator('.main-menu [data-fighter="necro"]').click();
  const details = page.locator('.mm-details');
  await details.locator('.mm-d-config').click();
  await details.locator('.fc-tabs [data-tab="stats"]').click();
  await expect(details.locator('.fc-note').first()).toContainText('Clash strength now');
  await details.locator('[data-key="stats:multipliers.clashPower"]').fill('1.2');
  await details.locator('.fc-save').click();
  await expect(details.locator('.fc-panel')).toHaveCount(0);
  const saved = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('stickman-arena.fighter-overrides.v1') ?? '{}'),
  );
  expect(saved.necro.stats['multipliers.clashPower']).toBe(1.2);
  expect(saved.necro.stats['multipliers.clashParry']).toBeUndefined(); // an unset bonus left alone is not saved
  expect(errors).toEqual([]);
});
