import { expect, test } from '@playwright/test';
import { asAdmin, openAdminPanel } from './front';
import { slow } from './slow';

/** Move Config (owner, 13/12/2026): an ability's description, picture and touch button size can be edited, in a layout split into sections. */
test('ability words, picture slot and touch button size are editable and kept by Local Save', async ({ page }) => {
  test.setTimeout(slow(120_000));
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => false });
    sessionStorage.setItem('stickman-arena.no-shell', '1');
  });
  await asAdmin(page);
  await page.goto('/?mute');
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
  await openAdminPanel(page);
  await page.locator('.main-menu [data-fighter="shroud"]').click();
  const details = page.locator('.mm-details');
  await details.locator('.mm-d-config').click();
  await details.locator('.fc-tabs [data-tab="moves"]').click();
  const card = details.locator('.fc-group', { hasText: 'Ability 1' }).first();
  for (const h of ['Words and look', 'Cost and timing', 'Damage and effects'])
    await expect(card.locator('.fc-section', { hasText: h })).toHaveCount(1);
  await expect(card.locator('textarea[data-key="ab:a1:description"]')).toBeVisible();
  await expect(card.locator('input[type="file"][data-key="pic:a1"]')).toBeVisible();
  await card.locator('textarea[data-key="ab:a1:description"]').fill('A brand new description.');
  await card.locator('input[data-key="ab:a1:buttonScale"]').fill('1.25');
  await details.locator('.fc-save').click();
  await expect(details.locator('.fc-panel')).toHaveCount(0);
  const saved = await page.evaluate(() => localStorage.getItem('stickman-arena.fighter-overrides.v1'));
  expect(saved).toContain('A brand new description.');
  expect(saved).toContain('"buttonScale":1.25');
  // Nothing else was frozen into the override: only what changed is kept.
  expect(saved).not.toContain('"name"');
});
