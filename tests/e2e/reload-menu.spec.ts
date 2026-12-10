import { expect, test } from '@playwright/test';

// Owner, 10/12/2026: refreshing the browser on any fight or sub-page lands on the main menu, not the screen that was open.
test('a refresh during a fight goes to the main menu', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('stickman-arena.player-name.v1', 'Katim');
    sessionStorage.setItem('stickman-arena.no-shell', '1');
  });
  await page.goto('/?character=inferno&scene=training-yard&play&mute');
  await page.waitForSelector('#status[data-state=ready]', { state: 'attached', timeout: 60000 });
  await page.reload();
  await expect.poll(() => page.url()).toContain('home');
  expect(page.url()).not.toContain('character=');
  await expect(page.locator('.front-end [data-screen="title"]')).toBeVisible({ timeout: 30000 });
});
