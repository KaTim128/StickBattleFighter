import { expect, test } from '@playwright/test';
import { asAdmin, editAbility, editFighter, openAdminPanel } from './front';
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
  // The fighter list of Character statistics: Titan's health is edited in his own embedded editor.
  const stats = await editFighter(page, 'Character statistics', 'rampage');
  await stats.locator('[data-key="stats:maxHp"]').fill('2500');
  await stats.locator('.fc-save').click();
  await expect(page.locator('.fc-panel')).toBeVisible(); // Local Save keeps the admin in the editor (owner, 15/12/2026)
  await expect(page.locator('.fc-message')).toContainText('Saved on this device');
  await page.getByRole('button', { name: 'Back to the list', exact: true }).click();
  await expect(page.locator('.fc-panel')).toHaveCount(0);

  // Ability editor: Ground Smash gets a burn effect and a shorter cooldown.
  const ability = await editAbility(page, 'rampage', 'a1');
  const chip = (name: string) => ability.locator('.fc-section-chip', { hasText: name });
  await chip('Cost and timing').click();
  await ability.locator('[data-key="ab:a1:cooldownS"]').fill('2');
  await chip('Damage and effects').click();
  await ability.locator('[data-key="ab:a1:payload.burn.dps"]').fill('15');
  await ability.locator('[data-key="ab:a1:payload.burn.durationS"]').fill('3');
  await ability.locator('.fc-save').click();
  await expect(page.locator('.fc-panel')).toBeVisible(); // Local Save keeps the admin in the editor (owner, 15/12/2026)
  await expect(page.locator('.fc-message')).toContainText('Saved on this device');
  await page.getByRole('button', { name: 'Back to the list', exact: true }).click();
  await expect(page.locator('.fc-panel')).toHaveCount(0);

  // A nonsense value is refused with a message, nothing saved.
  const bad = await editFighter(page, 'Character statistics', 'rampage');
  await bad.locator('[data-key="stats:maxHp"]').fill('-10');
  await bad.locator('.fc-save').click();
  await expect(bad.locator('.fc-message')).toHaveText(/Not saved/);
  await bad.locator('.fc-close').click();

  // Fight with him: the edited fighter is the one in the arena.
  await page.goto('/?mute&scene=training-yard&character=rampage');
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

/** Fighter settings layout (owner, 01/12/2026): no lore, every slot editable, nothing overlapping, on desktop and small screens. */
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
    const stats = await editFighter(page, 'Character statistics', 'chronos');
    // The fighter's own page (owner, 22/12/2026), open at the section the admin came from.
    await expect(stats.locator('.fc-tabs button[data-tab="stats"]')).toHaveClass(/active/);
    for (const key of ['maxHp', 'maxStamina', 'power', 'defence', 'movement.maxSpeedMps', 'body.massKg']) {
      await expect(stats.locator(`[data-key="stats:${key}"]`)).toBeVisible();
    }
    await expect(stats.locator('.fc-note').first()).toContainText('Avoidance');
    await stats.locator('.fc-close').click();

    // Every slot (including the alternate and the ultimate) opens its own editor with the settings grouped in sections.
    for (const [slot, key] of [
      ['a1', 'ab:a1:cooldownS'],
      ['a5', 'ab:a5:cooldownS'],
      ['ult', 'ab:ult:payload.damage'],
    ] as const) {
      const ab = await editAbility(page, 'chronos', slot);
      const section = key.endsWith('cooldownS') ? 'Cost and timing' : 'Damage and effects';
      await ab.locator('.fc-section-chip', { hasText: section }).click();
      const field = ab.locator(`[data-key="${key}"]`);
      await expect(field).toHaveCount(1);
      await field.scrollIntoViewIfNeeded();
      await expect(field).toBeVisible();
      // Nothing overlaps and nothing spills sideways: the sections row, the fields and the action row are stacked inside the panel.
      const boxes = await page.evaluate(() => {
        const r = (sel: string) => {
          const b = document.querySelector(sel)?.getBoundingClientRect();
          return b ? { x: b.x, y: b.y, w: b.width, h: b.height } : null;
        };
        return {
          sections: r('.fc-panel .fc-sections'),
          body: r('.fc-panel .fc-body'),
          actions: r('.fc-panel .fc-actions'),
          panel: r('.fc-panel'),
          scrollW: document.documentElement.scrollWidth,
        };
      });
      expect(boxes.sections!.y + boxes.sections!.h).toBeLessThanOrEqual(boxes.body!.y + boxes.body!.h);
      // In the console the editor scrolls with the page and its action row stays pinned to the bottom of the screen.
      expect(boxes.actions!.y).toBeGreaterThanOrEqual(boxes.sections!.y);
      expect(boxes.actions!.y + boxes.actions!.h).toBeLessThanOrEqual(h + 1);
      expect(boxes.panel!.x + boxes.panel!.w).toBeLessThanOrEqual(w + 1);
      expect(boxes.scrollW).toBeLessThanOrEqual(w + 1);
      await ab.locator('.fc-close').click();
    }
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
