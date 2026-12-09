import { expect, test } from '@playwright/test';
import { asAdmin } from './front';
import { slow, snap } from './slow';

/** Tournament fighter select: a fighter with a record carries its current ranking on its tile; a newcomer carries none (owner plan, 09/12/2026). */
test('tournament select shows each ranked fighter its rank, newcomers none', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-chromium', 'the layout is the same on every size');
  test.setTimeout(slow(90_000));
  const zero = { participations: 0, wins: 0, top2: 0, top4: 0, top8: 0, matchW: 0, matchL: 0 };
  const book = {
    version: 1,
    recorded: ['x'],
    played: 2,
    fighters: {
      necro: { ...zero, participations: 2, wins: 2, top2: 2, top4: 2, matchW: 6 },
      goliath: { ...zero, participations: 2, wins: 0, top2: 1, top4: 2, matchW: 4, matchL: 2 },
    },
  };
  await page.addInitScript((stats) => {
    Object.defineProperty(navigator, 'webdriver', { get: () => false });
    sessionStorage.setItem('stickman-arena.no-shell', '1');
    localStorage.setItem('stickman-arena.tournament-stats.v1', stats);
  }, JSON.stringify(book));
  await asAdmin(page);
  await page.goto('/?mute');
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
  await page.locator('.front-end [data-nav="modes"]').dispatchEvent('click');
  await page.locator('[data-gm="tournament"]').dispatchEvent('click');
  await expect(page.locator('.fe-roster')).toBeVisible({ timeout: slow(30_000) });
  await expect(page.locator('.fe-tile[data-fighter="necro"] .fe-rank')).toHaveText('1');
  await expect(page.locator('.fe-tile[data-fighter="goliath"] .fe-rank')).toHaveText('2');
  await expect(page.locator('.fe-tile[data-fighter="inferno"] .fe-rank')).toHaveCount(0);
  await snap(page, { path: 'test-results/tournament-select-rank.png' });
});
