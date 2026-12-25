import { expect, test } from '@playwright/test';

/** Owner, 25/12/2026: small lines at the edges with every effect and its time; the one that ends soonest on top, and when one is over the others move up. */
test('effects are listed under each other with their time, close up when one ends, and never cover a control', async ({
  page,
}) => {
  test.setTimeout(180_000);
  await page.addInitScript(() => {
    sessionStorage.setItem('stickman-arena.no-shell', '1');
    localStorage.setItem('stickman-arena.player-name.v1', 'Katim');
    localStorage.setItem('stickman-arena.test-hooks', '1');
  });
  await page.goto('/?mute&play&scene=colosseum&character=voltar&opponent=training-dummy');
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: 60_000 });
  type Hooked = {
    dummyFighter: {
      combatant: {
        mute(s: number): void;
        slow(s: number, k: number): void;
        bind(s: number): void;
        status: { clear(id: string): void; toxicity: { apply(n: number): void } };
      };
    };
  };
  await page.evaluate(() => {
    const c = (window as unknown as { __stickmanDebug: { sceneRef: Hooked } }).__stickmanDebug.sceneRef.dummyFighter
      .combatant;
    c.status.toxicity.apply(3);
    c.slow(400, 0.9);
    c.mute(300);
  });
  const rows = page.locator('.fx-right .fx-row:not(.fx-out)');
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(0)).toContainText('Muted');
  await expect(rows.nth(1)).toContainText('Slowed');
  await expect(rows.nth(2)).toContainText('×3');
  await expect(rows.nth(2)).toContainText('∞');
  await expect(page.locator('.fx-left .fx-row')).toHaveCount(0);
  const top = (await rows.nth(0).boundingBox())!.y;
  const clear = await page.evaluate(() => {
    const r = document.querySelector('.fx-right')!.getBoundingClientRect();
    const all = [...document.querySelectorAll<HTMLElement>('button, .joystick')].filter((b) => b.offsetWidth > 0);
    return all
      .filter((b) => !b.closest('.front-end'))
      .map((b) => b.getBoundingClientRect())
      .every((b) => b.right <= r.left || b.left >= r.right || b.bottom <= r.top || b.top >= r.bottom);
  });
  expect(clear).toBe(true);
  await page.evaluate(() => {
    (
      window as unknown as { __stickmanDebug: { sceneRef: Hooked } }
    ).__stickmanDebug.sceneRef.dummyFighter.combatant.status.clear('mute');
  });
  await expect(rows).toHaveCount(2);
  await expect(page.locator('.fx-out')).toHaveCount(0);
  await expect(rows.nth(0)).toContainText('Slowed');
  await expect.poll(async () => (await rows.nth(0).boundingBox())!.y).toBeCloseTo(top, 0);
});
