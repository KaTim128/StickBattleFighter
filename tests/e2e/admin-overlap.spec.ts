import { expect, type Page, test } from '@playwright/test';
import { asAdmin } from './front';
import { slow } from './slow';

/**
 * Admin Console: nothing paints over anything else (owner, 08/12/2026, screenshots of text running over the publish note, the token field and the
 * button). Root cause was a shrinkable `.ac-scroll` whose rows overflowed onto its siblings. For every screen of the Control Centre, on a desktop,
 * two landscape phones and a portrait phone:
 *  - the visible children of `.ac-body` never intersect one another, and
 *  - none of them lets its content overflow its own box unless it scrolls.
 */
const SIZES = [
  { name: 'desktop', width: 1280, height: 720 },
  { name: 'phone landscape 805x360', width: 805, height: 360 },
  { name: 'phone landscape 667x375', width: 667, height: 375 },
  { name: 'phone portrait', width: 390, height: 844 },
];
const STEPS: readonly (readonly [string, string?])[] = [
  ['Dashboard'],
  ['Stickman Management'],
  ['Stats and Balancing', 'Clash Ranking'],
  ['Stickman Management', 'Preset Management'],
  ['Game Configuration'],
  ['Lore & Content'],
  ['Admin Tools'],
  ['Admin Tools', 'Version History'],
];

async function openConsole(page: Page): Promise<void> {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => false });
    sessionStorage.setItem('stickman-arena.no-shell', '1');
  });
  await asAdmin(page);
  await page.goto('/?mute');
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
  await page.locator('[data-nav="admin-console"]').dispatchEvent('click');
  await expect(page.locator('.admin-console')).toBeVisible();
}

for (const size of SIZES) {
  test(`admin console ${size.name}: no box paints over another on any screen`, async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop-chromium', 'one run is enough');
    test.setTimeout(slow(120_000));
    await page.setViewportSize({ width: size.width, height: size.height });
    await openConsole(page);
    for (const [space, pane] of STEPS) {
      const tab = pane ? `${space} › ${pane}` : space;
      await page.locator('.ac-tab', { hasText: space }).scrollIntoViewIfNeeded();
      await page.locator('.ac-tab', { hasText: space }).click();
      if (pane) await page.locator('.ac-chip', { hasText: pane }).click();
      if (space === 'Lore & Content') await page.locator('.ac-body summary').first().click();
      const found = await page.evaluate(() => {
        const kids = [...document.querySelectorAll<HTMLElement>('.ac-body > *')].filter((e) => e.offsetParent !== null);
        const rects = kids.map((e) => ({ name: e.className || e.tagName, r: e.getBoundingClientRect() }));
        const problems: string[] = [];
        for (let i = 0; i < rects.length; i++) {
          for (let j = i + 1; j < rects.length; j++) {
            const a = rects[i]!.r;
            const b = rects[j]!.r;
            const w = Math.min(a.right, b.right) - Math.max(a.left, b.left);
            const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
            if (w > 1 && h > 1)
              problems.push(`${rects[i]!.name} overlaps ${rects[j]!.name} by ${Math.round(w)}x${Math.round(h)} px`);
          }
        }
        for (const e of kids) {
          const scrolls = ['auto', 'scroll'].includes(getComputedStyle(e).overflowY);
          if (!scrolls && e.scrollHeight > e.clientHeight + 1)
            problems.push(
              `${e.className || e.tagName} content (${e.scrollHeight}) overflows its box (${e.clientHeight})`,
            );
        }
        return problems;
      });
      expect(found, `${tab} at ${size.name}`).toEqual([]);
    }
  });
}
