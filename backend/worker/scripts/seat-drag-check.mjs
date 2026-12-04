// Host seat swapping and the 2 vs 2 bot-game join (owner, 03/12/2026), real browsers against a LOCAL Worker (same setup as selection-ui-check.mjs).
//   node backend/worker/scripts/seat-drag-check.mjs [screenshot-dir]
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
const newRoom = async () => (await (await fetch(`${base}/api/rooms`, { method: 'POST' })).json()).code;
const join = (code, name) =>
  new Promise((res) => {
    const ws = new WebSocket(`ws://localhost:8798/api/rooms/${code}/ws`);
    const c = { ws, token: null, room: null };
    ws.onmessage = (e) => {
      const m = JSON.parse(e.data);
      if (m.t === 'room') {
        c.room = m.room;
        c.token = m.room.token;
      }
    };
    ws.onopen = () => {
      ws.send(JSON.stringify({ t: 'hello', name }));
      res(c);
    };
  });
const send = (c, m) => c.ws.send(JSON.stringify(m));

// 1. Two against two bots: the joiner stands beside the host (team 0).
{
  const code = await newRoom();
  const host = await join(code, 'ANN');
  await w(200);
  send(host, { t: 'mode', mode: '2v2' });
  send(host, { t: 'bots', fill: 'foes', difficulty: 'easy' });
  await w(300);
  const guest = await join(code, 'BOB');
  await w(400);
  check(
    'bots game: joiner lands on the host side',
    guest.room.members.every((m) => m.team === 0),
    JSON.stringify(guest.room.members.map((m) => m.team)),
  );
  host.ws.close();
  guest.ws.close();
}

// 2. Four players: the host drags one player onto another to swap places.
const code = await newRoom();
const host = await join(code, 'ANN');
await w(200);
send(host, { t: 'mode', mode: '2v2' });
await w(300);
const others = [];
for (const n of ['BOB', 'CAL', 'DEE']) others.push(await join(code, n));
await w(500);
const names = (c) => c.room.members.map((m) => `${m.name}:${m.team}`).join(' ');
const before = names(others[0]);
const tok = host.token;
host.ws.close();
const browser = await chromium.launch();
const p = await (await browser.newContext({ viewport: { width: 844, height: 390 } })).newPage();
const errs = [];
p.on('pageerror', (e) => errs.push(String(e)));
await p.addInitScript(
  (v) => {
    localStorage.setItem('stickman-arena.test-hooks', '1');
    localStorage.setItem('stickman-arena.player-name.v1', 'ANN');
    localStorage.setItem('stickman-arena.online-room.v1', JSON.stringify({ code: v.code, token: v.token, host: true }));
  },
  { code, token: tok },
);
await p.goto(`${page}?lobby=&mute=`);
await p.waitForSelector('.ol-room', { timeout: 20000 });
await w(600);
if (shots) await p.screenshot({ path: `${shots}/seat-before.png` });
check('host sees the drag hint', (await p.locator('.ol-drag-hint').count()) === 1);
const rows = p.locator('.ol-members li[data-id]');
check('four player rows', (await rows.count()) === 4, String(await rows.count()));
const a = await rows.nth(0).boundingBox();
const b = await rows.nth(2).boundingBox(); // the rows run team A then team B: the third is BOB, on the other side
await p.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
await p.mouse.down();
await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 8 });
await p.mouse.up();
await w(700);
const after = names(others[0]);
const teamOf = (n) => others[0].room.members.find((m) => m.name === n).team;
check(
  'dragging the host onto a player on the other side swaps their sides',
  teamOf('ANN') === 1 && teamOf('BOB') === 0,
  `${before}  ->  ${after}`,
);
const rowText = await p.locator('.ol-members li[data-id] .ol-name').allTextContents();
check(
  'the lobby lists BOB on side A and ANN on side B',
  rowText.slice(0, 2).includes('BOB') && rowText.slice(2).includes('ANN'),
  rowText.join(','),
);
if (shots) await p.screenshot({ path: `${shots}/seat-after.png` });
check('no page errors', errs.length === 0, errs.join('|'));
await browser.close();
for (const o of others) o.ws.close();
console.log(failed ? 'FAILED' : 'ALL PASS');
process.exit(failed ? 1 : 0);
