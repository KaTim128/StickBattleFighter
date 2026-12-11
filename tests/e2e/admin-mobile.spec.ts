import { expect, type Page, test } from '@playwright/test';
import { asAdmin } from './front';
import { slow } from './slow';

/**
 * The Admin Console on a phone (owner, 03/12/2026: "arranged better, right now it looks cramped"): a full-screen sheet, one scrolling page, 44 px touch
 * targets and nothing running off the side, in landscape (tabs as a column) and portrait (tabs as one scrolling row).
 */
const SIZES = [
  { name: 'phone landscape', width: 844, height: 390 },
  { name: 'phone portrait', width: 390, height: 844 },
];
/** Every screen of the Control Centre: a workspace on the rail, then a pane chip where it has several. */
const STEPS: readonly (readonly [string, string?, string?])[] = [
  ['Dashboard'],
  ['Game Configuration', 'Characters and roster'],
  ['Game Configuration', 'Character statistics', 'Clash ranking'],
  ['Game Configuration', 'Characters and roster', 'Presets'],
  ['Game Configuration', 'Abilities and ultimates'],
  ['Game Configuration', 'Combat and fighting', 'Game-wide rules'],
  ['Game Configuration', 'Game modes', 'Match rules'],
  ['Lore Management'],
  ['Pictures and Sounds', 'Pictures'],
  ['Publishing Centre', 'Game configuration'],
  ['Publishing Centre', 'Lore'],
];

async function openConsole(page: Page): Promise<void> {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => false });
    sessionStorage.setItem('stickman-arena.no-shell', '1');
  });
  await asAdmin(page);
  await page.goto('/?mute');
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
  await page.locator('[data-nav="admin-console"]').dispatchEvent('click'); // portrait puts the title menu off screen
  await expect(page.locator('.admin-console')).toBeVisible();
}

for (const size of SIZES) {
  test(`admin console fits ${size.name}: full screen, big touch targets, no sideways overflow on any tab`, async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop-chromium', 'one run is enough');
    test.setTimeout(slow(120_000));
    await page.setViewportSize({ width: size.width, height: size.height });
    await openConsole(page);
    const box = (await page.locator('.admin-console').boundingBox())!;
    expect(Math.round(box.x)).toBe(0);
    expect(Math.round(box.y)).toBe(0);
    expect(Math.round(box.width)).toBe(size.width);
    expect(Math.round(box.height)).toBe(size.height);
    // The close button is a real touch target and inside the screen.
    const close = (await page.locator('.ac-close').boundingBox())!;
    expect(close.width).toBeGreaterThanOrEqual(44);
    expect(close.height).toBeGreaterThanOrEqual(44);
    expect(close.x + close.width).toBeLessThanOrEqual(size.width);
    // (The cooldown and damage labels on an ability card are read-only facts, not controls, so they are not tap targets.)
    for (const [space, pane, view] of STEPS) {
      const tab = [space, pane, view].filter(Boolean).join(' › ');
      await page.locator('.ac-tab', { hasText: space }).scrollIntoViewIfNeeded();
      await page.locator('.ac-tab', { hasText: space }).click();
      if (pane) {
        await page.locator('.ac-sub', { hasText: pane }).scrollIntoViewIfNeeded();
        await page.locator('.ac-sub', { hasText: pane }).click();
      }
      if (view) await page.locator('.ac-view', { hasText: view }).click();
      const sizes = await page.evaluate(() => {
        const out: { what: string; h: number }[] = [];
        for (const e of document.querySelectorAll<HTMLElement>(
          '.ac-tab, .ac-sub, .ac-btn, .ac-chip:not(.ac-facts .ac-chip), .ac-input',
        ))
          if (e.offsetParent !== null) out.push({ what: e.className, h: e.getBoundingClientRect().height });
        const c = document.querySelector<HTMLElement>('.admin-console')!;
        const b = document.querySelector<HTMLElement>('.ac-body')!;
        return { controls: out, console: c.scrollWidth - c.clientWidth, body: b.scrollWidth - b.clientWidth };
      });
      expect(sizes.console, `${tab}: the sheet scrolls sideways`).toBeLessThanOrEqual(1);
      expect(sizes.body, `${tab}: the page scrolls sideways`).toBeLessThanOrEqual(1);
      for (const c of sizes.controls) expect(c.h, `${tab}: ${c.what} is too small to tap`).toBeGreaterThanOrEqual(43.5);
    }
    // The page scrolls inside the body (one scroll area), and Close works.
    await page.locator('.ac-tab', { hasText: 'Game Configuration' }).click();
    await page.locator('.ac-sub', { hasText: 'Combat and fighting' }).click();
    // Game Configuration keeps its page list and Previous / Next bar in place on tall screens, so the page itself (its stage) is the one scroll area there; on short screens the whole workspace (`.ac-main`) scrolls as one page.
    expect(
      await page.evaluate(() => {
        const scrolls = (e: Element | null) => !!e && e.scrollHeight > e.clientHeight;
        return (
          scrolls(document.querySelector('.ac-main')) ||
          scrolls(document.querySelector('.ac-body')) ||
          scrolls(document.querySelector('.cm-stage'))
        );
      }),
    ).toBe(true);
    await page.locator('.ac-close').click();
    await expect(page.locator('.admin-console')).toBeHidden();
  });
}

test('the open page keeps its orange selected look even while the pointer rests on it (hover must not beat it)', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-chromium', 'one run is enough');
  test.setTimeout(slow(90_000));
  await page.setViewportSize({ width: 805, height: 360 });
  await openConsole(page);
  await page.locator('.ac-tab', { hasText: 'Game Configuration' }).click();
  const view = page.locator('.ac-view.on').first();
  await view.hover();
  const bg = await view.evaluate((e) => getComputedStyle(e).backgroundColor);
  expect(bg).toBe('rgb(255, 138, 61)'); // orange, not the grey hover tint that left dark text on dark grey
});
