import { expect, type Page, test } from '@playwright/test';
import { slow, snap } from './slow';

/**
 * The whole tutorial played through for real on a phone (owner, 03/12/2026): every step finishes only when the player really does it, in the order
 * taught: the bars (tips, highlighted), walking and running with the joystick, jump, punch, combo, heavy, block, BOTH dodges (the swipe, then the button),
 * the four abilities, the ultimate and a Punch Clash. Touches are real pointer events on the page, exactly what a finger makes.
 */
type Debug = { tutorial?: string; sceneRef?: unknown; clash: unknown };
const stepId = (page: Page) =>
  page.evaluate(() => (window as unknown as { __stickmanDebug: Debug }).__stickmanDebug.tutorial);
const until = async (page: Page, id: string, act?: () => Promise<void>, ms = 20_000) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if ((await stepId(page)) === id) return;
    if (act) await act();
    await page.waitForTimeout(60);
  }
  expect(await stepId(page)).toBe(id);
};
/** A finger on the page: down, then moves, then up (touch pointer events at window level, like the joystick listens). */
const finger = (page: Page, id: number, type: 'pointerdown' | 'pointermove' | 'pointerup', x: number, y: number) =>
  page.evaluate(
    ([id, type, x, y]) =>
      window.dispatchEvent(
        new PointerEvent(type as string, {
          pointerId: id as number,
          pointerType: 'touch',
          clientX: x as number,
          clientY: y as number,
          bubbles: true,
          isPrimary: true,
        }),
      ),
    [id, type, x, y] as const,
  );
const dragStick = async (page: Page, dx: number, ms: number) => {
  await finger(page, 7, 'pointerdown', 120, 260);
  await finger(page, 7, 'pointermove', 120 + dx, 260);
  await page.waitForTimeout(ms);
  await finger(page, 7, 'pointerup', 120 + dx, 260);
};
const flick = async (page: Page) => {
  await finger(page, 8, 'pointerdown', 120, 260);
  await finger(page, 8, 'pointermove', 120 + 80, 260); // from the centre to the rim in one move: a flick
  await finger(page, 8, 'pointerup', 120 + 80, 260);
};
const nearCrate = (page: Page) =>
  page.evaluate(() => {
    const s = (
      window as unknown as {
        __stickmanDebug: {
          sceneRef: {
            playerFighter: { placeAt(p: { x: number; y: number }): void; faceToward(x: number, y: number): void };
          };
        };
      }
    ).__stickmanDebug.sceneRef;
    s.playerFighter.placeAt({ x: 13.1, y: 9 });
    s.playerFighter.faceToward(-1, 0);
  });
const tap = (page: Page, sel: string) => page.locator(sel).first().tap({ force: true });
const next = (page: Page) => page.locator('.tut-next').click();
const nearDummy = (page: Page) =>
  page.evaluate(() => {
    const s = (
      window as unknown as {
        __stickmanDebug: {
          sceneRef: {
            playerFighter: {
              x: number;
              y: number;
              placeAt(p: { x: number; y: number }): void;
              faceToward(x: number, y: number): void;
            };
            dummyFighter: { x: number; y: number };
          };
        };
      }
    ).__stickmanDebug.sceneRef;
    s.playerFighter.placeAt({ x: s.dummyFighter.x - 1.1, y: s.dummyFighter.y });
    s.playerFighter.faceToward(1, 0);
  });

test('the tutorial plays through on a phone: tips, highlights, the dodge button, abilities, ultimate, grab and throw, and clash', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile-chromium', 'a phone run: the touch dodges are part of it');
  test.setTimeout(slow(240_000));
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.addInitScript(() => {
    localStorage.setItem('stickman-arena.test-hooks', '1');
    localStorage.setItem('stickman-arena.player-name.v1', 'Katim');
  });
  // The address asks for Shroud: the tutorial must still be Inferno.
  await page.goto('/?character=shroud&scene=training-yard&tutorial=&practice=&mute=&play=');
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
  const card = page.locator('.tutorial-card');
  await expect(card.locator('.tut-text')).toContainText('Inferno');
  const name = await page.evaluate(
    () =>
      (window as unknown as { __stickmanDebug: { sceneRef: { playerFighter: { def: { id: string } } } } })
        .__stickmanDebug.sceneRef.playerFighter.def.id,
  );
  expect(name).toBe('inferno');

  // The tips: each shows what it is about with a glowing ring.
  await next(page);
  await expect(page.locator('.th-left .th-hp')).toHaveClass(/tut-hl/);
  await snap(page, { path: testInfo.outputPath('1-health.png') });
  await next(page);
  await expect(page.locator('.th-left .th-st')).toHaveClass(/tut-hl/);
  await next(page);
  await expect(page.locator('.th-right')).toHaveClass(/tut-hl/);
  await next(page);
  await expect(page.locator('.ability-button[data-slot="a1"]')).toHaveClass(/tut-hl/);
  await expect(page.locator('.ability-button.ult')).toHaveClass(/tut-hl/);
  await snap(page, { path: testInfo.outputPath('2-abilities.png') });
  await next(page);

  await until(page, 'move');
  await expect(page.locator('.tut-stick-hint')).toBeVisible();
  await snap(page, { path: testInfo.outputPath('3-move.png') });
  await until(page, 'sprint', () => dragStick(page, 30, 700));
  await until(page, 'jump', () => dragStick(page, 90, 700));
  await expect(page.locator('.util-button')).toHaveClass(/tut-hl/);
  await until(page, 'punch', () => tap(page, '.util-button'));
  await nearDummy(page);
  await until(page, 'combo', async () => {
    await nearDummy(page);
    await tap(page, '.melee-button');
  });
  await until(page, 'heavy', async () => {
    await nearDummy(page);
    await tap(page, '.melee-button');
  });
  await until(page, 'block', async () => {
    await nearDummy(page);
    await tap(page, '.heavy-button');
  });
  // Hold the guard: a finger down on MELEE and kept there.
  await expect(page.locator('.melee-button')).toHaveClass(/tut-hl/);
  await page
    .locator('.melee-button')
    .dispatchEvent('pointerdown', { pointerType: 'touch', pointerId: 9, isPrimary: true });
  await until(page, 'dodge-button', async () => nearDummy(page), 15_000);
  await page
    .locator('.melee-button')
    .dispatchEvent('pointerup', { pointerType: 'touch', pointerId: 9, isPrimary: true });
  await expect(page.locator('.dodge-button')).toHaveClass(/tut-hl/);
  await expect(card.locator('.tut-text')).not.toContainText(/swipe|flick/i);
  await snap(page, { path: testInfo.outputPath('5-dodge-button.png') });
  // The stick never dodges (owner, 04/12/2026): a flick of it does nothing here.
  await flick(page);
  await page.waitForTimeout(700);
  expect(await stepId(page)).toBe('dodge-button');
  await until(page, 'dodge-fatigue', async () => {
    await tap(page, '.dodge-button');
    await page.waitForTimeout(900);
  });
  await next(page); // dodge tiredness
  await next(page); // five abilities, four slots
  for (const slot of ['a1', 'a2', 'a3', 'a4']) {
    await until(page, slot, async () => undefined);
    await expect(page.locator(`.ability-button[data-slot="${slot}"]`)).toHaveClass(/tut-hl/);
    if (slot === 'a1') await snap(page, { path: testInfo.outputPath('6-ability.png') });
    const nextId = { a1: 'a2', a2: 'a3', a3: 'a4', a4: 'ult-meter' }[slot]!;
    await until(
      page,
      nextId,
      async () => {
        await nearDummy(page);
        await tap(page, `.ability-button[data-slot="${slot}"]`);
        await page.waitForTimeout(500);
      },
      30_000,
    );
  }
  await next(page); // ult meter
  await expect(page.locator('.ability-button.ult')).toHaveClass(/tut-hl/);
  await until(page, 'grab', async () => {
    await nearDummy(page);
    await tap(page, '.ability-button.ult');
    await page.waitForTimeout(500);
  });
  // Grab and throw are practised on a real crate: walk up, pick it up, throw it.
  await expect(card.locator('.tut-text')).toContainText('crate');
  expect(await page.locator('.tut-next').count()).toBe(0); // an action, not a tip
  await until(page, 'throw', async () => {
    await nearCrate(page);
    await page.waitForTimeout(300);
    await tap(page, '.util-button');
    await page.waitForTimeout(900);
  });
  await snap(page, { path: testInfo.outputPath('7-throw.png') });
  await until(page, 'clash-what', async () => {
    await tap(page, '.util-button');
    await page.waitForTimeout(900);
  });
  // NEXT is big enough to press, and the fight stays in view.
  await expect(card.locator('.tut-next')).toBeVisible();
  expect((await card.locator('.tut-next').boundingBox())!.height).toBeGreaterThanOrEqual(36);
  await expect(card.locator('.tut-skip, .tut-skip-step, .tut-keys')).toHaveCount(0);
  await expect(page.locator('.th-switch')).toHaveCount(0); // no OPPONENT switch in the tutorial
  await expect(card.locator('.tut-title')).toContainText('Punch Clash 1');
  await next(page);
  await expect(card.locator('.tut-text')).toContainText('Tap faster');
  expect(((await card.locator('.tut-text').textContent()) ?? '').length).toBeLessThan(120);
  await snap(page, { path: testInfo.outputPath('7-clash-factors.png') });
  await next(page);
  await next(page);
  await until(page, 'clash-practice');
  await expect(page.locator('.clash-hud')).toBeVisible();
  await snap(page, { path: testInfo.outputPath('8-clash.png') });
  await until(page, 'rules', () => tap(page, '.melee-button'), 40_000);
  await next(page);
  await expect(card.locator('.tut-count')).toHaveText('COMPLETE');
  await expect(card.locator('button')).toHaveText(['Open Zone', 'Main menu']);
  await snap(page, { path: testInfo.outputPath('9-done.png') });
  expect(errors).toEqual([]);
});
