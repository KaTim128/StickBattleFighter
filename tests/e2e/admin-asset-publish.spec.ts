import { Buffer } from 'node:buffer';
import { createHash } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { asAdmin } from './front';
import { slow } from './slow';

// A real 1x1 PNG: the public picture every player gets.
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);
const FILE = `${createHash('sha256').update(PNG).digest('hex')}.png`;

test('published assets: a public picture shows for players, and the admin has a Public Save tab', async ({ page }) => {
  test.setTimeout(slow(90_000));
  await page.route('**/custom-assets/manifest.json', (route) =>
    route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        version: 1,
        images: { 'mode:battle': { file: FILE, type: 'image/png', bytes: PNG.length } },
        sounds: {},
      }),
    }),
  );
  await page.route(`**/custom-assets/${FILE}`, (route) => route.fulfill({ contentType: 'image/png', body: PNG }));
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => false });
    sessionStorage.setItem('stickman-arena.no-shell', '1');
  });
  await asAdmin(page);
  await page.goto('/?mute');
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
  // Every player: the mode card shows the public picture (no local draft on this device).
  await page.locator('.front-end [data-nav="modes"]').dispatchEvent('click');
  await expect
    .poll(
      () =>
        page.evaluate(() => {
          const el = document.querySelector('[data-image-slot="mode:battle"]') as HTMLElement | null;
          return el ? getComputedStyle(el).backgroundImage : 'no card';
        }),
      { timeout: slow(20_000) },
    )
    .toContain('custom-assets/');
  // The admin's Assets workspace has the Public Save tab; this test build has no publish server, so it says so.
  await page.locator('.front-end [data-nav="title"], .fe-back').first().dispatchEvent('click');
  await page.locator('[data-nav="admin-console"]').dispatchEvent('click');
  await page.locator('.ac-tab', { hasText: 'Assets' }).click();
  await page.locator('.ac-sub', { hasText: 'Public Save' }).click();
  await expect(page.getByText('Public Save is not set up on this build.')).toBeVisible();
});
