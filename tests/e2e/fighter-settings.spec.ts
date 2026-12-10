import { expect, test } from '@playwright/test';
import { asAdmin, openAdminPanel } from './front';
import { slow } from './slow';

/** Admin fighter settings (owner, 13/11/2026): edit a fighter from its page, then fight with it. */
test("fighter settings: change Titan's stats and an ability from his page, then fight with them", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-chromium', 'one run is enough');
  test.setTimeout(slow(120_000));
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => false });
    sessionStorage.setItem('stickman-arena.no-shell', '1'); // play the page itself, not the fullscreen shell
  });
  await asAdmin(page);
  await page.goto('/?mute');
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem('stickman-arena.test-hooks', '1');
  });
  await openAdminPanel(page);
  const menu = page.locator('.main-menu');
  await menu.locator('[data-fighter="rampage"]').click();
  const details = page.locator('.mm-details');
  await expect(details.locator('.mm-d-config')).toBeVisible();
  await expect(details.locator('.mm-d-moveconfig')).toBeVisible(); // clearly visible beside the abilities
  const hpBefore = Number(await details.locator('[data-stat="hp"] b').textContent());

  // Stats: more health.
  await details.locator('.mm-d-config').click();
  await details.locator('.fc-tabs [data-tab="stats"]').click();
  await details.locator('[data-key="stats:maxHp"]').fill('2500');
  await details.locator('.fc-save').click();
  await expect(details.locator('.fc-panel')).toHaveCount(0); // back on his page
  await expect(details.locator('[data-stat="hp"] b')).not.toHaveText(String(hpBefore));

  // Move Config: Ground Smash gets a burn effect and a shorter cooldown.
  await details.locator('.mm-d-moveconfig').click();
  await expect(details.locator('.fc-tabs [data-tab="moves"]')).toHaveClass(/active/);
  await details.locator('[data-key="ab:a1:cooldownS"]').fill('2');
  await details.locator('[data-key="ab:a1:payload.burn.dps"]').fill('15');
  await details.locator('[data-key="ab:a1:payload.burn.durationS"]').fill('3');
  await details.locator('.fc-save').click();
  await expect(details.locator('.fc-panel')).toHaveCount(0);

  // A nonsense value is refused with a message, nothing saved.
  await details.locator('.mm-d-config').click();
  await details.locator('.fc-tabs [data-tab="stats"]').click();
  await details.locator('[data-key="stats:maxHp"]').fill('-10');
  await details.locator('.fc-save').click();
  await expect(details.locator('.fc-message')).toHaveText(/Not saved/);
  await details.locator('.fc-close').click();

  // Select him and fight: the edited fighter is the one in the arena.
  await details.locator('.mm-d-select').click();
  await Promise.all([page.waitForURL(/character=rampage/), menu.locator('.mm-play').click()]);
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
  await page.waitForFunction(() =>
    Boolean((window as unknown as { __stickmanDebug?: { sceneRef?: unknown } }).__stickmanDebug?.sceneRef),
  );
  const maxHp = await page.evaluate(
    () =>
      (
        window as unknown as {
          __stickmanDebug: { sceneRef: { playerFighter: { combatant: { stats: { maxHp: number } } } } };
        }
      ).__stickmanDebug.sceneRef.playerFighter.combatant.stats.maxHp,
  );
  expect(maxHp).toBe(2500);
  const smash = await page.evaluate(() => {
    const d = (
      window as unknown as {
        __stickmanDebug: {
          sceneRef: {
            playerFighter: { caster: { def(s: string): { cooldownS: number; payload: { burn?: unknown } } } };
          };
        };
      }
    ).__stickmanDebug.sceneRef.playerFighter.caster.def('a1');
    return { cooldownS: d.cooldownS, burn: d.payload.burn };
  });
  expect(smash).toEqual({ cooldownS: 2, burn: { dps: 15, durationS: 3 } });
  expect(errors).toEqual([]);
});

/** Fighter settings layout (owner, 01/12/2026): no lore, one panel, every ability visible, nothing overlapping, on desktop and small screens. */
for (const [w, h, label] of [
  [1280, 720, 'desktop'],
  [1024, 600, 'small laptop'],
  [844, 390, 'phone landscape'],
] as const) {
  test(`fighter settings layout fits ${label} (${w}x${h}): no lore, one panel, all abilities, no overlaps`, async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop-chromium', 'one run is enough');
    test.setTimeout(slow(120_000));
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.setViewportSize({ width: w, height: h });
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'webdriver', { get: () => false });
      sessionStorage.setItem('stickman-arena.no-shell', '1');
    });
    await asAdmin(page);
    await page.goto('/?mute');
    await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
    await openAdminPanel(page);
    await page.locator('.main-menu [data-fighter="chronos"]').click(); // has an alternate (fifth) ability
    const details = page.locator('.mm-details');
    await details.locator('.mm-d-config').click();
    // Opening it again, or Move Config, never stacks a second panel.
    await details.locator('.mm-d-config').click();
    await expect(details.locator('.fc-panel')).toHaveCount(1);
    await expect(details.locator('.mm-d-head p')).toBeHidden(); // the lore text is not part of the settings

    await details.locator('.fc-tabs [data-tab="stats"]').click();
    for (const key of ['maxHp', 'maxStamina', 'power', 'defence', 'movement.maxSpeedMps', 'body.massKg']) {
      await expect(details.locator(`[data-key="stats:${key}"]`)).toBeVisible();
    }
    await expect(details.locator('.fc-note').first()).toContainText('Avoidance');

    await details.locator('.fc-tabs [data-tab="moves"]').click();
    const tags = await details.locator('.fc-group .fc-tag').allTextContents();
    expect(tags).toEqual(expect.arrayContaining(['A1', 'A2', 'A3', 'A4', 'ALTERNATE', 'ULTIMATE']));
    await expect(details.locator('.fc-group .fc-note').first()).not.toBeEmpty(); // each ability shows its description
    await expect(details.locator('[data-key="ab:a1:cooldownS"]')).toHaveCount(1);
    await expect(details.locator('[data-key="ab:a5:cooldownS"]')).toHaveCount(1);
    await expect(details.locator('[data-key="ab:ult:payload.damage"]')).toHaveCount(1);

    // Nothing overlaps: the tab row, the scrolling body and the action row are stacked, and every card sits inside the body's width.
    const boxes = await page.evaluate(() => {
      const r = (sel: string) => {
        const e = document.querySelector(sel);
        const b = e?.getBoundingClientRect();
        return b ? { x: b.x, y: b.y, w: b.width, h: b.height } : null;
      };
      const body = r('.mm-details .fc-body')!;
      const cards = [...document.querySelectorAll('.mm-details .fc-group')].map((e) => {
        const b = e.getBoundingClientRect();
        return { x: b.x, w: b.width, y: b.y, h: b.height };
      });
      return {
        tabs: r('.mm-details .fc-tabs'),
        body,
        actions: r('.mm-details .fc-actions'),
        card: r('.mm-details .mm-d-card'),
        cards,
      };
    });
    expect(boxes.tabs!.y + boxes.tabs!.h).toBeLessThanOrEqual(boxes.body.y + 1);
    expect(boxes.body.y + boxes.body.h).toBeLessThanOrEqual(boxes.actions!.y + 1);
    expect(boxes.actions!.y + boxes.actions!.h).toBeLessThanOrEqual(boxes.card!.y + boxes.card!.h + 1);
    expect(boxes.card!.y + boxes.card!.h).toBeLessThanOrEqual(h);
    for (const c of boxes.cards) {
      expect(c.x).toBeGreaterThanOrEqual(boxes.body.x - 1);
      expect(c.x + c.w).toBeLessThanOrEqual(boxes.body.x + boxes.body.w + 1);
    }
    // Cards in the same row never overlap each other.
    for (let i = 0; i < boxes.cards.length; i++)
      for (let j = i + 1; j < boxes.cards.length; j++) {
        const a = boxes.cards[i]!;
        const b = boxes.cards[j]!;
        const overlap = a.x < b.x + b.w - 1 && b.x < a.x + a.w - 1 && a.y < b.y + b.h - 1 && b.y < a.y + a.h - 1;
        expect(overlap, `cards ${i} and ${j}`).toBe(false);
      }
    // The last ability is reachable by scrolling inside the settings body (never by scrolling the page).
    await details.locator('[data-key="ab:ult:cooldownS"]').scrollIntoViewIfNeeded();
    await expect(details.locator('[data-key="ab:ult:cooldownS"]')).toBeVisible();
    expect(errors).toEqual([]);
  });
}

/** Owner, 10/12/2026: the fighter settings' start button is a PREVIEW of the locally saved changes, and Settings in that fight leads back. */
test('fighter settings: Preview starts a test fight and Settings has a way back to the fighter settings', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-chromium', 'one run is enough');
  test.setTimeout(slow(120_000));
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => false });
    sessionStorage.setItem('stickman-arena.no-shell', '1');
  });
  await asAdmin(page);
  await page.goto('/?mute');
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
  await openAdminPanel(page);
  const menu = page.locator('.main-menu');
  await expect(menu.locator('.mm-play')).toHaveText('PREVIEW');
  await menu.locator('[data-fighter="rampage"]').click();
  await menu.locator('.mm-d-select').click();
  await menu.locator('.mm-play').click();
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
  expect(page.url()).toContain('preview');
  await page.locator('.settings-button').click();
  await expect(page.locator('.settings-fighter-settings')).toBeVisible();
  await page.locator('.settings-fighter-settings').click();
  await expect(page.locator('.main-menu')).toBeVisible({ timeout: slow(60_000) });
  await expect(page.locator('.main-menu .mm-play')).toHaveText('PREVIEW');
  expect(errors).toEqual([]);
});
