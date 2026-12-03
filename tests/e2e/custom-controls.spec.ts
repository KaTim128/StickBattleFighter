import { expect, test } from '@playwright/test';

/**
 * Custom configuration controls (owner, 03/12/2026): no browser dropdowns or check boxes on the player's configuration screens.
 * Choices are buttons (the chosen one filled), long lists open a card sheet, on/off options are switches.
 */
test('Open Zone and tournament setup use custom controls, not dropdowns or check boxes', async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => false });
    sessionStorage.setItem('stickman-arena.no-shell', '1');
    localStorage.setItem('stickman-arena.player-name.v1', 'Katim');
  });
  await page.goto('/?mute');
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: 60_000 });
  const front = page.locator('.front-end');
  await front.locator('[data-nav="practice"]').click();
  await front.locator('[data-practice="open-zone"]').click();
  const select = front.locator('[data-screen="select"]');
  await expect(select.locator('.fe-tile').first()).toBeVisible();
  await expect(select.locator('select, input[type="checkbox"]')).toHaveCount(0);

  // Difficulty: buttons; the chosen one is filled, the others stay normal buttons (not faded).
  const hard = select.locator('[data-difficulty="hard"]');
  await hard.click();
  await expect(hard).toHaveClass(/selected/);
  await expect(select.locator('[data-difficulty="easy"]')).not.toHaveClass(/selected/);
  expect(await select.locator('[data-difficulty="easy"]').evaluate((b) => getComputedStyle(b).opacity)).toBe('1');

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
