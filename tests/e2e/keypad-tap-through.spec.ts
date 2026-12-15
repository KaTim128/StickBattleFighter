import { expect, type Page, test } from '@playwright/test';
import { asAdmin, editFighter } from './front';
import { slow } from './slow';

/**
 * Plan 1D (05/12/2026): the keypad closes the moment a finger lands on Done, and a phone delivers that touch's click when the finger lifts, hit-tested
 * then, so it landed on whatever lay under Done. In the admin fighter settings that was "Reset to public": the edit was thrown away and the panel closed.
 * The test replays that event order (pointerdown on Done, then a click at the same point) because the test browser does not synthesise the click from a
 * touch the way a phone does. The trailing click must be swallowed, a fresh tap must still work, and a Local Save says what it saved.
 */
async function pointerDown(page: Page, selector: string): Promise<{ x: number; y: number }> {
  return page.evaluate((sel) => {
    const el = document.querySelector<HTMLElement>(sel);
    if (!el) throw new Error(`missing ${sel}`);
    const r = el.getBoundingClientRect();
    const at = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    el.dispatchEvent(
      new PointerEvent('pointerdown', {
        bubbles: true,
        cancelable: true,
        pointerId: 7,
        pointerType: 'touch',
        isPrimary: true,
        clientX: at.x,
        clientY: at.y,
      }),
    );
    return at;
  }, selector);
}

/** The click a phone sends when the finger lifts: to whatever is at that point now. Returns the class of the button hit. */
async function clickAt(page: Page, at: { x: number; y: number }): Promise<string | null> {
  return page.evaluate(({ x, y }) => {
    const hit = document.elementFromPoint(x, y) as HTMLElement | null;
    hit?.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1, clientX: x, clientY: y }));
    return hit?.closest('button')?.className ?? null;
  }, at);
}

test('keypad Done does not tap through to the button under it; Local Save shows its outcome', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile-chromium', 'the phone layout puts a button under Done');
  test.setTimeout(slow(120_000));
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => false });
    sessionStorage.setItem('stickman-arena.no-shell', '1');
  });
  await asAdmin(page);
  await page.goto('/?mute&keypad=1');
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
  const panel = await editFighter(page, 'Characters and roster', 'inferno');

  const name = panel.locator('input[data-key="def:displayName"]');
  await name.click();
  const pad = page.locator('.fk-root:not([hidden])');
  await expect(pad).toBeVisible();
  await pad.locator('.nk-key', { hasText: /^⌫$/ }).dispatchEvent('click');
  await expect(name).toHaveValue('Infern');

  const at = await pointerDown(page, '.fk-root:not([hidden]) .nk-confirm');
  await expect(pad).toBeHidden();
  const hit = await clickAt(page, at);
  expect(hit, 'a button lies under Done, so the test means something').toBeTruthy();
  // The panel is still open and the edit kept: the trailing click did not press the button underneath.
  await expect(panel).toBeVisible();
  await expect(name).toHaveValue('Infern');

  // A new touch is a normal tap again: Local Save closes the panel and says what happened.
  const save = await pointerDown(page, '.fc-save');
  await clickAt(page, save);
  await expect(panel).toBeVisible(); // Local Save keeps the admin in the editor (owner, 15/12/2026)
  await expect(page.locator('.ac-note')).toContainText('Saved on this device');
  await page.getByRole('button', { name: 'Back to the list', exact: true }).click();
  await expect(panel).toBeHidden();
  await expect(page.locator('.ac-fighter-row[data-fighter="inferno"]')).toBeVisible();
});
