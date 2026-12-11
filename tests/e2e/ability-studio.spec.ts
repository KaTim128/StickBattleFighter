import { expect, type Page, test } from '@playwright/test';
import { asAdmin } from './front';
import { slow } from './slow';

const setRange = (page: Page, key: string, v: number) =>
  page.locator(`[data-studio="${key}"]`).evaluate((e, value) => {
    (e as HTMLInputElement).value = String(value);
    e.dispatchEvent(new Event('input'));
    e.dispatchEvent(new Event('change'));
  }, v);

const abilities = (page: Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem('stickman-arena.custom-abilities.v1') ?? '[]'));

test('Ability Studio: build an ability from scratch, test it, mark it ready and equip it', async ({ page }) => {
  test.setTimeout(slow(180_000));
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => false });
    sessionStorage.setItem('stickman-arena.no-shell', '1');
  });
  await asAdmin(page);
  await page.goto('/?mute');
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
  await page.locator('[data-nav="admin-console"]').click();
  await page.locator('.ac-tab', { hasText: 'Ability Management' }).click();
  await page.locator('.ac-sub', { hasText: 'Ability Studio' }).click();

  // Create it: a draft close blow with stun and no damage.
  await page.locator('[data-studio="new-name"]').fill('Freeze Palm');
  await page.locator('[data-studio="create"]').click();
  await expect(page.locator('[data-studio="row-cab-freeze-palm"]')).toBeVisible();
  await page.locator('[data-studio="shape"]').selectOption('strike');
  await page.locator('[data-studio="mech-stun"]').check();
  await page.locator('[data-studio="mech-damage"]').uncheck();
  await setRange(page, 'stun-dur', 2.5);
  await setRange(page, 'castS', 0.1);
  const preview = page.locator('[data-studio="description-preview"]');
  await page.locator('[data-studio="mech-knockback"]').uncheck();
  await expect(preview).toContainText('stuns for 2.5 seconds');
  await expect(preview).not.toContainText('damage');
  const saved = (await abilities(page))[0];
  expect(saved.shape).toBe('strike');
  expect(saved.mechanics.stun).toEqual({ on: true, durationS: 2.5 });
  expect(saved.mechanics.damage.on).toBe(false);
  expect(saved.status).toBe('draft');
  await page.screenshot({ path: 'test-results/ability-studio.png', fullPage: true });

  // Duplicate and delete a copy.
  await page.locator('[data-studio="row-cab-freeze-palm"] button', { hasText: 'Duplicate' }).click();
  await expect(page.locator('[data-studio^="row-cab-freeze-palm-copy"]')).toHaveCount(1);
  page.once('dialog', (d) => void d.accept());
  await page.locator('[data-studio^="row-cab-freeze-palm-copy"] button', { hasText: 'Delete' }).click();
  await expect(page.locator('[data-studio^="row-cab-freeze-palm-copy"]')).toHaveCount(0);

  // A draft is not offered for a fighter; ready, it is. (The Builder and the Ability Studio are separate panes.)
  await page.locator('.ac-tab', { hasText: 'Stickman Management' }).click();
  await page.locator('.ac-sub', { hasText: 'Stickman Builder' }).click();
  await page.locator('[data-builder="new-name"]').fill('Holder');
  await page.locator('[data-builder="create"]').click();
  await expect(page.locator('[data-builder="slot-a1"] option', { hasText: 'Freeze Palm' })).toHaveCount(0);
  await page.locator('.ac-tab', { hasText: 'Ability Management' }).click();
  await page.locator('.ac-sub', { hasText: 'Ability Studio' }).click();
  await page.locator('[data-studio="row-cab-freeze-palm"] button', { hasText: 'Edit' }).click();
  await page.locator('[data-studio="status"]').click();
  await expect((await abilities(page))[0].status).toBe('ready');
  await page.locator('.ac-tab', { hasText: 'Stickman Management' }).click();
  await page.locator('.ac-sub', { hasText: 'Stickman Builder' }).click();
  await expect(page.locator('[data-builder="slot-a1"] option', { hasText: 'Freeze Palm' })).toHaveCount(1);
  await page.locator('[data-builder="slot-a1"]').selectOption({
    label:
      (await page.locator('[data-builder="slot-a1"] option', { hasText: 'Freeze Palm' }).textContent()) ?? undefined,
  });

  // It cannot be deleted or put back to a draft while a fighter holds it.
  await page.locator('.ac-tab', { hasText: 'Ability Management' }).click();
  await page.locator('.ac-sub', { hasText: 'Ability Studio' }).click();
  await page.locator('[data-studio="row-cab-freeze-palm"] button', { hasText: 'Delete' }).click();
  expect(await abilities(page)).toHaveLength(1);

  // The test bench: a fight against the dummy with the ability on the first button.
  await page.locator('[data-studio="test"]').click();
  await page.waitForURL(/character=custom-ability-test/);
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
  await expect(page.getByText('Freeze Palm').first()).toBeAttached({ timeout: slow(15_000) });
  await page.waitForTimeout(slow(1500));
  await page.screenshot({ path: 'test-results/ability-studio-fight.png' });
  expect(errors).toEqual([]);
});
