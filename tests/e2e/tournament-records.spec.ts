import { expect, test } from '@playwright/test';
import { createTournament, playerMatch, recordResult } from '../../src/modes/tournament/tournament';
import { settleStage } from '../../src/modes/tournament/tournament-flow';
import { asAdmin, goAdmin } from './front';
import { slow } from './slow';

/** Persistent per-fighter records (owner, 09/12/2026): the PARTICIPANTS button on the draw lists wins, losses, tournaments and the ranking. */
const POOL = ['inferno', 'rampage', 'goliath', 'necro'].map((f) => ({ fighter: f, name: f }));

test('participants on the draw: stats, one rank each and zero-record newcomers', async ({ page }, testInfo) => {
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
  // These records count as newer than any public scoreboard reset the owner publishes, so a reset does not clear them.
  await page.addInitScript(
    ([saved, stats]) => {
      localStorage.setItem('stickman-arena.tournament.v1', saved!);
      localStorage.setItem('stickman-arena.tournament-stats.v1', stats!);
      localStorage.setItem('stickman-arena.tournament-public-reset.v1', String(Number.MAX_SAFE_INTEGER));
    },
    [JSON.stringify({ state, arena: 'office', difficulty: 'normal' }), JSON.stringify(book)],
  );
  await page.goto('/?mode=tournament&mute&play');
  await expect(page.locator('.tournament')).toBeVisible({ timeout: slow(60_000) });
  await page.locator('.tn-participants').click();
  const row = (f: string) => page.locator(`.tn-board-row[data-fighter="${f}"] td`);
  await expect(row('necro').first()).toHaveText('1');
  // Equal records never share a rank (owner, 24/12/2026): the tie is broken, so one is 2nd and the other 3rd.
  await expect(row('goliath').first()).toHaveText('2');
  await expect(row('rampage').first()).toHaveText('3');
  await expect(row('necro').nth(3)).toHaveText('3'); // tournaments
  await expect(row('necro').nth(5)).toHaveText('6'); // wins
  await expect(row('necro').nth(6)).toHaveText('1'); // losses
  await expect(row('rampage').nth(2)).toHaveText('Titan'); // the current display name, never the id
  await expect(row('inferno').nth(3)).toHaveText('0'); // no record yet
  await page.locator('.tn-board-close').click();
  await expect(page.locator('.tn-board')).toHaveCount(0);
});

/** Owner (22/12/2026): the board shows the tournament under way, and the admin's resets say which scoreboard they clear. */
test('participants show live results, and the admin can reset this device or prepare a public reset', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-chromium', 'the viewport is set here');
  await page.setViewportSize({ width: 805, height: 360 });
  const state = createTournament(4, { fighter: 'inferno', name: 'You' }, POOL, () => 0.4);
  settleStage(state);
  const mine = playerMatch(state)!;
  recordResult(state, mine.id, 'p', 'played');
  await asAdmin(page);
  await page.addInitScript(
    (saved) => {
      localStorage.setItem('stickman-arena.tournament.v1', saved);
    },
    JSON.stringify({ state, arena: 'office', difficulty: 'normal' }),
  );
  await page.goto('/?mode=tournament&mute&play');
  await page.locator('.tn-participants').click();
  const mineRow = page.locator('.tn-board-row[data-fighter="inferno"] td');
  await expect(mineRow.nth(5)).toHaveText('1', { timeout: slow(60_000) }); // wins, before the tournament is over
  await expect(page.locator('.tn-board-row[data-fighter="inferno"] .tn-board-now')).toContainText('In:');

  await page.goto('/?home&mute&play');
  await goAdmin(page, 'Game Configuration', 'Game modes', 'Rules');
  await page.locator('.ac-reset-local').click();
  await expect(page.getByRole('dialog').filter({ hasText: 'LOCAL reset' })).toBeVisible();
  await page.getByRole('button', { name: 'Reset this device' }).last().click();
  await page.locator('.ac-reset-public').click();
  await expect(page.locator('.gd-message')).toContainText('EVERY player');
  await page.getByRole('button', { name: 'Prepare public reset' }).click();
  await expect
    .poll(() =>
      page.evaluate(() => localStorage.getItem('stickman-arena.local-settings.v1') ?? JSON.stringify(localStorage)),
    )
    .toContain('scoreboard.publicReset');
});
