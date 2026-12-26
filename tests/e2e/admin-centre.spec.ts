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

test('the console opens on the Dashboard; each section has its own home and the ✕ returns to the title', async ({
  page,
}) => {
  test.setTimeout(slow(90_000));
  await openCentre(page);
  await expect(page.locator('.ac-tab.on')).toHaveText('Dashboard');
  await expect(page.locator('.ac-dash-row[data-doc="config"]')).toContainText('Game Config');
  await expect(page.locator('.ac-dash-row[data-doc="lore"]')).toContainText('No local changes');

  // The sidebar is the one way in: Game Configuration lists its ten categories, the others open their own workspace.
  await rail(page, 'Game Configuration').click();
  await expect(page.locator('.ac-sub')).toHaveCount(10);
  await expect(page.locator('.ac-sub').first()).toHaveText(/Characters and roster/);
  await rail(page, 'Lore Management').click();
  await expect(page.locator('.ac-body [data-lore="search"]')).toBeVisible();
  await rail(page, 'Publishing Centre').click();
  await expect(page.locator('.ac-sub')).toHaveCount(4); // the online or offline switch joined them (owner, 26/12/2026)
  await expect(page.locator('.ac-body')).toContainText('Local Save');

  // A shortcut goes there, and Back returns to where it came from (the Dashboard), not always the Dashboard.
  await rail(page, 'Dashboard').click();
  await page.locator('.ac-dash-row[data-doc="lore"] .ac-btn', { hasText: 'Review and publish' }).click();
  await expect(page.locator('.ac-tab.on')).toHaveText(/Publishing Centre/);
  await expect(page.locator('.ac-sub.on')).toHaveText('Lore');
  await page.locator('.ac-back').click();
  await expect(page.locator('.ac-tab.on')).toHaveText('Dashboard');

  await page.locator('.ac-close').click();
  await expect(page.locator('.admin-console')).toBeHidden();
  await expect(page.locator('.front-end [data-screen="title"]')).toBeVisible();
});

test('a saved lore edit shows on the Dashboard and in the Publishing Centre as one unpublished change', async ({
  page,
}) => {
  test.setTimeout(slow(90_000));
  await openCentre(page);
  await rail(page, 'Lore Management').click();
  const box = page.locator('.ac-lore textarea').first();
  await box.fill('A brand new line of lore for the test.');
  await page.locator('.ac-lore .ac-btn', { hasText: 'Save on this device' }).first().click();
  await expect(page.locator('.ac-note')).toContainText('Saved on this device');

  await rail(page, 'Dashboard').click();
  const lore = page.locator('.ac-dash-row[data-doc="lore"]');
  await expect(lore).toContainText('1 unpublished change on this device');
  await expect(lore).toHaveClass(/ac-unpublished/);
  await expect(page.locator('.ac-pending').first()).toBeVisible(); // the sidebar badge

  // Publishing happens in one place: the Publishing Centre lists the pending change and offers the discard (after a question).
  await rail(page, 'Publishing Centre').click();
  await page.locator('.ac-sub', { hasText: 'Lore' }).click();
  await expect(page.locator('.ac-body')).toContainText('1 lore edit saved on this device');
  await page.locator('.ac-body .ac-btn', { hasText: 'Discard all unpublished lore edits' }).click();
  await page.locator('.gd-ok').click();
  await rail(page, 'Dashboard').click();
  await expect(page.locator('.ac-dash-row[data-doc="lore"]')).toContainText('No local changes');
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
  await expect(page.locator('.ac-tab.on')).toHaveText('Game Configuration');
  await expect(page.locator('.ac-sub.on')).toHaveText(/Game modes/);
});
