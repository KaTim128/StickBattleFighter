import { expect, type Page, test } from '@playwright/test';
import { slow, snap } from './slow';

/**
 * Vesper's bat form on the real controls (Addendum 3.4): only the two bat abilities stay active, every other button stays in place but is greyed out
 * and empty and refuses input, and the normal buttons come straight back when the flight ends.
 */
interface Hook {
  player: { ability: string | null };
}
type DebugWindow = Window & { __stickmanDebug?: Hook };
const cast = (page: Page) => page.evaluate(() => (window as DebugWindow).__stickmanDebug!.player.ability);

test('bat form: other buttons are visible, empty and disabled; the two bat abilities answer; everything returns after', async ({
  page,
}, testInfo) => {
  test.setTimeout(slow(90_000));
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto('/?mute&scene=training-yard&playerAt=14,13&character=vesper&fightback=0');
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(30_000) });
  const touch = testInfo.project.name === 'mobile-chromium';
  const sel = (slot: string) => (touch ? `.ability-button[data-slot="${slot}"]` : `.ability-slot[data-slot="${slot}"]`);
  const press = async (slot: string) => {
    // force: Playwright otherwise WAITS for an aria-disabled button to become enabled, so a press made while the bat form is running would block
    // until the form ended and the test would never see it (this is what made the test fail on the slow CI runners).
    if (touch) await page.locator(sel(slot)).tap({ force: true });
    else await page.locator(sel(slot)).click({ force: true });
  };
  // Turn into a bat (the countdown holds the first seconds, so keep trying until it takes).
  let presses = 0;
  const timeline: string[] = [];
  try {
    await expect
      .poll(
        async () => {
          const isBat = (): Promise<boolean> =>
            page.locator(sel('a4')).evaluate((el) => el.classList.contains('disabled'));
          if (await isBat()) return true;
          presses++;
          await press('a3');
          await page.waitForTimeout(200); // the buttons redraw on the next frame
          const state = await page.evaluate(() => {
            const slots = (
              window as unknown as {
                __stickmanDebug?: {
                  abilities?: { slots: { slot: string; cooldownS: number; disabled: boolean; label: string }[] };
                };
              }
            ).__stickmanDebug?.abilities?.slots;
            return (slots ?? [])
              .map((x) => `${x.slot}:${x.label}:${x.cooldownS.toFixed(1)}:${x.disabled ? 'D' : '-'}`)
              .join(' ');
          });
          if (timeline[timeline.length - 1] !== state) timeline.push(`#${presses} ${state}`);
          return isBat();
        },
        { timeout: slow(45_000), intervals: [500] },
      )
      .toBe(true);
  } catch (e) {
    // What the page looked like when it never turned into a bat (the CI runners cannot show us a screen).
    const seen = await page.evaluate((s3) => {
      const dbg = (window as unknown as { __stickmanDebug?: Record<string, unknown> }).__stickmanDebug;
      const a3 = document.querySelector(s3);
      return {
        abilities: dbg?.abilities,
        scene: dbg?.scene,
        frames: dbg?.framesRendered,
        a3Class: a3?.className,
        a3Label: a3?.getAttribute('aria-label'),
        top: a3
          ? document.elementFromPoint(a3.getBoundingClientRect().x + 5, a3.getBoundingClientRect().y + 5)?.className
          : null,
      };
    }, sel('a3'));
    console.log(
      `VESPER-DIAG presses=${presses} ${JSON.stringify(seen).slice(-300)}\nVESPER-TIMELINE ${timeline.slice(0, 40).join(' || ')}`,
    );
    throw e;
  }
  for (const slot of ['a3', 'a4', 'ult']) {
    const el = page.locator(sel(slot));
    await expect(el).toBeVisible(); // never hidden or moved
    await expect(el).toHaveClass(/disabled/);
    await expect(el).toHaveAttribute('aria-disabled', 'true');
    for (const text of await el.locator('*:visible').allTextContents()) expect(text.trim()).toBe(''); // no name, label or cost showing (the key label is hidden)
    expect(await el.locator('svg').count()).toBe(0); // and no icon
  }
  if (touch) {
    await expect(page.locator('.melee-button')).toHaveClass(/disabled/);
    await expect(page.locator('.heavy-button')).toHaveClass(/disabled/);
  }
  await expect(page.locator(sel('a1'))).not.toHaveClass(/disabled/);
  await expect(page.locator(sel('a2'))).not.toHaveClass(/disabled/);
  await expect(page.locator(sel('a1'))).toHaveAttribute('aria-label', 'Echolocation');
  await expect(page.locator(sel('a2'))).toHaveAttribute('aria-label', 'Blood Sucker');
  await snap(page, { path: `test-results/vesper-bat-${testInfo.project.name}.png` });
  // A press that reaches a disabled button anyway (events fired straight at it, past the CSS) does nothing at all: the gameplay layer refuses it.
  for (const slot of ['ult', 'a4', 'a3']) {
    await page.locator(sel(slot)).dispatchEvent('pointerdown', {
      pointerType: touch ? 'touch' : 'mouse',
      pointerId: 7,
      isPrimary: true,
      bubbles: true,
    });
  }
  await page.waitForTimeout(300);
  expect(await cast(page)).toBeNull(); // nothing was cast by those presses
  // After the 6 seconds everything is back at once.
  await expect(page.locator(sel('a4'))).not.toHaveClass(/disabled/, { timeout: slow(9000) });
  await expect(page.locator(sel('a1'))).toHaveAttribute('aria-label', 'Nightwing Volley');
  expect((await page.locator(sel('a4')).innerHTML()).length).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});
