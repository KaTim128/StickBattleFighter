import { expect, type Page, test } from '@playwright/test';
import { slow, snap } from './slow';

/**
 * Addendum 4 and 5 in the real game: Aerion's Hailing Light (circle and falling bolts) and Rawa's Raja Paya (roots growing out of a planted centre).
 * The ultimate button is pressed until the cast takes (the countdown holds the first seconds); a screenshot is taken mid-ability for a person to read.
 */
interface Hook {
  player: { ability: string | null };
}
type DebugWindow = Window & { __stickmanDebug?: Hook };
const cast = (page: Page) => page.evaluate(() => (window as DebugWindow).__stickmanDebug!.player.ability);

for (const [fighter, ult, shot] of [
  ['aerion', 'hailingLight', 3.2],
  ['rawa', 'rajaPaya', 1.6],
] as const) {
  test(`${fighter}: the ultimate plays in a real browser with no console errors`, async ({ page }, testInfo) => {
    test.setTimeout(slow(90_000));
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    await page.goto(`/?mute&scene=training-yard&playerAt=14,13&character=${fighter}&fightback=0`);
    await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(30_000) });
    const touch = testInfo.project.name === 'mobile-chromium';
    const button = page.locator(touch ? '.ability-button[data-slot="ult"]' : '.ability-slot[data-slot="ult"]');
    await page.evaluate(() =>
      (window as unknown as { __stickmanDebug: { fillMeter(): void } }).__stickmanDebug.fillMeter(),
    );
    await expect
      .poll(
        async () => {
          if (touch) await button.tap();
          else await button.click();
          if (fighter === 'aerion') {
            // A leap ultimate aims first and launches on the second press.
            await page.waitForTimeout(250);
            if (touch) await button.tap();
            else await button.click();
          }
          return cast(page);
        },
        { timeout: slow(40_000), intervals: [600] },
      )
      .toBe(ult);
    await page.waitForTimeout(shot * 400);
    await snap(page, { path: `test-results/${fighter}-ult-${testInfo.project.name}.png` });
    await page.waitForTimeout(1200);
    expect(errors).toEqual([]);
  });
}
