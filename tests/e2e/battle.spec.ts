import { expect, type Locator, type Page, test } from '@playwright/test';
import { slow } from './slow';

/**
 * 1 vs 1 Battle (Addendum 2): pick a fighter, then Fight (one opponent) or Spectate (two AI fighters); exactly one battle, then a result with a way
 * back to the selection or the Game Modes. It never starts a second fight or a bracket by itself.
 */
type Debug = { __stickmanDebug?: { sceneRef?: Scene } };
type Scene = {
  match?: { spectate: boolean };
  endMatchNow(): void;
  playerFighter: { x: number; y: number; def: { displayName: string } };
  dummyFighter: { x: number; y: number; def: { displayName: string } };
};

async function toBattleSelect(page: Page): Promise<void> {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => false });
    sessionStorage.setItem('stickman-arena.no-shell', '1');
    localStorage.setItem('stickman-arena.player-name.v1', 'Katim');
    localStorage.setItem('stickman-arena.test-hooks', '1'); // exposes the live scene
  });
  await page.goto('/?mute');
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
  await page.locator('.front-end [data-nav="modes"]').click();
  await page.locator('[data-gm="battle"]').click();
  await expect(page.locator('.front-end [data-screen="select"]')).toBeVisible();
}

const scene = (page: Page) =>
  page.evaluate(() => {
    const s = (window as unknown as Debug).__stickmanDebug?.sceneRef;
    return s ? { spectate: s.match?.spectate, p: [s.playerFighter.x, s.playerFighter.y] } : null;
  });

test('1 vs 1 Battle, Fight: one opponent, one fight, then the result offers Fighter Select and Game Modes', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-chromium', 'one run is enough');
  test.setTimeout(slow(120_000));
  await toBattleSelect(page);
  const select = page.locator('.front-end [data-screen="select"]');
  await expect(select.locator('[data-battlemode="fight"]')).toBeVisible();
  await expect(select.locator('[data-battlemode="watch"]')).toBeVisible();
  await expect(select.locator('[data-opponent]')).toBeVisible();
  await select.locator('.fe-battle-go').click(); // the arena is picked from picture cards next
  await Promise.all([page.waitForURL(/mode=battle/), pickArena(page, page.locator('.fe-arena-card').first())]);
  expect(page.url()).not.toContain('watch');
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
  expect((await scene(page))?.spectate).toBe(false);
  await expect(page.locator('body')).toHaveClass(/fighting/);
  await page.evaluate(() => (window as unknown as Debug).__stickmanDebug?.sceneRef?.endMatchNow());
  const card = page.locator('.battle-result');
  await expect(card).toBeVisible();
  // No victory or defeat line is written, so the card carries none (plan Phase 6).
  await expect(card.locator('.battle-line')).toHaveCount(0);
  await expect(card.locator('.battle-select')).toHaveText('Fighter Select');
  await expect(card.locator('.battle-modes')).toHaveText('Game Modes');
  await expect(card.locator('.team-rematch')).toHaveText('Rematch');
  await page.waitForTimeout(2500);
  await expect(page.locator('.battle-result')).toHaveCount(1); // nothing started by itself
  expect(page.url()).toContain('mode=battle');
  // Rematch: the same two fighters meet again (the address holds the whole cast), the result card goes away.
  const url = page.url();
  await card.locator('.team-rematch').click();
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
  expect(page.url()).toBe(url);
  await expect(page.locator('.battle-result')).toHaveCount(0);
  await page.evaluate(() => (window as unknown as Debug).__stickmanDebug?.sceneRef?.endMatchNow());
  await page.locator('.battle-result .battle-modes').click();
  await expect(page.locator('.front-end [data-screen="modes"]')).toBeVisible();
});

test('1 vs 1 Battle, Spectate: two AI fighters, Expert by default, you control nobody', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-chromium', 'one run is enough');
  test.setTimeout(slow(120_000));
  await toBattleSelect(page);
  const select = page.locator('.front-end [data-screen="select"]');
  await select.locator('[data-battlemode="watch"]').click();
  await expect(select.locator('[data-difficulty]')).toHaveAttribute('data-value', 'expert');
  await expect(select.locator('.fe-battle-go')).toHaveText('WATCH');
  await select.locator('.fe-battle-go').click(); // the arena is picked from picture cards next
  await Promise.all([page.waitForURL(/watch/), pickArena(page, page.locator('.fe-arena-card').first())]);
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
  expect((await scene(page))?.spectate).toBe(true);
  // A spectator sees no fighter controls at all: no ability bar, no joystick or attack buttons (owner, 13/12/2026).
  await expect(page.locator('body')).not.toHaveClass(/fighting/);
  await expect(page.locator('.ability-bar')).toBeHidden();
  await expect(page.locator('.touch-controls')).toBeHidden();
  const before = (await scene(page))!.p;
  // The countdown holds both fighters first, so wait for the AI to move "your" fighter.
  await expect
    .poll(
      async () => {
        const now = (await scene(page))!.p;
        return Math.hypot(now[0]! - before[0]!, now[1]! - before[1]!);
      },
      { timeout: slow(30_000) },
    )
    .toBeGreaterThan(0.3);
  await page.evaluate(() => (window as unknown as Debug).__stickmanDebug?.sceneRef?.endMatchNow());
  await expect(page.locator('.battle-result .team-title')).toContainText('WINS');
  await page.locator('.battle-result .battle-select').click();
  await expect(page.locator('.front-end [data-screen="select"]')).toBeVisible();
});

test('1 vs 1 Battle result shows the written victory and defeat lines (plan Phase 6)', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-chromium', 'one run is enough');
  test.setTimeout(slow(120_000));
  await page.addInitScript(() => {
    const ids = [
      'aerion',
      'base-stickman',
      'bohemeth',
      'chronos',
      'geargrind',
      'goliath',
      'gunsmith',
      'inferno',
      'inkmaster',
      'kenshiro',
      'magix',
      'necro',
      'prismor',
      'psion',
      'rabbit',
      'rampage',
      'rawa',
      'reson',
      'shroud',
      'training-dummy',
      'vesper',
      'vexoris',
      'voltar',
    ];
    const lines: Record<string, string> = {};
    for (const id of ids) {
      lines[`line:${id}-victory:desc`] = 'Too easy.';
      lines[`line:${id}-defeat:desc`] = 'Next time.';
    }
    localStorage.setItem('stickman-arena.lore-temp.v1', JSON.stringify(lines));
  });
  await toBattleSelect(page);
  const select = page.locator('.front-end [data-screen="select"]');
  await select.locator('.fe-battle-go').click(); // the arena is picked from picture cards next
  await Promise.all([page.waitForURL(/mode=battle/), pickArena(page, page.locator('.fe-arena-card').first())]);
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
  await page.evaluate(() => (window as unknown as Debug).__stickmanDebug?.sceneRef?.endMatchNow());
  const lines = page.locator('.battle-result .battle-line');
  await expect(lines).toHaveCount(2);
  await expect(lines.first()).toHaveText('“Too easy.”');
  await expect(lines.nth(1)).toHaveText('“Next time.”');
});

test('Boss Battle: its own selection screen shows no statistics and has a partner slot, and the fight starts with the ally beside the player', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-chromium', 'one run is enough');
  test.setTimeout(slow(120_000));
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => false });
    sessionStorage.setItem('stickman-arena.no-shell', '1');
    localStorage.setItem('stickman-arena.player-name.v1', 'Katim');
    localStorage.setItem('stickman-arena.test-hooks', '1'); // exposes the live scene
  });
  await page.goto('/?mute');
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
  const front = page.locator('.front-end');
  await front.locator('[data-nav="modes"]').click();
  await front.locator('[data-screen="modes"] [data-gm="more"]').click();
  await front.locator('[data-screen="more"] [data-gm="boss"]').click();
  const setup = page.locator('.bs-screen');
  await expect(setup).toBeVisible();
  await expect(setup.locator('.bs-figures')).toHaveCount(0); // no fighter statistics on this screen (owner, 18/12/2026)
  await expect(setup.locator('.bs-fighter .bs-text small')).toHaveText('YOU');
  await setup.locator('.bs-ally').click();
  await expect(page.locator('.char-picker:not([hidden])')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(setup.locator('.bs-noally')).toHaveCount(0);
  await page.goto(
    '/?mute&mode=boss&character=inferno&opponent=rampage&ally=necro&scene=colosseum&difficulty=easy&play',
  );
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
  const squad = await page.evaluate(() => {
    const s = (window as unknown as { __stickmanDebug?: { sceneRef?: { squad: { team: string }[] } } }).__stickmanDebug
      ?.sceneRef;
    return s ? s.squad.map((m) => m.team) : null;
  });
  expect(squad).toEqual(['player']);
});

/** An arena card only highlights; the Select button confirms (owner, 20/12/2026). */
async function pickArena(page: Page, card: Locator): Promise<void> {
  await card.click();
  await expect(card).toHaveClass(/selected/);
  await page.locator('.fe-arena-select').click();
}
