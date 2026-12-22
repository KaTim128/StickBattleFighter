import { expect, type Page, test } from '@playwright/test';
import { slow } from './slow';

/** Owner (22/12/2026): Spectate and the chosen teams stay until the player changes them, across pages. */
async function openOtherMode(page: Page, mode: string): Promise<void> {
  await page.goto('/?mute');
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
  const front = page.locator('.front-end');
  await front.locator('[data-nav="modes"]').click();
  await front.locator('[data-screen="modes"] [data-gm="more"]').click();
  await front.locator(`[data-screen="more"] [data-gm="${mode}"]`).click();
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => false });
    sessionStorage.setItem('stickman-arena.no-shell', '1');
    localStorage.setItem('stickman-arena.player-name.v1', 'Katim');
  });
});

test('4 vs 4 keeps Spectate and every fighter after a reload', async ({ page }) => {
  test.setTimeout(slow(120_000));
  const setup = page.locator('.fv-screen');
  await openOtherMode(page, '4v4');
  await expect(setup.locator('.fv-slot')).toHaveCount(8);
  await setup.locator('.fv-mode').click();
  const names = await setup.locator('.fv-name').allTextContents();
  await openOtherMode(page, '4v4');
  await expect(setup.locator('.fv-mode')).toContainText('Spectate');
  expect(await setup.locator('.fv-name').allTextContents()).toEqual(names);
});

test('2 vs 2 can be watched, and the same teams come back', async ({ page }) => {
  test.setTimeout(slow(180_000));
  const select = page.locator('.front-end [data-screen="select"]');
  const watch = async () => {
    await select.locator('.fe-squad-go').click();
    await page.locator('.fe-arena-card').first().click();
    await Promise.all([page.waitForURL(/mode=2v2.*watch/), page.locator('.fe-arena-select').click()]);
    return new URL(page.url()).searchParams;
  };
  await openOtherMode(page, '2v2');
  await select.locator('[data-squadmode="watch"]').click();
  const first = await watch();
  await openOtherMode(page, '2v2');
  await expect(select.locator('.fe-squad-go')).toHaveText('WATCH');
  const second = await watch();
  for (const key of ['ally', 'opponent', 'foe']) expect(second.get(key)).toBe(first.get(key));
});
