import { expect, test } from '@playwright/test';
import { asAdmin, goAdmin } from './front';
import { slow } from './slow';

/** A one-pixel PNG and a tiny WAV. */
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);
const WAV = Buffer.concat([
  Buffer.from('RIFF'),
  Buffer.from([0x2c, 0, 0, 0]),
  Buffer.from('WAVEfmt '),
  Buffer.from([16, 0, 0, 0, 1, 0, 1, 0, 0x40, 0x1f, 0, 0, 0x40, 0x1f, 0, 0, 1, 0, 8, 0]),
  Buffer.from('data'),
  Buffer.from([8, 0, 0, 0, 128, 128, 128, 128, 128, 128, 128, 128]),
]);

/** Owner, 23/12/2026: imported files stay in the gallery over a reload, can be heard, used for Background Audio and downloaded. */
test('the gallery keeps an import, uses it for a track and offers it as a download', async ({ page }) => {
  test.setTimeout(slow(90_000));
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await asAdmin(page);
  const openGallery = async () => {
    await page.goto('/?mute&home');
    await goAdmin(page, 'Pictures and Sounds', 'Gallery');
  };
  await openGallery();
  await page.locator('.ac-gallery-import').setInputFiles([
    { name: 'theme.wav', mimeType: 'audio/wav', buffer: WAV },
    { name: 'dot.png', mimeType: 'image/png', buffer: PNG },
  ]);
  await expect(page.locator('.ac-gallery-item')).toHaveCount(2);
  await openGallery();
  await expect(page.locator('.ac-gallery-item')).toHaveCount(2);
  const card = page.locator('.ac-gallery-item[data-kind="sound"]');
  await expect(card.locator('audio')).toHaveAttribute('src', /^blob:/);
  const download = page.waitForEvent('download');
  await card.locator('.ac-gallery-download').click();
  expect((await download).suggestedFilename()).toBe('theme.wav');
  await card.locator('.ac-gallery-slot').selectOption('music-arena');
  await expect(page.locator('.ac-gallery-note')).toContainText('theme.wav is now used for music-arena');
  await goAdmin(page, 'Pictures and Sounds', 'Sounds');
  await expect(page.locator('[data-sound="music-arena"]')).toContainText('Custom: theme.wav');
  expect(errors).toEqual([]);
});
