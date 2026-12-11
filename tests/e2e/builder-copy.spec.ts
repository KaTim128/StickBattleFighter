import { expect, test } from '@playwright/test';
import { asAdmin } from './front';
import { slow } from './slow';

test('Stickman Builder: copy accessories from an earlier stickman, and duplicate a custom fighter', async ({
  page,
}) => {
  test.setTimeout(slow(120_000));
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => false });
    sessionStorage.setItem('stickman-arena.no-shell', '1');
  });
  await asAdmin(page);
  await page.goto('/?mute');
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
  await page.locator('[data-nav="admin-console"]').click();
  await page.locator('.ac-tab', { hasText: 'Stickman Management' }).click();
  await page.locator('.ac-sub', { hasText: 'Stickman Builder' }).click();
  await page.locator('[data-builder="new-name"]').fill('Copycat');
  await page.locator('[data-builder="create"]').click();

  const stored = (): Promise<{ id: string; parts: Record<string, Record<string, number>> }[]> =>
    page.evaluate(() => JSON.parse(localStorage.getItem('stickman-arena.custom-fighters.v1') ?? '[]'));
  expect((await stored())[0]!.parts).toEqual({});

  // Vesper's cape comes across with his colours.
  await page.locator('[data-builder="copy-from"]').selectOption({ label: 'Vesper' });
  await page.locator('[data-builder="copy-go"]').click();
  const parts = (await stored())[0]!.parts;
  expect(parts.cape).toBeDefined();
  await expect(page.locator('[data-builder="part-cape"] input[type="checkbox"]').first()).toBeChecked();

  // A second copy adds to what is worn (here: Aerion's wings) without losing the cape.
  await page.locator('[data-builder="copy-from"]').selectOption({ label: 'Aerion' });
  await page.locator('[data-builder="copy-go"]').click();
  const both = (await stored())[0]!.parts;
  expect(both.cape).toBeDefined();
  expect(both.wings).toBeDefined();

  // Duplicate makes a new, separate fighter that keeps the parts.
  await page.locator('[data-builder="item"] button', { hasText: 'Duplicate' }).click();
  const all = await stored();
  expect(all).toHaveLength(2);
  expect(all[1]!.id).not.toBe(all[0]!.id);
  expect(Object.keys(all[1]!.parts).sort()).toEqual(['cape', 'wings']);
  await page.screenshot({ path: 'test-results/builder-copy.png' });
  expect(errors).toEqual([]);
});
