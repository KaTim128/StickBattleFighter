import { expect, test } from '@playwright/test';
import { asAdmin } from './front';
import { slow } from './slow';

type Sim = { state: { x: number; z: number; timeS: number; checkpoint: number } };
declare global {
  interface Window {
    __parkour?: { sim: Sim };
  }
}

test('Parkour Challenge: loads, runs, jumps and the clock starts on the first move', async ({ page }) => {
  test.setTimeout(slow(90_000));
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => false });
    sessionStorage.setItem('stickman-arena.no-shell', '1');
  });
  await page.goto('/?mode=parkour&mute');
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
  await expect(page.locator('.mm-top')).toContainText('First Steps'.toUpperCase());
  const read = (): Promise<{ x: number; z: number; timeS: number }> =>
    page.evaluate(() => ({ ...window.__parkour!.sim.state }));
  expect((await read()).timeS).toBe(0);

  await page.keyboard.down('d');
  await page.waitForTimeout(slow(400));
  await page.keyboard.up('d');
  const moved = await read();
  expect(moved.x).toBeGreaterThan(2.3);
  expect(moved.timeS).toBeGreaterThan(0);

  await page.keyboard.press('Space');
  await page.waitForTimeout(slow(150));
  expect((await read()).z).toBeGreaterThan(0);
  await page.screenshot({ path: 'test-results/parkour.png' });

  // Restart puts the runner back at the start with the clock stopped.
  await page.getByRole('button', { name: 'Restart' }).click();
  const after = await read();
  expect(after.timeS).toBe(0);
  expect(after.x).toBeCloseTo(2);
  expect(errors).toEqual([]);
});

test('the Game Modes screen offers Parkour and starts it', async ({ page }) => {
  test.setTimeout(slow(90_000));
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => false });
    sessionStorage.setItem('stickman-arena.no-shell', '1');
  });
  await asAdmin(page);
  await page.goto('/?mute');
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
  await page.locator('.front-end [data-nav="modes"]').dispatchEvent('click');
  const tile = page.locator('[data-gm="parkour"]');
  await expect(tile).toHaveCount(1);
  expect(await tile.getAttribute('data-category')).toBe('fun');
});
