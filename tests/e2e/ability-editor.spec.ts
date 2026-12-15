import { expect, test } from '@playwright/test';
import { asAdmin, editAbility } from './front';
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
  const panel = await editAbility(page, 'shroud', 'a1');
  const sections = panel.locator('.fc-sections');
  const chip = (name: string) => sections.locator('.fc-section-chip', { hasText: name });
  for (const h of ['Words and look', 'Cost and timing', 'Damage and effects']) await expect(chip(h)).toHaveCount(1);
  const card = panel.locator('.fc-group').first();
  await chip('Words and look').click();
  await expect(card.locator('textarea[data-key="ab:a1:description"]')).toBeVisible();
  await expect(card.locator('input[type="file"][data-key="pic:a1"]')).toBeVisible();
  await card.locator('textarea[data-key="ab:a1:description"]').fill('A brand new description.');
  await card.locator('input[data-key="ab:a1:buttonScale"]').fill('1.25');
  const url = page.url();
  // Allow Ability Activation While Knocked Down: off by default, saved per ability.
  await chip('Damage and effects').click();
  const toggle = card.locator('[data-key="ab:a1:survivesKnockdown"]');
  await expect(toggle).toBeVisible();
  await expect(toggle).not.toBeChecked();
  await toggle.check();
  await panel.locator('.fc-save').click();
  await expect(page.locator('.fc-panel')).toBeVisible(); // Local Save keeps the admin in the editor (owner, 15/12/2026)
  await expect(page.locator('.fc-message')).toContainText('Saved on this device');
  await page.getByRole('button', { name: 'Back to the list', exact: true }).click();
  await expect(page.locator('.fc-panel')).toHaveCount(0);
  expect(page.url()).toBe(url); // Local Save never takes the admin anywhere
  await expect(page.locator('.ac-ability-row[data-fighter="shroud"][data-slot="a1"]')).toBeVisible();
  const saved = await page.evaluate(() => localStorage.getItem('stickman-arena.fighter-overrides.v1'));
  expect(saved).toContain('A brand new description.');
  expect(saved).toContain('"buttonScale":1.25');
  expect(saved).toContain('"survivesKnockdown":true');
  // Nothing else was frozen into the override: only what changed is kept.
  expect(saved).not.toContain('"name"');
});
