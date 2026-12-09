import { Buffer } from 'node:buffer';
import { expect, test } from '@playwright/test';
import { asAdmin } from './front';
import { slow } from './slow';

/** A 0.5 s, 8 kHz, 8-bit mono WAV (a quiet tone): long enough to tell apart from the built-in synthesised layers. */
function wav(): Buffer {
  const rate = 8000;
  const n = rate / 2;
  const b = Buffer.alloc(44 + n);
  b.write('RIFF', 0);
  b.writeUInt32LE(36 + n, 4);
  b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(rate, 24);
  b.writeUInt32LE(rate, 28);
  b.writeUInt16LE(1, 32);
  b.writeUInt16LE(8, 34);
  b.write('data', 36);
  b.writeUInt32LE(n, 40);
  for (let i = 0; i < n; i++) b[44 + i] = 128 + Math.round(40 * Math.sin(i / 6));
  return b;
}

test('admin audio: a replacement plays instead of the built-in sound, reset brings it back', async ({ page }) => {
  test.setTimeout(slow(90_000));
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => false });
    sessionStorage.setItem('stickman-arena.no-shell', '1');
    // Record what the audio engine starts: buffers (by length) and oscillators (the built-in tones).
    const w = window as unknown as { __played: string[] };
    w.__played = [];
    const bs = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...a: [number?, number?, number?]) {
      w.__played.push(`buffer:${(this.buffer?.duration ?? 0).toFixed(2)}`);
      return bs.apply(this, a);
    };
    const os = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (...a: [number?]) {
      w.__played.push('osc');
      return os.apply(this, a);
    };
  });
  await asAdmin(page);
  await page.goto('/?mute');
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
  await page.locator('[data-nav="admin-console"]').dispatchEvent('click');
  await page.locator('.ac-tab', { hasText: 'Assets' }).click();
  await page.locator('.ac-sub', { hasText: 'Audio' }).click();
  await page.locator('.ac-sound-group', { hasText: 'Combat and general' }).locator('summary').click();
  const row = page.locator('.ac-sound[data-sound="parry"]');
  await expect(row).toBeVisible();
  await expect(row).toContainText('Built-in sound');
  await row.locator('.ac-sound-file').setInputFiles({ name: 'mine.wav', mimeType: 'audio/wav', buffer: wav() });
  const again = page.locator('.ac-sound[data-sound="parry"]');
  await expect(again).toContainText('Custom: mine.wav');
  const played = () => page.evaluate(() => (window as unknown as { __played: string[] }).__played);
  const clear = () => page.evaluate(() => ((window as unknown as { __played: string[] }).__played.length = 0));
  await clear();
  await again.locator('.ac-sound-play').click();
  await expect.poll(played).toContain('buffer:0.50'); // the replacement plays...
  expect(await played()).not.toContain('osc'); // ...instead of the built-in tones, never on top of them
  await clear();
  await again.locator('.ac-sound-default').click();
  await expect.poll(played).toContain('osc'); // "Play built-in" still plays the synthesised sound
  // The replacement survives a reload, then Reset brings the default back.
  await page.reload();
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
  await page.locator('[data-nav="admin-console"]').dispatchEvent('click');
  await page.locator('.ac-tab', { hasText: 'Assets' }).click();
  await page.locator('.ac-sub', { hasText: 'Audio' }).click();
  await page.locator('.ac-sound-group', { hasText: 'Combat and general' }).locator('summary').click();
  await expect(page.locator('.ac-sound[data-sound="parry"]')).toContainText('Custom: mine.wav');
  await page.locator('.ac-sound[data-sound="parry"] .ac-sound-reset').click();
  await expect(page.locator('.ac-sound[data-sound="parry"]')).toContainText('Built-in sound');
});
