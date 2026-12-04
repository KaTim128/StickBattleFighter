// Multiplayer selection UI (owner, 03/12/2026), real browsers against a LOCAL Worker. Same setup as lobby-fit-check.mjs.
//   node backend/worker/scripts/selection-ui-check.mjs [screenshot-dir]
import { chromium } from 'playwright';

const base = 'http://localhost:8798';
const page = 'http://127.0.0.1:4180/';
const shots = process.argv[2];
const w = (ms) => new Promise((r) => setTimeout(r, ms));
let failed = 0;
const check = (name, ok, extra = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? `  (${extra})` : ''}`);
  if (!ok) failed++;
};
const { code } = await (await fetch(`${base}/api/rooms`, { method: 'POST' })).json();
const join = (name) =>
  new Promise((res) => {
    const ws = new WebSocket(`ws://localhost:8798/api/rooms/${code}/ws`);
    const c = { ws, token: null };
    ws.onmessage = (e) => {
      const m = JSON.parse(e.data);
      if (m.t === 'room') c.token = m.room.token;
    };
    ws.onopen = () => {
      ws.send(JSON.stringify({ t: 'hello', name }));
      res(c);
    };
  });
const host = await join('ANN');
const guest = await join('BOB');
await w(400);
host.ws.close();
guest.ws.close();
const browser = await chromium.launch();
const open = async (name, tok, isHost) => {
  const p = await (await browser.newContext({ viewport: { width: 844, height: 390 } })).newPage();
  p.errs = [];
  p.on('pageerror', (e) => p.errs.push(String(e)));
  await p.addInitScript(
    (v) => {
      localStorage.setItem('stickman-arena.test-hooks', '1');
      localStorage.setItem('stickman-arena.player-name.v1', v.name);
      localStorage.setItem(
        'stickman-arena.online-room.v1',
        JSON.stringify({ code: v.code, token: v.token, host: v.host }),
      );
    },
    { name, code, token: tok, host: isHost },
  );
  await p.goto(`${page}?lobby=&mute=`);
  await p.waitForSelector('.ol-room', { timeout: 20000 });
  return p;
};
const h = await open('ANN', host.token, true);
const g = await open('BOB', guest.token, false);

check(
  'no browser dropdowns or check boxes in the lobby',
  (await h.locator('select, input[type=checkbox]').count()) === 0,
);
// Unselected options look pressable: full opacity, not disabled.
const op = await h
  .locator('.ol-mode:not(.selected)')
  .evaluateAll((bs) => bs.map((b) => [getComputedStyle(b).opacity, b.disabled]));
check(
  'unselected mode buttons are not faded or disabled',
  op.length > 0 && op.every(([o, d]) => o === '1' && !d),
  JSON.stringify(op),
);
const col = async (p, sel) =>
  p
    .locator(sel)
    .first()
    .evaluate((b) => getComputedStyle(b).backgroundImage);
check(
  'selected differs from unselected',
  (await col(h, '.ol-mode.selected')) !== (await col(h, '.ol-mode:not(.selected)')),
);

// Live sync: the host picks 2 vs 2 and an arena, the guest sees both with no refresh.
await h.locator('.ol-mode[data-value="2v2"]').click();
await h.locator('.ol-mode[data-value="office"]').click();
await w(700);
check(
  'guest sees the host mode live',
  (await g.locator('.ol-sum').textContent()).toLowerCase().includes('2 vs 2'),
  await g.locator('.ol-sum').textContent(),
);
check('guest summary shows the arena', (await g.locator('.ol-sum').textContent()).includes('Office'));
await g.locator('[data-tab=match]').click();
check(
  'guest Match tab highlights the host mode',
  (await g.locator('.ol-mode.selected[data-value="2v2"]').count()) === 1,
);
check(
  'guest buttons are not greyed',
  await g
    .locator('.ol-mode:not(.selected)')
    .evaluateAll((bs) => bs.every((b) => getComputedStyle(b).opacity === '1' && !b.disabled)),
);
await g.locator('.ol-mode[data-value="duel"]').click({ force: true });
await w(400);
check('a guest cannot change the mode', (await h.locator('.ol-mode.selected[data-value="2v2"]').count()) === 1);
await h.locator('.ol-mode[data-value="duel"]').click();
await w(600);
check(
  'host change back reaches the guest',
  (await g.locator('.ol-sum').textContent()).toLowerCase().includes('1 vs 1'),
);

// Fighter selection uses the real select screen.
await h.locator('[data-tab=you]').click();
check('no fighter dropdown', (await h.locator('select').count()) === 0);
await h.locator('.ol-fighter-pick').click();
await h.waitForSelector('.fe-tile[data-fighter="rampage"]', { state: 'visible' });
check(
  'select screen shows portraits and details',
  (await h.locator('.fe-tile').count()) >= 16 && (await h.locator('.fe-stat').count()) === 6,
);
check(
  'arena/difficulty are not on the multiplayer picker',
  (await h.locator('.fe-sel-bar [data-arena], .fe-sel-bar [data-difficulty], .fe-sel-bar .ui-picker').count()) === 0,
);
if (shots) await h.screenshot({ path: `${shots}/mp-select.png` });
await h.locator('.fe-tile[data-fighter="rampage"]').click();
await h.locator('.fe-select-ok').click();
await h.waitForSelector('.ol-fighter-pick', { state: 'visible' });
await w(500);
check('lobby shows the chosen fighter', (await h.locator('.ol-fighter-pick').textContent()).includes('Titan'));
check(
  'guest sees the host fighter in the players list',
  (await g.locator('.ol-members').textContent()).includes('Titan'),
);
// Back from the picker changes nothing.
await h.locator('.ol-fighter-pick').click();
await h.locator('.fe-tile[data-fighter="necro"]').click();
await h.locator('.fe-sel-actions .fe-back').click();
await h.waitForSelector('.ol-fighter-pick', { state: 'visible' });
await w(400);
check('Back keeps the old fighter', (await h.locator('.ol-fighter-pick').textContent()).includes('Titan'));
check('Ready opens', await h.getByRole('button', { name: 'Ready', exact: true }).isEnabled());
if (shots) {
  await h.screenshot({ path: `${shots}/mp-lobby-you.png` });
  await h.locator('[data-tab=match]').click();
  await h.screenshot({ path: `${shots}/mp-lobby-match.png` });
  await g.screenshot({ path: `${shots}/mp-guest.png` });
}

check('no page errors', h.errs.length + g.errs.length === 0, [...h.errs, ...g.errs].join('|'));
await browser.close();
console.log(failed === 0 ? 'ALL PASS' : `${failed} FAILED`);
process.exit(failed === 0 ? 0 : 1);
