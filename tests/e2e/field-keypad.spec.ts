import { expect, type Page, test } from '@playwright/test';
import { asAdmin, goAdmin } from './front';
import { slow, snap } from './slow';

/**
 * The in-game keypad for typed fields (owner, 03/12/2026): a tap on any text, number or password box opens the game's own keypad instead of the phone
 * keyboard. `?keypad=1` turns it on for this desktop run (phones get it by default).
 */
async function openGameConfig(page: Page): Promise<void> {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => false });
    sessionStorage.setItem('stickman-arena.no-shell', '1');
  });
  await asAdmin(page);
  await page.goto('/?mute&keypad=1');
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
  await page.locator('[data-nav="admin-console"]').dispatchEvent('click');
  await expect(page.locator('.admin-console')).toBeVisible();
  await goAdmin(page, 'Game Configuration', 'Combat and fighting', 'Game-wide rules');
}

const key = (page: Page, label: string) =>
  page.locator('.fk-root:not([hidden]) .nk-key', { hasText: new RegExp(`^${label}$`) });

test('typed fields use the in-game keypad: number pad for settings, text keypad with a hidden password for the token', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-chromium', 'one run is enough');
  test.setTimeout(slow(240_000));
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await openGameConfig(page);
  const body = page.locator('.ac-body');

  // A number setting: tap it, the number pad opens, the phone keyboard is switched off for the field.
  const mash = body.locator('input[data-setting="clash.mashS"]');
  await mash.click();
  const pad = page.locator('.fk-root:not([hidden])');
  await expect(pad).toBeVisible();
  await expect(pad.locator('.fk-panel')).toHaveClass(/fk-num/);
  await expect(mash).toHaveJSProperty('inputMode', 'none');
  expect(await mash.evaluate((e) => document.activeElement === e)).toBe(false);
  // Clear the 4, type 7.5, Done: the field holds 7.5 and a change event fired.
  await mash.evaluate((e) => {
    (e as HTMLInputElement).dataset.changes = '0';
    e.addEventListener(
      'change',
      () => ((e as HTMLInputElement).dataset.changes = String(Number((e as HTMLInputElement).dataset.changes) + 1)),
    );
  });
  await key(page, '⌫').click();
  await key(page, '7').click();
  await key(page, '\\.').click();
  await key(page, '5').click();
  await expect(mash).toHaveValue('7.5');
  await key(page, 'Done').click();
  await expect(pad).toBeHidden();
  await expect(mash).toHaveValue('7.5');
  await expect(mash).toHaveAttribute('data-changes', '1');

  // Copy and Paste: copy the 7.5, clear it, paste it back.
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await mash.click();
  await key(page, 'Copy').click();
  await expect(page.locator('.fk-root:not([hidden]) .nk-message')).toHaveText('Copied.');
  for (let i = 0; i < 3; i++) await key(page, '⌫').click();
  await expect(mash).toHaveValue('');
  await key(page, 'Paste').click();
  await expect(mash).toHaveValue('7.5');
  await key(page, 'Done').click();

  // Cancel puts the old value back.
  await mash.click();
  for (let i = 0; i < 3; i++) await key(page, '⌫').click();
  await key(page, '9').click();
  await expect(mash).toHaveValue('9');
  await key(page, 'Cancel').click();
  await expect(mash).toHaveValue('7.5');

  // The admin token: the text keypad, the characters are hidden until Show, symbols and capitals work.
  // (The token box exists only where a server is set up, so a password box is added to the page: the keypad is attached to the document, not to screens.)
  await body.evaluate((b) => {
    const p = document.createElement('input');
    p.type = 'password';
    p.id = 'fk-test-token';
    p.setAttribute('aria-label', 'Admin token');
    b.append(p);
  });
  const token = page.locator('#fk-test-token');
  await token.click();
  await expect(page.locator('.fk-root:not([hidden]) .fk-panel')).not.toHaveClass(/fk-num/);
  await key(page, '⇧').click();
  await key(page, 'A').click();
  await key(page, '\\?123').click();
  await key(page, '_').click();
  await key(page, 'ABC').click();
  await key(page, '⇧').click(); // shift stays on until it is pressed again
  await key(page, 'b').click();
  await expect(token).toHaveValue('A_b');
  await expect(page.locator('.fk-root:not([hidden]) .fk-field')).toHaveText('•••');
  await page.locator('.fk-root:not([hidden]) .fk-show').click();
  await expect(page.locator('.fk-root:not([hidden]) .fk-field')).toHaveText('A_b');
  // Holding Backspace deletes one letter after another (a single tap removes only one); Delete all clears the lot.
  const field = page.locator('.fk-root:not([hidden]) .fk-field');
  await key(page, '⌫').hover();
  await page.mouse.down();
  await expect(field).toHaveText('', { timeout: slow(5_000) });
  await page.mouse.up();
  await key(page, 'b').click();
  await key(page, 'b').click();
  await expect(field).toHaveText('bb');
  await key(page, 'Delete all').click();
  await expect(field).toHaveText('');
  await key(page, '⇧').click();
  await key(page, 'A').click();
  await key(page, '\\?123').click();
  await key(page, '_').click();
  await key(page, 'ABC').click();
  await key(page, '⇧').click();
  await key(page, 'b').click();
  await expect(field).toHaveText('A_b');
  await key(page, 'Done').click();
  await expect(page.locator('.fk-root:not([hidden])')).toHaveCount(0);
  await expect(token).toHaveValue('A_b');
  expect(errors).toEqual([]);
});

test('without ?keypad a desktop browser keeps typing straight into the fields', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-chromium', 'one run is enough');
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => false });
    sessionStorage.setItem('stickman-arena.no-shell', '1');
  });
  await asAdmin(page);
  await page.goto('/?mute');
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
  await page.locator('[data-nav="admin-console"]').dispatchEvent('click');
  await expect(page.locator('.admin-console')).toBeVisible();
  await goAdmin(page, 'Game Configuration', 'Combat and fighting', 'Game-wide rules');
  const mash = page.locator('.ac-body input[data-setting="clash.mashS"]');
  await mash.click();
  await expect(page.locator('.fk-root:not([hidden])')).toHaveCount(0);
  await expect(mash).toBeFocused();
});

test('text areas: the field is tall and scrolls to the first word, a tap puts the caret where the admin wants to type', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-chromium', 'one run is enough');
  test.setTimeout(slow(120_000));
  await page.setViewportSize({ width: 844, height: 390 });
  await openGameConfig(page);
  const long = `First word ${'lorem ipsum dolor sit amet '.repeat(30)}last word`;
  await page.locator('.ac-body').evaluate((b, text) => {
    const t = document.createElement('textarea');
    t.id = 'fk-area';
    t.setAttribute('aria-label', 'Lore text');
    t.maxLength = 2000;
    t.value = text;
    b.append(t);
  }, long);
  const area = page.locator('#fk-area');
  await area.click();
  const field = page.locator('.fk-root:not([hidden]) .fk-field');
  await expect(field).toBeVisible();
  // The caret starts at the end: the last word is in view, the field can scroll up to the first word.
  expect(await field.evaluate((f) => f.scrollTop + f.clientHeight >= f.scrollHeight - 8)).toBe(true);
  expect(await field.evaluate((f) => f.scrollHeight > f.clientHeight)).toBe(true);
  await field.evaluate((f) => {
    f.scrollTop = 0;
  });
  const first = field.locator('.nk-ch').first();
  await expect(first).toBeInViewport();
  // Tap on the 3rd character ("r" of "First"): the caret goes between "Fi" and "rst".
  const box = (await field.locator('.nk-ch').nth(2).boundingBox())!;
  await page.mouse.click(box.x + 1, box.y + box.height / 2);
  await key(page, 'x').click();
  await key(page, 'y').click();
  await expect(area).toHaveValue(/^Fixyrst word lorem/);
  await key(page, '⌫').click();
  await expect(area).toHaveValue(/^Fixrst word lorem/);
  // A tap far below the text puts the caret at the end again.
  await field.evaluate((f) => {
    f.scrollTop = f.scrollHeight;
  });
  const lastBox = (await field.locator('.nk-ch').last().boundingBox())!;
  await page.mouse.click(lastBox.x + lastBox.width + 30, lastBox.y + lastBox.height / 2);
  await key(page, '⇧').click();
  await key(page, 'Z').click();
  await expect(area).toHaveValue(/last wordZ$/);
  await snap(page, { path: '/tmp/claude-0/pad-long.png' });
  await key(page, 'Done').click();
});

/** Owner, 17/12/2026: a pasted or auto-filled password went into the real field while the keypad stayed open and empty. */
test('a pasted or auto-filled password fills the field and closes the keypad', async ({ page, context }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-chromium', 'one run is enough');
  test.setTimeout(slow(240_000));
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await openGameConfig(page);
  await page.locator('.ac-body').evaluate((b) => {
    for (const id of ['fk-paste', 'fk-fill']) {
      const p = document.createElement('input');
      p.type = 'password';
      p.id = id;
      p.setAttribute('aria-label', id);
      b.append(p);
    }
  });
  // The keypad's Paste key: the text goes into the masked field and the keypad closes.
  await page.evaluate(() => navigator.clipboard.writeText('secret-token-123'));
  await page.locator('#fk-paste').click();
  await key(page, 'Paste').click();
  await expect(page.locator('.fk-root:not([hidden])')).toHaveCount(0);
  await expect(page.locator('#fk-paste')).toHaveValue('secret-token-123');

  // The phone or a password manager fills the real field behind the keypad: the keypad takes the value and closes too.
  await page.locator('#fk-fill').click();
  await expect(page.locator('.fk-root:not([hidden])')).toHaveCount(1);
  await page.locator('#fk-fill').evaluate((el: HTMLInputElement) => {
    el.value = 'autofilled-9';
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await expect(page.locator('.fk-root:not([hidden])')).toHaveCount(0);
  await expect(page.locator('#fk-fill')).toHaveValue('autofilled-9');
});
