import { expect, test } from '@playwright/test';
import { asAdmin, editFighter } from './front';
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
  // AI and difficulty: the opponent brain, held to its limits on Local Save.
  const ai = await editFighter(page, 'AI and difficulty', 'inferno');
  await expect(ai).toContainText('Opponent brain (this fighter only)');
  await expect(ai).toContainText('AI reaction time');
  const melee = ai.locator('input[data-key="brain:meleeBias"]');
  await melee.fill('1.5');
  await melee.dispatchEvent('change');
  await ai.locator('.fc-save').click();
  await expect(ai.locator('.fc-message')).toContainText('outside the allowed range');
  await expect(ai).toBeVisible();
  await melee.fill('0.3');
  await melee.dispatchEvent('change');
  await ai.locator('.fc-save').click();
  await expect(page.locator('.fc-panel')).toBeVisible(); // Local Save keeps the admin in the editor (owner, 15/12/2026)
  await expect(page.locator('.fc-message')).toContainText('Saved on this device');
  await page.getByRole('button', { name: 'Back to the list', exact: true }).click();
  await expect(page.locator('.fc-panel')).toHaveCount(0);
  await expect(page.locator('.ac-note')).toContainText('Saved on this device');

  // Characters and roster: Inferno stays on the roster, the tutorial uses him.
  const panel = await editFighter(page, 'Characters and roster', 'inferno');
  await panel.locator('.fc-tabs [data-tab="other"]').click();
  await expect(panel).toContainText('Available to players');
  const roster = panel.locator('input[data-key="def:capabilities.isPlayable"]');
  await roster.uncheck();
  await panel.locator('.fc-save').click();
  await expect(panel.locator('.fc-message')).toContainText('tutorial fighter');
  const saved = await page.evaluate(() => localStorage.getItem('stickman-arena.fighter-overrides.v1'));
  expect(JSON.parse(saved ?? '{}').inferno.brain).toEqual({ meleeBias: 0.3 });
});
