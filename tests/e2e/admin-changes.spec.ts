import { expect, test } from '@playwright/test';
import { asAdmin, editAbility, goAdmin } from './front';
import { slow } from './slow';

/** The change list (owner, 15/12/2026): every changed value with a button to the exact setting; a pasted picture is accepted like an upload. */
test('the change list shows a changed setting and its button opens that very setting', async ({ page }) => {
  test.setTimeout(slow(150_000));
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => false });
    sessionStorage.setItem('stickman-arena.no-shell', '1');
  });
  await asAdmin(page);
  await page.goto('/?mute');
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
  const panel = await editAbility(page, 'shroud', 'a1');
  await panel.locator('.fc-sections .fc-section-chip', { hasText: 'Damage and effects' }).click();
  await panel.locator('[data-key="ab:a1:survivesKnockdown"]').check();
  await panel.locator('.fc-save').click();
  await expect(page.locator('.fc-message')).toContainText('Saved on this device');
  await page.getByRole('button', { name: 'Back to the list', exact: true }).click();

  await page.getByRole('button', { name: /What I changed/ }).click();
  const row = page.locator('.ac-changelist .ac-change', { hasText: 'Allow Ability Activation While Knocked Down' });
  await expect(row).toHaveCount(1);
  await expect(page.locator('.ac-changelist .ac-diff-scope', { hasText: 'Shroud' }).first()).toBeVisible();
  await row.getByRole('button', { name: 'Go to setting' }).click();
  const field = page.locator('.fc-panel [data-key="ab:a1:survivesKnockdown"]');
  await expect(field).toBeVisible();
  await expect(field).toBeChecked();
  await expect(page.locator('.fc-panel .fc-glow')).toHaveCount(1);
});

test('a copied picture can be pasted into a picture slot', async ({ page }) => {
  test.setTimeout(slow(120_000));
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => false });
    sessionStorage.setItem('stickman-arena.no-shell', '1');
  });
  await asAdmin(page);
  await page.goto('/?mute');
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
  await goAdmin(page, 'Pictures and Sounds');
  const card = page.locator('.ac-image').first();
  await expect(card).toBeVisible();
  await card.evaluate((el) => {
    // A tiny real PNG, delivered the way a browser delivers a pasted picture.
    const bytes = Uint8Array.from(
      atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='),
      (c) => c.charCodeAt(0),
    );
    const dt = new DataTransfer();
    dt.items.add(new File([bytes], 'image.png', { type: 'image/png' }));
    el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
  });
  await expect(page.locator('.ac-image-note')).toContainText('Pasted a picture');
  await expect(page.locator('.ac-image-paste').first()).toBeVisible(); // and the Paste picture button sits beside Upload
});
