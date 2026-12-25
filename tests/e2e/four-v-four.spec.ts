import { expect, test } from '@playwright/test';

/** Owner, 17/12/2026: 4 vs 4 Team Battle. The setup screen opens from Other Game Modes, and FIGHT starts a four-a-side match. */
test('4 vs 4: setup screen opens, a slot opens the picker, FIGHT starts eight fighters with a roster strip', async ({
  page,
}) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => false });
    sessionStorage.setItem('stickman-arena.no-shell', '1');
    localStorage.setItem('stickman-arena.player-name.v1', 'Katim');
  });
  await page.goto('/?mute');
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: 60_000 });
  const front = page.locator('.front-end');
  await front.locator('[data-nav="modes"]').click();
  await front.locator('[data-screen="modes"] [data-gm="more"]').click();
  await front.locator('[data-screen="more"] [data-gm="4v4"]').click();
  const setup = page.locator('.fv-screen');
  await expect(setup).toBeVisible();
  await expect(setup.locator('.fv-slot')).toHaveCount(8);
  // Choosing Spectate always sets the difficulty to Expert (owner, 18/12/2026).
  await setup.locator('.fv-mode').click();
  await expect(setup.locator('.fv-opt').nth(1)).toContainText('Expert');
  await setup.locator('.fv-mode').click();
  await setup.locator('.fv-slot').nth(1).click();
  await expect(page.locator('.char-picker:not([hidden])')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.goto(
    '/?mute&mode=4v4&character=inferno&ally=rampage&allies=necro,shroud&opponent=voltar&foe=kurojin&foes=aerion,magix&scene=colosseum&difficulty=easy&play',
  );
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: 60_000 });
  await expect(page.locator('.team-roster .tr-row')).toHaveCount(8);
  // Only your own bar is at the top (owner, 25/12/2026); watching, the two weakest of each team (owner, 26/12/2026). The strips at the sides show everyone.
  const bars = page.locator('.top-hud .th-side:visible');
  await expect(bars).toHaveCount(1);
  await expect(bars.locator('.th-name')).toContainText('Inferno');
  await page.goto(
    '/?mute&mode=4v4&watch&character=inferno&ally=rampage&allies=necro,shroud&opponent=voltar&foe=kurojin&foes=aerion,magix&scene=colosseum&difficulty=easy&play',
  );
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: 60_000 });
  await expect(page.locator('.team-roster .tr-row')).toHaveCount(8);
  await expect(page.locator('.th-timer')).toBeVisible();
  await expect(bars).toHaveCount(4);
  await expect(page.locator('.tr-hp')).toHaveText(Array.from({ length: 8 }, () => /^\d+$/));
  await expect(page.locator('.tr-you')).toHaveCount(0);
  // Nothing at the top runs into anything else.
  const boxes = await page
    .locator('.th-side:visible .th-portrait, .th-side:visible .th-label, .th-timer, .tr-row, .tr-hp')
    .evaluateAll((els) =>
      els.map((e) => {
        const r = e.getBoundingClientRect();
        return { cls: e.className, l: r.left, t: r.top, r: r.right, b: r.bottom };
      }),
    );
  for (const [i, a] of boxes.entries())
    for (const b of boxes.slice(i + 1)) {
      if (a.cls.includes('tr-row') && b.cls === 'tr-hp') continue; // its own number
      const over = a.l < b.r - 1 && b.l < a.r - 1 && a.t < b.b - 1 && b.t < a.b - 1;
      expect(over, `${JSON.stringify(a)} over ${JSON.stringify(b)}`).toBe(false);
    }
  expect(errors).toEqual([]);
});
