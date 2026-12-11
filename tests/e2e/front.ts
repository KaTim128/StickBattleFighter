import { expect, type Locator, type Page } from '@playwright/test';

/**
 * Front end helpers (owner, 13/11/2026): the set-up and test tools moved to the Admin Panel, shown
 * only to the admin name. `asAdmin` registers that name before every page load.
 */
export async function asAdmin(page: Page): Promise<void> {
  await page.addInitScript(() => localStorage.setItem('stickman-arena.player-name.v1', 'addmen1280'));
}

/**
 * Open a page of the Admin Console (owner, 13/12/2026 information architecture): the sidebar section, then its secondary page, then a view inside it. The console is
 * opened from the title first when it is not open yet.
 */
export async function goAdmin(page: Page, section: string, sub?: string, view?: string): Promise<void> {
  if (!(await page.locator('.admin-console').isVisible())) await page.locator('[data-nav="admin-console"]').click();
  await page.locator('.ac-tab', { hasText: section }).click();
  if (sub) await page.locator('.ac-sub', { hasText: sub }).click();
  if (view) await page.locator('.ac-view', { hasText: view }).click();
}

/** Open the embedded editor of one fighter in a Game Configuration category (for example 'Character statistics'); returns the editor panel. */
export async function editFighter(page: Page, category: string, fighter: string): Promise<Locator> {
  await goAdmin(page, 'Game Configuration', category);
  await page.locator(`.ac-fighter-row[data-fighter="${fighter}"] .ac-edit`).click();
  const panel = page.locator('.fc-panel');
  await expect(panel).toBeVisible();
  return panel;
}

/** Open the embedded editor of one ability (slot a1..a5 or ult) from the directory of 'Abilities and ultimates' or 'Ability behaviour'. */
export async function editAbility(
  page: Page,
  fighter: string,
  slot: string,
  category = 'Abilities and ultimates',
): Promise<Locator> {
  await goAdmin(page, 'Game Configuration', category);
  await page.locator(`.ac-ability-row[data-fighter="${fighter}"][data-slot="${slot}"] .ac-edit`).click();
  const panel = page.locator('.fc-panel');
  await expect(panel).toBeVisible();
  return panel;
}

/** From the title screen to the main menu in preview mode (the fighter tester), through a fighter's editor in the Admin Console. */
export async function openAdminPanel(page: Page): Promise<void> {
  await expect(page.locator('.front-end [data-screen="title"]')).toBeVisible();
  await editFighter(page, 'Characters and roster', 'inferno');
  await page.locator('.ac-btn', { hasText: 'Test in a preview fight' }).click();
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
