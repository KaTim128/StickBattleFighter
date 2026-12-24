import { expect, test } from '@playwright/test';
import { ratingBarPercent } from '../../src/characters/ratings';
import { asAdmin, openAdminPanel } from './front';
import { slow } from './slow';

/** Main menu and Leave game (owner, 12/11/2026). Test browsers skip the menu, so this one pretends to be a person. */
test('admin panel: pick Titan and the training yard, play, then leave the game back to the title', async ({ page }) => {
  test.setTimeout(slow(60_000)); // two whole game pages (the menu, then the fight), like the other page-change tests
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => false });
    sessionStorage.setItem('stickman-arena.no-shell', '1'); // play the page itself, not the fullscreen shell
  });
  await asAdmin(page);
  await page.goto('/?mute');
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(30_000) });
  await openAdminPanel(page);
  const menu = page.locator('.main-menu');
  await expect(menu).toBeVisible();
  // The fighter settings screen (the former Admin Panel) lists every character (owner, master plan 16/11/2026): the five fighters first,
  // then the skeleton warrior and the training dummy.
  // 18 fighters, the skeleton warrior, the dummy, Inkmaster's three summons and the rabbit (it was 20 before Voltar, Gunsmith, Sickle Wielder
  // and Bohemeth joined the roster; the count had not been updated, so this failed on the code before 01/12/2026 too).
  // Vesper and Rawa (02/12/2026) make it 20 fighters: 26 cards in all. Chronos (TD-221) makes 27; this count had not been updated since, so CI failed.
  // Kahrok's two Tribal Spear Warriors (TD-392) are listed with the other minions: 44.
  await expect(menu.locator('[data-fighter]')).toHaveCount(44); // every roster fighter (Riftwalker the newest) plus the zombies and minions
  for (const id of [
    'inferno',
    'rampage',
    'necro',
    'shroud',
    'vexoris',
    'aerion',
    'kenshiro',
    'inkmaster',
    'ink-monster',
    'skeleton-warrior',
    'chronos',
    'training-dummy',
  ])
    await expect(menu.locator(`[data-fighter="${id}"]`)).toHaveCount(1);
  await menu.locator('[data-fighter="rampage"]').click();
  await menu.locator('.mm-d-select').click(); // a card opens the details; Select picks the fighter
  await expect(menu.locator('[data-fighter="rampage"]')).toHaveClass(/selected/);
  await menu.locator('[data-arena="training-yard"]').click();
  await Promise.all([page.waitForURL(/character=rampage/), menu.locator('.mm-play').click()]);
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(30_000) });
  await expect(page.locator('.main-menu')).toBeHidden(); // straight into the fight
  // Owner 13/11/2026: renamed from Braxon (formerly Rampage Buffer); the player's name beside it.
  await expect(page.locator('.th-left .th-name')).toHaveText('addmen1280 · Titan');
  await page.locator('.settings-button').click();
  await page.locator('.settings-leave').click();
  await expect(page.locator('.front-end [data-screen="title"]')).toBeVisible(); // Leave goes to the title screen
  await expect(page.locator('.settings-panel:not(.fighter-controls)')).toBeHidden();
  expect(errors).toEqual([]);
});

/** Fighter details (owner, 12/11/2026): six stat bars filling left to right, clickable abilities, Select or Back. */
test('fighter details: stat bars fill, abilities explain themselves, Back keeps the choice, Select changes it', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => false });
    sessionStorage.setItem('stickman-arena.no-shell', '1'); // play the page itself, not the fullscreen shell
  });
  await asAdmin(page);
  await page.goto('/?mute');
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(30_000) });
  await openAdminPanel(page);
  const menu = page.locator('.main-menu');
  const selectedBefore = await menu.locator('.mm-card.selected').getAttribute('data-fighter');
  await menu.locator('[data-fighter="necro"]').click();
  const details = menu.locator('.mm-details');
  await expect(details).toBeVisible();
  await expect(details.locator('h2')).toHaveText('Necro');
  await expect(details.locator('.mm-d-stat')).toHaveCount(6);
  for (const label of ['HP', 'Speed', 'Power', 'Stamina', 'Defence', 'Avoidance'])
    await expect(details.locator('.mm-d-stat span').filter({ hasText: new RegExp(`^${label}$`) })).toHaveCount(1);
  // The bars start empty and grow to their values.
  const hp = details.locator('.mm-d-stat[data-stat="hp"] .mm-d-fill');
  const target = Number(await hp.getAttribute('data-value'));
  expect(target).toBeGreaterThan(0);
  // The bar is out of 100 (owner, 23/12/2026) and no rating passes 90, so no fighter reads as maxed out.
  await expect
    .poll(async () => hp.evaluate((el) => Number.parseFloat(el.style.width)))
    .toBeCloseTo(ratingBarPercent(target), 3);
  // Six entries: the combo, four abilities and the ultimate; one opens at a time with the how-to for this device.
  await expect(details.locator('.mm-d-ab-btn')).toHaveCount(8); // combo, heavy attack, four abilities, the ultimate and the fifth ability as an alternative (B14)
  const curse = details.locator('.mm-d-ab-btn[data-ability="a3"]');
  await curse.click();
  const info = details.locator('.mm-d-ab-info:visible');
  await expect(info).toHaveCount(1);
  await expect(info).toContainText('Target defence');
  await expect(info.locator('.mm-d-how')).toContainText(
    test.info().project.name.includes('mobile') ? /^How to use: Tap/ : /^How to use: Press/,
  );
  await details.locator('.mm-d-ab-btn[data-ability="a1"]').click();
  await expect(details.locator('.mm-d-ab-info:visible')).toContainText('Blind');
  // Back leaves the choice alone.
  await details.locator('.mm-d-back').click();
  await expect(details).toBeHidden();
  await expect(menu.locator('.mm-card.selected')).toHaveAttribute('data-fighter', selectedBefore ?? '');
  // Select changes it.
  await menu.locator('[data-fighter="necro"]').click();
  await menu.locator('.mm-d-select').click();
  await expect(details).toBeHidden();
  await expect(menu.locator('.mm-card.selected')).toHaveAttribute('data-fighter', 'necro');
  expect(errors).toEqual([]);
});

/** Opponent picker (owner, 13/11/2026): the training dummy by default, or any fighter played by the AI. */
/** The fighter settings menu is opaque and full-screen: the arena behind it is not drawn (a fight drawn there made the page crawl without a GPU). */
test('fighter settings: the arena is not drawn behind the menu, and is drawn again once it closes', async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => false });
    sessionStorage.setItem('stickman-arena.no-shell', '1');
  });
  await asAdmin(page);
  await page.goto('/?mute');
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(30_000) });
  await openAdminPanel(page);
  const drawn = () =>
    page.evaluate(
      // PLAY can load the fight page afresh, and the debug object does not exist while that page starts: count it as no frames yet.
      () =>
        (window as unknown as { __stickmanDebug?: { arenaFramesDrawn: number } }).__stickmanDebug?.arenaFramesDrawn ??
        0,
    );
  const frames = () =>
    page.evaluate(
      () => (window as unknown as { __stickmanDebug: { framesRendered: number } }).__stickmanDebug.framesRendered,
    );
  const before = await drawn();
  const loopBefore = await frames();
  // The loop keeps running (CI's software-rendered phone draws only a frame or two a second, so allow time).
  await expect.poll(frames, { timeout: slow(20_000) }).toBeGreaterThan(loopBefore + 10);
  expect(await drawn()).toBe(before);
  // PLAY with the same choices closes the menu over the same fight, which is drawn again.
  // If PLAY loads the page afresh the counter starts again from nothing, so only a page that stayed is compared with the old count.
  await page.evaluate(() => Object.assign(window, { samePage: true }));
  await page.locator('.main-menu .mm-play').click();
  await expect(page.locator('.main-menu')).toBeHidden();
  const since = (await page.evaluate(() => 'samePage' in window)) ? before : 0;
  await expect.poll(drawn, { timeout: slow(20_000) }).toBeGreaterThan(since + 3);
});

test('opponent and difficulty pickers: dummy and Normal by default; picking Shroud on Hard starts that fight', async ({
  page,
}) => {
  test.setTimeout(slow(90_000)); // two full page loads (menu, then the fight)
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => false });
    sessionStorage.setItem('stickman-arena.no-shell', '1'); // play the page itself, not the fullscreen shell
  });
  await asAdmin(page);
  await page.goto('/?mute');
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(30_000) });
  await openAdminPanel(page);
  const menu = page.locator('.main-menu');
  await expect(menu).toBeVisible();
  await expect(menu.locator('[data-opponent="training-dummy"]')).toHaveClass(/selected/);
  await menu.locator('[data-opponent="shroud"]').click();
  await expect(menu.locator('[data-opponent="shroud"]')).toHaveClass(/selected/);
  await expect(menu.locator('[data-difficulty="normal"]')).toHaveClass(/selected/); // REQ-AI-4 default
  await menu.locator('[data-difficulty="hard"]').click();
  await Promise.all([page.waitForURL(/opponent=shroud.*difficulty=hard/), menu.locator('.mm-play').click()]);
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(30_000) });
  await expect(page.locator('.th-right .th-name')).toHaveText('Shroud');
  expect(errors).toEqual([]);
});
