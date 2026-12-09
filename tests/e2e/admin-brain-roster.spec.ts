import { expect, test } from '@playwright/test';
import { asAdmin, openAdminPanel } from './front';
import { slow } from './slow';

/**
 * Plan Phase 3 (06/12/2026): the Other tab of a fighter's settings holds the AI brain and the roster switch; both are held to limits on Local Save.
 */
test('Other tab: brain settings save and show as a change; Inferno cannot be taken off the roster', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-chromium', 'one run is enough');
  test.setTimeout(slow(120_000));
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => false });
    sessionStorage.setItem('stickman-arena.no-shell', '1');
  });
  await asAdmin(page);
  await page.goto('/?mute');
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
  await openAdminPanel(page);
  await page.locator('.main-menu [data-fighter="inferno"]').click();
  await page.locator('.mm-d-config').click();
  await page.locator('.fc-tabs button[data-tab="other"]').click();
  const panel = page.locator('.fc-panel');
  await expect(panel).toContainText('Opponent brain (this fighter only)');
  await expect(panel).toContainText('Available to players');
  await expect(panel).toContainText('AI reaction time');

  // A value outside its limit is refused with a reason, and nothing is saved.
  const melee = panel.locator('input[data-key="brain:meleeBias"]');
  await melee.fill('1.5');
  await melee.dispatchEvent('change');
  await panel.locator('.fc-save').click();
  await expect(panel.locator('.fc-message')).toContainText('outside the allowed range');
  await expect(panel).toBeVisible();

  // Inferno stays on the roster: the tutorial uses him.
  await melee.fill('0.3');
  await melee.dispatchEvent('change');
  const roster = panel.locator('input[data-key="def:capabilities.isPlayable"]');
  await roster.uncheck();
  await panel.locator('.fc-save').click();
  await expect(panel.locator('.fc-message')).toContainText('tutorial fighter');

  // Back to available: the brain change saves, and the Local Save note appears on the details card.
  await roster.check();
  await panel.locator('.fc-save').click();
  await expect(page.locator('.mm-d-saved')).toHaveText('Saved on this device (Local Save).');
  const saved = await page.evaluate(() => localStorage.getItem('stickman-arena.fighter-overrides.v1'));
  expect(JSON.parse(saved ?? '{}').inferno.brain).toEqual({ meleeBias: 0.3 });
});
