import { expect, type Page } from '@playwright/test';

/**
 * Front end helpers (owner, 13/11/2026): the set-up and test tools moved to the Admin Panel, shown
 * only to the admin name. `asAdmin` registers that name before every page load.
 */
export async function asAdmin(page: Page): Promise<void> {
  await page.addInitScript(() => localStorage.setItem('stickman-arena.player-name.v1', 'addmen1280'));
}

/** From the title screen to the fighter settings screen (the former Admin Panel), through the Admin Console's Fighter Configuration tab. */
export async function openAdminPanel(page: Page): Promise<void> {
  await expect(page.locator('.front-end [data-screen="title"]')).toBeVisible();
  await page.locator('[data-nav="admin-console"]').click();
  await page.locator('.ac-tab', { hasText: 'Stickman Management' }).click(); // the Fighters workspace opens on Fighter Configuration
  await page.locator('.ac-btn', { hasText: 'Open fighter settings' }).click();
  await expect(page.locator('.main-menu')).toBeVisible();
}

/**
 * Type on the in-game name keypad (owner, 02/12/2026: the only way to type a name): clears what is there with Backspace, then taps each character
 * (Shift for capitals). Does not press Confirm.
 */
export async function typeOnKeypad(page: Page, text: string, clear = true): Promise<void> {
  const pad = page.locator('.nk-root');
  await expect(pad).toBeVisible();
  // dispatchEvent('click') taps the key without Playwright's per-click scroll/stability waits (about 60 taps per name), the same event a finger makes.
  const tap = (selector: string): Promise<void> => pad.locator(selector).dispatchEvent('click');
  if (clear) for (let i = 0; i < 12; i++) await tap('.nk-back');
  for (const ch of text) {
    if (ch === ' ') await tap('.nk-space');
    else if (/[A-Z]/.test(ch)) {
      await tap('.nk-shift');
      await tap(`.nk-key[data-ch="${ch.toLowerCase()}"]`);
      await tap('.nk-shift');
    } else await tap(`.nk-key[data-ch="${ch}"]`);
  }
}
