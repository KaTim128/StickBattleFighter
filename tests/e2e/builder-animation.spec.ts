import { expect, test } from '@playwright/test';
import { asAdmin } from './front';
import { slow } from './slow';

test('Stickman Builder animation: style, own keyframes for a move, saved, reset, and the fighter still fights', async ({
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
  await page.locator('[data-builder="new-name"]').fill('Mover');
  await page.locator('[data-builder="create"]').click();

  const stored = (): Promise<{
    animation: { idle: string | null; edits: Record<string, { strike: { lean?: number } }> };
  }> => page.evaluate(() => JSON.parse(localStorage.getItem('stickman-arena.custom-fighters.v1') ?? '[]')[0]);

  await page.locator('[data-builder="idle-style"]').selectOption('proc.idle.samurai');
  expect((await stored()).animation.idle).toBe('proc.idle.samurai');

  // Make the Jab our own, then move the strike pose's lean slider.
  await page.locator('[data-builder="move-Jab"] button', { hasText: 'Make my own' }).click();
  const keys = page.locator('[data-builder="keys-Jab"]');
  await expect(keys).toBeVisible();
  await expect(keys.locator('svg.bd-pose')).toHaveCount(2);
  const lean = keys.locator('input[aria-label="strike Lean"]');
  await lean.fill('-25');
  expect((await stored()).animation.edits.Jab?.strike.lean).toBe(-25);

  // It fights with the edited clip, with no errors.
  await page.goto('/?mute&play&scene=training-yard&character=custom-mover');
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
  await page.waitForTimeout(slow(1500));
  expect(errors).toEqual([]);

  // Reset puts the base fighter's own Jab back.
  await page.goto('/?mute');
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
  await page.locator('[data-nav="admin-console"]').click();
  await page.locator('.ac-tab', { hasText: 'Stickman Management' }).click();
  await page.locator('.ac-sub', { hasText: 'Stickman Builder' }).click();
  await page.locator('[data-builder="item"] button', { hasText: 'Edit' }).click();
  await page.locator('[data-builder="move-Jab"] button', { hasText: 'Reset' }).click();
  expect(Object.keys((await stored()).animation.edits)).toEqual([]);
});
