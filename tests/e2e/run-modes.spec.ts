import { expect, type Page, test } from '@playwright/test';
import { slow } from './slow';

/** Zombie Survival and Parkour on the real fight engine: the page loads and the run HUD never sits on the player's own bars. */
async function open(page: Page, query: string): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.addInitScript(() => sessionStorage.setItem('stickman-arena.no-shell', '1'));
  await page.goto(`/?${query}&play&mute`);
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
  return errors;
}

const box = (page: Page, sel: string) => page.locator(sel).first().boundingBox();

async function expectNoOverlap(page: Page, a: string, b: string) {
  const [x, y] = [await box(page, a), await box(page, b)];
  expect(x, a).not.toBeNull();
  expect(y, b).not.toBeNull();
  const hit = !(
    x!.x + x!.width <= y!.x ||
    y!.x + y!.width <= x!.x ||
    x!.y + x!.height <= y!.y ||
    y!.y + y!.height <= x!.y
  );
  expect(hit, `${a} overlaps ${b}`).toBe(false);
}

for (const [name, query] of [
  ['Zombie Survival', 'mode=survival&character=kenshiro&scene=office&difficulty=normal'],
  ['Parkour', 'mode=parkour&character=kenshiro&scene=parkour-molten-ruins'],
] as const) {
  test(`${name}: loads, shows the run HUD and keeps it clear of the player's bars`, async ({ page }) => {
    const errors = await open(page, query);
    await expect(page.locator('.rh-top')).toBeVisible();
    await expect(page.locator('.rh-pill')).toBeVisible();
    await expectNoOverlap(page, '.rh-pill', '.th-side');
    expect(errors).toEqual([]);
    await page.screenshot({ path: `test-results/run-${name.replace(' ', '-')}.png` });
  });
}
