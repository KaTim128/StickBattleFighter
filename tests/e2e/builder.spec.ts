import { expect, test } from '@playwright/test';
import { asAdmin } from './front';
import { slow } from './slow';

test('Stickman Builder: create a fighter, wear a part, pick an ability, survive a reload and fight', async ({
  page,
}) => {
  test.setTimeout(slow(120_000));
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

  await page.locator('[data-builder="new-name"]').fill('Zed Zero');
  await page.locator('[data-builder="create"]').click();
  await expect(page.locator('[data-builder="item"]')).toHaveCount(1);

  // Wear the first part and pick a different ability for slot 2.
  const firstPart = page.locator('[data-builder^="part-"] input[type="checkbox"]').first();
  await firstPart.check();
  const slot = page.locator('[data-builder="slot-a2"]');
  const options = await slot.locator('option').evaluateAll((o) => (o as HTMLOptionElement[]).map((x) => x.value));
  const chosen = options[options.length - 1] as string;
  const chosenName = ((await slot.locator('option').last().textContent()) ?? '').split(': ')[1] ?? '';
  await slot.selectOption(chosen);

  const saved = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('stickman-arena.custom-fighters.v1') ?? '[]'),
  );
  expect(saved).toHaveLength(1);
  expect(saved[0].id).toBe('custom-zed-zero');
  expect(Object.keys(saved[0].parts)).toHaveLength(1);
  expect(`${saved[0].abilities.a2.kit}:${saved[0].abilities.a2.slot}`).toBe(chosen);

  // It is not in the shared rosters, but it fights.
  await page.goto('/?mute&play&scene=training-yard&character=custom-zed-zero');
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
  // The ability bar shows the borrowed ability, and the HUD the custom name.
  await expect(page.getByText(chosenName).first()).toBeAttached({ timeout: slow(15_000) });
  await expect(page.locator('text=/zed zero/i >> visible=true').first()).toBeVisible();
  await page.waitForTimeout(slow(1500));
  await page.screenshot({ path: 'test-results/builder-fight.png' });
  expect(errors).toEqual([]);
});
