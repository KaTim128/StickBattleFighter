import { expect, test } from '@playwright/test';
import { createTournament } from '../../src/modes/tournament/tournament';
import { settleStage } from '../../src/modes/tournament/tournament-flow';
import { slow, snap } from './slow';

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
    await expect(screen).toBeVisible({ timeout: slow(60_000) });
    await page.waitForTimeout(800);
    const scale = Number(await screen.locator('.tn-bracket').getAttribute('data-scale'));
    await snap(page, { path: `test-results/tournament16-${size.width}x${size.height}.png` });
    // The draw uses the room: one slim action row, the bracket clear of it and inside the screen.
    const fit = (await screen.locator('.tn-fit').boundingBox())!;
    const actions = (await screen.locator('.tn-actions').boundingBox())!;
    expect(actions.height, 'actions are one slim row').toBeLessThan(size.height * 0.2);
    expect(actions.y).toBeGreaterThanOrEqual(0);
    expect(actions.y + actions.height, 'the draw starts below the actions').toBeLessThanOrEqual(fit.y + 1);
    expect(fit.y + fit.height).toBeLessThanOrEqual(size.height + 1);
    // Every action stays on screen and tappable: Fight, Participants. There is no Skip while your own fight waits (TD-375).
    await expect(screen.locator('.tn-skip-all')).toHaveCount(0);
    for (const cls of ['.tn-fight', '.tn-participants']) {
      const box = (await screen.locator(cls).boundingBox())!;
      expect(box, `${cls} is shown`).not.toBeNull();
      expect(box.x, `${cls} inside the screen`).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width, `${cls} inside the screen`).toBeLessThanOrEqual(size.width + 1);
    }
    expect(scale, `bracket scale ${scale}`).toBeGreaterThan(0.5);
    testInfo.annotations.push({ type: 'scale', description: String(scale) });
    console.log(`scale ${size.width}x${size.height}: ${scale}`);
  });
}
