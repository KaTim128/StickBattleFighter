// Chat in the multiplayer LOBBY and its layout against the keypad, on a phone (landscape and portrait) and a desktop window (owner, 03/12/2026).
// Same setup as chat-browser-check.mjs. Usage: node backend/worker/scripts/chat-lobby-check.mjs [screenshot-dir]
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
const a = await join('ANN');
const b = await join('BOB');
await w(500);
const browser = await chromium.launch();
for (const [label, size] of [
  ['phone landscape', { width: 844, height: 390 }],
  ['phone portrait', { width: 390, height: 844 }],
  ['desktop', { width: 1280, height: 720 }],
]) {
  const ctx = await browser.newContext({ viewport: size });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(String(e)));
  await p.addInitScript(
    (v) => {
      localStorage.setItem('stickman-arena.test-hooks', '1');
      localStorage.setItem('stickman-arena.player-name.v1', 'TESTER');
      localStorage.setItem('stickman-arena.online-room.v1', JSON.stringify(v));
    },
    { code, token: b.token, host: false },
  );
  await p.goto(`${page}?lobby=&mute=&keypad=1`);
  await p.waitForSelector('.chat-btn:not([hidden])', { timeout: 20000 }).catch(() => {});
  check(`${label}: the chat button shows in the lobby`, await p.locator('.chat-btn').isVisible());
  await p.locator('.chat-btn').click();
  a.ws.send(JSON.stringify({ t: 'chat', text: 'hello from ANN' }));
  a.ws.send(JSON.stringify({ t: 'chat', text: 'second line to fill the list' }));
  a.ws.send(JSON.stringify({ t: 'chat', text: 'third line' }));
  await w(900);
  check(`${label}: messages show`, (await p.locator('.chat-msg').count()) >= 3);
  await p.locator('.chat-input').click();
  await p.waitForSelector('.fk-root:not([hidden]) .fk-panel');
  await w(400);
  const chat = await p.locator('.chat-panel').boundingBox();
  const kp = await p.locator('.fk-root:not([hidden]) .fk-panel').boundingBox();
  const clear = chat.y + chat.height <= kp.y + 1 || chat.x + chat.width <= kp.x || chat.x >= kp.x + kp.width;
  check(
    `${label}: the chat display does not overlap the keypad`,
    clear,
    `chat ${Math.round(chat.y)}..${Math.round(chat.y + chat.height)} keypad top ${Math.round(kp.y)}`,
  );
  if (shots) await p.screenshot({ path: `${shots}/lobby-${label.replace(' ', '-')}.png` });
  await p.locator('.chat-btn').click();
  check(
    `${label}: button again closes both`,
    (await p.locator('.chat-panel').isHidden()) && (await p.locator('.fk-root').isHidden()),
  );
  check(`${label}: no page errors`, errs.length === 0, errs.join('|'));
  await ctx.close();
}
await browser.close();
console.log(failed === 0 ? 'ALL PASS' : `${failed} FAILED`);
process.exit(failed === 0 ? 0 : 1);
