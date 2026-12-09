import { expect, type Page, test } from '@playwright/test';
import { asAdmin } from './front';
import { slow } from './slow';

/**
 * Admin Configuration Manager (owner request 03/12/2026; TD-194): the Game Config tab of the Admin Console. Local Save is private and never reaches the
 * network; the review lists every difference from the public config; Public Save is not offered without a configured server (this build has none, so it
 * offers the file download); every Local Save can be restored.
 */
const SETTINGS_KEY = 'stickman-arena.settings-local.v1';
const CHECKPOINTS_KEY = 'stickman-arena.config-checkpoints.v1';
const OVERRIDES_KEY = 'stickman-arena.fighter-overrides.v1';

/** Open a section of the tab unless it is open already (sections stay as the admin left them). */
async function ensureOpen(page: Page, title: string): Promise<void> {
  const d = page.locator('.ac-body details', { has: page.locator('summary', { hasText: title }) });
  if (!(await d.evaluate((e) => (e as HTMLDetailsElement).open))) await d.locator('summary').click();
}

async function openGameConfig(page: Page): Promise<void> {
  await expect(page.locator('.front-end [data-screen="title"]')).toBeVisible();
  await page.locator('[data-nav="admin-console"]').click();
  await page.locator('.ac-tab', { hasText: 'Game Config' }).click();
  await expect(page.locator('.ac-body')).toContainText('Local Save keeps changes private');
}

test('game config: Local Save is private, reviewed against public, restorable, and Public Save needs a server', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-chromium', 'one run is enough');
  test.setTimeout(slow(120_000));
  const errors: string[] = [];
  const adminCalls: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('request', (r) => {
    if (r.url().includes('/api/')) adminCalls.push(r.url());
  });
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => false });
    sessionStorage.setItem('stickman-arena.no-shell', '1');
  });
  await asAdmin(page);
  await page.goto('/?mute');
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
  await page.evaluate(() => {
    for (const k of Object.keys(localStorage)) if (k !== 'stickman-arena.player-name.v1') localStorage.removeItem(k);
  });
  await page.reload();
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
  await openGameConfig(page);
  const body = page.locator('.ac-body');
  await expect(body).toContainText('Local (this browser only): 0 changes');

  // Local Save of a game setting.
  const mash = body.locator('input[data-setting="clash.mashS"]');
  await expect(mash).toHaveValue('4');
  await mash.fill('6');
  await body.locator('.ac-btn', { hasText: 'Local Save settings' }).click();
  await expect(page.locator('.ac-note')).toContainText('Local Save done');
  await expect(body).toContainText('Local (this browser only): 1 change');
  expect(await page.evaluate((k) => localStorage.getItem(k), SETTINGS_KEY)).toBe('{"clash.mashS":6}');
  const cps = JSON.parse((await page.evaluate((k) => localStorage.getItem(k), CHECKPOINTS_KEY)) ?? '[]') as {
    label: string;
  }[];
  expect(cps.map((c) => c.label)).toEqual(['Local Save: Game settings']);

  // An out-of-range value is refused and nothing is saved.
  await mash.fill('99');
  await body.locator('.ac-btn', { hasText: 'Local Save settings' }).click();
  await expect(page.locator('.ac-note')).toContainText('Not saved');
  expect(await page.evaluate((k) => localStorage.getItem(k), SETTINGS_KEY)).toBe('{"clash.mashS":6}');

  // The review lists the change in words, from the public value to the local one.
  await ensureOpen(page, '2 · Review local changes');
  const diff = body.locator('.ac-diff');
  await expect(diff).toContainText('Punch Clash');
  await expect(diff).toContainText('Button-mashing time (s)');
  await expect(diff.locator('.ac-from')).toHaveText('4');
  await expect(diff.locator('.ac-to')).toHaveText('6');

  // Public Save: this build has no server, so it is not offered, and there is no manual download.
  await ensureOpen(page, '3 · Public Save');
  await expect(body).toContainText('Public Save is not set up on this build');
  await expect(body.locator('.ac-publish')).toHaveCount(0);
  await expect(body.locator('.ac-btn', { hasText: 'Download' })).toHaveCount(0); // no manual files: publishing is only ever to GitHub

  // The fighter settings screen's own Local Save lands in the same local layer and the same review.
  await body.locator('.ac-btn', { hasText: 'Open fighter settings' }).click();
  const menu = page.locator('.main-menu');
  await expect(menu).toBeVisible();
  await menu.locator('[data-fighter="rampage"]').click();
  const details = page.locator('.mm-details');
  await details.locator('.mm-d-config').click();
  await details.locator('.fc-tabs [data-tab="stats"]').click();
  await expect(details.locator('.fc-save')).toHaveText('Local Save');
  await details.locator('[data-key="stats:maxHp"]').fill('2500');
  await details.locator('.fc-save').click();
  await expect(details.locator('.fc-panel')).toHaveCount(0);
  expect(await page.evaluate((k) => localStorage.getItem(k), OVERRIDES_KEY)).toContain('"maxHp":2500');
  await page.reload();
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
  await openGameConfig(page);
  await expect(body).toContainText('Local (this browser only): 2 changes');
  await ensureOpen(page, '2 · Review local changes');
  await expect(body.locator('.ac-diff')).toContainText('Titan · Stats');
  await expect(body.locator('.ac-diff .ac-to', { hasText: '2500' })).toBeVisible();

  // Restore: discard everything local (a checkpoint of it is kept), then bring it back from that checkpoint.
  await ensureOpen(page, '4 · Restore');
  await body.locator('.ac-btn', { hasText: 'Discard all local changes' }).click();
  await expect(body).toContainText('Local (this browser only): 0 changes');
  expect(await page.evaluate((k) => localStorage.getItem(k), SETTINGS_KEY)).toBe('{}');
  await ensureOpen(page, '4 · Restore');
  // The discarded state was already a checkpoint (the fighter's Local Save), so no duplicate was made: it is restored from there.
  const discarded = body.locator('.ac-item', { hasText: 'Local Save: Titan' });
  await discarded.locator('.ac-btn', { hasText: 'Restore' }).click();
  await expect(body).toContainText('Local (this browser only): 2 changes');
  expect(await page.evaluate((k) => localStorage.getItem(k), SETTINGS_KEY)).toBe('{"clash.mashS":6}');

  // Nothing above ever touched a server.
  expect(adminCalls).toEqual([]);
  expect(errors).toEqual([]);
});

test('game config: Throwables are folded by default, editable per item, and a nonsense range is refused (owner, 08/12/2026)', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-chromium', 'one run is enough');
  test.setTimeout(slow(120_000));
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => false });
    sessionStorage.setItem('stickman-arena.no-shell', '1');
  });
  await asAdmin(page);
  await page.goto('/?mute');
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
  await page.evaluate(() => {
    for (const k of Object.keys(localStorage)) if (k !== 'stickman-arena.player-name.v1') localStorage.removeItem(k);
  });
  await page.reload();
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
  await openGameConfig(page);
  const body = page.locator('.ac-body');
  const group = body.locator('details.ac-entry', {
    has: page.locator('summary', { hasText: 'Throwables: Medium objects' }),
  });
  await expect(group).toHaveCount(1);
  expect(await group.evaluate((e) => (e as HTMLDetailsElement).open)).toBe(false);
  await group.locator('summary').click();
  const base = body.locator('input[data-setting="throw.item.office-chair.base"]');
  await expect(base).toHaveValue('104');
  // min above max is refused and nothing is saved.
  await body.locator('input[data-setting="throw.item.office-chair.min"]').fill('140');
  await body.locator('.ac-btn', { hasText: 'Local Save settings' }).click();
  await expect(page.locator('.ac-note')).toContainText('Not saved');
  // A sensible edit saves.
  await body.locator('input[data-setting="throw.item.office-chair.min"]').fill('100');
  await base.fill('120');
  await body.locator('.ac-btn', { hasText: 'Local Save settings' }).click();
  await expect(page.locator('.ac-note')).toContainText('Local Save done');
  const saved = await page.evaluate(() => localStorage.getItem('stickman-arena.settings-local.v1'));
  expect(saved).toContain('throw.item.office-chair.base');
});
