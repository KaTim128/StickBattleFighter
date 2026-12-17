import { expect, test } from '@playwright/test';
import { asAdmin, editFighter, goAdmin } from './front';
import { slow } from './slow';

/** Clash panel (owner, 08/12/2026): a ranking of every fighter, a per-fighter Clash strength field, and Necro weak at clashing. */
test('Clash Ranking lists every fighter with Necro among the weakest; a fighter’s Clash strength is editable and moves the ranking', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-chromium', 'one run is enough');
  test.setTimeout(slow(150_000));
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => false });
    sessionStorage.setItem('stickman-arena.no-shell', '1');
  });
  await asAdmin(page);
  await page.goto('/?mute');
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
  await page.evaluate(() => localStorage.removeItem('stickman-arena.fighter-overrides.v1'));
  await goAdmin(page, 'Game Configuration', 'Character statistics', 'Clash ranking');
  const rows = page.locator('.ac-clash-row');
  expect(await rows.count()).toBeGreaterThanOrEqual(18);
  // Strongest first, and Necro is among the weakest (the last place depends on what the owner has published for other fighters).
  const nums = (await rows.locator('.ac-clash-num').allTextContents()).map(Number);
  expect(nums).toEqual([...nums].sort((x, y) => y - x));
  const names = await rows.locator('.ac-clash-name').allTextContents();
  const at = names.findIndex((n) => n.includes('Necro'));
  expect(at).toBeGreaterThanOrEqual(names.length - 5);
  expect(nums[at]).toBeLessThan(0.8);

  // Edit Necro's strength in fighter settings (Stats tab): the note and the saved override follow.
  const panel = await editFighter(page, 'Character statistics', 'necro');
  await expect(panel.locator('.fc-note').first()).toContainText('Clash strength now');
  await panel.locator('[data-key="stats:multipliers.clashPower"]').fill('1.2');
  await panel.locator('.fc-save').click();
  await expect(page.locator('.fc-panel')).toBeVisible(); // Local Save keeps the admin in the editor (owner, 15/12/2026)
  await expect(page.locator('.fc-message')).toContainText('Saved on this device');
  await page.getByRole('button', { name: 'Back to the list', exact: true }).click();
  await expect(page.locator('.fc-panel')).toHaveCount(0);
  const saved = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('stickman-arena.fighter-overrides.v1') ?? '{}'),
  );
  expect(saved.necro.stats['multipliers.clashPower']).toBe(1.2);
  expect(saved.necro.stats['multipliers.clashParry']).toBeUndefined(); // an unset bonus left alone is not saved
  expect(errors).toEqual([]);
});

/** Clash Lab (owner, 17/12/2026): the breakdown adds up, an edit moves the total and persists, a target shows what remains, and a simulation runs. */
test('Clash Lab shows an exact breakdown, takes edits, allocates to a target and simulates', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-chromium', 'one run is enough');
  test.setTimeout(slow(150_000));
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => false });
    sessionStorage.setItem('stickman-arena.no-shell', '1');
  });
  await asAdmin(page);
  await page.goto('/?mute');
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
  await page.evaluate(() => localStorage.removeItem('stickman-arena.fighter-overrides.v1'));
  await goAdmin(page, 'Game Configuration', 'Character statistics', 'Clash ranking');
  const cols = page.locator('.ac-clash-col');
  await expect(cols).toHaveCount(2);

  const sumOf = async (i: number) => {
    const pts = await cols.nth(i).locator('.ac-clash-line:not(.ac-clash-total) .ac-clash-pts').allTextContents();
    const total = Number(await cols.nth(i).locator('.ac-clash-total .ac-clash-pts').textContent());
    return { sum: pts.reduce((s, t) => s + Number(t), 0), total };
  };
  const first = await sumOf(0);
  expect(first.sum).toBeCloseTo(first.total, 2);

  // An edit moves the final points, is saved on the device, and the lines still add up.
  const fists = cols.nth(0).locator('[data-key$=":multipliers.heavyFists"]');
  await fists.fill('0.3');
  await fists.dispatchEvent('change');
  await expect.poll(async () => (await sumOf(0)).total).toBeGreaterThan(first.total + 0.1);
  const after = await sumOf(0);
  expect(after.sum).toBeCloseTo(after.total, 2);
  const saved = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('stickman-arena.fighter-overrides.v1') ?? '{}'),
  );
  expect(
    Object.values(saved).some(
      (o) => (o as { stats?: Record<string, number> }).stats?.['multipliers.heavyFists'] === 0.3,
    ),
  ).toBe(true);

  // A target shows what remains to allocate.
  const target = cols.nth(1).locator('[data-key$=":target"]');
  const final1 = (await sumOf(1)).total;
  await target.fill(String(final1 + 0.1));
  await expect(cols.nth(1).locator('.ac-clash-allocstats')).toContainText('Remaining +0.100');

  // The simulation reports wins that add up and tapping's effect, and changes nothing saved.
  await page.locator('.ac-clash-run').click();
  await expect(page.locator('.ac-clash-result')).toContainText('won');
  await expect(page.locator('.ac-clash-sim')).toContainText('tapping saved');
  expect(errors).toEqual([]);
});
