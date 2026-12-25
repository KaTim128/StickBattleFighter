import { expect, type Page, test } from '@playwright/test';
import { slow } from './slow';

/** Open Zone, Customize Abilities, the health bar labels and the steady picture (owner, 25/12/2026). */
const start = async (page: Page, url: string): Promise<void> => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => false });
    sessionStorage.setItem('stickman-arena.no-shell', '1');
    localStorage.setItem('stickman-arena.player-name.v1', 'A rather long name');
    localStorage.setItem('stickman-arena.test-hooks', '1');
  });
  await page.goto(url);
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
};
const kit = (page: Page): Promise<string[]> =>
  page.evaluate(() => {
    const a = (
      window as unknown as {
        __stickmanDebug: { sceneRef: { playerFighter: { def: { abilities: Record<string, { id: string }> } } } };
      }
    ).__stickmanDebug.sceneRef.playerFighter.def.abilities;
    return ['a1', 'a2', 'a3', 'a4', 'a5', 'ult'].map((s) => a[s]!.id);
  });

test('the abilities chosen on fighter select go into the fight, and can be changed again there', async ({ page }) => {
  test.setTimeout(slow(150_000));
  await start(page, '/?mute');
  await page.locator('.front-end [data-nav="practice"]').click();
  await page.locator('.front-end [data-practice="open-zone"]').click();
  await page.locator('.fe-customize').click();
  const editor = page.locator('.loadout-editor');
  await expect(editor).toBeVisible();
  await expect(editor.locator('.lo-slot')).toHaveCount(6); // four buttons, the reserve and the ultimate
  const first = await editor.locator('[data-place="0"]').getAttribute('data-ability');
  const reserve = await editor.locator('[data-place="4"]').getAttribute('data-ability');
  await editor.locator('[data-place="0"]').click();
  await editor.locator('[data-place="4"]').click();
  await editor.locator('.lo-done').click();
  await expect(editor).toBeHidden();
  // Opened again it shows what was kept; Cancel changes nothing.
  await page.locator('.fe-customize').click();
  await expect(editor.locator('[data-place="0"]')).toHaveAttribute('data-ability', reserve!);
  await editor.locator('.lo-reset').click();
  await expect(editor.locator('[data-place="0"]')).toHaveAttribute('data-ability', first!);
  await editor.locator('.cp-cancel').click();

  await page.goto('/?opponent=training-dummy&character=inferno&practice=&play=&mute');
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
  const before = await kit(page);
  await page.locator('.settings-button').click();
  await page.locator('.settings-customize').click();
  await editor.locator('[data-place="1"]').click();
  await editor.locator('[data-place="4"]').click();
  await editor.locator('.lo-done').click();
  await expect.poll(() => kit(page)).toEqual([before[0], before[4], before[2], before[3], before[1], before[5]]);
});

test('names and health numbers never meet, in any size of window or number of fighters', async ({ page }) => {
  test.setTimeout(slow(150_000));
  for (const url of [
    '/?opponent=training-dummy&character=inferno&practice=&play=&mute',
    '/?mode=4v4&character=inferno&opponent=voltar&ally=riftwalker&foe=dr-puncture&allies=prismor,aerion&foes=geargrind,psion&play=&mute',
  ]) {
    await start(page, url);
    for (const size of [
      { width: 667, height: 375 },
      { width: 844, height: 390 },
      { width: 1024, height: 768 },
      { width: 1280, height: 720 },
    ]) {
      await page.setViewportSize(size);
      const met = await page.locator('.th-label').evaluateAll((labels) =>
        labels
          .filter((l) => {
            const [a, b] = ['.th-name', '.th-hpnum'].map((s) => l.querySelector(s)!.getBoundingClientRect());
            return a!.width > 0 && b!.width > 0 && Math.min(a!.right, b!.right) - Math.max(a!.left, b!.left) > 0.5;
          })
          .map((l) => l.textContent),
      );
      expect(met, `${size.width}x${size.height}`).toEqual([]);
    }
  }
});

test('changing how sharp the picture is never leaves an empty canvas on the screen', async ({ page }) => {
  test.setTimeout(slow(120_000));
  await page.addInitScript(() => {
    // The canvas empties when its size is set. By the end of that same frame something must have been drawn on it again.
    const seen = { sized: 0, empty: 0 };
    (window as unknown as { __seen: typeof seen }).__seen = seen;
    let empty = false;
    const width = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, 'width')!;
    Object.defineProperty(HTMLCanvasElement.prototype, 'width', {
      get: width.get,
      set(v: number) {
        width.set!.call(this, v);
        if (!(this as HTMLCanvasElement).isConnected || !document.querySelector('#status[data-state="ready"]')) return;
        seen.sized++;
        empty = true;
        queueMicrotask(() => {
          if (empty) seen.empty++;
        });
      },
    });
    for (const name of ['drawElements', 'drawArrays', 'drawElementsInstanced'] as const) {
      const draw = WebGL2RenderingContext.prototype[name] as (...a: unknown[]) => void;
      (WebGL2RenderingContext.prototype as unknown as Record<string, unknown>)[name] = function (
        this: WebGL2RenderingContext,
        ...a: unknown[]
      ) {
        if ((this.canvas as HTMLCanvasElement).isConnected) empty = false;
        draw.apply(this, a);
      };
    }
  });
  await start(page, '/?opponent=training-dummy&character=inferno&practice=&play=&mute');
  await page.locator('.settings-button').click();
  await page.locator('[data-settings-tab="graphics"], [role="tab"]:has-text("Graphics")').first().click();
  for (const g of ['low', 'high', 'low', 'high']) {
    await page.locator(`[data-graphics="${g}"]`).click();
    await page.waitForTimeout(slow(500));
  }
  const seen = await page.evaluate(() => (window as unknown as { __seen: { sized: number; empty: number } }).__seen);
  expect(seen.sized).toBeGreaterThan(0);
  expect(seen.empty).toBe(0);
});
