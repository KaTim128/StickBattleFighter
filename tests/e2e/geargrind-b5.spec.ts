import { expect, type Page, test } from '@playwright/test';

/**
 * Geargrind in the real game (B5.4): the Rocket Fist reaches out on his own arm, the Mechanical Upgrade raises shoulder launchers,
 * and Auto Repair (equipped from a saved loadout) sets an engine with a wire. Screenshots are taken mid-ability for a person to read.
 */
interface Hook {
  player: { ability: string | null };
}
type DebugWindow = Window & { __stickmanDebug?: Hook };
const cast = (page: Page) => page.evaluate(() => (window as DebugWindow).__stickmanDebug!.player.ability);

const open = async (page: Page, errors: string[]) => {
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto('/?mute&scene=training-yard&playerAt=14,13&character=geargrind&fightback=0');
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: 30_000 });
};

test('geargrind: Rocket Fist and Mechanical Upgrade play in a real browser with no console errors', async ({
  page,
}, testInfo) => {
  test.setTimeout(90_000);
  const errors: string[] = [];
  await open(page, errors);
  const touch = testInfo.project.name === 'mobile-chromium';
  const button = (slot: string) =>
    page.locator(touch ? `.ability-button[data-slot="${slot}"]` : `.ability-slot[data-slot="${slot}"]`);
  const press = async (slot: string) => (touch ? button(slot).tap() : button(slot).click());
  await expect
    .poll(
      async () => {
        await press('a1');
        return cast(page);
      },
      { timeout: 40_000, intervals: [500] },
    )
    .toBe('rocketFist');
  await page.waitForTimeout(150);
  await page.screenshot({ path: `test-results/geargrind-fist-${testInfo.project.name}.png` });
  await page.waitForTimeout(1500);
  await page.evaluate(() =>
    (window as unknown as { __stickmanDebug: { fillMeter(): void } }).__stickmanDebug.fillMeter(),
  );
  await expect
    .poll(
      async () => {
        await press('ult');
        return cast(page);
      },
      { timeout: 40_000, intervals: [600] },
    )
    .toBe('mechanicalUpgrade');
  await page.waitForTimeout(1000);
  await page.screenshot({ path: `test-results/geargrind-upgrade-${testInfo.project.name}.png` });
  // The first rocket climbs out about two seconds in and lands about a second later.
  for (const [n, wait] of [
    [1, 1100],
    [2, 450],
    [3, 450],
  ] as const) {
    await page.waitForTimeout(wait);
    await page.screenshot({ path: `test-results/geargrind-rocket${n}-${testInfo.project.name}.png` });
  }
  expect(errors).toEqual([]);
});

test('geargrind: Auto Repair sets an engine and a wire', async ({ page }, testInfo) => {
  test.setTimeout(90_000);
  const errors: string[] = [];
  await page.addInitScript(() => {
    localStorage.setItem(
      'stickman-arena.loadouts',
      JSON.stringify({
        '(guest)': { geargrind: { equipped: ['rocketFist', 'combatDrone', 'autoRepair', 'reinforcedPlating'] } },
      }),
    );
  });
  await open(page, errors);
  const touch = testInfo.project.name === 'mobile-chromium';
  const button = page.locator(touch ? '.ability-button[data-slot="a3"]' : '.ability-slot[data-slot="a3"]');
  await expect
    .poll(
      async () => {
        if (touch) await button.tap();
        else await button.click();
        return cast(page);
      },
      { timeout: 40_000, intervals: [600] },
    )
    .toBe('autoRepair');
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `test-results/geargrind-repair-${testInfo.project.name}.png` });
  expect(errors).toEqual([]);
});
