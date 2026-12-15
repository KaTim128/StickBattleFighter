import { expect, test } from '@playwright/test';
import { asAdmin, editAbility } from './front';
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
  const panel = await editAbility(page, 'rampage', 'a1');
  await panel.locator('.fc-section-chip', { hasText: 'Words and look' }).click();

  // Length never blocks a save (owner, 15/12/2026): a very long name is accepted.
  await panel.locator('[data-key="ab:a1:name"]').fill('A'.repeat(141));
  await panel.locator('.fc-save').click();
  await expect(panel.locator('.fc-message')).toContainText('Saved on this device');

  await panel.locator('[data-key="ab:a1:name"]').fill('Quake Slam');
  await panel.locator('[data-key="ab:a1:label"]').fill('QUAKE');
  await panel.locator('.fc-save').click();
  await expect(page.locator('.fc-panel')).toBeVisible(); // Local Save keeps the admin in the editor (owner, 15/12/2026)
  await expect(page.locator('.fc-message')).toContainText('Saved on this device');
  await page.getByRole('button', { name: 'Back to the list', exact: true }).click();
  await expect(page.locator('.fc-panel')).toHaveCount(0);
  await expect(page.locator('.ac-ability-row[data-fighter="rampage"][data-slot="a1"]')).toContainText('Quake Slam');

  // The saved override holds only the text fields it changed.
  const saved = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('stickman-arena.fighter-overrides.v1') ?? '{}'),
  );
  expect(saved.rampage.abilities.a1).toEqual({ name: 'Quake Slam', label: 'QUAKE' });

  // Fight with him: the bar shows the new name.
  await page.goto('/?mute&scene=training-yard&character=rampage');
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
  await expect(page.locator('.ability-slot[data-slot="a1"]').first()).toHaveAttribute('data-ability', 'Quake Slam', {
    timeout: slow(30_000),
  });
  expect(errors).toEqual([]);
});
