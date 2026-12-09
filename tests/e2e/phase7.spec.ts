import { expect, type Page, test } from '@playwright/test';
import { slow, snap } from './slow';

interface Hook {
  player: {
    carrying: string | null;
    lifting: boolean;
    utility: 'jump' | 'pickup' | 'throw';
    state: string;
    dodgeReady: number;
  };
  dummy: { hp: number };
}
type DebugWindow = Window & { __stickmanDebug?: Hook };
const hook = (page: Page) => page.evaluate(() => (window as DebugWindow).__stickmanDebug!);

async function open(page: Page, errors: string[], query: string) {
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(`/${query}`);
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(30_000) });
}

// Boss room: the player beside a meeting-room chair, the dummy across the room beyond the table.
const SPOT = '?playerAt=28.6,10.8&dummyAt=31.6,6.4&character=base-stickman';

test('Phase 7: G picks up the chair, G throws it over the table and it hits the dummy', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-chromium', 'keyboard test');
  const errors: string[] = [];
  await open(page, errors, SPOT);
  await expect.poll(async () => (await hook(page)).player.utility, { timeout: slow(5000) }).toBe('pickup');
  await page.keyboard.press('KeyG');
  await expect.poll(async () => (await hook(page)).player.carrying, { timeout: slow(5000) }).toBe('office-chair');
  // Heavier objects take a moment to heave up (owner, 12/11/2026); a press while lifting does nothing.
  await expect.poll(async () => (await hook(page)).player.lifting, { timeout: slow(5000) }).toBe(false);
  await snap(page, { path: testInfo.outputPath('carry.png') });
  await page.keyboard.press('KeyG');
  await expect.poll(async () => (await hook(page)).player.carrying, { timeout: slow(5000) }).toBeNull();
  await expect.poll(async () => (await hook(page)).dummy.hp, { timeout: slow(10_000) }).toBeLessThan(1000);
  await snap(page, { path: testInfo.outputPath('thrown.png') });
  expect(errors).toEqual([]);
});

test('Phase 7 (touch): the utility button reads GRAB near an object, THROW while carrying', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile-chromium', 'touch test');
  const errors: string[] = [];
  await open(page, errors, SPOT);
  await page.touchscreen.tap(431, 108); // open floor, not the ability-info "i" button at (30, 30): shows the touch controls
  const util = page.locator('.util-button');
  await expect(util).toHaveText('GRAB', { timeout: slow(5000) });
  await util.dispatchEvent('pointerdown', { pointerType: 'touch', pointerId: 3, isPrimary: true, bubbles: true });
  await util.dispatchEvent('pointerup', { pointerType: 'touch', pointerId: 3, isPrimary: true, bubbles: true });
  await expect.poll(async () => (await hook(page)).player.carrying, { timeout: slow(5000) }).toBe('office-chair');
  await expect(util).toHaveText('THROW');
  expect(errors).toEqual([]);
});

test('touch: the DODGE button dodges and refills as its weight-based cooldown runs out', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile-chromium', 'touch test');
  const errors: string[] = [];
  await open(page, errors, '?scene=training-yard&playerAt=15,10');
  await page.touchscreen.tap(431, 108); // open floor, not the ability-info "i" button at (30, 30): shows the touch controls
  const dodge = page.locator('.dodge-button');
  await expect(dodge).toBeVisible();
  await dodge.dispatchEvent('pointerdown', { pointerType: 'touch', pointerId: 5, isPrimary: true, bubbles: true });
  await expect
    .poll(async () => (await hook(page)).player.state, { timeout: slow(3000), intervals: [10] })
    .toBe('dodging');
  await expect.poll(async () => (await hook(page)).player.dodgeReady, { timeout: slow(3000) }).toBeLessThan(1);
  await expect.poll(async () => (await hook(page)).player.dodgeReady, { timeout: slow(5000) }).toBe(1);
  expect(errors).toEqual([]);
});
