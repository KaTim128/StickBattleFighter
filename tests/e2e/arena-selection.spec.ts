import { expect, type Page, test } from '@playwright/test';
import { slow } from './slow';

/**
 * Arena Selection (owner, 18/12/2026): after a stickman is picked in a single-player mode, every arena is shown as a picture card (the arena
 * itself, no fighters). Picking a card loads that arena. Run on desktop and phone.
 */
async function open(page: Page): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => false });
    sessionStorage.setItem('stickman-arena.no-shell', '1');
    localStorage.setItem('stickman-arena.player-name.v1', 'Katim');
  });
  await page.goto('/?home&mute');
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
  return errors;
}

/** Every card shows a decoded picture and the grid stays inside the screen. */
async function expectCards(page: Page): Promise<void> {
  const cards = page.locator('.fe-arena-card');
  await expect(cards).toHaveCount(4); // the House is admin-only
  await expect(page.locator('.fe-arena-card.has-picture')).toHaveCount(4, { timeout: slow(30_000) });
  const widths = await page
    .locator('.fe-arena-img')
    .evaluateAll((l) => l.map((i) => (i as HTMLImageElement).naturalWidth));
  for (const w of widths) expect(w).toBeGreaterThan(100);
  const vp = page.viewportSize()!;
  for (const box of await cards.evaluateAll((l) => l.map((c) => c.getBoundingClientRect().toJSON()))) {
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(vp.width + 1);
  }
}

test('Open Zone: fighter, then arena picture cards; the card picked is the arena that loads', async ({
  page,
}, testInfo) => {
  test.setTimeout(slow(120_000));
  const errors = await open(page);
  const front = page.locator('.front-end');
  await front.locator('[data-nav="practice"]').click();
  await front.locator('[data-practice="open-zone"]').click();
  await expect(front.locator('[data-screen="select"] [data-arena]')).toHaveCount(0); // no arena dropdown any more
  await front.locator('.fe-enter').click();
  await expect(front.locator('[data-screen="arena"]')).toBeVisible();
  await expectCards(page);
  await page.screenshot({ path: `test-results/arena-select-${testInfo.project.name}.png` });
  await Promise.all([
    page.waitForURL(/scene=tokyo-streets/),
    front.locator('.fe-arena-card[data-arena="tokyo-streets"]').click(),
  ]);
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
  expect(errors).toEqual([]);
});

test('Back from the arena cards returns to the fighter select', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-chromium', 'one run is enough');
  await open(page);
  const front = page.locator('.front-end');
  await front.locator('[data-nav="practice"]').click();
  await front.locator('[data-practice="open-zone"]').click();
  await front.locator('.fe-enter').click();
  await front.locator('[data-screen="arena"] .fe-back').click();
  await expect(front.locator('[data-screen="select"]')).toBeVisible();
});

test('Zombie Survival: the same arena cards (no mode picture among them) and the chosen arena loads', async ({
  page,
}, testInfo) => {
  test.setTimeout(slow(120_000));
  const errors = await open(page);
  const front = page.locator('.front-end');
  await front.locator('[data-nav="modes"]').click();
  await page.locator('[data-gm="more"]').click();
  await front.locator('[data-screen="more"] [data-gm="survival"]').click();
  await front.locator('.fe-survival-go').click();
  await expect(front.locator('[data-screen="arena"]')).toBeVisible();
  await expectCards(page);
  await expect(front.locator('[data-zombie-banner]')).toHaveCount(0); // the Zombie Survival picture is its mode card, not part of the arena choice
  await page.screenshot({ path: `test-results/arena-zombie-${testInfo.project.name}.png` });
  await Promise.all([
    page.waitForURL(/mode=survival.*scene=colosseum|scene=colosseum.*mode=survival/),
    front.locator('.fe-arena-card[data-arena="colosseum"]').click(),
  ]);
  expect(errors).toEqual([]);
});
