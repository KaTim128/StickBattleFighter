import { expect, type Page, test } from '@playwright/test';
import { typeOnKeypad } from './front';
import { slow } from './slow';

/**
 * The in-game name keypad (owner, 02/12/2026): clicking the profile name opens it, it is the only way to type (no input, so no phone keyboard), letters and
 * numbers work, Backspace works, ten characters at most, Cancel changes nothing, Confirm saves everywhere and the name survives a reload. Runs on desktop and phone.
 */
async function launch(page: Page, name: string): Promise<void> {
  await page.addInitScript((n) => {
    Object.defineProperty(navigator, 'webdriver', { get: () => false });
    sessionStorage.setItem('stickman-arena.no-shell', '1');
    if (!localStorage.getItem('stickman-arena.player-name.v1'))
      localStorage.setItem('stickman-arena.player-name.v1', n);
  }, name);
  await page.goto('/?mute');
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
}

test('the profile name chip opens the keypad; edit, limit, cancel, confirm and persist', async ({ page }) => {
  test.setTimeout(slow(120_000));
  await launch(page, 'Katim');
  const chip = page.locator('.front-end [data-screen="title"] .fe-player');
  await expect(chip).toContainText('Katim');
  await chip.click();
  const pad = page.locator('.nk-root');
  await expect(pad).toBeVisible();
  // No text input anywhere that could raise a phone keyboard, and nothing is focused for typing.
  expect(await page.locator('input[type="text"]:visible, textarea:visible').count()).toBe(0);
  expect(await page.evaluate(() => document.activeElement?.tagName)).not.toBe('INPUT');
  await expect(page.locator('.nk-field')).toHaveText('Katim');
  // The panel is small: the game stays visible above it.
  const box = (await pad.locator('.nk-panel').boundingBox())!;
  const vp = page.viewportSize()!;
  expect(box.height).toBeLessThan(vp.height * 0.75);
  expect(box.y + box.height).toBeLessThanOrEqual(vp.height);
  // Backspace, letters, numbers, Shift, Space.
  await pad.locator('.nk-back').click();
  await pad.locator('.nk-back').click();
  await expect(page.locator('.nk-field')).toHaveText('Kat');
  await typeOnKeypad(page, 'Rawa 7', false);
  await expect(page.locator('.nk-field')).toHaveText('KatRawa 7');
  // Ten characters at most.
  await typeOnKeypad(page, 'abcdef', false);
  await expect(page.locator('.nk-field')).toHaveText('KatRawa 7a');
  await expect(page.locator('.nk-count')).toHaveText('10/10');
  // Cancel changes nothing.
  await pad.locator('.nk-cancel').click();
  await expect(pad).toBeHidden();
  await expect(chip).toContainText('Katim');
  // Confirm saves, shows at once and survives a reload.
  await chip.click();
  await typeOnKeypad(page, 'Vesper 12');
  await pad.locator('.nk-confirm').click();
  await expect(pad).toBeHidden();
  await expect(page.locator('.front-end [data-screen="title"] .fe-player')).toContainText('Vesper 12');
  expect(await page.evaluate(() => localStorage.getItem('stickman-arena.player-name.v1'))).toBe('Vesper 12');
  await page.waitForTimeout(500);
  await page.goto('/?mute');
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
  await expect(page.locator('.front-end [data-screen="title"] .fe-player')).toContainText('Vesper 12');
  // An empty name is refused and the keypad stays open with the reason.
  await page.locator('.front-end [data-screen="title"] .fe-player').click();
  await typeOnKeypad(page, '');
  await pad.locator('.nk-confirm').click();
  await expect(pad).toBeVisible();
  await expect(page.locator('.nk-message')).toHaveText('Enter a name.');
});

test('a new player must enter a name before the main menu, and that name is kept (owner, 03/12/2026)', async ({
  page,
}) => {
  test.setTimeout(slow(120_000));
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => false });
    sessionStorage.setItem('stickman-arena.no-shell', '1');
  });
  await page.goto('/?mute');
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
  const front = page.locator('.front-end');
  // No name saved: the name page comes first and there is no way round it (no Back, no menu).
  await expect(front.locator('[data-screen="name"]')).toBeVisible();
  await expect(front.locator('[data-screen="title"]')).toBeHidden();
  await expect(front.locator('[data-screen="name"] .fe-back')).toHaveCount(0);
  // Continue with nothing typed is refused.
  await front.locator('.fe-name-ok').click();
  await expect(page.locator('.nk-root')).toBeVisible();
  await page.locator('.nk-cancel').click();
  await expect(front.locator('[data-screen="name"]')).toBeVisible();
  // Typing a name and confirming opens the main menu with that name as the profile.
  await front.locator('.fe-name-input').click();
  await typeOnKeypad(page, 'Rawa 7');
  await page.locator('.nk-confirm').click();
  await expect(front.locator('[data-screen="title"]')).toBeVisible();
  await expect(front.locator('[data-screen="title"] .fe-player')).toContainText('Rawa 7');
  expect(await page.evaluate(() => localStorage.getItem('stickman-arena.player-name.v1'))).toBe('Rawa 7');
  // Next time the main menu opens straight away.
  await page.goto('/?mute');
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
  await expect(front.locator('[data-screen="title"]')).toBeVisible();
});

test('holding Backspace deletes letter by letter and stops on release; Delete all clears everything', async ({
  page,
}) => {
  test.setTimeout(slow(120_000));
  await launch(page, 'Abcdefghij');
  await page.locator('.front-end [data-screen="title"] .fe-player').click();
  const pad = page.locator('.nk-root');
  const field = page.locator('.nk-field');
  await expect(field).toHaveText('Abcdefghij');
  const back = pad.locator('.nk-back');
  await back.hover();
  await page.mouse.down();
  await page.waitForTimeout(700);
  await page.mouse.up();
  const left = (await field.innerText()).length;
  expect(left).toBeGreaterThan(0); // never the whole text at once
  expect(left).toBeLessThan(9); // the hold kept deleting
  await page.waitForTimeout(400);
  expect((await field.innerText()).length).toBe(left); // released: it stopped
  await pad.locator('.nk-clear').click();
  await expect(field).toHaveText('');
});
