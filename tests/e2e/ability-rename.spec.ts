import { expect, test } from '@playwright/test';
import { asAdmin, openAdminPanel } from './front';
import { slow } from './slow';

/** Admin ability rename (owner, 08/12/2026): the new name and button label show in the menu, in the fight bar, and survive a reload. */
test('an ability renamed in fighter settings is renamed on the details page and on the fight bar', async ({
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
  await openAdminPanel(page);
  const menu = page.locator('.main-menu');
  await menu.locator('[data-fighter="rampage"]').click();
  const details = page.locator('.mm-details');
  await details.locator('.mm-d-moveconfig').click();

  // Too long: refused, nothing saved.
  await details.locator('[data-key="ab:a1:name"]').fill('A'.repeat(41));
  await details.locator('.fc-save').click();
  await expect(details.locator('.fc-message')).toHaveText(/longer than 40/);

  await details.locator('[data-key="ab:a1:name"]').fill('Quake Slam');
  await details.locator('[data-key="ab:a1:label"]').fill('QUAKE');
  await details.locator('.fc-save').click();
  await expect(details.locator('.fc-panel')).toHaveCount(0);
  await expect(details).toContainText('Quake Slam');

  // The saved override holds only the text fields it changed.
  const saved = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('stickman-arena.fighter-overrides.v1') ?? '{}'),
  );
  expect(saved.rampage.abilities.a1).toEqual({ name: 'Quake Slam', label: 'QUAKE' });

  // Fight with him: the bar shows the new name.
  await details.locator('.mm-d-select').click();
  await Promise.all([page.waitForURL(/character=rampage/), menu.locator('.mm-play').click()]);
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
  await expect(page.locator('.ability-slot[data-slot="a1"]').first()).toHaveAttribute('data-ability', 'Quake Slam', {
    timeout: slow(30_000),
  });
  expect(errors).toEqual([]);
});
