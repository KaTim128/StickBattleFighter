import { expect, type Page, test } from '@playwright/test';
import { asAdmin } from './front';
import { slow } from './slow';

/**
 * The Admin Control Centre shell (plan Phase 2, 06/12/2026): the console opens on a Dashboard, every workspace has a way back to it, the ✕ returns to the title, and
 * typed lore text is never thrown away without asking.
 */
async function openCentre(page: Page): Promise<void> {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => false });
    sessionStorage.setItem('stickman-arena.no-shell', '1');
  });
  await asAdmin(page);
  await page.goto('/?mute');
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
  await page.locator('[data-nav="admin-console"]').dispatchEvent('click');
  await expect(page.locator('.admin-console')).toBeVisible();
}

const rail = (page: Page, name: string) => page.locator('.ac-tab', { hasText: name });

test('the console opens on the Dashboard; each workspace has a way back and the ✕ returns to the title', async ({
  page,
}) => {
  test.setTimeout(slow(90_000));
  await openCentre(page);
  await expect(page.locator('.ac-tab.on')).toHaveText('Dashboard');
  await expect(page.locator('.ac-dash-row[data-doc="config"]')).toContainText('Game Config');
  await expect(page.locator('.ac-dash-row[data-doc="lore"]')).toContainText('No local changes');

  for (const [name, marker] of [
    ['Stickman Management', 'Open fighter settings'],
    ['Game Configuration', 'Page 1 of'],
    ['Lore & Content', 'Reset all temporary lore'],
    ['Admin Tools', 'temporary lore edit'],
  ] as const) {
    await rail(page, name).click();
    await expect(page.locator('.ac-tab.on')).toHaveText(name);
    await expect(page.locator('.ac-body')).toContainText(marker);
    await page.locator('.ac-back').click();
    await expect(page.locator('.ac-tab.on')).toHaveText('Dashboard');
  }
  // A workspace with several panes shows them as a strip, and the Dashboard's shortcuts open the right one.
  await page.locator('.ac-btn', { hasText: 'Version history' }).click();
  await expect(page.locator('.ac-chip.on')).toHaveText('Version History');
  await page.locator('.ac-chip', { hasText: 'Publish Lore' }).click();
  await expect(page.locator('.ac-chip.on')).toHaveText('Publish Lore');

  await page.locator('.ac-close').click();
  await expect(page.locator('.admin-console')).toBeHidden();
  await expect(page.locator('.front-end [data-screen="title"]')).toBeVisible();
});

test('typed lore text is guarded; a saved edit shows on the Dashboard as an unpublished change', async ({ page }) => {
  test.setTimeout(slow(90_000));
  await openCentre(page);
  await rail(page, 'Lore & Content').click();
  await page.locator('.ac-body summary').first().click();
  const box = page.locator('.ac-body textarea').first();
  await box.fill('A brand new line of lore for the guard test.');

  // Leaving with unsaved text asks first; dismissing keeps the text and the workspace.
  await page.locator('.ac-back').click();
  await expect(page.locator('.gd-message')).toHaveText('Discard unsaved lore text?');
  await page.locator('.gd-cancel').click();
  await expect(page.locator('.ac-tab.on')).toHaveText('Lore & Content');
  await expect(box).toHaveValue('A brand new line of lore for the guard test.');

  // The same goes for the ✕ and for another workspace.
  await page.locator('.ac-close').click();
  await page.locator('.gd-cancel').click();
  await expect(page.locator('.admin-console')).toBeVisible();
  await rail(page, 'Admin Tools').click();
  await page.locator('.gd-cancel').click();
  await expect(page.locator('.ac-tab.on')).toHaveText('Lore & Content');

  // Saving makes the text a temporary edit, which is safe to leave with no question.
  await page.locator('.ac-body .ac-btn', { hasText: 'Save temporary' }).first().click();
  await page.locator('.ac-back').click();
  await expect(page.locator('.ac-tab.on')).toHaveText('Dashboard');
  const lore = page.locator('.ac-dash-row[data-doc="lore"]');
  await expect(lore).toContainText('1 unpublished change on this device');
  await expect(lore).toHaveClass(/ac-unpublished/);

  // Accepting the question throws unsaved text away and moves on.
  await rail(page, 'Lore & Content').click();
  await page.locator('.ac-body summary').first().click();
  await page.locator('.ac-body textarea').first().fill('Another unsaved line.');
  await page.locator('.ac-back').click();
  await page.locator('.gd-ok').click();
  await expect(page.locator('.ac-tab.on')).toHaveText('Dashboard');
});

test('the Dashboard search finds an ability and an ultimate by name and narrows by category', async ({ page }) => {
  test.setTimeout(slow(90_000));
  await openCentre(page);
  const input = page.locator('.ac-search-input');
  await input.fill('sky dive');
  await expect(page.locator('.ac-hit', { hasText: 'Aerion' }).first()).toBeVisible();
  await input.fill('');
  await page.locator('.ac-kind[data-kind="mode"]').click();
  await expect(page.locator('.ac-hit', { hasText: 'Parkour Challenge' })).toBeVisible();
  await page.locator('.ac-kind[data-kind="ultimate"]').click();
  await expect(page.locator('.ac-hit[data-kind="ultimate"]').first()).toBeVisible();
  await expect(page.locator('.ac-hit[data-kind="mode"]')).toHaveCount(0);
  await page.locator('.ac-kind[data-kind="mode"]').click();
  await page.locator('.ac-hit', { hasText: 'Parkour Challenge' }).locator('.ac-hit-open').click();
  await expect(page.locator('.ac-tab.on')).toHaveText('Game Modes');
});
