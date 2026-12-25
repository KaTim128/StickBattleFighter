import { expect, test } from '@playwright/test';
import { slow } from './slow';

/** Owner, 25/12/2026: the fighters are there the moment fighter select opens, and changing fighter never shows an empty box. */
test('every fighter shows at once on fighter select, and picking one never leaves it blank', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('stickman-arena.player-name.v1', 'Tester'));
  await page.goto('/?home&mute');
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
  await page.locator('[data-nav="modes"]').click();
  await page.waitForLoadState('networkidle');
  // Some seconds on the menu first: by then the browser has let go of what it fetched, and only pictures kept by the game are still there at once.
  await page.waitForTimeout(4000);

  /** Click something, then look at the screen in the same breath: how many cards and big figures hold no picture. */
  const clickAndLook = (selector: string) =>
    page.evaluate((sel) => {
      document.querySelector<HTMLElement>(sel)!.click();
      const filled = (i: HTMLImageElement) => i.complete && i.naturalWidth > 0;
      const cards = [...document.querySelectorAll<HTMLImageElement>('[data-screen="select"] .fe-tile-face')];
      const figure = document.querySelector<HTMLImageElement>('[data-screen="select"] .fe-model img');
      return { cards: cards.length, blank: cards.filter((i) => !filled(i)).length, figure: !!figure && filled(figure) };
    }, selector);

  const opened = await clickAndLook('[data-gm="tournament"]');
  expect(opened.cards).toBeGreaterThan(20);
  expect(opened).toMatchObject({ blank: 0, figure: true });
  for (const id of ['necro', 'prismor', 'goliath', 'necro'])
    expect(await clickAndLook(`.fe-tile[data-fighter="${id}"]`), id).toMatchObject({ blank: 0, figure: true });

  // And it moves: the still gives way to the animated picture.
  await expect(page.locator('.fe-model[data-model="necro"].moving')).toBeVisible({ timeout: slow(10_000) });
});
