import { expect, type Locator, type Page, test } from '@playwright/test';
import { createTournament } from '../../src/modes/tournament/tournament';
import { settleStage } from '../../src/modes/tournament/tournament-flow';
import { asAdmin, openAdminPanel } from './front';
import { slow, snap } from './slow';

/** The element's box once it has one: the screen can redraw between "visible" and the measurement. */
async function box(loc: Locator): Promise<{ x: number; y: number; width: number; height: number }> {
  let found: { x: number; y: number; width: number; height: number } | null = null;
  await expect.poll(async () => (found = await loc.boundingBox()), { timeout: slow(10_000) }).not.toBeNull();
  return found!;
}

/** End the current tournament match at once in the player's favour (the test-hooks flag exposes the scene). */
async function knockOutOpponent(page: Page): Promise<void> {
  await page.waitForFunction(
    () => {
      const d = (window as unknown as { __stickmanDebug?: { sceneRef?: { dummyFighter?: unknown } } }).__stickmanDebug;
      return Boolean(d?.sceneRef?.dummyFighter);
    },
    null,
    { timeout: slow(60_000) },
  );
  await page.evaluate(() => {
    const s = (
      window as unknown as {
        __stickmanDebug: {
          sceneRef: { dummyFighter: { combatant: { hp: number; takeUnguardedDamage(d: number): void } } };
        };
      }
    ).__stickmanDebug.sceneRef;
    s.dummyFighter.combatant.hp = 1;
    s.dummyFighter.combatant.takeUnguardedDamage(5);
  });
}

/** A 4-fighter draw, saved as if already started: the menus now always draw 16 (owner, 24/12/2026), which is too long a road for these flows. */
async function openFourDraw(page: Page): Promise<void> {
  const state = createTournament(
    4,
    { fighter: 'inferno', name: 'Admin (Inferno)' },
    ['inferno', 'rampage', 'necro', 'shroud'].map((f) => ({ fighter: f, name: f })),
    () => 0.4,
  );
  settleStage(state);
  await page.evaluate(
    (saved) => localStorage.setItem('stickman-arena.tournament.v1', saved),
    JSON.stringify({ state, arena: 'office', difficulty: 'easy' }),
  );
  await page.goto('/?mode=tournament&mute&play');
}

/** Tournament mode (owner, 13/11/2026): from the draw to the champion screen. */
test('tournament: 4 fighters, Top 4, skip the other battle, win the Top 2, champion screen', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-chromium', 'one run is enough');
  test.setTimeout(slow(240_000));
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => false });
    sessionStorage.setItem('stickman-arena.no-shell', '1'); // play the page itself, not the fullscreen shell
  });
  await asAdmin(page);
  await page.goto('/?mute');
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem('stickman-arena.test-hooks', '1');
  });
  await openFourDraw(page);
  const screen = page.locator('.tournament');
  await expect(screen).toBeVisible({ timeout: slow(60_000) });
  await expect(screen.locator('.tn-stage')).toHaveText(/Top 4/i);
  await expect(screen.locator('.tn-entry.player')).toHaveCount(1);
  await expect(screen.locator('.tn-match')).toHaveCount(4); // Top 4 (two), Top 2 and the Champion slot
  // Semi final: fight and win.
  await Promise.all([page.waitForURL(/match=/), screen.locator('.tn-fight').click()]);
  await expect(page.locator('.tn-banner')).toHaveText(/Top 4/i);
  await knockOutOpponent(page);
  await expect(screen).toBeVisible({ timeout: slow(60_000) });
  // The other semi final: skip it with the one Skip button under the draw; the final follows.
  await expect(screen.locator('.tn-latest')).toHaveText(/Top 4: Inferno beat/);
  await expect(screen.locator('.tn-match.watchable')).toHaveCount(1);
  await expect(screen.locator('.tn-skip-all')).toHaveCount(1);
  await screen.locator('.tn-skip-all').click();
  await expect(screen.locator('.tn-stage')).toHaveText(/^Top 2$/i, { timeout: slow(180_000) }); // the battle is really fought, headless
  await Promise.all([page.waitForURL(/match=/), screen.locator('.tn-fight').click()]);
  await knockOutOpponent(page);
  await expect(screen).toBeVisible({ timeout: slow(60_000) });
  await expect(screen.locator('.tn-title')).toHaveText('TOURNAMENT CHAMPION');
  await expect(screen.locator('.tn-champion-name')).toHaveText('Admin (Inferno)'); // the admin's username is never shown
  await expect(screen.locator('.tn-placement, .tn-record')).toHaveCount(0); // only CHAMPION and the name (owner, 09/12/2026)
  // The winner's card stays inside its own place: it never covers the Grand Final box or any round heading (owner, 02/12/2026).
  await expect(screen.locator('.tn-champ-slot .tn-champion')).toBeVisible();
  const card = await box(screen.locator('.tn-champ-slot'));
  const inner = await box(screen.locator('.tn-champ-slot .tn-champion'));
  expect(inner.y + inner.height).toBeLessThanOrEqual(card.y + card.height + 1);
  const below = [
    await screen.locator('.tn-final').boundingBox(),
    ...(await Promise.all((await screen.locator('.tn-round-name').all()).map((h) => h.boundingBox()))),
  ];
  for (const b of below)
    if (b && b.x < card.x + card.width && b.x + b.width > card.x)
      expect(b.y, 'nothing under the champion card overlaps it').toBeGreaterThanOrEqual(card.y + card.height - 1);
  // Seeds (owner 08/12/2026): every portrait in the draw carries its seed, and seed 1 has the flame.
  await expect(screen.locator('.tn-entry .tn-seed').first()).toBeVisible();
  await expect(screen.locator('.tn-entry .tn-seed-1').first()).toBeVisible();
  // Statistics are counted once for the finished tournament, even after the page is reloaded.
  const playedAfter = async () =>
    page.evaluate(() => JSON.parse(localStorage.getItem('stickman-arena.tournament-stats.v1') ?? '{}').played);
  expect(await playedAfter()).toBe(1);
  // A refresh lands on the main menu (owner, 10/12/2026); the record is unchanged and Resume brings the finished bracket back.
  await page.reload();
  await expect(page.locator('.front-end [data-screen="title"]')).toBeVisible({ timeout: slow(60_000) });
  expect(await playedAfter()).toBe(1);
  await page.goto('/?mode=tournament&mute&play');
  await expect(page.locator('.tournament .tn-champion')).toBeVisible({ timeout: slow(60_000) });
  expect(await playedAfter()).toBe(1);
  // PARTICIPANTS sits beside Main Menu and opens the leaderboard.
  await expect(screen.locator('.tn-participants')).toBeVisible();
  await expect(screen.locator('.tn-leave')).toBeVisible();
  const actions = await box(screen.locator('.tn-participants'));
  const mainMenu = await box(screen.locator('.tn-leave'));
  expect(actions.x + actions.width <= mainMenu.x || mainMenu.x + mainMenu.width <= actions.x).toBe(true);
  await screen.locator('.tn-participants').click();
  // The whole roster is listed (newcomers at zero); the four who played have a tournament on record.
  expect(await page.locator('.tn-board-row').count()).toBeGreaterThanOrEqual(4);
  await expect(
    page.locator('.tn-board-row').filter({ has: page.locator('td:nth-child(4)', { hasText: /^1$/ }) }),
  ).toHaveCount(4);
  await expect(page.locator('.tn-board-row').first().locator('.tn-face img')).toHaveCount(1);
  await snap(page, { path: 'test-results/tournament-board.png' });
  await page.locator('.tn-board-close').click();
  await expect(page.locator('.tn-board')).toHaveCount(0);
  await expect(screen.locator('.tn-leave')).toHaveText('Main Menu');
  await screen.locator('.tn-leave').click();
  await expect(page.locator('.front-end [data-screen="title"]')).toBeVisible(); // Main Menu goes to the title (owner, 05/12/2026)
  expect(errors).toEqual([]);
});

/** Start a tournament (a seeded draw of 4, or 16 from the menu through the admin's line-up screen) and win the player's first match. */
async function startAndWinFirst(page: Page, size: 4 | 16): Promise<void> {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => false });
    sessionStorage.setItem('stickman-arena.no-shell', '1'); // play the page itself, not the fullscreen shell
  });
  await asAdmin(page);
  await page.goto('/?mute');
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem('stickman-arena.test-hooks', '1');
  });
  if (size === 4) await openFourDraw(page);
  else {
    await openAdminPanel(page);
    const menu = page.locator('.main-menu');
    await menu.locator('[data-mode="tournament"]').click();
    await expect(menu.locator('[data-opponent]').first()).toBeHidden(); // a tournament draws its own opponents
    await menu.locator('.mm-play').click();
    const picker = page.locator('.tn-pick');
    await expect(picker.locator('.tn-pick-start')).toBeDisabled(); // only the player's own fighter is ticked
    await picker.locator('.tn-pick-fill').click();
    await expect(picker.locator('.tn-pick-tile[aria-pressed="true"]')).toHaveCount(16);
    await snap(page, { path: 'test-results/tournament-picker.png' });
    await Promise.all([page.waitForURL(/mode=tournament/), picker.locator('.tn-pick-start').click()]);
  }
  const screen = page.locator('.tournament');
  await expect(screen).toBeVisible({ timeout: slow(60_000) });
  await expect(page.locator('.ability-bar')).toBeHidden(); // no combat controls on the draw
  await Promise.all([page.waitForURL(/match=/), screen.locator('.tn-fight').click()]);
  await expect(page.locator('.ability-bar')).toBeVisible(); // a fight: the controls are back
  await knockOutOpponent(page);
  await expect(screen).toBeVisible({ timeout: slow(60_000) });
}

/**
 * Settings → Leave in the middle of a tournament fight: the fight is settled and recorded, and
 * Leave goes straight to the main menu (owner, 13/11/2026). Then the draw is opened to check it.
 */
async function leaveFight(page: Page): Promise<void> {
  await page.locator('.settings-button').click();
  await Promise.all([page.waitForURL(/home/), page.locator('.settings-leave').click()]);
  const front = page.locator('.front-end');
  await expect(front.locator('[data-screen="title"]')).toBeVisible({ timeout: slow(60_000) });
  await page.goto('/?mode=tournament&mute&play'); // the draw (Resume, or the finished result)
  await expect(page.locator('.tournament')).toBeVisible({ timeout: slow(60_000) });
}

test('tournament: any number of AI battles can be watched (no limit), each one tapped in the draw', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-chromium', 'one run is enough');
  test.setTimeout(slow(300_000));
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await startAndWinFirst(page, 16);
  const screen = page.locator('.tournament');
  await expect(screen.locator('.tn-stage')).toHaveText(/Top 16/i);
  await expect(screen.locator('.tn-match.watchable')).toHaveCount(7);
  // Watch four battles (more than the old limit of three), leaving each from Settings.
  for (let left = 7; left > 3; left--) {
    await Promise.all([page.waitForURL(/watch/), screen.locator('.tn-match.watchable').first().click()]);
    await expect(page.locator('.tn-banner')).toHaveText(/Watching/i);
    await expect(page.locator('.tn-skip-battle')).toHaveCount(1); // Skip Battle (T2)
    await expect(page.locator('.ability-bar')).toBeHidden(); // spectating: no combat controls
    await leaveFight(page);
    await expect(screen.locator('.tn-match.watchable')).toHaveCount(left - 1, { timeout: slow(60_000) });
    await expect(screen.locator('.tn-stage')).toHaveText(/Top 16/i); // still this stage
  }
  await screen.locator('.tn-skip-all').click();
  await expect(screen.locator('.tn-stage')).toHaveText(/Top 8/i, { timeout: slow(180_000) });
  await expect(screen.locator('.tn-fight')).toBeVisible();
  expect(errors).toEqual([]);
});

test('tournament: leaving your own fight settles it and the bracket moves on', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-chromium', 'one run is enough');
  test.setTimeout(slow(240_000));
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await startAndWinFirst(page, 4);
  const screen = page.locator('.tournament');
  await screen.locator('.tn-skip-all').click();
  await expect(screen.locator('.tn-stage')).toHaveText(/^Top 2$/i, { timeout: slow(180_000) });
  await Promise.all([page.waitForURL(/match=/), screen.locator('.tn-fight').click()]);
  await page.waitForFunction(
    () => Boolean((window as unknown as { __stickmanDebug?: { sceneRef?: unknown } }).__stickmanDebug?.sceneRef),
    null,
    { timeout: slow(60_000) },
  );
  // Both at full health: the side that stayed wins when you leave.
  await leaveFight(page);
  await expect(screen.locator('.tn-title')).toHaveText('TOURNAMENT CHAMPION', { timeout: slow(60_000) });
  expect(errors).toEqual([]);
});

/** Spectate from the start (T4) with Skip Battle (T2): the AI plays the backed fighter; every result comes from a real simulation. */
test('tournament: spectate a 4-fighter tournament to the champion with Skip Battle and Skip', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-chromium', 'one run is enough');
  test.setTimeout(slow(420_000));
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => false });
    sessionStorage.setItem('stickman-arena.no-shell', '1');
    if (localStorage.getItem('seeded-spectate')) return;
    localStorage.setItem('seeded-spectate', '1');
    localStorage.setItem('stickman-arena.test-hooks', '1');
    const m = (id: string, round: number, slot: number, a: string | null, b: string | null) => ({
      id,
      round,
      slot,
      a,
      b,
      winner: null,
      how: null,
    });
    const e = (id: string, fighter: string, name: string, extra: object = {}) => ({
      id,
      fighter,
      name,
      isPlayer: id === 'p',
      ...extra,
    });
    localStorage.setItem(
      'stickman-arena.tournament.v1',
      JSON.stringify({
        arena: 'office',
        difficulty: 'normal',
        state: {
          version: 1,
          stage: 0,
          champion: null,
          entrants: [
            e('p', 'inferno', 'You (Inferno)', { ai: true }),
            e('ai1', 'rampage', 'Rampage'),
            e('ai2', 'necro', 'Necro'),
            e('ai3', 'shroud', 'Shroud'),
          ],
          rounds: [[m('r0m0', 0, 0, 'p', 'ai1'), m('r0m1', 0, 1, 'ai2', 'ai3')], [m('r1m0', 1, 0, null, null)]],
        },
      }),
    );
  });
  await page.goto('/?mode=tournament&mute&play');
  const screen = page.locator('.tournament');
  await expect(screen).toBeVisible({ timeout: slow(60_000) });
  await expect(screen.locator('.tn-fight')).toHaveText('WATCH');
  await expect(screen.locator('.tn-note').first()).toHaveText(/Following: You \(Inferno\) vs Titan/);
  // Your fighter's match opens as a watched fight with Skip Battle and the "Following" banner.
  await Promise.all([page.waitForURL(/match=.*watch/), screen.locator('.tn-fight').click()]);
  await expect(page.locator('.tn-banner')).toHaveText(/Following You \(Inferno\)/);
  const skip = page.locator('.tn-skip-battle');
  await expect(skip).toBeVisible({ timeout: slow(60_000) });
  await skip.click();
  // Skip Battle is instant (25/11/2026): the result is settled at once and the bracket follows, with no fast-forward.
  await expect(page.locator('.tournament')).toBeVisible({ timeout: slow(180_000) });
  await expect(page.locator('.tn-latest')).toHaveText(/Top 4: .* beat /);
  // The other semi final: the rest of the stage is simulated for real, then the final follows.
  await expect(page.locator('.tn-skip-all')).toHaveCount(1);
  await page.locator('.tn-skip-all').click();
  await expect(page.locator('.tn-stage')).toHaveText(/^Top 2$/i, { timeout: slow(180_000) });
  // The final is the player's own match when they are still in, else an AI battle to skip.
  const stillWatching = await page.locator('.tn-fight').count();
  if (stillWatching > 0) {
    await Promise.all([page.waitForURL(/match=/), page.locator('.tn-fight').click()]);
    await page.locator('.tn-skip-battle').click();
  } else {
    await page.locator('.tn-skip-all').click();
  }
  await expect(page.locator('.tn-title')).toHaveText('TOURNAMENT CHAMPION', { timeout: slow(180_000) });
  expect(errors).toEqual([]);
});

test('tournament: the Auto-play toggle starts the next battle in draw order by itself (no Watch click)', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-chromium', 'one run is enough');
  test.setTimeout(slow(120_000));
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => false });
    sessionStorage.setItem('stickman-arena.no-shell', '1');
    if (localStorage.getItem('seeded-auto')) return;
    localStorage.setItem('seeded-auto', '1');
    const m = (id: string, round: number, slot: number, a: string | null, b: string | null) => ({
      id,
      round,
      slot,
      a,
      b,
      winner: null,
      how: null,
    });
    const e = (id: string, fighter: string, name: string, extra: object = {}) => ({
      id,
      fighter,
      name,
      isPlayer: id === 'p',
      ...extra,
    });
    localStorage.setItem(
      'stickman-arena.tournament.v1',
      JSON.stringify({
        arena: 'office',
        difficulty: 'normal',
        state: {
          version: 1,
          stage: 0,
          champion: null,
          entrants: [
            e('p', 'inferno', 'You (Inferno)', { ai: true }),
            e('ai1', 'rampage', 'Rampage'),
            e('ai2', 'necro', 'Necro'),
            e('ai3', 'shroud', 'Shroud'),
          ],
          rounds: [[m('r0m0', 0, 0, 'p', 'ai1'), m('r0m1', 0, 1, 'ai2', 'ai3')], [m('r1m0', 1, 0, null, null)]],
        },
      }),
    );
  });
  await page.goto('/?mode=tournament&mute&play');
  const screen = page.locator('.tournament');
  await expect(screen).toBeVisible({ timeout: slow(60_000) });
  await expect(screen.locator('.tn-autoplay-box')).not.toBeChecked();
  // One click: ticking it re-renders the screen with a new, ticked box, and check() could click that new box too and untick it.
  await Promise.all([
    page.waitForURL(/match=r0m0.*watch/, { timeout: slow(30_000) }), // draw order: the top-left match first, the spectated player's included
    screen.locator('.tn-autoplay-box').click(),
  ]);
});

test('tournament: the Scoreboard button on fighter select shows the latest standings', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-chromium', 'one run is enough');
  test.setTimeout(slow(120_000));
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => false });
    sessionStorage.setItem('stickman-arena.no-shell', '1');
    localStorage.setItem('stickman-arena.player-name.v1', 'Tester');
    // The owner's published scoreboard reset runs once on a new browser; this one has already had it.
    localStorage.setItem('stickman-arena.tournament-public-reset.v1', '1');
    localStorage.setItem(
      'stickman-arena.tournament-stats.v1',
      JSON.stringify({
        version: 1,
        played: 1,
        recorded: ['one'],
        fighters: { necro: { participations: 1, wins: 1, matchW: 2, matchL: 0, top2: 1, top4: 1, top8: 1 } },
      }),
    );
  });
  await page.goto('/?mute');
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
  await page.locator('.fe-item-label:visible', { hasText: 'Game Modes' }).click();
  await page.locator('.fe-mode:visible', { hasText: 'Tournament' }).first().click();
  await page.locator('.fe-scoreboard').click();
  const top = page.locator('.tn-board-row').first();
  await expect(top).toHaveAttribute('data-fighter', 'necro');
  await expect(top.locator('td').nth(4)).toHaveText('1'); // titles
  await page.locator('.tn-board-close').click();
  await expect(page.locator('.tn-board')).toHaveCount(0);
  await expect(page.locator('.fe-scoreboard')).toBeVisible();
});
