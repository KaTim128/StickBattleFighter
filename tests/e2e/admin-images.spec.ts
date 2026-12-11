import { Buffer } from 'node:buffer';
import { expect, test } from '@playwright/test';
import { asAdmin, goAdmin } from './front';
import { slow } from './slow';

// 1x1 PNG, enough to prove an upload shows and can be restored and deleted.
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

test('admin images: upload, restore, delete needs DELETE, shows on the menu', async ({ page }) => {
  test.setTimeout(slow(90_000));
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => false });
    sessionStorage.setItem('stickman-arena.no-shell', '1');
  });
  await asAdmin(page);
  await page.goto('/?mute');
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
  await page.locator('[data-nav="admin-console"]').dispatchEvent('click');
  await goAdmin(page, 'Pictures and Sounds', 'Pictures');
  const card = page.locator('.ac-image[data-slot="mode:battle"]');
  await expect(card).toBeVisible();
  const upload = async (name: string) =>
    card.locator('.ac-image-file').setInputFiles({ name, mimeType: 'image/png', buffer: PNG });
  await upload('one.png');
  await expect(card.locator('.ac-image-version')).toHaveCount(1);
  await upload('two.png');
  await expect(card.locator('.ac-image-version')).toHaveCount(2);
  await expect(card.locator('.ac-image-onshow')).toHaveCount(1);
  // Restore the older one.
  await card.locator('.ac-image-version', { hasText: 'one.png' }).locator('.ac-image-restore').click();
  await expect(card.locator('.ac-image-version', { hasText: 'one.png' }).locator('.ac-image-onshow')).toHaveCount(1);
  // Delete asks for the word first.
  await card.locator('.ac-image-version', { hasText: 'two.png' }).locator('.ac-image-delete').click();
  const go = card.locator('.ac-image-confirm-go');
  await expect(go).toBeDisabled();
  await card.locator('.ac-image-confirm-input').fill('delete');
  await expect(go).toBeDisabled();
  await card.locator('.ac-image-confirm-input').fill('DELETE');
  await expect(go).toBeEnabled();
  await go.click();
  await expect(card.locator('.ac-image-version')).toHaveCount(1);
  // After a reload the stored picture is still on the game-mode card (cards exist in the page even while another screen is open).
  await page.reload();
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
  await page.locator('.front-end [data-nav="modes"]').dispatchEvent('click');
  await expect
    .poll(() =>
      page.evaluate(() => {
        const el = document.querySelector('[data-image-slot="mode:battle"]') as HTMLElement | null;
        return el ? getComputedStyle(el).backgroundImage : 'no card';
      }),
    )
    .toContain('blob:');
});

test('admin images: a game-mode button can have no picture, even with nothing uploaded, and the built-in one comes back', async ({
  page,
}) => {
  test.setTimeout(slow(90_000));
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => false });
    sessionStorage.setItem('stickman-arena.no-shell', '1');
  });
  await asAdmin(page);
  await page.goto('/?mute');
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
  await page.locator('[data-nav="admin-console"]').dispatchEvent('click');
  await goAdmin(page, 'Pictures and Sounds', 'Pictures');
  const card = page.locator('.ac-image[data-slot="mode:more"]');
  await expect(card.locator('.ac-image-status')).toHaveText('Built-in picture on show');
  // Nothing was uploaded, yet the picture can be taken off.
  await card.locator('.ac-image-none').click();
  await expect(card.locator('.ac-image-status')).toHaveText('No picture on show');
  await expect(card.locator('.ac-image-none')).toHaveCount(0);
  // The card on the Game Modes screen has no picture, also after a reload.
  const art = () =>
    page.evaluate(() => {
      const el = document.querySelector('[data-image-slot="mode:more"]') as HTMLElement | null;
      return el ? getComputedStyle(el).backgroundImage : 'no card';
    });
  const openModes = async () => {
    await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
    await page.locator('.front-end [data-nav="modes"]').dispatchEvent('click');
  };
  await page.reload();
  await openModes();
  await expect.poll(art).not.toContain('url(');
  expect(await art()).toContain('gradient'); // the plain button look, not an empty box
  // Back in the admin console the built-in picture can be brought back.
  await page.reload();
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
  await page.locator('[data-nav="admin-console"]').dispatchEvent('click');
  await goAdmin(page, 'Pictures and Sounds', 'Pictures');
  await page.locator('.ac-image[data-slot="mode:more"] .ac-image-default').click();
  await expect(page.locator('.ac-image[data-slot="mode:more"] .ac-image-status')).toHaveText(
    'Built-in picture on show',
  );
  await page.reload();
  await openModes();
  await expect.poll(art).toContain('url(');
});
