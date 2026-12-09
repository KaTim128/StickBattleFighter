import { expect, test } from '@playwright/test';
import { asAdmin } from './front';
import { slow } from './slow';

type Sim = { hp: number; kills: number; phase: string; zombies: unknown[]; px: number; wave: number };
declare global {
  interface Window {
    __survival?: { sim: Sim };
  }
}

test('Zombie Survival: loads, zombies arrive, DX07 shoots and moves; the mode tile exists', async ({ page }) => {
  test.setTimeout(slow(120_000));
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => false });
    sessionStorage.setItem('stickman-arena.no-shell', '1');
  });
  await page.goto('/?mode=survival&mute&seed=5');
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
  const read = (): Promise<Sim> => page.evaluate(() => ({ ...window.__survival!.sim }) as Sim);
  await expect.poll(async () => (await read()).zombies.length, { timeout: slow(15_000) }).toBeGreaterThan(0);
  const x0 = (await read()).px;
  await page.keyboard.down('a');
  await page.waitForTimeout(slow(500));
  await page.keyboard.up('a');
  expect((await read()).px).toBeLessThan(x0);
  await expect.poll(async () => (await read()).kills, { timeout: slow(40_000) }).toBeGreaterThan(0);
  await page.screenshot({ path: 'test-results/survival.png' });
  await page.getByRole('button', { name: 'Restart' }).click();
  expect((await read()).kills).toBe(0);
  expect(errors).toEqual([]);

  await asAdmin(page);
  await page.goto('/?mute');
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
  await page.locator('.front-end [data-nav="modes"]').dispatchEvent('click');
  await expect(page.locator('[data-gm="survival"]')).toHaveCount(1);
});
