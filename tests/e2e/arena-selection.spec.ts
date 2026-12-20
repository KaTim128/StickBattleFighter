import { expect, type Locator, type Page, test } from '@playwright/test';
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
  // The House is admin-only; every other arena (Tokyo Streets joined the four, 18/12/2026) shows a picture.
  await expect.poll(async () => cards.count()).toBeGreaterThanOrEqual(5);
  const total = await cards.count();
  await expect(page.locator('.fe-arena-card.has-picture')).toHaveCount(total, { timeout: slow(30_000) });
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
    pickArena(page, front.locator('.fe-arena-card[data-arena="tokyo-streets"]')),
  ]);
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
  expect(errors).toEqual([]);
});

test('an arena card only highlights it; only Select confirms, and the highlight can change first', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-chromium', 'one run is enough');
  test.setTimeout(slow(120_000));
  await open(page);
  const front = page.locator('.front-end');
  await front.locator('[data-nav="practice"]').click();
  await front.locator('[data-practice="open-zone"]').click();
  await front.locator('.fe-enter').click();
  await expect(front.locator('[data-screen="arena"]')).toBeVisible();
  const first = front.locator('.fe-arena-card').first();
  const second = front.locator('.fe-arena-card').nth(1);
  await second.click();
  await expect(second).toHaveClass(/selected/);
  await first.click();
  await expect(first).toHaveClass(/selected/);
  await expect(second).not.toHaveClass(/selected/);
  await page.waitForTimeout(400);
  expect(page.url()).not.toContain('scene='); // nothing started
  await expect(front.locator('[data-screen="arena"]')).toBeVisible();
  await Promise.all([page.waitForURL(/scene=/), front.locator('.fe-arena-select').click()]);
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
    pickArena(page, front.locator('.fe-arena-card[data-arena="colosseum"]')),
  ]);
  expect(errors).toEqual([]);
});

/** An arena card only highlights; the Select button confirms (owner, 20/12/2026). */
async function pickArena(page: Page, card: Locator): Promise<void> {
  await card.click();
  await expect(card).toHaveClass(/selected/);
  await page.locator('.fe-arena-select').click();
}

/** The page's own counters (test hooks): arena pictures drawn on this page and those read from the picture cache. */
function pictureCounts(page: Page): Promise<{ drawn: number; cached: number }> {
  return page.evaluate(() => {
    const t = (
      window as unknown as {
        __stickmanDebug?: { timings: { arenaPicturesDrawn?: number; arenaPicturesCached?: number } };
      }
    ).__stickmanDebug?.timings;
    return { drawn: t?.arenaPicturesDrawn ?? 0, cached: t?.arenaPicturesCached ?? 0 };
  });
}

test('faster selection screens: the Arena screen opens at once, and a later visit reuses the kept pictures (owner, 20/12/2026)', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-chromium', 'one run is enough');
  test.setTimeout(slow(180_000));
  await page.addInitScript(() => localStorage.setItem('stickman-arena.test-hooks', '1'));
  const errors = await open(page);
  const front = page.locator('.front-end');
  await front.locator('[data-nav="practice"]').click();
  await front.locator('[data-practice="open-zone"]').click();
  await expect(front.locator('[data-screen="select"]')).toBeVisible();
  // Before: all six arenas were drawn in one go as the Arena screen opened, freezing the page for about 4 s here. Now the screen answers at once.
  const started = Date.now();
  await front.locator('.fe-enter').click();
  await expect(front.locator('[data-screen="arena"]')).toBeVisible();
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  expect(Date.now() - started).toBeLessThan(slow(2_000));
  await expectCards(page);
  const first = await pictureCounts(page);
  expect(first.drawn + first.cached).toBe((await front.locator('.fe-arena-card').count()) + 1); // + the House, admin-only, drawn all the same
  // A second visit (a new page load) shows every picture from the cache and draws none.
  await page.reload();
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
  await front.locator('[data-nav="practice"]').click();
  await front.locator('[data-practice="open-zone"]').click();
  await front.locator('.fe-enter').click();
  await expect(front.locator('[data-screen="arena"]')).toBeVisible();
  await expectCards(page);
  expect(await pictureCounts(page)).toEqual({ drawn: 0, cached: first.drawn + first.cached });
  expect(errors).toEqual([]);
});
