// Tag Team in the multiplayer LOBBY, in a real browser against a LOCAL Worker (owner, 03/12/2026). Same setup as tag-team-browser-check.mjs.
import { chromium } from 'playwright';

const base = 'http://localhost:8798';
const page = 'http://127.0.0.1:4180/';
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
    const c = { ws, token: null, room: null };
    ws.onmessage = (e) => {
      const m = JSON.parse(e.data);
      if (m.t === 'room') {
        c.token = m.room.token;
        c.room = m.room;
      }
    };
    ws.onopen = () => {
      ws.send(JSON.stringify({ t: 'hello', name }));
      res(c);
    };
  });
const host = await join('ANN'); // the page below takes over this seat
const guest = await join('BOB');
await w(400);
host.ws.close();
guest.ws.send(JSON.stringify({ t: 'crew', fighters: ['rawa', 'vesper', 'inferno'] })); // refused: the room is not in Tag Team yet
const browser = await chromium.launch();
const p = await (await browser.newContext({ viewport: { width: 844, height: 390 } })).newPage();
const errs = [];
p.on('pageerror', (e) => errs.push(String(e)));
await p.addInitScript(
  (v) => {
    localStorage.setItem('stickman-arena.test-hooks', '1');
    localStorage.setItem('stickman-arena.player-name.v1', 'ANN');
    localStorage.setItem('stickman-arena.online-room.v1', JSON.stringify(v));
  },
  { code, token: host.token, host: true },
);
await p.goto(`${page}?lobby=&mute=`);
await p.waitForSelector('.ol-mode[data-value="tag"]', { timeout: 20000 });
check('Tag Team is a real choice for the host', await p.locator('.ol-mode[data-value="tag"]').isEnabled());
await p.locator('.ol-mode[data-value="tag"]').click();
await p.locator('[data-tab=you]').click();
await p.waitForSelector('.ol-crew-pick');
check('three fighter pickers show and the single picker is gone', (await p.locator('.ol-crew-pick').count()) === 3);
check('Ready waits for a team', await p.getByRole('button', { name: 'Ready', exact: true }).isDisabled());
// Each slot opens the game's fighter-select screen; its tile picks, SELECT returns to the lobby.
const pick = async (i, label) => {
  await p.locator('.ol-crew-pick').nth(i).click();
  await p.locator(`.fe-tile[data-fighter="${label.toLowerCase()}"]`).click();
  await p.locator('.fe-select-ok').click();
  await p.waitForSelector('.ol-crew-pick', { state: 'visible' });
};
await pick(0, 'Inferno');
await p.locator('.ol-crew-pick').nth(1).click();
await p.waitForSelector('.fe-tile[data-fighter="inferno"]', { state: 'visible' });
check(
  'a fighter already in the team cannot be picked twice',
  (await p.locator('.fe-tile.taken[data-fighter="inferno"]').count()) === 1,
);
await p.locator('.fe-sel-actions .fe-back').click();
await p.waitForSelector('.ol-crew-pick', { state: 'visible' });
await pick(2, 'Shroud');
await pick(1, 'Voltar');
await w(700);
check(
  'three different fighters make a team and Ready opens',
  await p.getByRole('button', { name: 'Ready', exact: true }).isEnabled(),
);
check('the room lists the team', (await p.locator('.ol-members').textContent()).includes('Inferno, Voltar, Shroud'));
await p.screenshot({ path: process.argv[2] ? `${process.argv[2]}/tag-lobby.png` : '/dev/null' });
check('no page errors', errs.length === 0, errs.join('|'));
await browser.close();
guest.ws.close();
console.log(failed === 0 ? 'ALL PASS' : `${failed} FAILED`);
process.exit(failed === 0 ? 0 : 1);
