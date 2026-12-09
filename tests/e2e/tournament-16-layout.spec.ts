import { expect, test } from '@playwright/test';
import { createTournament } from '../../src/modes/tournament/tournament';
import { settleStage } from '../../src/modes/tournament/tournament-flow';

/** The 16-fighter draw on a phone-sized landscape screen (owner, 09/12/2026): large enough to read, nothing overlapping. */
const POOL = [
  'inferno',
  'rampage',
  'goliath',
  'necro',
  'shroud',
  'vexoris',
  'voltar',
  'vesper',
  'rawa',
  'gunsmith',
  'aerion',
  'kenshiro',
  'psion',
  'prismor',
  'magix',
  'reson',
].map((f) => ({ fighter: f, name: f }));

for (const size of [
  { width: 805, height: 360 },
  { width: 667, height: 375 },
  { width: 844, height: 390 },
]) {
  test(`tournament: 16 fighters stay readable at ${size.width}x${size.height}`, async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop-chromium', 'the viewport is set here');
    await page.setViewportSize(size);
    const state = createTournament(16, { fighter: 'inferno', name: 'You' }, POOL, () => 0.37);
    settleStage(state);
    await page.addInitScript(
      (saved) => localStorage.setItem('stickman-arena.tournament.v1', saved),
      JSON.stringify({ state, arena: 'office', difficulty: 'normal' }),
    );
    await page.goto('/?mode=tournament&mute&play');
    const screen = page.locator('.tournament');
    await expect(screen).toBeVisible({ timeout: 60_000 });
    await page.waitForTimeout(800);
    const scale = Number(await screen.locator('.tn-bracket').getAttribute('data-scale'));
    await page.screenshot({ path: `test-results/tournament16-${size.width}x${size.height}.png` });
    // The draw uses the room: one slim action row, the bracket clear of it and inside the screen.
    const fit = (await screen.locator('.tn-fit').boundingBox())!;
    const actions = (await screen.locator('.tn-actions').boundingBox())!;
    expect(actions.height, 'actions are one slim row').toBeLessThan(size.height * 0.2);
    expect(fit.y + fit.height).toBeLessThanOrEqual(actions.y + 1);
    expect(actions.y + actions.height).toBeLessThanOrEqual(size.height + 1);
    expect(scale, `bracket scale ${scale}`).toBeGreaterThan(0.5);
    testInfo.annotations.push({ type: 'scale', description: String(scale) });
    console.log(`scale ${size.width}x${size.height}: ${scale}`);
  });
}
