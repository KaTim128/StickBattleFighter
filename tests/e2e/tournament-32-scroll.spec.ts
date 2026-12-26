import { expect, type Page, test } from '@playwright/test';
import { createTournament } from '../../src/modes/tournament/tournament';
import { slow, snap } from './slow';

const POOL =
  'inferno rampage goliath necro shroud vexoris voltar vesper rawa gunsmith aerion kenshiro psion prismor magix reson wraithwitch chronos sorcerer mimic aquaris bohemeth gutrot kahrok puncture riftwalker geargrind crazella inkmaster';

/** The 32-fighter draw is taller than a short screen: it scrolls, by finger or by wheel, from the first pair to the last (owner, 26/12/2026). */
async function open(page: Page): Promise<void> {
  const pool = POOL.split(' ').map((id) => ({ fighter: id, name: id }));
  const state = createTournament(32, { fighter: 'inferno', name: 'You' }, pool, () => 0.37);
  await page.addInitScript(
    (saved) => localStorage.setItem('stickman-arena.tournament.v1', saved),
    JSON.stringify({ state, arena: 'office', difficulty: 'normal' }),
  );
  await page.goto('/?mode=tournament&mute&play');
  await expect(page.locator('.tournament')).toBeVisible({ timeout: slow(60_000) });
  await expect(page.locator('.tn-fit')).toHaveClass(/tn-scrolls/, { timeout: slow(10_000) });
  await page.locator('.tn-fit').evaluate((f) => {
    f.scrollTop = 0;
  });
}

const top = (page: Page) => page.locator('.tn-fit').evaluate((f) => f.scrollTop);

async function reachesTheEnd(page: Page): Promise<void> {
  const fit = page.locator('.tn-fit');
  await expect.poll(() => fit.evaluate((f) => f.scrollHeight - f.clientHeight - f.scrollTop)).toBeLessThan(2);
  const view = (await fit.boundingBox())!;
  const boxes = await fit
    .locator('.tn-match')
    .evaluateAll((all) => all.map((m) => m.getBoundingClientRect()).map((b) => b.bottom));
  const last = Math.max(...boxes);
  expect(last, 'the last pair is on the screen').toBeLessThanOrEqual(view.y + view.height + 1);
  expect(view.y + view.height - last, 'and not far below it').toBeLessThan(60);
}

test('tournament: the 32 draw scrolls with the wheel, wherever the pointer is', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-chromium', 'the viewport is set here');
  await page.setViewportSize({ width: 1056, height: 498 });
  await open(page);
  await page.mouse.move(528, 250);
  await page.mouse.wheel(0, 40);
  await expect.poll(() => top(page)).toBeGreaterThan(20);
  const before = await top(page);
  await page.mouse.move(528, 480); // over the buttons
  await page.mouse.wheel(0, 3000);
  await expect.poll(() => top(page)).toBeGreaterThan(before);
  await reachesTheEnd(page);
  await snap(page, { path: 'test-results/tournament32-1056x498.png' });
});

test('tournament: the 32 draw scrolls with a finger', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile-chromium', 'needs a touch screen');
  await open(page);
  const touch = await page.context().newCDPSession(page);
  const { width, height } = page.viewportSize()!;
  for (let swipe = 0; swipe < 6; swipe++) {
    const at = (k: number) => [{ x: width / 2, y: height * k }];
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(0.75) });
    for (const k of [0.65, 0.5, 0.35, 0.2]) {
      await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(k) });
      await page.waitForTimeout(30);
    }
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  }
  await reachesTheEnd(page);
  await snap(page, { path: 'test-results/tournament32-phone.png' });
});
