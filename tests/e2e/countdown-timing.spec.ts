import { expect, test } from '@playwright/test';
import { slow } from './slow';

/**
 * The 3, 2, 1, FIGHT countdown keeps equal one-second steps (owner, 14/12/2026). Root cause of the uneven counts: every fighter portrait was read back from
 * the GPU in one idle job that fired mid-countdown and froze the page for about a second, stretching one count to twice the others. That job now waits for
 * the countdown to end; this checks the real timing of the words on screen.
 */
test('3, 2, 1 and FIGHT are shown one second apart with no stall between them', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-chromium', 'timing is the same code on every device');
  test.setTimeout(slow(90_000));
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  // The countdown runs on simulation steps, which fall behind the clock below 12 drawn frames a second. A CI runner has no graphics card, so the window is
  // kept small enough for it to stay above that; what is checked (equal steps, no stall) does not depend on the window.
  await page.setViewportSize({ width: 640, height: 360 });
  await page.addInitScript(() => {
    const w = window as unknown as { __words: [number, string][] };
    w.__words = [];
    const start = () => {
      const root = document.querySelector('.fight-intro');
      if (!root) return void requestAnimationFrame(start);
      let last = '';
      new MutationObserver(() => {
        const word = root.className.includes('fi-fight')
          ? 'FIGHT'
          : (root.querySelector('.fi-face-num')?.textContent ?? '');
        const key = root.className.includes('fi-count') || root.className.includes('fi-fight') ? word : '';
        if (key && key !== last) {
          last = key;
          w.__words.push([performance.now(), key]);
        }
      }).observe(root, { attributes: true, subtree: true, childList: true, characterData: true });
    };
    document.addEventListener('DOMContentLoaded', start);
  });
  await page.goto('/?mute&scene=training-yard&character=quarrion&opponent=training-dummy&intro');
  await page.waitForFunction(() => (window as unknown as { __words: unknown[] }).__words.length >= 4, null, {
    timeout: slow(30_000),
  });
  const words = await page.evaluate(() => (window as unknown as { __words: [number, string][] }).__words);
  expect(words.map((x) => x[1])).toEqual(['3', '2', '1', 'FIGHT']);
  const gaps = [1, 2, 3].map((i) => words[i]![0] - words[i - 1]![0]);
  const seen = `gaps ${gaps.map((g) => g.toFixed(0)).join(', ')} ms; frames drawn ${await page.evaluate(
    () => (window as unknown as { __stickmanDebug?: { arenaFramesDrawn: number } }).__stickmanDebug?.arenaFramesDrawn,
  )}`;
  for (const g of gaps) expect(Math.abs(g - 1000), seen).toBeLessThan(200);
  expect(errors).toEqual([]);
});
