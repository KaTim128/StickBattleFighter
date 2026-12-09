import { expect, type Page, test } from '@playwright/test';
import { slow } from './slow';

/**
 * Gameplay buttons and the floating joystick (owner, 01/12/2026): every button answers a mouse click on desktop and a finger on a phone, the
 * joystick appears under the finger anywhere on the left half and goes away on release, and a finger on the stick never blocks a button.
 */
interface Hook {
  player: { ability: string | null; attack: string | null; x: number; y: number };
  fillMeter(): void;
}
type DebugWindow = Window & { __stickmanDebug?: Hook };
const hook = (page: Page) => page.evaluate(() => (window as DebugWindow).__stickmanDebug!.player);

async function open(page: Page, errors: string[]) {
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto('/?mute&scene=training-yard&playerAt=14,13&character=inferno');
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(30_000) });
}

test('desktop: clicking an ability slot on the bar casts it, like its key', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-chromium', 'mouse');
  const errors: string[] = [];
  await open(page, errors);
  await expect(page.locator('.ability-slot[data-slot="a1"]')).toBeVisible();
  await page.locator('.ability-slot[data-slot="a1"]').click();
  await expect.poll(async () => (await hook(page)).ability, { timeout: slow(5000) }).toBe('fireball');
  expect(errors).toEqual([]);
});

test('phone: the joystick appears under a finger on the left half, kept on screen, moves the fighter and disappears on release', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile-chromium', 'touch');
  const errors: string[] = [];
  await open(page, errors);
  const cdp = await page.context().newCDPSession(page);
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', x: number, y: number, id = 1) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id }] });
  const size = page.viewportSize()!;
  const before = await hook(page);
  // A touch right at the left edge: the ring is drawn fully on screen.
  await touch('touchStart', 3, size.height / 2);
  await expect(page.locator('.joystick')).toBeVisible();
  const ring = await page.locator('.joystick').boundingBox();
  expect(ring!.x).toBeGreaterThanOrEqual(0);
  expect(ring!.y).toBeGreaterThanOrEqual(0);
  for (let i = 1; i <= 10; i++) {
    await touch('touchMove', 3 + i * 14, size.height / 2);
    await page.waitForTimeout(40);
  }
  await page.waitForTimeout(800);
  const moved = await hook(page);
  expect(Math.hypot(moved.x - before.x, moved.y - before.y)).toBeGreaterThan(0.3);
  // A second finger taps a button while the stick is held: the button answers and the stick keeps working.
  const ability = page.locator('.ability-button[data-slot="a1"]');
  const box = (await ability.boundingBox())!;
  // (CDP ends every finger at once on touchEnd, so the stick finger is re-sent in the same event as the second finger.)
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [
      { x: 3 + 10 * 14, y: size.height / 2, id: 1 },
      { x: box.x + box.width / 2, y: box.y + box.height / 2, id: 2 },
    ],
  });
  await page.waitForTimeout(80);
  await expect.poll(async () => (await hook(page)).ability, { timeout: slow(5000) }).toBe('fireball');
  await touch('touchEnd', 0, 0);
  await expect(page.locator('.joystick')).toBeHidden();
  expect(errors).toEqual([]);
});

test('phone: every gameplay button is the topmost element at its centre (nothing covers it)', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile-chromium', 'touch');
  const errors: string[] = [];
  await open(page, errors);
  await page.touchscreen.tap(60, 200); // the first touch shows the controls
  await expect(page.locator('.touch-controls')).toBeVisible();
  const covered = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('.touch-controls button')]
      .filter((b) => getComputedStyle(b).display !== 'none')
      .map((b) => {
        const r = b.getBoundingClientRect();
        const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
        return top === b || b.contains(top)
          ? null
          : `${b.getAttribute('aria-label')} is covered by ${(top as HTMLElement | null)?.className ?? 'nothing'}`;
      })
      .filter(Boolean),
  );
  expect(covered).toEqual([]);
  expect(errors).toEqual([]);
});

test('phone: the controls are there from the start, and a tap on the ability-info button never hides or blocks them', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile-chromium', 'touch');
  const errors: string[] = [];
  await open(page, errors);
  await expect(page.locator('.touch-controls')).toBeVisible(); // before any touch
  await expect(page.locator('.melee-button')).toBeVisible();
  await page.locator('.ability-info-button').tap(); // this button stops the event from reaching the page
  await expect(page.locator('.touch-controls')).toBeVisible();
  await expect(page.locator('.melee-button')).toBeVisible();
  expect(errors).toEqual([]);
});
