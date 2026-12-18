import { expect, test } from '@playwright/test';
import { slow } from './slow';

/**
 * Owner, 18/12/2026: players may choose to BE the boss. The Boss Battle screen offers "Fight the boss" or "Be the boss", shows the boss's strengths and
 * weaknesses before the fight, frames whoever is the boss in red, and starts the fight with the player as the boss (one hero, two heroes, or a rival boss).
 */
test('Boss Battle: be the boss against two heroes, with the boss strengths and weaknesses shown first', async ({
  page,
}, testInfo) => {
  test.setTimeout(slow(120_000));
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => false });
    sessionStorage.setItem('stickman-arena.no-shell', '1');
    localStorage.setItem('stickman-arena.player-name.v1', 'Katim');
    localStorage.setItem('stickman-arena.test-hooks', '1');
  });
  await page.goto('/?mute');
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
  const front = page.locator('.front-end');
  await front.locator('[data-nav="modes"]').click();
  await front.locator('[data-screen="modes"] [data-gm="more"]').click();
  await front.locator('[data-screen="more"] [data-gm="boss"]').click();
  const setup = page.locator('.bs-screen');
  await expect(setup.locator('.bs-role[data-role="fight"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(setup.locator('.bs-isboss .bs-text small')).toHaveText('THE BOSS');
  await expect(setup.locator('.bs-pros')).toContainText('Never knocked down');
  await expect(setup.locator('.bs-cons')).toContainText('missed heavy blow');

  await setup.locator('.bs-role[data-role="boss"]').click();
  await expect(setup.locator('.bs-isboss .bs-text small')).toHaveText('YOU · THE BOSS');
  await expect(setup.locator('.bs-boss .bs-text small')).toHaveText('HERO');
  await expect(setup.locator('.bs-ally .bs-text small')).toHaveText('SECOND HERO (OPTIONAL)');
  await setup.locator('.bs-ally').click();
  const sheet = page.locator('.char-picker:not([hidden])');
  await expect(sheet).toBeVisible();
  await sheet.locator('.cp-tile[data-fighter="necro"]').click();
  await expect(sheet).toHaveCount(0);
  await expect(setup.locator('.bs-ally b')).toHaveText(/necro/i);
  await page.screenshot({ path: `/tmp/s/boss-setup-${testInfo.project.name}.png` });
  await setup.locator('.bs-rival').click();
  await expect(setup.locator('.bs-isboss')).toHaveCount(2); // boss against boss: both framed as bosses
  await expect(setup.locator('.bs-ally')).toHaveCount(0);
  await setup.locator('.bs-rival').click();

  // The fight itself: the player is the boss, two heroes against it.
  await page.goto(
    '/?mute&mode=boss&as=boss&character=rampage&opponent=inferno&foe=necro&scene=colosseum&difficulty=easy&play',
  );
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
  const cast = await page.evaluate(() => {
    const s = (
      window as unknown as {
        __stickmanDebug?: {
          sceneRef?: {
            playerFighter: { combatant: { bossGuard: unknown } };
            dummyFighter: { combatant: { bossGuard: unknown } };
            squad: { team: string; combatant: { bossGuard: unknown } }[];
          };
        };
      }
    ).__stickmanDebug?.sceneRef;
    return s
      ? {
          player: s.playerFighter.combatant.bossGuard !== null,
          opponent: s.dummyFighter.combatant.bossGuard !== null,
          squad: s.squad.map((m) => `${m.team}:${m.combatant.bossGuard !== null}`),
        }
      : null;
  });
  expect(cast).toEqual({ player: true, opponent: false, squad: ['opponent:false'] });
  expect(errors).toEqual([]);
});
