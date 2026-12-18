import { expect, type Page, test } from '@playwright/test';
import { asAdmin, goAdmin } from './front';
import { slow } from './slow';

/** Owner, 18/12/2026: the admin hides or shows arenas in the Admin panel (Local Save on this device, Public Save for every player). */
async function ready(page: Page): Promise<void> {
  await page.goto('/?mute');
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
}

test('hiding an arena in Game Configuration takes it off the arena picker', async ({ page }) => {
  test.setTimeout(slow(120_000));
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => false });
    sessionStorage.setItem('stickman-arena.no-shell', '1');
  });
  await asAdmin(page);
  await ready(page);
  await page.locator('[data-nav="admin-console"]').dispatchEvent('click');
  await goAdmin(page, 'Game Configuration', 'Arenas and environments');
  for (const id of ['colosseum', 'office', 'training-yard', 'house'])
    await expect(page.locator(`input[data-setting="arenas.${id}.shown"]`)).toHaveValue('1');
  await page.locator('input[data-setting="arenas.office.shown"]').fill('0');
  await page.locator('[data-role="local-save"]').first().click();
  await expect(page.locator('[data-role="local-save"]').first()).toHaveText('Local Save');

  await ready(page);
  const front = page.locator('.front-end');
  await front.locator('[data-nav="practice"]').click();
  await front.locator('[data-practice="open-zone"]').click();
  const arena = front.locator('[data-screen="select"] [data-arena]');
  await expect(arena).toBeVisible();
  await expect(arena).not.toHaveAttribute('data-value', 'office');
  await arena.click();
  const sheet = page.locator('.ui-sheet');
  await expect(sheet.locator('.ui-card[data-id="colosseum"]')).toHaveCount(1);
  await expect(sheet.locator('.ui-card[data-id="office"]')).toHaveCount(0);
  expect(errors).toEqual([]);
});
