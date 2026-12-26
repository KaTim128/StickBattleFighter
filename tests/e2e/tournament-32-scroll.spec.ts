import { expect, type Page, test } from '@playwright/test';
import { createTournament, recordResult, type TournamentState } from '../../src/modes/tournament/tournament';
import { asAdmin } from './front';
import { slow, snap } from './slow';

const POOL =
  'inferno rampage goliath necro shroud vexoris voltar vesper rawa gunsmith aerion kenshiro psion prismor magix reson wraithwitch chronos sorcerer mimic aquaris bohemeth gutrot kahrok puncture riftwalker geargrind crazella inkmaster';

/** The 32-fighter draw is taller than a short screen: it scrolls, by finger or by wheel, from the first pair to the last (owner, 26/12/2026). */
function draw(): TournamentState {
  const pool = POOL.split(' ').map((id) => ({ fighter: id, name: id }));
  return createTournament(32, { fighter: 'inferno', name: 'You' }, pool, () => 0.37);
}

async function open(page: Page, state = draw()): Promise<void> {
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
  await page.mouse.move(528, 20); // over the buttons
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

for (const size of [
  { width: 667, height: 375 },
  { width: 805, height: 360 },
]) {
  test(`tournament: auto-play glides down the 32 draw to the next battle, under controls that stay put, at ${size.width}x${size.height}`, async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop-chromium', 'the viewport is set here');
    await page.setViewportSize(size);
    // The first six battles are over, so the next one is near the bottom of the left half; the draw was left at the top.
    const drawn = draw();
    const state = { ...drawn, entrants: drawn.entrants.map((e) => (e.isPlayer ? { ...e, ai: true } : e)) };
    for (const m of state.rounds[0]!.slice(0, 6)) recordResult(state, m.id, m.a!, 'watched');
    await page.addInitScript(() => {
      localStorage.setItem('stickman-arena.tournament-autoplay.v1', '0');
      // Every place the draw is at, frame by frame, from the moment it is told to go on, and how it last lay before its battle opened.
      const w = window as unknown as { trace: number[]; lay: DOMRect[] };
      w.trace = [];
      const look = () => {
        const fit = document.querySelector('.tn-fit');
        if (fit?.clientHeight) {
          w.trace.push(fit.scrollTop);
          w.lay = ['.tn-fit', '.tn-next', '.tn-autoplay', '.tn-participants', '.tn-skip-all', '.tn-fight'].flatMap(
            (c) => document.querySelector(c)?.getBoundingClientRect().toJSON() ?? [],
          );
        }
        requestAnimationFrame(look);
      };
      requestAnimationFrame(look);
    });
    await open(page, state);
    const controls = async () =>
      Promise.all(
        ['.tn-autoplay', '.tn-participants', '.tn-skip-all', '.tn-fight'].map(
          async (c) => (await page.locator(c).boundingBox())!,
        ),
      );
    const before = await controls();
    await page.evaluate(() => {
      (window as unknown as { trace: number[] }).trace = [];
    });
    await page.locator('.tn-autoplay [role="switch"]').click();
    const next = page.locator('.tn-next');
    await expect(next).toHaveAttribute('data-match', state.rounds[0]![6]!.id);
    // The heading and the buttons share the bar without covering one another, also while the countdown is shown.
    await expect(page.locator('.tn-autoplay-note')).toBeVisible();
    const gap = await page.evaluate(() => {
      const [head, actions] = ['.tn-head', '.tn-actions'].map((c) => document.querySelector(c)!);
      const right = Math.max(...[...head!.children].map((e) => e.getBoundingClientRect().right));
      return actions!.querySelector('.tn-fight')!.getBoundingClientRect().left - right;
    });
    expect(gap).toBeGreaterThanOrEqual(0);
    await snap(page, { path: `test-results/tournament32-follow-${size.width}x${size.height}.png` });
    await page.waitForTimeout(1500);
    const trace = await page.evaluate(() => (window as unknown as { trace: number[] }).trace);
    const end = Math.max(...trace);
    expect(end).toBeGreaterThan(40);
    const moves = trace.slice(1).map((v, i) => v - trace[i]!);
    expect(Math.min(...moves), 'it never goes back').toBeGreaterThanOrEqual(-1);
    expect(moves.filter((m) => m > 0).length, 'it passes through many places on the way').toBeGreaterThan(5);
    // The controls are above the draw, on the screen, and have not scrolled with it.
    const [fit, box, ...bar] = await page.evaluate(() => (window as unknown as { lay: DOMRect[] }).lay);
    expect(box!.y, 'the next battle is in view').toBeGreaterThanOrEqual(fit!.y);
    expect(box!.y + box!.height).toBeLessThanOrEqual(fit!.y + fit!.height);
    expect(bar).toHaveLength(4);
    expect(fit!.height, 'the draw keeps most of the screen').toBeGreaterThan(size.height * 0.78);
    for (const [i, box] of bar.entries()) {
      expect(box.y).toBeCloseTo(before[i]!.y, 0);
      expect(box.y + box.height).toBeLessThanOrEqual(fit!.y + 1);
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(size.width);
    }
  });
}

test('tournament: the 32 draw opens on the same line-up screen as the 16, with everyone ticked while there are no more fighters than places', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-chromium', 'one browser is enough');
  await asAdmin(page);
  await page.goto('/?home&mute');
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
  const front = page.locator('.front-end');
  await front.locator('[data-screen="title"] [data-nav="modes"]').click();
  await front.locator('[data-screen="modes"] [data-gm="tournament"]').click();
  const select = front.locator('[data-screen="select"]');
  await select.locator('[data-bracket]').click();
  await page.locator('.ui-sheet [data-id="32"]').click();
  await select.locator('.fe-fight').click();
  const picker = page.locator('.tn-pick');
  await expect(picker).toBeVisible();
  const all = await picker.locator('.tn-pick-tile').count();
  expect(all).toBeLessThanOrEqual(32);
  await expect(picker.locator('.tn-pick-tile[aria-pressed="true"]')).toHaveCount(all);
  await expect(picker.locator('.tn-pick-start')).toBeEnabled();
  await snap(page, { path: 'test-results/tournament-picker-32.png' });
  await Promise.all([page.waitForURL(/mode=tournament/), picker.locator('.tn-pick-start').click()]);
});
