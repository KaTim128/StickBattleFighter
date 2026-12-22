import { expect, test } from '@playwright/test';
import { asAdmin, editFighter } from './front';
import { slow } from './slow';

/** Owner (22/12/2026): Edit fighter opens that fighter's own page; its sections never leave the fighter or lose what was typed. */
for (const size of [
  { name: 'desktop', width: 1280, height: 720 },
  { name: 'phone', width: 805, height: 360 },
])
  test(`one page per fighter with persistent sections (${size.name})`, async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop-chromium', 'the viewport is set here');
    test.setTimeout(slow(120_000));
    await page.setViewportSize(size);
    await asAdmin(page);
    await page.goto('/?home&mute&play');
    await expect(page.locator('.front-end [data-screen="title"]')).toBeVisible({ timeout: slow(60_000) });
    const panel = await editFighter(page, 'Characters and roster', 'inferno');
    await expect(page.locator('.ac-sub').first()).toBeHidden(); // no category screen in between
    await expect(panel.locator('.fc-tabs button')).toHaveText([
      'Appearance',
      'Character stats',
      'Abilities',
      'Ultimate',
      'Melee moves',
      'Button configuration',
      'Text and descriptions',
      'AI',
      'Other',
    ]);
    const tab = (id: string) => panel.locator(`.fc-tabs button[data-tab="${id}"]`);
    await tab('stats').click();
    await panel.locator('[data-key="stats:maxHp"]').fill('1234');
    await tab('buttons').click();
    await expect(panel.locator('[data-key="ab:a1:label"]')).toBeVisible();
    await expect(panel.locator('[data-key="ab:a1:name"]')).toHaveCount(0);
    await tab('text').click();
    await panel.locator('[data-key="ab:a1:name"]').fill('Test Flame');
    await tab('ultimate').click();
    await expect(panel.locator('[data-key="ab:ult:cooldownS"]')).toBeVisible();
    await tab('stats').click();
    await expect(panel.locator('[data-key="stats:maxHp"]')).toHaveValue('1234');
    await expect(page.locator('.ac-editbar strong')).toHaveText('Inferno');

    // To the biography and back: the same fighter, section and typed values.
    await tab('text').click();
    await panel.locator('.ac-to-lore').click();
    await page.locator('.ac-wshead .ac-back').click();
    await expect(page.locator('.ac-editbar strong')).toHaveText('Inferno');
    await expect(panel.locator('[data-key="ab:a1:name"]')).toHaveValue('Test Flame');

    // One save keeps both edits, and they are still there after a reload.
    await panel.locator('.fc-save').click();
    await expect(panel.locator('.fc-message')).toContainText('Saved on this device');
    const wide = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
    expect(wide).toBe(true);
    await page.screenshot({ path: testInfo.outputPath(`fighter-page-${size.name}.png`) });
    await page.goto('/?home&mute&play');
    const again = await editFighter(page, 'Character statistics', 'inferno');
    await expect(again.locator('[data-key="stats:maxHp"]')).toHaveValue('1234');
    await again.locator('.fc-tabs button[data-tab="text"]').click();
    await expect(again.locator('[data-key="ab:a1:name"]')).toHaveValue('Test Flame');
    await page.locator('.ac-back', { hasText: 'Back to the list' }).click();
    await expect(page.locator('.ac-sub').first()).toBeVisible();
  });
