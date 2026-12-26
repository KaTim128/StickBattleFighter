import { expect, type Page, test } from '@playwright/test';
import { asAdmin, goAdmin } from './front';
import { slow } from './slow';

/**
 * Owner, 13/12/2026: the Admin Panel is a sidebar of workspaces and Game Configuration is several pages with categories with their own pages, not one long page. What is typed on a page
 * survives moving to another page, every setting has an info note, and leaving the console with unsaved typing asks first.
 */
async function openConfig(page: Page, category = 'Combat and fighting', view = 'Game-wide rules'): Promise<void> {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => false });
    sessionStorage.setItem('stickman-arena.no-shell', '1');
  });
  await asAdmin(page);
  await page.goto('/?mute');
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
  await page.locator('[data-nav="admin-console"]').dispatchEvent('click');
  await expect(page.locator('.admin-console')).toBeVisible();
  await goAdmin(page, 'Game Configuration', category, view);
}

test('the sidebar lists the five sections and Game Configuration lists its ten categories', async ({ page }) => {
  test.setTimeout(slow(90_000));
  await openConfig(page);
  for (const name of ['Dashboard', 'Game Configuration', 'Lore Management', 'Pictures and Sounds', 'Publishing Centre'])
    await expect(page.locator('.ac-tab', { hasText: name })).toHaveCount(1);
  for (const name of [
    'Characters and roster',
    'Character statistics',
    'Abilities and ultimates',
    'Combat and fighting',
    'Ability behaviour',
    'Game modes',
    'Arenas and environments',
    'Economy and rewards',
    'AI and difficulty',
    'Other gameplay settings',
  ])
    await expect(page.locator('.ac-sub', { hasText: name })).toHaveCount(1);
  // Not one long page: a category shows its own settings only.
  await expect(page.locator('.cm-step.on')).toContainText('Combat');
  await expect(page.locator('.cm-step.on')).toHaveAttribute('aria-current', 'page');
  const shown = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('.cm-page [data-setting]')].map((e) => e.dataset.setting!),
  );
  expect(shown.length).toBeGreaterThan(3);
  expect(shown.filter((id) => !/^(clash|electric)\./.test(id))).toEqual([]);
});

test('the page chips walk a category, and typing survives the trip', async ({ page }) => {
  test.setTimeout(slow(90_000));
  await openConfig(page);
  const mash = page.locator('input[data-setting="clash.mashS"]');
  await mash.fill('7');
  await expect(page.locator('[data-role="local-save"]').first()).toHaveText('Local Save (1 unsaved)');
  await page.locator('.cm-step', { hasText: 'Medium' }).click();
  await expect(page.locator('.cm-step.on')).toContainText('Medium');
  await page.locator('.cm-step', { hasText: 'Combat' }).click();
  await expect(page.locator('input[data-setting="clash.mashS"]')).toHaveValue('7'); // kept while away
  await expect(page.locator('[data-role="local-save"]').first()).toHaveText('Local Save (1 unsaved)');
  // Local Save keeps the typed value; the counter clears.
  await page.locator('[data-role="local-save"]').first().click();
  await expect(page.locator('.ac-note')).toContainText('Local Save done');
  await expect(page.locator('input[data-setting="clash.mashS"]')).toHaveValue('7');
  await expect(page.locator('[data-role="local-save"]').first()).toHaveText('Local Save');
});

test('closing with typed settings that are not Local Saved asks first; staying keeps them', async ({ page }) => {
  test.setTimeout(slow(90_000));
  await openConfig(page);
  await page.locator('input[data-setting="clash.mashS"]').fill('8');
  await page.locator('.ac-close').click();
  await expect(page.locator('.gd-message')).toContainText(/Discard unsaved game setting/);
  await page.locator('.gd-cancel').click();
  await expect(page.locator('.gd-panel')).toHaveCount(0);
  await expect(page.locator('.admin-console')).toBeVisible();
  await expect(page.locator('input[data-setting="clash.mashS"]')).toHaveValue('8');
  // Switching section is free: the typing waits in the Game Configuration pages.
  await page.locator('.ac-tab', { hasText: 'Dashboard' }).click();
  await goAdmin(page, 'Game Configuration', 'Combat and fighting', 'Game-wide rules');
  await expect(page.locator('input[data-setting="clash.mashS"]')).toHaveValue('8');
  await page.locator('.ac-close').click();
  await page.locator('.gd-ok').click();
  await expect(page.locator('.admin-console')).toBeHidden();
});

test('every setting has an info button that opens a plain note and closes again', async ({ page }) => {
  test.setTimeout(slow(90_000));
  await openConfig(page);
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
  await page.locator('.cm-title').first().click(); // a click elsewhere closes it
  await expect(page.locator('.ui-info-pop:not([hidden])')).toHaveCount(0);
});

test('Game modes shows the mode switches and the match rules apart, from the same data', async ({ page }) => {
  test.setTimeout(slow(90_000));
  await openConfig(page, 'Game modes', 'Match rules');
  await expect(page.locator('input[data-setting="tournament.regulationS"]')).toBeVisible();
  await expect(page.locator('input[data-setting="clash.mashS"]')).toHaveCount(0);
  await page.locator('.ac-view', { hasText: 'Mode switches' }).click();
  await expect(page.locator('input[data-setting="modes.tournament.enabled"]')).toBeVisible();
  await expect(page.locator('input[data-setting="tournament.regulationS"]')).toHaveCount(0);
});

test('Discard all local changes and Restore ask before they act', async ({ page }) => {
  test.setTimeout(slow(90_000));
  await openConfig(page);
  await goAdmin(page, 'Publishing Centre', 'Game configuration');
  await page.locator('.cm-step', { hasText: 'Restore' }).click();
  await page.locator('.ac-danger', { hasText: 'Discard all local changes' }).click();
  await expect(page.locator('.gd-message')).toContainText(/Discard every local change/);
  await page.locator('.gd-cancel').click();
  await expect(page.locator('.gd-panel')).toHaveCount(0);
});
