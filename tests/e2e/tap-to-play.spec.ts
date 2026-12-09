import { expect, test } from '@playwright/test';
import { slow, snap } from './slow';

/**
 * The phone start screen (owner, 03/12/2026): a phone opens on TAP TO PLAY, and that one tap asks for fullscreen (a browser only allows it from a tap) and
 * shows the main menu. A desktop never sees it.
 */
async function launch(page: import('@playwright/test').Page): Promise<void> {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => false });
    sessionStorage.setItem('stickman-arena.no-shell', '1');
    sessionStorage.setItem('stickman-arena.tap-splash', '1'); // show the splash on purpose
    localStorage.setItem('stickman-arena.player-name.v1', 'Katim');
    (window as unknown as { __fsAsked: number }).__fsAsked = 0;
    Element.prototype.requestFullscreen = () => {
      (window as unknown as { __fsAsked: number }).__fsAsked++;
      return Promise.resolve();
    };
  });
  await page.goto('/?mute');
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
}

test('a phone starts on TAP TO PLAY; the tap asks for fullscreen and opens the main menu', async ({
  page,
}, testInfo) => {
  test.skip(!testInfo.project.name.includes('mobile'), 'phones only');
  await launch(page);
  const splash = page.locator('.tap-splash');
  await expect(splash).toBeVisible();
  await expect(splash.locator('.tap-splash-btn')).toHaveText('TAP TO PLAY');
  const box = (await splash.locator('.tap-splash-btn').boundingBox())!;
  const vp = page.viewportSize()!;
  expect(box.y + box.height).toBeLessThanOrEqual(vp.height); // the button is on screen
  await snap(page, { path: testInfo.outputPath('splash.png') });
  expect(await page.evaluate(() => (window as unknown as { __fsAsked: number }).__fsAsked)).toBe(0); // nothing asked before a tap
  await splash.tap();
  await expect(splash).toHaveCount(0);
  expect(await page.evaluate(() => (window as unknown as { __fsAsked: number }).__fsAsked)).toBeGreaterThan(0);
  await expect(page.locator('.front-end [data-screen="title"]')).toBeVisible();
});

test('a desktop does not see the TAP TO PLAY screen', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name.includes('mobile'), 'desktop only');
  await launch(page);
  await expect(page.locator('.front-end [data-screen="title"]')).toBeVisible();
  await expect(page.locator('.tap-splash')).toHaveCount(0);
});
