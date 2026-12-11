import { expect, type Page, test } from '@playwright/test';
import { asAdmin } from './front';
import { slow } from './slow';

const fighters = (page: Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem('stickman-arena.custom-fighters.v1') ?? '[]'));
const abilities = (page: Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem('stickman-arena.custom-abilities.v1') ?? '[]'));

test('AI Stickman Generator: describe, edit one thing, regenerate with approval, restore, preview and publish', async ({
  page,
}) => {
  test.setTimeout(slow(240_000));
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
  await page.locator('.ac-sub', { hasText: 'Generator' }).click();

  // Generate from a description.
  await page
    .locator('[data-gen="description"]')
    .fill('A hunched green zombie with a red cape that infects enemies and summons a horde');
  await page.locator('[data-gen="generate"]').click();
  await expect(page.locator('[data-gen="card"]')).toBeVisible();
  await expect(page.locator('[data-gen="card"]')).toContainText('zombie');
  const made = (await fighters(page))[0];
  expect(made.id).toMatch(/^custom-/);
  expect((await abilities(page)).length).toBe(6);
  expect(Object.keys(made.parts)).toContain('cape');
  const arms0 = made.body.arms;
  const ab0 = JSON.stringify((await abilities(page)).map((a: { id: string }) => a));
  await page.screenshot({ path: 'test-results/generator-card.png', fullPage: true });

  // A targeted edit: show the plan, then apply it. Only the arms change.
  await page.locator('[data-gen="instruction"]').fill('make its arms longer');
  await page.locator('[data-gen="review"]').click();
  const plan = page.locator('[data-gen="plan"]');
  await expect(plan).toContainText('arms');
  await expect(plan).toContainText('stays exactly as it is');
  expect((await fighters(page))[0].body.arms).toBe(arms0); // nothing applied yet
  await page.locator('[data-gen="apply"]').click();
  await expect.poll(async () => (await fighters(page))[0].body.arms).toBeGreaterThan(arms0);
  expect(JSON.stringify(await abilities(page))).toBe(ab0);

  // Regenerate the abilities: the live fighter keeps its abilities until the replacement is approved.
  await page.locator('[data-gen="regen-abilities"]').click();
  await expect(page.locator('[data-gen="candidate"]')).toBeVisible();
  expect(JSON.stringify(await abilities(page))).toBe(ab0);
  await page.locator('[data-gen="approve"]').click();
  await expect.poll(async () => JSON.stringify(await abilities(page))).not.toBe(ab0);

  // Restore the version from before.
  await expect(page.locator('[data-gen="version-0"]')).toBeVisible();
  await page.locator('[data-gen="restore-0"]').click();
  await expect.poll(async () => (await fighters(page))[0].body.arms).toBe(arms0);

  // Publish needs an explicit confirmation.
  await page.locator('[data-gen="publish"]').click();
  await expect(page.locator('[data-gen="publish-ask"]')).toBeVisible();
  await page.locator('[data-gen="confirm-publish"]').click();
  await expect(
    page.locator(
      '[data-gen="row-' +
        (await page.evaluate(() => JSON.parse(localStorage.getItem('stickman-arena.generator.v1') ?? '[]')[0].id)) +
        '"]',
    ),
  ).toContainText('PUBLISHED');

  // Preview opens a real test fight against an existing fighter.
  await page.locator('[data-gen="opponent"]').selectOption('inferno');
  await page.locator('[data-gen="preview"]').click();
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
  expect(page.url()).toContain(`character=${made.id}`);
  expect(page.url()).toContain('opponent=inferno');

  // Settings in the test fight has a way back to the creator page it came from (and the title is not where it lands).
  expect(page.url()).toContain('creator');
  await page.locator('.settings-button').click();
  await expect(page.locator('.settings-creator')).toBeVisible();
  await page.locator('.settings-creator').click();
  await expect(page.locator('[data-gen="description"]')).toBeVisible({ timeout: slow(60_000) });
  expect(errors).toEqual([]);
});
