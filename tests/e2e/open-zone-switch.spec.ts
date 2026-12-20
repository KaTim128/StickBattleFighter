import { expect, test } from '@playwright/test';
import { slow } from './slow';

/** Open Zone opponent switch (owner, 02/12/2026): an on/off switch in the middle of the top bar, none on the fighter select screen. */
test('Open Zone: the opponent switch sits in the top bar and flips the opponent live; fighter select has no such toggle', async ({
  page,
}, testInfo) => {
  test.setTimeout(slow(120_000));
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => false });
    sessionStorage.setItem('stickman-arena.no-shell', '1');
    localStorage.setItem('stickman-arena.player-name.v1', 'Katim');
    localStorage.setItem('stickman-arena.test-hooks', '1');
  });

  // Fighter select: no opponent toggle any more.
  await page.goto('/?mute');
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
  await page.locator('.front-end [data-nav="practice"]').click();
  await page.locator('.front-end [data-practice="open-zone"]').click();
  await expect(page.locator('.front-end [data-screen="select"]')).toBeVisible();
  await expect(page.locator('.front-end [data-opponent-ai]')).toHaveCount(0);
  await expect(page.locator('.front-end')).not.toContainText('Opponent fights');

  // In the fight: the switch is in the top bar's middle, OFF by default (owner, 04/12/2026), and flips the opponent.
  await page.goto('/?character=inferno&opponent=training-dummy&practice=&play=&mute');
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
  const sw = page.locator('.top-hud .th-centre .th-switch');
  await expect(sw).toBeVisible();
  await expect(sw).toHaveAttribute('aria-checked', 'false');
  const fightBack = (): Promise<boolean> =>
    page.evaluate(
      () =>
        (window as unknown as { __stickmanDebug: { sceneRef: { fightBack: boolean } } }).__stickmanDebug.sceneRef
          .fightBack,
    );
  expect(await fightBack()).toBe(false);
  // Touch-sized, and not overlapping either health bar.
  const box = (await sw.boundingBox())!;
  expect(box.height).toBeGreaterThanOrEqual(26);
  for (const side of ['.th-left', '.th-right']) {
    const b = await page.locator(`.top-hud ${side}`).first().boundingBox();
    if (b) expect(box.x + box.width <= b.x || box.x >= b.x + b.width || box.y >= b.y + b.height).toBe(true);
  }
  await sw.click();
  await expect(sw).toHaveAttribute('aria-checked', 'true');
  expect(await fightBack()).toBe(true);
  await sw.click();
  expect(await fightBack()).toBe(false);

  // Easy to hit (owner, 20/12/2026): it flips the moment a finger lands, even a few pixels outside the drawn switch.
  const cy = box.y + box.height / 2;
  await page.mouse.move(box.x + box.width + 9, cy);
  await page.mouse.down();
  await expect(sw).toHaveAttribute('aria-checked', 'true'); // before the finger lifts
  await page.mouse.up();
  expect(await fightBack()).toBe(true);
  await page.mouse.move(box.x + box.width / 2, box.y - 9);
  await page.mouse.down();
  await page.mouse.up();
  expect(await fightBack()).toBe(false);

  // Not in a tournament match or any other mode.
  await page.goto('/?character=inferno&opponent=shroud&play=&mute');
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
  await expect(page.locator('.top-hud .th-switch')).toHaveCount(0);
  expect(errors).toEqual([]);
  void testInfo;
});
