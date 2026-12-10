import { expect, test } from '@playwright/test';
import { createTournament } from '../../src/modes/tournament/tournament';
import { settleStage } from '../../src/modes/tournament/tournament-flow';
import { slow } from './slow';

/** Persistent per-fighter records (owner, 09/12/2026): the PARTICIPANTS button on the draw lists wins, losses, tournaments and the ranking. */
const POOL = ['inferno', 'rampage', 'goliath', 'necro'].map((f) => ({ fighter: f, name: f }));

test('participants on the draw: stats, shared ranks and zero-record newcomers', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-chromium', 'the viewport is set here');
  await page.setViewportSize({ width: 805, height: 360 });
  const state = createTournament(4, { fighter: 'inferno', name: 'You' }, POOL, () => 0.4);
  settleStage(state);
  const zero = { participations: 0, wins: 0, top2: 0, top4: 0, top8: 0, matchW: 0, matchL: 0 };
  const book = {
    version: 1,
    recorded: ['x'],
    played: 3,
    fighters: {
      necro: { ...zero, participations: 3, wins: 2, top2: 3, top4: 3, matchW: 6, matchL: 1 },
      goliath: { ...zero, participations: 3, wins: 1, top2: 2, top4: 3, matchW: 5, matchL: 2 },
      rampage: { ...zero, participations: 3, wins: 1, top2: 2, top4: 3, matchW: 5, matchL: 2 },
    },
  };
  await page.addInitScript(
    ([saved, stats]) => {
      localStorage.setItem('stickman-arena.tournament.v1', saved!);
      localStorage.setItem('stickman-arena.tournament-stats.v1', stats!);
    },
    [JSON.stringify({ state, arena: 'office', difficulty: 'normal' }), JSON.stringify(book)],
  );
  await page.goto('/?mode=tournament&mute&play');
  await expect(page.locator('.tournament')).toBeVisible({ timeout: slow(60_000) });
  await page.locator('.tn-participants').click();
  const row = (f: string) => page.locator(`.tn-board-row[data-fighter="${f}"] td`);
  await expect(row('necro').first()).toHaveText('1');
  await expect(row('goliath').first()).toHaveText('2=');
  await expect(row('rampage').first()).toHaveText('2=');
  await expect(row('necro').nth(3)).toHaveText('3'); // tournaments
  await expect(row('necro').nth(5)).toHaveText('6'); // wins
  await expect(row('necro').nth(6)).toHaveText('1'); // losses
  await expect(row('rampage').nth(2)).toHaveText('Titan'); // the current display name, never the id
  await expect(row('inferno').nth(3)).toHaveText('0'); // no record yet
  await page.locator('.tn-board-close').click();
  await expect(page.locator('.tn-board')).toHaveCount(0);
});
