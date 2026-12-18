import { expect, test } from '@playwright/test';
import { slow } from './slow';

/** Owner, 18/12/2026: the side health bars of a 4 vs 4 never cover a control, and the faces of the fighters in the fight appear at once. */
const FOUR_V_FOUR =
  'mode=4v4&character=psion&ally=magix&allies=kurojin,shroud&opponent=goliath&foe=quarrion&foes=bohemeth,aquaris&scene=colosseum&difficulty=hard&play&mute&nointro';

for (const [label, size] of [
  ['phone landscape', { width: 805, height: 360 }],
  ['small phone landscape', { width: 667, height: 375 }],
  ['tablet', { width: 1024, height: 768 }],
  ['desktop', { width: 1280, height: 720 }],
] as const) {
  test(`4 vs 4 roster bars clear every control (${label})`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.setViewportSize(size);
    await page.addInitScript(() => {
      sessionStorage.setItem('stickman-arena.no-shell', '1');
      localStorage.setItem('stickman-arena.player-name.v1', 'Tester');
    });
    await page.goto(`/?${FOUR_V_FOUR}`);
    await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
    await expect(page.locator('.tr-row')).toHaveCount(8);
    const rects = (sel: string) =>
      page.locator(sel).evaluateAll((els) =>
        els
          .map((e) => ({ r: e.getBoundingClientRect(), shown: getComputedStyle(e).display !== 'none' }))
          .filter((x) => x.shown && x.r.width > 0)
          .map((x) => ({ x: x.r.x, y: x.r.y, w: x.r.width, h: x.r.height })),
      );
    const rows = await rects('.tr-row');
    const controls = await rects('.touch-controls button, .joystick, .ability-bar button');
    for (const a of rows)
      for (const c of controls)
        expect(
          a.x < c.x + c.w && c.x < a.x + a.w && a.y < c.y + c.h && c.y < a.y + a.h,
          `row ${JSON.stringify(a)} covers ${JSON.stringify(c)}`,
        ).toBe(false);
    // Nothing leaves the screen either.
    for (const a of rows) expect(a.x >= 0 && a.x + a.w <= size.width && a.y + a.h <= size.height).toBe(true);
    expect(errors).toEqual([]);
  });
}

test('the faces of the fighters in the fight are drawn before the whole roster is', async ({ page }) => {
  await page.addInitScript(() => {
    sessionStorage.setItem('stickman-arena.no-shell', '1');
    localStorage.setItem('stickman-arena.player-name.v1', 'Tester');
    localStorage.setItem('stickman-arena.test-hooks', '1');
  });
  await page.goto(`/?${FOUR_V_FOUR}`);
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
  // Every roster row carries its face within a couple of seconds, without waiting for the countdown or the Admin Panel batch.
  await expect(page.locator('.tr-row img[src]')).toHaveCount(8, { timeout: slow(8_000) });
  const ms = await page.evaluate(
    () =>
      (window as unknown as { __stickmanDebug?: { timings: { fightPortraitsMs?: number } } }).__stickmanDebug?.timings
        .fightPortraitsMs,
  );
  expect(ms).toBeDefined();
});
