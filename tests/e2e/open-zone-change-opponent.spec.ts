import { expect, type Page, test } from '@playwright/test';
import { slow } from './slow';

/**
 * Open Zone Change Opponent (owner, 20/12/2026): a CHANGE button beside the OPPONENT switch opens a picker; a tap only highlights, Cancel changes
 * nothing, Confirm swaps the opponent on the spot (same page, same arena), set down a fair distance from the player. No such button outside Open Zone.
 */
const opponent = (page: Page): Promise<{ id: string; gap: number; loads: number }> =>
  page.evaluate(() => {
    const s = (
      window as unknown as {
        __stickmanDebug: {
          sceneRef: {
            dummyFighter: { def: { id: string }; x: number; y: number };
            playerFighter: { x: number; y: number };
          };
        };
      }
    ).__stickmanDebug.sceneRef;
    return {
      id: s.dummyFighter.def.id,
      gap: Math.hypot(s.dummyFighter.x - s.playerFighter.x, s.dummyFighter.y - s.playerFighter.y),
      loads: performance.getEntriesByType('navigation').length,
    };
  });

test('Open Zone: Change Opponent picks, cancels and confirms a new opponent without reloading', async ({ page }) => {
  test.setTimeout(slow(120_000));
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => false });
    sessionStorage.setItem('stickman-arena.no-shell', '1');
    localStorage.setItem('stickman-arena.player-name.v1', 'Katim');
    localStorage.setItem('stickman-arena.test-hooks', '1');
  });
  await page.goto('/?character=inferno&opponent=training-dummy&practice=&play=&mute');
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
  await page.evaluate(() => {
    (window as unknown as { __marker: boolean }).__marker = true;
  });
  const change = page.locator('.top-hud .th-centre .th-change');
  await expect(change).toBeVisible();
  // Touch-sized and clear of both health bars.
  const box = (await change.boundingBox())!;
  expect(box.height).toBeGreaterThanOrEqual(26);
  for (const side of ['.th-left', '.th-right']) {
    const b = await page.locator(`.top-hud ${side}`).first().boundingBox();
    if (b) expect(box.x + box.width <= b.x || box.x >= b.x + b.width || box.y >= b.y + b.height).toBe(true);
  }

  const picker = page.locator('.opponent-picker');
  await change.click();
  await expect(picker).toBeVisible();
  await expect(picker.locator('h2')).toHaveText(/change opponent/i);
  await expect(picker.locator('.cp-tile[data-fighter="training-dummy"]')).toBeDisabled(); // the current opponent
  // Every card is full size from the start and gets its picture without the picker being opened again (owner, 25/12/2026).
  const tiles = picker.locator('.cp-tile');
  const heights = await tiles.evaluateAll((all) => all.map((t) => t.getBoundingClientRect().height));
  expect(Math.min(...heights)).toBeGreaterThan(80);
  await expect(picker.locator('.cp-face img')).toHaveCount(await tiles.count(), { timeout: slow(60_000) });
  const confirm = picker.locator('.cp-confirm');
  await expect(confirm).toBeDisabled();
  // A tap only highlights; Cancel changes nothing.
  await picker.locator('.cp-tile[data-fighter="necro"]').click();
  await expect(picker.locator('.cp-tile[data-fighter="necro"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(confirm).toBeEnabled();
  await picker.locator('.cp-cancel').click();
  await expect(picker).toBeHidden();
  expect((await opponent(page)).id).toBe('training-dummy');

  // Pick, Confirm: the opponent changes in this same page.
  await change.click();
  await picker.locator('.cp-tile[data-fighter="necro"]').click();
  await picker.locator('.cp-tile[data-fighter="shroud"]').click();
  await expect(picker.locator('.cp-tile.picked')).toHaveCount(1);
  await confirm.click();
  await expect(picker).toBeHidden();
  await expect.poll(async () => (await opponent(page)).id).toBe('shroud');
  const after = await opponent(page);
  expect(after.gap).toBeGreaterThan(4);
  expect(await page.evaluate(() => (window as unknown as { __marker?: boolean }).__marker)).toBe(true); // no reload

  // Also from Settings.
  await page.locator('.settings-button').click();
  const fromSettings = page.locator('.settings-change-opponent');
  await expect(fromSettings).toBeVisible();
  await fromSettings.click();
  await expect(picker).toBeVisible();
  await picker.locator('.cp-tile[data-fighter="training-dummy"]').click();
  await confirm.click();
  await expect.poll(async () => (await opponent(page)).id).toBe('training-dummy');

  // Not outside Open Zone.
  await page.goto('/?character=inferno&opponent=shroud&play=&mute');
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
  await expect(page.locator('.top-hud .th-change')).toHaveCount(0);
  await page.locator('.settings-button').click();
  await expect(page.locator('.settings-change-opponent')).toBeHidden();
  expect(errors).toEqual([]);
});
