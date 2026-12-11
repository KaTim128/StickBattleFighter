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
  // Fighter settings opened from the console offer only Preview and Back: even a saved tournament's Resume button never shows here (owner, 13/12/2026).
  const hidden = await page.evaluate(() => {
    const b = document.createElement('button');
    b.className = 'mm-arena mm-resume';
    document.querySelector('.main-menu')?.append(b);
    const shown = getComputedStyle(b).display !== 'none';
    b.remove();
    return !shown;
  });
  expect(hidden).toBe(true);
  const url = page.url();
  // Allow Ability Activation While Knocked Down: off by default, saved per ability.
  const toggle = card.locator('[data-key="ab:a1:survivesKnockdown"]');
  await expect(toggle).toBeVisible();
  await expect(toggle).not.toBeChecked();
  await toggle.check();
  await details.locator('.fc-save').click();
  await expect(details.locator('.fc-panel')).toHaveCount(0);
  expect(page.url()).toBe(url); // Local Save never takes the admin anywhere
  await expect(page.locator('.main-menu')).toBeVisible();
  const saved = await page.evaluate(() => localStorage.getItem('stickman-arena.fighter-overrides.v1'));
  expect(saved).toContain('A brand new description.');
  expect(saved).toContain('"buttonScale":1.25');
  expect(saved).toContain('"survivesKnockdown":true');
  // Nothing else was frozen into the override: only what changed is kept.
  expect(saved).not.toContain('"name"');
});
