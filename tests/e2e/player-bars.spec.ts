import { expect, test } from '@playwright/test';
import { slow } from './slow';

/** 4 vs 4 (owner, 25/12/2026): two to four real players share the top of the screen with bars of one width, and nothing meets anything else. */
test('the bars of the real players are evenly sized and clear of each other as players come and go', async ({
  page,
}) => {
  test.setTimeout(slow(150_000));
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => false });
    sessionStorage.setItem('stickman-arena.no-shell', '1');
    localStorage.setItem('stickman-arena.player-name.v1', 'Katim');
    localStorage.setItem('stickman-arena.test-hooks', '1');
  });
  await page.goto(
    '/?mute&mode=4v4&character=inferno&ally=riftwalker&allies=prismor,aerion&opponent=voltar&foe=necro&foes=geargrind,psion&scene=colosseum&difficulty=easy&play',
  );
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
  const bars = page.locator('.top-hud .th-side:visible');
  for (const size of [
    { width: 667, height: 375 },
    { width: 1280, height: 720 },
  ]) {
    await page.setViewportSize(size);
    // The other places a real player holds: joined, joined, one gone, everyone gone.
    for (const places of [[4], [1, 4], [1, 4, 5], [4, 5], []]) {
      await page.evaluate((held) => {
        type Scene = { seatFighters(): object[]; humanOf?: (f: object) => object | null; topHud: unknown };
        const scene = (window as unknown as { __stickmanDebug: { sceneRef: Scene } }).__stickmanDebug.sceneRef;
        const read = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(scene), 'topHud')!.get!;
        Object.defineProperty(scene, 'topHud', {
          configurable: true,
          get(this: Scene) {
            this.humanOf = (f) => (held.includes(this.seatFighters().indexOf(f)) ? {} : null);
            const state = read.call(this);
            delete this.humanOf;
            return state;
          },
        });
      }, places);
      await expect(bars).toHaveCount(places.length + 1);
      const found = await page.evaluate(() => {
        const seen = (s: string): HTMLElement[] =>
          [...document.querySelectorAll<HTMLElement>(s)].filter((e) => e.getClientRects().length > 0);
        const widths = seen('.top-hud .th-side').map((e) => e.getBoundingClientRect().width);
        const parts = seen(
          '.top-hud .th-portrait, .top-hud .th-name, .top-hud .th-hpnum, .top-hud .th-hp, .th-timer, .settings-button, .ability-info-button, .tr-col',
        );
        const met: string[] = [];
        parts.forEach((a, i) => {
          for (const b of parts.slice(i + 1)) {
            const [p, q] = [a.getBoundingClientRect(), b.getBoundingClientRect()];
            const across = Math.min(p.right, q.right) - Math.max(p.left, q.left);
            const down = Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top);
            if (across > 1 && down > 1) met.push(`${a.className} and ${b.className}`);
          }
        });
        return { spread: Math.max(...widths) - Math.min(...widths), met };
      });
      expect(found.met, `${size.width} wide, ${places.length + 1} players`).toEqual([]);
      expect(found.spread).toBeLessThan(1.5);
    }
  }
});
