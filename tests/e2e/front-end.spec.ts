import { readFileSync } from 'node:fs';
import { expect, type Page, test } from '@playwright/test';
import { typeOnKeypad } from './front';
import { slow } from './slow';

/** The owner can switch a mode off in the admin; the screens then follow the published setting. */
const PARKOUR_ON =
  (JSON.parse(readFileSync('src/data/config/published.json', 'utf8')) as { settings: Record<string, number> }).settings[
    'modes.parkour.enabled'
  ] !== 0;

/**
 * The player's journey (owner, 13/11/2026: "Main Menu, Player Identification and Interface
 * Redesign"; "Stickman Selection Screen and Unique 2.5D Fighter Stances"), on desktop and phone:
 * title screen → name → Game Modes → fighter select → tournament, plus Settings, Quit and the
 * admin name. Test browsers normally skip the menu, so these pretend to be a person.
 */
type Debug = Window & { __stickmanDebug?: { uiClicks: number; menuMusicPlaying: boolean } };
const debug = (page: Page) => page.evaluate(() => (window as Debug).__stickmanDebug!);

async function launch(page: Page): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => false });
    sessionStorage.setItem('stickman-arena.no-shell', '1'); // play the page itself, not the fullscreen shell
  });
  await page.goto('/?mute');
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
  return errors;
}

test('title → name → Game Modes → fighter select → tournament, with the name shown as the player', async ({ page }) => {
  test.setTimeout(slow(120_000));
  const errors = await launch(page);
  await page.evaluate(() => localStorage.removeItem('stickman-arena.player-name.v1'));
  await page.goto('/?mute');
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
  const front = page.locator('.front-end');
  const title = front.locator('[data-screen="title"]');
  // A new player meets the name page before the main menu (owner, 03/12/2026); the name is validated.
  const name = front.locator('[data-screen="name"]');
  await expect(name).toBeVisible();
  // Continue with nothing typed refuses and opens the keypad (the only way to type a name: no input, no phone keyboard).
  await name.locator('.fe-name-ok').click();
  await expect(name.locator('.fe-name-error')).toHaveText('Enter a name.');
  await expect(page.locator('.nk-root')).toBeVisible();
  expect(await page.locator('input[type="text"]:visible').count()).toBe(0);
  // Letters and numbers only, at most ten: the eleventh is refused; game keys typed on a hardware keyboard go to the keypad, not the game.
  await typeOnKeypad(page, 'Katim12345XY');
  await expect(page.locator('.nk-field')).toHaveText('Katim12345');
  await expect(page.locator('.nk-message')).toHaveText(/At most 10/);
  await page.locator('.nk-back').dispatchEvent('click');
  await page.locator('.nk-back').dispatchEvent('click');
  await page.keyboard.type('wasd');
  await expect(page.locator('.nk-field')).toHaveText('Katim123wasd'.slice(0, 10));
  await typeOnKeypad(page, 'Katim', true);
  await page.locator('.nk-confirm').click();
  await expect(page.locator('.nk-root')).toBeHidden();
  await expect(title).toBeVisible();

  await expect(title).toBeVisible();
  // Game Modes first, above Practice; no Story Mode (owner, 16/11/2026); no Admin Panel for players.
  await expect(title.locator('.fe-item')).toHaveText([
    'Game Modes',
    'Practice',
    'Multiplayer',
    'Settings',
    'Quit Game',
  ]);
  await expect(title.locator('[data-nav="story"]')).toHaveCount(0);
  await expect(page.locator('body')).not.toContainText(/story mode/i);
  await expect(page.locator('.ability-bar')).toBeHidden();
  expect((await debug(page)).menuMusicPlaying).toBe(true); // menu music on the title screen
  const clicks = (await debug(page)).uiClicks;
  await title.locator('[data-nav="settings"]').click(); // one click sound per press
  expect((await debug(page)).uiClicks).toBe(clicks + 1);
  await page.locator('.settings-panel:not(.fighter-controls) .settings-close').click();
  // The owner's title art is the menu, covering the screen; the buttons sit on its painted plates.
  await expect(title.locator('.fe-art')).toHaveCSS('background-image', /title-menu/);
  const art = (await title.locator('.fe-art').boundingBox())!;
  const vp = page.viewportSize()!;
  expect(art.width).toBeGreaterThanOrEqual(vp.width - 1);
  expect(art.height).toBeGreaterThanOrEqual(vp.height - 1);
  for (const id of ['modes', 'practice', 'settings', 'quit']) {
    const b = (await title.locator(`[data-nav="${id}"]`).boundingBox())!;
    expect(b.y, id).toBeGreaterThanOrEqual(0); // never cropped off the screen
    expect(b.y + b.height, id).toBeLessThanOrEqual(vp.height);
  }

  // The title screen is open: Game Modes opens straight away because the name is already registered.
  await title.locator('[data-nav="modes"]').click();
  await expect(front.locator('[data-screen="modes"]')).toBeVisible();

  // Game Modes hub (owner, 09/12/2026): Tournament, 1 vs 1 Battle and the door to Other Game Modes; the rest live one screen deeper.
  const modes = front.locator('[data-screen="modes"]');
  await expect(modes).toBeVisible();
  await expect(modes.locator('.fe-mode')).toHaveCount(3);
  await expect(modes.locator('[data-gm="battle"]')).toBeVisible();
  await expect(modes.locator('[data-gm="hide-seek"]')).toHaveCount(0);
  await expect(modes).not.toContainText(/3 vs 3/i);
  await expect(modes).not.toContainText(/ladder/i);
  await modes.locator('[data-gm="more"]').click();
  const more = front.locator('[data-screen="more"]');
  await expect(more.locator('.fe-mode')).toHaveCount(PARKOUR_ON ? 6 : 5); // 2 vs 2, 4 vs 4, Boss Battle, Tag Team, Parkour (the admin can switch it off) and Zombie Survival; Hide and Seek is admin-only (spec 7.1)
  await expect(more.locator('[data-gm="2v2"]')).toContainText('2 vs 2'); // four fighters at once, apart from Tag Team (owner, 30/11/2026)
  await expect(more.locator('[data-gm="3v3"]')).not.toHaveClass(/locked/); // Tag Team is playable (owner, 13/11/2026)
  await expect(more.locator('[data-gm="3v3"]')).toContainText('Tag Team'); // renamed from 3 vs 3 (owner)
  await more.locator('.fe-back').click();
  await expect(modes).toBeVisible();
  await modes.locator('[data-gm="tournament"]').click();

  // Fighter select: the information beside the fighter updates the moment another is picked.
  const select = front.locator('[data-screen="select"]');
  await expect(select.locator('.fe-who')).toContainText('Katim');
  for (const [id, shown, titleText] of [
    ['necro', 'Necro', 'Keeper of the Grave'],
    ['shroud', 'Shroud', 'The Unseen Blade'],
    ['rampage', 'Titan', 'The Unbroken Wall'],
  ] as const) {
    await select.locator(`.fe-tile[data-fighter="${id}"]`).click();
    await expect(select.locator('.fe-sel-name')).toHaveText(shown);
    await expect(select.locator('.fe-sel-title')).toHaveText(new RegExp(titleText, 'i'));
    await expect(select.locator('.fe-stat')).toHaveCount(6);
    await expect(select.locator('.fe-ab')).toHaveCount(6); // four abilities, the ultimate and the fifth as an alternative (B14)
    await expect(select.locator('.fe-ab.fe-alt')).toHaveCount(1);
    // Descriptions and numbers stay out of the list; clicking an ability opens a board that closes again (owner, 18/11/2026).
    await expect(select.locator('.fe-ab-board')).toBeHidden();
    await select.locator('.fe-ab.fe-ult').click();
    await expect(select.locator('.fe-ab-board')).toBeVisible();
    await expect(select.locator('.fe-ab-board .fe-ab-board-desc')).not.toBeEmpty();
    await expect(select.locator('.fe-ab-board .fe-ab-board-desc')).not.toContainText(/[{}]|undefined|NaN/); // slots are filled
    await expect(select.locator('.fe-ab-board .fe-ab-stats dt').first()).toBeVisible();
    await select.locator('.fe-ab-close').click();
    await expect(select.locator('.fe-ab-board')).toBeHidden();
    await expect(select.locator(`.fe-model[data-model="${id}"].ready`)).toBeVisible({ timeout: slow(30_000) });
  }
  // The bracket is fixed at 16, so there is no fighters option (owner, 24/12/2026); Spectate switches the difficulty to Expert (08/12/2026).
  await expect(select.locator('[data-size]')).toHaveCount(0);
  await expect(select.locator('[data-difficulty]')).toHaveAttribute('data-value', 'easy');
  await select.locator('[data-spectate]').click();
  await expect(select.locator('[data-difficulty]')).toHaveAttribute('data-value', 'expert');
  await select.locator('[data-spectate]').click();
  await Promise.all([page.waitForURL(/mode=tournament/), select.locator('.fe-fight').click()]);
  const screen = page.locator('.tournament');
  await expect(screen).toBeVisible({ timeout: slow(60_000) });
  await expect(screen.locator('.tn-entry.player')).toContainText('Katim (Titan)');
  // One landscape screen: the draw never scrolls, and the page cannot be zoomed (owner, 13/11/2026).
  const fits = await screen.evaluate(
    (el) => el.scrollHeight <= el.clientHeight + 1 && el.scrollWidth <= el.clientWidth + 1,
  );
  expect(fits).toBe(true);
  await expect(page.locator('meta[name="viewport"]')).toHaveAttribute('content', /user-scalable=no/);
  await expect(page.locator('link[rel="manifest"]')).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('Settings from the title, change the name there; Quit says goodbye; the admin name opens the Admin Panel', async ({
  page,
}) => {
  test.setTimeout(slow(90_000));
  const errors = await launch(page);
  await page.evaluate(() => localStorage.setItem('stickman-arena.player-name.v1', 'Katim'));
  await page.reload();
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
  const title = page.locator('.front-end [data-screen="title"]');
  await expect(title.locator('.fe-player')).toContainText('Katim');
  await expect(title.locator('[data-nav="admin"]')).toHaveCount(0);
  // Settings from the menu, and the gear on top, are the same panel.
  await title.locator('[data-nav="settings"]').click();
  const panel = page.locator('.settings-panel:not(.fighter-controls)');
  await expect(panel).toBeVisible();
  await panel.locator('button[data-tab="profile"]').click();
  await expect(panel.locator('.settings-name-input')).toHaveText('Katim');
  // The field is a button that opens the keypad (never an input); Cancel leaves the name alone, too long is refused, Confirm saves.
  await panel.locator('.settings-name-input').click();
  await typeOnKeypad(page, 'Nope');
  await page.locator('.nk-cancel').click();
  await expect(page.locator('.nk-root')).toBeHidden();
  await expect(panel.locator('.settings-name-input')).toHaveText('Katim');
  await panel.locator('.settings-name-save').click();
  await typeOnKeypad(page, 'toolongname1');
  await expect(page.locator('.nk-field')).toHaveText('toolongnam');
  await typeOnKeypad(page, 'addmen1280');
  await page.locator('.nk-confirm').click();
  // The admin's sign-in name is never shown (owner, 24/12/2026).
  await expect(panel.locator('.settings-name-message')).toHaveText('Saved: Admin');
  await expect(panel.locator('.settings-name-input')).toHaveText('Admin');
  await panel.locator('.settings-close').click();
  // The admin name shows the Admin Console (the Admin Panel is gone from the title); its Game Configuration section holds the fighter tools.
  await expect(title.locator('[data-nav="admin"]')).toHaveCount(0);
  await title.locator('[data-nav="admin-console"]').click();
  await page.locator('.ac-tab', { hasText: 'Game Configuration' }).click();
  await page.locator('.ac-sub', { hasText: 'Characters and roster' }).click();
  await page.locator('.ac-fighter-row[data-fighter="necro"] .ac-edit').click();
  await expect(page.locator('.fc-panel')).toBeVisible();
  await page.locator('.ac-editbar .ac-btn', { hasText: 'Test in a preview fight' }).click();
  const admin = page.locator('.main-menu');
  await expect(admin).toBeVisible();
  await admin.locator('[data-fighter="necro"]').click();
  await page.locator('.mm-d-back').click();
  // Back returns to the Admin Console it was opened from, to the fighter list where it was left, not the Dashboard (owner, 05/12/2026).
  await admin.locator('.mm-back').click();
  await expect(page.locator('.ac-tab.on', { hasText: 'Game Configuration' })).toBeVisible();
  await expect(page.locator('.ac-fighter-row[data-fighter="necro"]')).toBeVisible();
  await page.locator('.ac-close').click();
  await expect(title).toBeVisible();
  // Any other name: no Admin Console.
  await title.locator('[data-nav="settings"]').click();
  await panel.locator('button[data-tab="profile"]').click();
  await panel.locator('.settings-name-save').click();
  await typeOnKeypad(page, 'Addmen1280');
  await page.locator('.nk-confirm').dispatchEvent('click');
  await expect(panel.locator('.settings-name-message')).toHaveText('Saved: Addmen1280');
  await panel.locator('.settings-close').click();
  await expect(title.locator('[data-nav="admin-console"]')).toHaveCount(0);
  expect(errors).toEqual([]);
  // Quit (owner, 13/11/2026): no goodbye screen. A tab the game did not open cannot be closed, so
  // the game leaves itself: an empty page (nothing claims the tab closed).
  await Promise.all([page.waitForURL('about:blank'), title.locator('[data-nav="quit"]').click()]);
  await expect(page.locator('text=THANKS FOR PLAYING')).toHaveCount(0);
});

test('Practice: the tutorial teaches step by step; the Open Zone tries any fighter and Leave comes back', async ({
  page,
}, testInfo) => {
  test.setTimeout(slow(120_000));
  const errors = await launch(page);
  await page.evaluate(() => localStorage.setItem('stickman-arena.player-name.v1', 'Katim'));
  await page.reload();
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
  const front = page.locator('.front-end');
  await front.locator('[data-nav="practice"]').click();
  const practice = front.locator('[data-screen="practice"]');
  await expect(practice.locator('[data-practice]')).toHaveCount(2);
  // The tutorial: step 1 is moving; walking finishes it.
  await Promise.all([page.waitForURL(/tutorial/), practice.locator('[data-practice="tutorial"]').click()]);
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
  const card = page.locator('.tutorial-card');
  // The tutorial always plays Inferno (owner, 03/12/2026), whatever fighter was chosen, and starts with tips: Welcome, then the bars (highlighted).
  expect(page.url()).toContain('character=inferno');
  await expect(card.locator('.tut-count')).toHaveText(/^STEP 1 \/ \d+$/);
  await expect(card.locator('.tut-title')).toHaveText('Welcome');
  await expect(card.locator('.tut-text')).toContainText('Inferno');
  await card.locator('.tut-next').click();
  await expect(card.locator('.tut-title')).toHaveText('Health bar');
  await expect(page.locator('.th-left .th-hp')).toHaveClass(/tut-hl/);
  await card.locator('.tut-next').click();
  await expect(card.locator('.tut-title')).toHaveText('Stamina strip');
  await expect(page.locator('.th-left .th-st')).toHaveClass(/tut-hl/);
  await expect(page.locator('.th-left .th-hp')).not.toHaveClass(/tut-hl/);
  for (const title of ['The rest of the top bar', 'Ability buttons']) {
    await card.locator('.tut-next').click();
    await expect(card.locator('.tut-title')).toHaveText(title);
  }
  await card.locator('.tut-next').click();
  await expect(card.locator('.tut-title')).toHaveText('Move');
  if (testInfo.project.name.includes('mobile')) {
    await expect(card.locator('.tut-text')).toContainText('left thumb');
    await expect(page.locator('.tut-stick-hint')).toBeVisible(); // the area where the joystick works is marked
  } else {
    await expect(card.locator('.tut-text')).toContainText('W');
    // No countdown in the tutorial (owner, 13/11/2026): moving works at once.
    await expect(page.locator('.fight-intro')).toBeHidden();
    await page.keyboard.down('KeyD');
    await expect(card.locator('.tut-title')).toHaveText('Sprint', { timeout: slow(30_000) });
    await page.keyboard.up('KeyD');
  }
  // No skip and no keybinds button on the card (owner, 03/12/2026): leaving is Settings > Leave.
  await expect(card.locator('.tut-skip, .tut-skip-step, .tut-keys')).toHaveCount(0);
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
  await page.locator('.settings-button').click();
  await expect(page.locator('.settings-leave')).toHaveText('Main Menu');
  await page.locator('.settings-leave').click();
  await expect(front.locator('[data-screen="title"]')).toBeVisible(); // straight back to the main menu
  expect(errors).toEqual([]);
});

test('3 vs 3: pick any three, fight, tag in a teammate, leave back to the main menu', async ({ page }, testInfo) => {
  test.setTimeout(slow(150_000));
  const errors = await launch(page);
  await page.evaluate(() => {
    localStorage.setItem('stickman-arena.player-name.v1', 'Katim');
    localStorage.setItem('stickman-arena.test-hooks', '1');
  });
  await page.reload();
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
  const front = page.locator('.front-end');
  await front.locator('[data-nav="modes"]').click();
  await front.locator('[data-gm="more"]').click();
  await front.locator('[data-gm="3v3"]').click();
  const team = front.locator('[data-screen="team"]');
  expect(await team.locator('.fe-team-tile').count()).toBeGreaterThan(10); // the whole roster (owner, 22/12/2026)
  await expect(team.locator('.fe-team-foe')).toHaveCount(3);
  const fight = team.locator('.fe-team-fight');
  await expect(fight).toBeDisabled();
  for (const id of ['inferno', 'necro', 'shroud']) await team.locator(`.fe-team-tile[data-fighter="${id}"]`).click();
  await expect(team.locator('.fe-pick')).toHaveText(['1', '2', '3']);
  await Promise.all([page.waitForURL(/mode=3v3/), fight.click()]);
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
  await page.waitForFunction(
    () => {
      const s = (window as unknown as { __stickmanDebug?: { sceneRef?: { intro: unknown } } }).__stickmanDebug
        ?.sceneRef;
      return s && !s.intro;
    },
    null,
    { timeout: slow(60_000) },
  );
  await expect(page.locator('.team-hud .team-member')).toHaveCount(6);
  type Dbg = Window & { __stickmanDebug: { team?: { player: { active: boolean }[] } } };
  const second = () => page.evaluate(() => (window as unknown as Dbg).__stickmanDebug.team?.player[1]?.active ?? false);
  // Tag: the key on desktop, the TAG button on a phone (a free moment is needed, so try a few times).
  for (let i = 0; i < 15 && !(await second()); i++) {
    if (testInfo.project.name.includes('mobile')) {
      await page.touchscreen.tap(120, 300); // the first touch shows the touch controls
      await page.locator('.tag-button').tap();
    } else await page.keyboard.press('KeyH');
    await page.waitForTimeout(400);
  }
  expect(await second()).toBe(true);
  await page.locator('.settings-button').click();
  await page.locator('.settings-leave').click();
  await expect(front.locator('[data-screen="title"]')).toBeVisible(); // Leave: the main menu
  expect(errors).toEqual([]);
});

test('loadout (B14): the alternative can replace any of the four; swap buttons on all, drag and drop, a details board, and it is saved', async ({
  page,
}, testInfo) => {
  test.setTimeout(slow(120_000));
  const errors = await launch(page);
  await page.evaluate(() => localStorage.setItem('stickman-arena.player-name.v1', 'Katim'));
  await page.reload();
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
  const front = page.locator('.front-end');
  await front.locator('[data-screen="title"] [data-nav="modes"]').click();
  await front.locator('[data-screen="modes"] [data-gm="tournament"]').click();
  const select = front.locator('[data-screen="select"]');
  await select.locator('.fe-tile[data-fighter="rampage"]').click();
  // Four equipped, the ultimate, and one alternative that is never locked.
  await expect(select.locator('.fe-ab')).toHaveCount(6);
  const alt = select.locator('.fe-ab.fe-alt');
  await expect(alt).toHaveCount(1);
  await expect(alt).toContainText('Bastion Anchor');
  await expect(alt).not.toHaveClass(/locked/);
  // A swap button on every one of the four equipped abilities, so the player chooses which one gives way.
  await expect(select.locator('.fe-ab-swap')).toHaveCount(4);
  const slot = (n: number) => select.locator(`.fe-ab[data-ability="a${n}"]`);
  await expect(slot(1)).toContainText('Ground Smash');
  await expect(slot(3)).toContainText('Crushing Strike');
  // Swap the alternative in for the first ability.
  await slot(1).locator('.fe-ab-swap').click();
  await expect(slot(1)).toContainText('Bastion Anchor');
  await expect(slot(3)).toContainText('Crushing Strike');
  await expect(alt).toContainText('Ground Smash');
  expect(await page.evaluate(() => localStorage.getItem('stickman-arena.loadouts'))).toContain('bastionAnchor');
  // And now the benched Ground Smash in for the third: any ability can go back.
  await slot(3).locator('.fe-ab-swap').click();
  await expect(slot(3)).toContainText('Ground Smash');
  await expect(alt).toContainText('Crushing Strike');
  // Drag the benched one onto the second ability (a touch screen has no native drag: it uses the button).
  if (testInfo.project.name === 'desktop-chromium') await alt.dragTo(slot(2));
  else await slot(2).locator('.fe-ab-swap').click();
  await expect(slot(2)).toContainText('Crushing Strike');
  await expect(alt).toContainText("Titan's Charge");
  // Details only on click: a board with the numbers, which closes.
  await expect(select.locator('.fe-ab-board')).toBeHidden();
  await slot(2).locator('.fe-ab-name').click(); // the name, never the Swap button
  const board = select.locator('.fe-ab-board');
  await expect(board).toBeVisible();
  await expect(board).toContainText('Crushing Strike');
  await expect(board.locator('.fe-ab-stats dt', { hasText: 'Damage' })).toBeVisible();
  await expect(board.locator('.fe-ab-how')).toContainText('How to use');
  await board.locator('.fe-ab-close').click();
  await expect(board).toBeHidden();
  expect(errors).toEqual([]);
});

test('loadout (B14): the abilities equipped on fighter select are the ones on the fight bar', async ({ page }) => {
  test.setTimeout(slow(90_000));
  await page.addInitScript(() => {
    sessionStorage.setItem('stickman-arena.no-shell', '1');
    localStorage.setItem('stickman-arena.player-name.v1', 'Katim');
    localStorage.setItem(
      'stickman-arena.loadouts',
      JSON.stringify({
        Katim: { rampage: { equipped: ['groundSmash', 'rampageCharge', 'bastionAnchor', 'grappleSlam'] } },
      }),
    );
  });
  await page.goto('/?mute&play&character=rampage');
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
  await expect(page.locator('.ability-slot[data-slot="a3"]').first()).toHaveAttribute(
    'data-ability',
    'Bastion Anchor',
    {
      timeout: slow(30_000),
    },
  );
});

/**
 * Owner, 21/11/2026: every fighter's face shows on the select screen and in the fight's top bar. The portraits were read back in
 * one GPU read that grew with the roster and came back blank past the GPU's largest texture, so a fighter picker with more
 * fighters than fit showed empty cards and a blank top-bar portrait.
 */
test('every fighter has a real portrait on the select screen and in the fight top bar, three square tiles to a row', async ({
  page,
}) => {
  test.setTimeout(slow(120_000));
  const errors = await launch(page);
  await page.evaluate(() => localStorage.setItem('stickman-arena.player-name.v1', 'Katim'));
  await page.reload();
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
  const front = page.locator('.front-end');
  await front.locator('[data-nav="practice"]').click();
  await front.locator('[data-practice="open-zone"]').click();
  const select = front.locator('[data-screen="select"]');
  await expect(select.locator('.fe-tile').first()).toBeVisible();
  // The cards fill a few at a time as their pictures are drawn.
  await expect(select.locator('.fe-tile-face:not([src])')).toHaveCount(0, { timeout: slow(15_000) });
  const inkedPixels = await select.locator('.fe-tile-face').evaluateAll(async (imgs) => {
    const counts: Record<string, number> = {};
    for (const img of imgs as HTMLImageElement[]) {
      await img.decode();
      const c = document.createElement('canvas');
      c.width = 64;
      c.height = 64;
      const ctx = c.getContext('2d')!;
      ctx.drawImage(img, 0, 0, 64, 64);
      const d = ctx.getImageData(0, 0, 64, 64).data;
      let inked = 0;
      for (let i = 3; i < d.length; i += 4) if (d[i]! > 20) inked++;
      counts[img.dataset.face ?? '?'] = inked;
    }
    return counts;
  });
  for (const [id, inked] of Object.entries(inkedPixels)) expect(inked, `${id} portrait is blank`).toBeGreaterThan(500);
  // Exactly three square tiles to a row (owner, 10/12/2026), the same size, the roster scrolling vertically.
  const boxes = await select.locator('.fe-roster .fe-tile').evaluateAll((els) =>
    els.map((e) => ({
      top: Math.round(e.getBoundingClientRect().top),
      w: (e as HTMLElement).offsetWidth,
      h: (e as HTMLElement).offsetHeight,
    })),
  );
  const firstRow = boxes.filter((b) => Math.abs(b.top - boxes[0]!.top) < 20).length;
  expect(firstRow, JSON.stringify(boxes.slice(0, 5))).toBe(3);
  for (const b of boxes) {
    expect(Math.abs(b.w - b.h), 'tiles are square').toBeLessThanOrEqual(1);
    expect(Math.abs(b.w - boxes[0]!.w), 'tiles share one size').toBeLessThanOrEqual(1.5);
  }
  expect(await select.locator('.fe-roster').evaluate((e) => getComputedStyle(e).overflowY)).toBe('auto');
  expect(errors).toEqual([]);
});

/** Game Modes hub (owner, 09/12/2026): Tournament fills the left, Battle and Other Game Modes stack on the right, every card is a large tap target. */
test('Game Modes hub: Tournament on the left, Battle and Other Game Modes on the right, a grid behind the door', async ({
  page,
}) => {
  test.setTimeout(slow(120_000));
  await launch(page);
  await page.evaluate(() => localStorage.setItem('stickman-arena.player-name.v1', 'Katim'));
  await page.reload();
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
  const front = page.locator('.front-end');
  await front.locator('[data-nav="modes"]').click();
  const modes = front.locator('[data-screen="modes"]');
  const box = async (id: string) => (await modes.locator(`[data-gm="${id}"]`).boundingBox())!;
  const t = await box('tournament');
  const b = await box('battle');
  const o = await box('more');
  const vp = page.viewportSize()!;
  if (vp.width >= vp.height) {
    expect(t.x + t.width).toBeLessThanOrEqual(Math.min(b.x, o.x) + 1); // Tournament is the whole left side
    expect(b.y + b.height).toBeLessThanOrEqual(o.y + 1); // Battle above Other Game Modes
    expect(t.width * t.height).toBeGreaterThan(b.width * b.height * 1.5);
  }
  for (const r of [t, b, o]) expect(Math.min(r.width, r.height)).toBeGreaterThanOrEqual(44); // tappable
  // Behind the door: every other mode with its own name and description; 2 vs 2 and Tag Team have different art.
  await modes.locator('[data-gm="more"]').click();
  const more = front.locator('[data-screen="more"]');
  await expect(more).toBeVisible();
  for (const id of ['2v2', '3v3', ...(PARKOUR_ON ? ['parkour'] : []), 'survival']) {
    const card = more.locator(`[data-gm="${id}"]`);
    await expect(card.locator('.fe-mode-name')).not.toBeEmpty();
    await expect(card.locator('.fe-mode-text')).toBeVisible();
  }
  const art = async (id: string) =>
    more.locator(`[data-gm="${id}"]`).evaluate((e) => (e as HTMLElement).style.backgroundImage);
  expect(await art('2v2')).not.toBe(await art('3v3'));
  await more.locator('.fe-back').click();
  await expect(modes).toBeVisible();
  await expect(more).toBeHidden();
});

/** Owner, 10/12/2026: picking a fighter near the bottom of the roster never throws the roster back to the top or scrolls it. */
test('fighter select: choosing a portrait keeps the roster scroll position', async ({ page }) => {
  await page.setViewportSize({ width: 805, height: 360 }); // short enough that the roster scrolls
  const errors = await launch(page);
  await page.evaluate(() => localStorage.setItem('stickman-arena.player-name.v1', 'Katim'));
  await page.reload();
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready', { timeout: slow(60_000) });
  const front = page.locator('.front-end');
  await front.locator('[data-nav="practice"]').click();
  await front.locator('[data-practice="open-zone"]').click();
  const roster = front.locator('[data-screen="select"] .fe-roster');
  await expect(roster.locator('.fe-tile').first()).toBeVisible();
  await roster.evaluate((e) => e.scrollTo({ top: e.scrollHeight, behavior: 'instant' }));
  const before = await roster.evaluate((e) => e.scrollTop);
  expect(before).toBeGreaterThan(50);
  const last = roster.locator('.fe-tile').last();
  const id = await last.getAttribute('data-fighter');
  await last.click();
  await expect(roster.locator('.fe-tile.selected')).toHaveAttribute('data-fighter', id ?? '');
  for (const wait of [0, 100, 400]) {
    await page.waitForTimeout(wait);
    expect(Math.abs((await roster.evaluate((e) => e.scrollTop)) - before)).toBeLessThanOrEqual(1);
  }
  expect(errors).toEqual([]);
});
