import { expect, test } from '@playwright/test';
import { slow } from './slow';

/**
 * Graphics settings (owner, 21/12/2026): presets plus Custom with Shadow, Lighting, Particles, Arena detail, Texture and Animation each Low, Standard or High,
 * and a Performance Mode switch. The choice is kept after a reload and Performance Mode sets the canvas to the lowest sharpness.
 */
test('Custom detail rows and Performance Mode are chosen, applied, and kept after a reload', async ({ page }) => {
  test.setTimeout(slow(120_000));
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?character=inferno&opponent=shroud&play=&mute');
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
  await page.locator('.settings-button').click();
  await page.locator('[data-tab="graphics"]').click();
  await expect(page.locator('[data-detail-rows]')).toBeHidden();
  await page.locator('[data-graphics="custom"]').click();
  await expect(page.locator('[data-detail-rows]')).toBeVisible();
  await expect(page.locator('[data-detail]')).toHaveCount(18);
  await page.locator('[data-detail="particles"][data-level="low"]').click();
  await expect(page.locator('[data-detail="particles"][data-level="low"]')).toHaveAttribute('aria-checked', 'true');
  const sharp = () =>
    page.evaluate(() => document.querySelector('canvas')!.width / document.querySelector('canvas')!.clientWidth);
  await page.locator('[data-detail="texture"][data-level="high"]').click();
  const high = await sharp();
  await page.locator('[data-performance]').click();
  await expect(page.locator('[data-performance]')).toHaveText('Performance Mode: On');
  // The canvas changes size with the next frame, so the picture never goes black in between (TD-438).
  await expect.poll(sharp).toBeLessThan(high);
  await page.reload();
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
  await page.locator('.settings-button').click();
  await page.locator('[data-tab="graphics"]').click();
  await expect(page.locator('[data-graphics="custom"]')).toHaveAttribute('aria-checked', 'true');
  await expect(page.locator('[data-detail="particles"][data-level="low"]')).toHaveAttribute('aria-checked', 'true');
  await expect(page.locator('[data-performance]')).toHaveText('Performance Mode: On');
  expect(errors).toEqual([]);
});
