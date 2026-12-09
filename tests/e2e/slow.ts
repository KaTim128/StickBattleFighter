import type { Page } from '@playwright/test';

/**
 * The GitHub runners draw the game with software WebGL on two small CPUs, so the simulation runs slower than real time and every wait that
 * counts wall-clock seconds needs room. `slow(ms)` stretches a wait on CI and leaves it as written on a developer machine.
 */
export const SLOW = process.env.CI ? 3 : 1;
export const slow = (ms: number): number => ms * SLOW;

/**
 * A screenshot taken only to be looked at. On a busy software-rendered page the capture can stall until the whole test times out, so it is
 * limited and never fails the test: the assertions are what the test is about.
 */
export async function snap(page: Page, options: Parameters<Page['screenshot']>[0] = {}): Promise<void> {
  await page.screenshot({ animations: 'disabled', timeout: slow(8_000), ...options }).catch(() => undefined);
}
