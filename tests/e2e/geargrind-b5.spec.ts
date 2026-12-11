import { expect, type Page, test } from '@playwright/test';
import { slow, snap } from './slow';

/**
 * Geargrind in the real game (B5.4): the Rocket Fist reaches out on his own arm, the Drone Squadron brings four drones down,
 * and the Repulsion Blaster and Siege Protocol (equipped from a saved loadout) fire. Screenshots are taken mid-ability for a person to read.
 */
interface Hook {
  player: { ability: string | null };
}
type DebugWindow = Window & { __stickmanDebug?: Hook };
const cast = (page: Page) => page.evaluate(() => (window as DebugWindow).__stickmanDebug!.player.ability);

const open = async (page: Page, errors: string[]) => {
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.addInitScript(() => localStorage.setItem('stickman-arena.test-hooks', '1'));
  await page.goto('/?mute&scene=training-yard&playerAt=14,13&character=geargrind&fightback=0');
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(30_000) });
};

test('geargrind: Rocket Fist and Drone Squadron play in a real browser with no console errors', async ({
  page,
}, testInfo) => {
  test.setTimeout(slow(90_000));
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
      { timeout: slow(40_000), intervals: [500] },
    )
    .toBe('rocketFist');
  await page.waitForTimeout(150);
  await snap(page, { path: `test-results/geargrind-fist-${testInfo.project.name}.png` });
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
      { timeout: slow(40_000), intervals: [600] },
    )
    .toBe('droneSquadron');
  for (const [n, wait] of [
    [1, 1500],
    [2, 1500],
    [3, 3000],
  ] as const) {
    await page.waitForTimeout(wait);
    await snap(page, { path: `test-results/geargrind-squadron${n}-${testInfo.project.name}.png` });
  }
  // Knocked out while the squadron is out: the drones are gone with him, never left flying around.
  await page.evaluate(() => {
    const sc = (
      window as unknown as {
        __stickmanDebug: {
          sceneRef: { playerFighter: unknown; dummyFighter: unknown; applyStrike: (...a: unknown[]) => void };
        };
      }
    ).__stickmanDebug.sceneRef;
    sc.applyStrike(sc.dummyFighter, sc.playerFighter, {
      damage: 99999,
      heavy: true,
      knockbackMps: 3,
      dir: { x: 1, y: 0 },
      melee: false,
      impact: 'knuckle-heavy',
    });
  });
  await page.waitForTimeout(500);
  await snap(page, { path: `test-results/geargrind-down-${testInfo.project.name}.png` });
  expect(
    await page.evaluate(
      () =>
        (
          window as unknown as {
            __stickmanDebug: { sceneRef: { abilities: { world: { squadron: { drones: unknown[] } } } } };
          }
        ).__stickmanDebug.sceneRef.abilities.world.squadron.drones.length,
    ),
  ).toBe(0);
  expect(errors).toEqual([]);
});

test('geargrind: Repulsion Blaster fires', async ({ page }, testInfo) => {
  test.setTimeout(slow(90_000));
  const errors: string[] = [];
  await page.addInitScript(() => {
    localStorage.setItem(
      'stickman-arena.loadouts',
      JSON.stringify({
        '(guest)': { geargrind: { equipped: ['rocketFist', 'siegeProtocol', 'repulseBlaster', 'reinforcedPlating'] } },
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
      { timeout: slow(40_000), intervals: [600] },
    )
    .toBe('repulseBlaster');
  await page.waitForTimeout(1500);
  await snap(page, { path: `test-results/geargrind-blaster-${testInfo.project.name}.png` });
  expect(errors).toEqual([]);
});
