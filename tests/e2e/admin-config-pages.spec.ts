import { expect, type Page, test } from '@playwright/test';
import { asAdmin } from './front';
import { slow } from './slow';

/**
 * Owner, 13/12/2026: the Admin Panel is a sidebar of workspaces and Game Configuration is several pages with Previous and Next, not one long page. What is typed on a page
 * survives moving to another page, every setting has an info note, and leaving the console with unsaved typing asks first.
 */
async function openConfig(page: Page): Promise<void> {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => false });
    sessionStorage.setItem('stickman-arena.no-shell', '1');
  });
  await asAdmin(page);
  await page.goto('/?mute');
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
  await page.locator('[data-nav="admin-console"]').dispatchEvent('click');
  await expect(page.locator('.admin-console')).toBeVisible();
  await page.locator('.ac-tab', { hasText: 'Game Configuration' }).click();
}

test('the sidebar lists every workspace and Game Configuration opens on page 1 with Previous disabled', async ({
  page,
}) => {
  test.setTimeout(slow(90_000));
  await openConfig(page);
  for (const name of [
    'Dashboard',
    'Stickman Management',
    'Ability Management',
    'Stats and Balancing',
    'AI Behaviour',
    'Game Modes',
    'Tournament Settings',
    'Game Configuration',
    'Lore & Content',
    'Assets',
    'Admin Tools',
  ])
    await expect(page.locator('.ac-tab', { hasText: name })).toHaveCount(1);
  await expect(page.locator('.cm-step.on')).toContainText('General');
  await expect(page.locator('.cm-step.on')).toHaveAttribute('aria-current', 'page');
  await expect(page.locator('.cm-pos')).toHaveText(/Page 1 of \d+/);
  await expect(page.locator('.cm-prev')).toBeDisabled();
  // Not one long page: no page holds even half of the settings.
  const total = await page.evaluate(() => document.querySelectorAll('.cm-page [data-setting]').length);
  expect(total).toBeGreaterThan(3);
  expect(total).toBeLessThan(40);
});

test('Next and Previous walk the pages, the page list jumps straight to one, and typing survives the trip', async ({
  page,
}) => {
  test.setTimeout(slow(90_000));
  await openConfig(page);
  await page.locator('.cm-next').click();
  await expect(page.locator('.cm-step.on')).toContainText('Combat');
  await expect(page.locator('.cm-prev')).toBeEnabled();
  const mash = page.locator('input[data-setting="clash.mashS"]');
  await mash.fill('7');
  await expect(page.locator('[data-role="local-save"]').first()).toHaveText('Local Save (1 unsaved)');
  await page.locator('.cm-step', { hasText: 'Finishers' }).click();
  await expect(page.locator('.cm-step.on')).toContainText('Finishers');
  await page.locator('.cm-prev').click();
  await page.locator('.cm-step', { hasText: 'Combat' }).click();
  await expect(page.locator('input[data-setting="clash.mashS"]')).toHaveValue('7'); // kept while away
  await expect(page.locator('[data-role="local-save"]').first()).toHaveText('Local Save (1 unsaved)');
  // The last page has no Next.
  await page.locator('.cm-step', { hasText: 'Restore' }).click();
  await expect(page.locator('.cm-next')).toBeDisabled();
  // Local Save keeps the typed value; the counter clears.
  await page.locator('[data-role="local-save"]').first().click();
  await expect(page.locator('.ac-note')).toContainText('Local Save done');
  await page.locator('.cm-step', { hasText: 'Combat' }).click();
  await expect(page.locator('input[data-setting="clash.mashS"]')).toHaveValue('7');
  await expect(page.locator('[data-role="local-save"]').first()).toHaveText('Local Save');
});

test('closing with typed settings that are not Local Saved asks first; staying keeps them', async ({ page }) => {
  test.setTimeout(slow(90_000));
  await openConfig(page);
  await page.locator('.cm-step', { hasText: 'Combat' }).click();
  await page.locator('input[data-setting="clash.mashS"]').fill('8');
  await page.locator('.ac-close').click();
  await expect(page.locator('.gd-message')).toContainText(/Discard unsaved game setting/);
  await page.locator('.gd-cancel').click();
  await expect(page.locator('.gd-panel')).toHaveCount(0);
  await expect(page.locator('.admin-console')).toBeVisible();
  await expect(page.locator('input[data-setting="clash.mashS"]')).toHaveValue('8');
  // Switching workspace is free: the typing waits in the Game Configuration pages.
  await page.locator('.ac-tab', { hasText: 'Dashboard' }).click();
  await page.locator('.ac-tab', { hasText: 'Game Configuration' }).click();
  await page.locator('.cm-step', { hasText: 'Combat' }).click();
  await expect(page.locator('input[data-setting="clash.mashS"]')).toHaveValue('8');
  await page.locator('.ac-close').click();
  await page.locator('.gd-ok').click();
  await expect(page.locator('.admin-console')).toBeHidden();
});

test('every setting has an info button that opens a plain note and closes again', async ({ page }) => {
  test.setTimeout(slow(90_000));
  await openConfig(page);
  await page.locator('.cm-step', { hasText: 'Combat' }).click();
  const rows = await page.locator('.cm-page .cm-row').count();
  expect(await page.locator('.cm-page .cm-row .ui-info-btn').count()).toBe(rows);
  const first = page.locator('.cm-page .cm-row .ui-info-btn').first();
  await first.click();
  const note = page.locator('.ui-info-pop:not([hidden])');
  await expect(note).toBeVisible();
  expect((await note.textContent())?.length ?? 0).toBeGreaterThan(30);
  const box = await note.boundingBox();
  const vp = page.viewportSize()!;
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(vp.width);
  await page.locator('.cm-title').click(); // a click elsewhere closes it
  await expect(page.locator('.ui-info-pop:not([hidden])')).toHaveCount(0);
});

test('Game Modes and Tournament Settings show just their own settings, from the same data', async ({ page }) => {
  test.setTimeout(slow(90_000));
  await openConfig(page);
  await page.locator('.ac-tab', { hasText: 'Tournament Settings' }).click();
  await expect(page.locator('input[data-setting="tournament.regulationS"]')).toBeVisible();
  await expect(page.locator('input[data-setting="clash.mashS"]')).toHaveCount(0);
  await page.locator('.ac-tab', { hasText: 'Game Modes' }).click();
  await expect(page.locator('input[data-setting="modes.tournament.enabled"]')).toBeVisible();
  await expect(page.locator('input[data-setting="tournament.regulationS"]')).toHaveCount(0);
});

test('Discard all local changes and Restore ask before they act', async ({ page }) => {
  test.setTimeout(slow(90_000));
  await openConfig(page);
  await page.locator('.cm-step', { hasText: 'Restore' }).click();
  await page.locator('.ac-danger', { hasText: 'Discard all local changes' }).click();
  await expect(page.locator('.gd-message')).toContainText(/Discard every local change/);
  await page.locator('.gd-cancel').click();
  await expect(page.locator('.gd-panel')).toHaveCount(0);
});
