import { expect, test } from '@playwright/test';

/** Owner, 25/12/2026: a phone short of memory takes the graphics away in a fight. When they are back the floor must be too; it used to stay black. */
test('the whole arena is drawn again after the graphics were lost in a fight', async ({ page }) => {
  test.setTimeout(180_000);
  await page.addInitScript(() => {
    sessionStorage.setItem('stickman-arena.no-shell', '1');
    localStorage.setItem('stickman-arena.player-name.v1', 'Katim');
  });
  await page.goto('/?mute&play&scene=ruined-city&character=voltar&opponent=training-dummy');
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: 60_000 });
  type Debug = { arenaFramesDrawn: number; readPixel(x: number, y: number): number[] };
  const drawn = () =>
    page.evaluate(() => (window as unknown as { __stickmanDebug: Debug }).__stickmanDebug.arenaFramesDrawn);
  const light = () =>
    page.evaluate(() => {
      const d = (window as unknown as { __stickmanDebug: Debug }).__stickmanDebug;
      const spots = [0.2, 0.35, 0.5, 0.65, 0.8].flatMap((x) => [0.4, 0.55, 0.7].map((y) => d.readPixel(x, y)));
      return spots.reduce((s, p) => s + (p[0]! + p[1]! + p[2]!) / 3, 0) / spots.length;
    });
  await expect.poll(drawn, { timeout: 30_000 }).toBeGreaterThan(5);
  const before = await light();
  expect(before).toBeGreaterThan(40);
  await page.evaluate(() => {
    const gl = document.querySelector<HTMLCanvasElement>('#app canvas')!.getContext('webgl2')!;
    const ext = gl.getExtension('WEBGL_lose_context')!;
    ext.loseContext();
    setTimeout(() => ext.restoreContext(), 300);
  });
  await page.waitForTimeout(800);
  const at = await drawn();
  await expect.poll(drawn, { timeout: 30_000 }).toBeGreaterThan(at + 3);
  expect(await light()).toBeGreaterThan(before * 0.7);
});
