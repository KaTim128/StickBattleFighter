import { expect, test } from '@playwright/test';
import { asAdmin } from './front';
import { slow } from './slow';

/** Body proportions and attributes in the Stickman Builder: the live picture follows the sliders at once, and the values survive a reload and reach the fight. */
test('Builder body and attributes: live preview, saved on release, reloaded, and used in the fight', async ({
  page,
}) => {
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
  await page.locator('[data-nav="admin-console"]').click();
  await page.locator('.ac-tab', { hasText: 'Stickman Management' }).click();
  await page.locator('.ac-sub', { hasText: 'Stickman Builder' }).click();
  await page.locator('[data-builder="new-name"]').fill('Bulk Bender');
  await page.locator('[data-builder="create"]').click();

  const preview = page.locator('[data-builder="body-preview"] svg');
  const before = await preview.innerHTML();
  const set = async (key: string, value: string) => {
    await page.locator(`[data-builder="${key}"]`).evaluate((el, v) => {
      const i = el as HTMLInputElement;
      i.value = v;
      i.dispatchEvent(new Event('input', { bubbles: true }));
      i.dispatchEvent(new Event('change', { bubbles: true }));
    }, value);
  };
  await set('body-arms', '1.8');
  await set('body-legs', '0.7');
  await set('body-torso', '1.5');
  // The picture changed at once, without a reload.
  expect(await preview.innerHTML()).not.toBe(before);
  await set('attr-hp', '1.5');
  await set('attr-defence', '1.4');
  await set('attr-avoid', '1.5');

  const saved = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('stickman-arena.custom-fighters.v1') ?? '[]'),
  );
  expect(saved[0].body.arms).toBe(1.8);
  expect(saved[0].body.legs).toBe(0.7);
  expect(saved[0].attributes.hp).toBe(1.5);

  // After a reload the sliders show the saved values, and the fight uses them.
  await page.reload();
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
  await page.locator('[data-nav="admin-console"]').click();
  await page.locator('.ac-tab', { hasText: 'Stickman Management' }).click();
  await page.locator('.ac-sub', { hasText: 'Stickman Builder' }).click();
  const arms = page.locator('[data-builder="body-arms"]');
  // The saved fighter's editor may already be open; open it if not.
  if (!(await arms.isVisible().catch(() => false)))
    await page.locator('[data-builder="item"]').first().getByRole('button', { name: 'Edit' }).click();
  await expect(page.locator('[data-builder="body-arms"]')).toHaveValue('1.8');
  await expect(page.locator('[data-builder="attr-hp"]')).toHaveValue('1.5');

  // The real Test fight button must land in the fight (not the main menu) with this fighter.
  await page.locator('[data-builder="item"]').first().getByRole('button', { name: 'Test fight' }).click();
  await expect(page).toHaveURL(/play/);
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
  await expect(page.locator('.front-end')).toBeHidden();
  await expect(page.locator('text=/bulk bender/i >> visible=true').first()).toBeVisible({ timeout: slow(15_000) });
  await page.waitForTimeout(slow(1200));
  await page.screenshot({ path: 'test-results/builder-body-fight.png' });
  expect(errors).toEqual([]);
});
