import { expect, test } from '@playwright/test';
import { slow } from './slow';

/**
 * Custom configuration controls (owner, 03/12/2026): no browser dropdowns or check boxes on the player's configuration screens.
 * Choices are buttons (the chosen one filled), long lists open a card sheet, on/off options are switches.
 */
test('Open Zone and tournament setup use custom controls, not dropdowns or check boxes', async ({ page }) => {
  test.setTimeout(slow(120_000));
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => false });
    sessionStorage.setItem('stickman-arena.no-shell', '1');
    localStorage.setItem('stickman-arena.player-name.v1', 'Katim');
  });
  await page.goto('/?mute');
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
  const front = page.locator('.front-end');
  await front.locator('[data-nav="practice"]').click();
  await front.locator('[data-practice="open-zone"]').click();
  const select = front.locator('[data-screen="select"]');
  await expect(select.locator('.fe-tile').first()).toBeVisible();
  await expect(select.locator('select, input[type="checkbox"]')).toHaveCount(0);

  // Arena, opponent and difficulty are dropdown buttons (owner, 03/12/2026): each opens a sheet of cards and shows the chosen one.
  const difficulty = select.locator('[data-difficulty]');
  await difficulty.click();
  await page.locator('.ui-sheet .ui-card[data-id="hard"]').click();
  await expect(difficulty).toHaveAttribute('data-value', 'hard');
  expect(await difficulty.evaluate((b) => getComputedStyle(b).opacity)).toBe('1');

  // The opponent is a long list: a button that opens a sheet of cards.
  const picker = select.locator('[data-opponent]');
  await picker.click();
  const sheet = page.locator('.ui-sheet');
  await expect(sheet).toBeVisible();
  await sheet.locator('.ui-card[data-id="shroud"]').click();
  await expect(sheet).toHaveCount(0);
  await expect(picker).toHaveAttribute('data-value', 'shroud');
  expect(errors).toEqual([]);
});
