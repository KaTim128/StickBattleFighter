import { expect, type Page, test } from '@playwright/test';
import { asAdmin, goAdmin } from './front';
import { slow } from './slow';

/** Owner (24/12/2026): changes moved to Local Saves Only leave Review Changes, survive a reload, and come back only when restored. */
const rows = (page: Page) => page.locator('.ac-body .ac-pickrow');
const openReview = async (page: Page) => {
  await page.goto('/?mute');
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
  await goAdmin(page, 'Publishing Centre');
  await expect(page.locator('.ac-review-head')).toBeVisible();
};

for (const size of [
  { name: 'desktop', width: 1280, height: 720 },
  { name: 'phone', width: 667, height: 375 },
])
  test(`Local Saves Only holds and restores changes (${size.name})`, async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop-chromium', 'the viewport is set here');
    test.setTimeout(slow(180_000));
    await page.setViewportSize(size);
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'webdriver', { get: () => false });
      sessionStorage.setItem('stickman-arena.no-shell', '1');
      if (!localStorage.getItem('seeded')) {
        localStorage.setItem('seeded', '1');
        localStorage.setItem(
          'stickman-arena.fighter-overrides.v1',
          JSON.stringify({ inferno: { stats: { maxHp: 1234 }, abilities: { a1: { cooldownS: 9 } } } }),
        );
        localStorage.setItem('stickman-arena.lore-temp.v1', JSON.stringify({ 'fighter:inferno:bio': 'A test story.' }));
      }
    });
    await asAdmin(page);
    await openReview(page);
    await expect(rows(page)).toHaveCount(2);
    await page.screenshot({
      path:
        '/tmp/claude-0/-home-user-StickBattleFighter/626a3a75-b690-5cf9-baef-0d46177bd011/scratchpad/ls-review-' +
        size.name +
        '.png',
    });

    await page.locator('.ac-pickrow', { hasText: 'Cooldown' }).locator('input').check();
    await page.getByRole('button', { name: /Move to Local Saves Only \(1\)/ }).click();
    await expect(rows(page)).toHaveCount(1);
    await expect(page.locator('.ac-body')).not.toContainText('Cooldown (s)');

    await openReview(page); // a reload: still held
    await expect(rows(page)).toHaveCount(1);
    await page.getByRole('button', { name: 'Local Saves Only (1)' }).click();
    await expect(rows(page)).toHaveCount(1);
    await page.locator('.ac-pick-cats [data-category="Stats"]').click();
    await expect(rows(page)).toHaveCount(0);
    await page.locator('.ac-pick-cats [data-category="All"]').click();
    await page.locator('.ac-pick-search').fill('inferno cooldown');
    await expect(rows(page)).toHaveCount(1);
    await page.locator('.ac-pick-bar input').check();
    await page.screenshot({
      path:
        '/tmp/claude-0/-home-user-StickBattleFighter/626a3a75-b690-5cf9-baef-0d46177bd011/scratchpad/ls-held-' +
        size.name +
        '.png',
    });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.getByRole('button', { name: /Restore to Review Changes \(1\)/ }).click();
    await expect(rows(page)).toHaveCount(0);
    await page.locator('.ac-body .ac-back').click();
    await expect(rows(page)).toHaveCount(2);

    // Lore works the same way, and lands under its own category.
    await goAdmin(page, 'Publishing Centre', 'Lore');
    await expect(rows(page)).toHaveCount(1);
    await page.locator('.ac-pick-bar input').check();
    await page.getByRole('button', { name: /Move to Local Saves Only \(1\)/ }).click();
    await expect(rows(page)).toHaveCount(0);
    await page.getByRole('button', { name: 'Local Saves Only (1)' }).click();
    await page.locator('.ac-pick-cats [data-category="Lore"]').click();
    await expect(rows(page)).toHaveCount(1);
  });
