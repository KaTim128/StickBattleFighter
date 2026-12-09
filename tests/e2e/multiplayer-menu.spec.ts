import { expect, test } from '@playwright/test';
import { slow } from './slow';

/** Multiplayer menu (owner, 02/12/2026): its own entry on the title screen, not a Game Modes card. */
test('Multiplayer is on the title screen, Game Modes has no Online card, and the page opens and closes', async ({
  page,
}) => {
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
  const title = page.locator('.front-end [data-screen="title"]');
  await expect(title.locator('[data-nav="multiplayer"]')).toContainText('Multiplayer');
  await title.locator('[data-nav="modes"]').click();
  await expect(page.locator('.front-end [data-screen="modes"] [data-gm="online"]')).toHaveCount(0);
  await page.locator('.front-end [data-screen="modes"] .fe-back').click();
  await title.locator('[data-nav="multiplayer"]').click();
  const overlay = page.locator('.ol-overlay');
  await expect(overlay).toBeVisible();
  await expect(overlay.locator('h2')).toHaveText('MULTIPLAYER');
  // This build has no server address: the page says so (with a server it shows Host game and Join game).
  const buttons = await overlay.locator('button').allTextContents();
  expect(buttons.includes('Back')).toBe(true);
  await overlay.locator('button', { hasText: 'Back' }).click();
  await expect(overlay).toHaveCount(0);
  expect(errors).toEqual([]);
});
