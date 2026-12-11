import { expect, type Page, test } from '@playwright/test';
import { asAdmin } from './front';
import { slow } from './slow';

/**
 * Admin button customisation (owner, 13/12/2026): drag a button's title, change its words and size, Local Save, refresh, and see the same on the real card;
 * the Admin Console lists every button with what is saved here and what is published.
 */
async function openMenuButtons(page: Page): Promise<void> {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => false });
    sessionStorage.setItem('stickman-arena.no-shell', '1');
  });
  await asAdmin(page);
  await page.goto('/?mute');
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
  await page.locator('[data-nav="admin-console"]').dispatchEvent('click');
  await page.locator('.ac-tab', { hasText: 'Game Modes' }).click();
  await page.locator('.ac-sub', { hasText: 'Menu Buttons' }).click();
}

test('every button is listed; one is dragged, resized and reworded live, saved locally and kept after a refresh', async ({
  page,
}) => {
  test.setTimeout(slow(150_000));
  await openMenuButtons(page);
  const rows = page.locator('.ac-item[data-button]');
  for (const id of [
    'tournament',
    'battle',
    'more',
    '2v2',
    '3v3',
    'parkour',
    'survival',
    'hide-seek',
    'tutorial',
    'open-zone',
  ])
    await expect(page.locator(`.ac-item[data-button="${id}"]`)).toHaveCount(1);
  expect(await rows.count()).toBe(10);
  await expect(page.locator('.ac-item[data-button="tournament"]')).toContainText('Original');

  await page.locator('.ac-item[data-button="tournament"] .ac-btn', { hasText: 'Edit on the menu' }).click();
  const bar = page.locator('.be-bar[data-editor="tournament"]');
  await expect(bar).toBeVisible();
  const card = page.locator('.fe-mode[data-gm="tournament"]');
  const title = card.locator('.fe-mode-name');
  await expect(title).not.toHaveAttribute('data-placed', '1');

  // Live preview of the words and the size, before anything is saved.
  await bar.locator('[data-field="title"]').fill('Grand Cup');
  await expect(title).toHaveText('Grand Cup');
  await bar.locator('[data-field="titleSize"]').fill('1.5');
  await expect(title).toHaveCSS('--ts', '1.5');

  // Drag the title to the lower right of the card.
  const cb = (await card.boundingBox())!;
  const tb = (await title.boundingBox())!;
  const from = { x: tb.x + tb.width / 2, y: tb.y + tb.height / 2 };
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(cb.x + cb.width * 0.7, cb.y + cb.height * 0.8, { steps: 8 });
  await page.mouse.up();
  await expect(title).toHaveAttribute('data-placed', '1');
  const placed = (await title.boundingBox())!;
  expect(placed.x).toBeGreaterThanOrEqual(cb.x - 1);
  expect(placed.x + placed.width).toBeLessThanOrEqual(cb.x + cb.width + 1);
  expect(placed.y + placed.height).toBeLessThanOrEqual(cb.y + cb.height + 1);
  expect(placed.y).toBeGreaterThan(tb.y + cb.height * 0.2);

  // Not saved yet: a refresh would lose it.
  await expect(bar.locator('.be-state')).toContainText('Not saved yet');
  await bar.locator('.ui-btn', { hasText: 'Save locally' }).click();
  await expect(page.locator('.be-bar[data-editor="tournament"] .be-state')).toContainText(
    'Placement: Saved on this device',
  );
  await expect(page.locator('.be-bar[data-editor="tournament"] .be-state')).not.toContainText('Not saved yet');
  const x = await page.evaluate(
    () =>
      (JSON.parse(localStorage.getItem('stickman-arena.settings-local.v1') ?? '{}') as Record<string, number>)[
        'buttons.tournament.titleX'
      ],
  );
  expect(x).toBeGreaterThan(0);

  // After a refresh the real card shows the same words, size and place.
  await page.reload();
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
  await page.locator('[data-nav="admin-console"]').dispatchEvent('click');
  await page.locator('.ac-tab', { hasText: 'Game Modes' }).click();
  await page.locator('.ac-sub', { hasText: 'Menu Buttons' }).click();
  await expect(page.locator('.ac-item[data-button="tournament"]')).toContainText('Saved on this device, not published');
  await page.locator('.ac-item[data-button="tournament"] .ac-btn', { hasText: 'Edit on the menu' }).click();
  const again = page.locator('.fe-mode[data-gm="tournament"] .fe-mode-name');
  await expect(again).toHaveText('Grand Cup');
  await expect(again).toHaveAttribute('data-placed', '1');
  await expect(again).toHaveCSS('--ts', '1.5');
  const after = (await again.boundingBox())!;
  expect(Math.abs(after.x - placed.x)).toBeLessThan(4);
  expect(Math.abs(after.y - placed.y)).toBeLessThan(4);
});

test('a cancelled draft leaves the card as it was', async ({ page }) => {
  test.setTimeout(slow(90_000));
  await openMenuButtons(page);
  await page.locator('.ac-item[data-button="battle"] .ac-btn', { hasText: 'Edit on the menu' }).click();
  const bar = page.locator('.be-bar[data-editor="battle"]');
  await bar.locator('[data-field="descSize"]').fill('2');
  await bar.locator('.ui-btn', { hasText: 'Cancel' }).click();
  await expect(page.locator('.fe-mode[data-gm="battle"] .fe-mode-text')).toHaveCSS('--ts', '1');
  const saved = await page.evaluate(() => localStorage.getItem('stickman-arena.settings-local.v1'));
  expect(saved === null || !saved.includes('buttons.battle')).toBe(true);
});
