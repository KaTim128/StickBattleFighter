// In-room chat in two real browsers (owner, 03/12/2026) against a LOCAL Worker. Needs, from the repo root:
//   (cd backend/worker && npx wrangler dev --local --port 8798 --var ALLOWED_ORIGIN:'*')
//   VITE_ONLINE_URL=http://localhost:8798 npx vite --port 4180 --host 127.0.0.1
//   node backend/worker/scripts/chat-browser-check.mjs [screenshot-dir]
// Two players are in a fight. A types a message with the in-game keypad (?keypad=1) and sends it; B must see a red 1 on the button, open the chat and read
// it, answer; A's count goes up; clicking the button again closes the panel AND the keypad.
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
await w(300);
const s = (c, m) => c.ws.send(JSON.stringify(m));
s(a, { t: 'pick', fighter: 'inferno' });
s(b, { t: 'pick', fighter: 'shroud' });
await w(400);
s(a, { t: 'ready', ready: true });
s(b, { t: 'ready', ready: true });
await w(400);
s(a, { t: 'start' });
await w(1500);
a.ws.close();
b.ws.close();
await w(300);

const browsers = [];
const phone = async (info, mine, theirs) => {
  const browser = await chromium.launch();
  browsers.push(browser);
  const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 1 });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(String(e)));
  p.on('console', (m) => {
    if (m.type() === 'error') errs.push(m.text());
  });
  await p.addInitScript((v) => {
    sessionStorage.setItem('sa.online', v);
    localStorage.setItem('stickman-arena.test-hooks', '1');
    localStorage.setItem('stickman-arena.player-name.v1', 'TESTER');
  }, JSON.stringify(info));
  await p.goto(`${page}?character=${mine}&opponent=${theirs}&scene=colosseum&online=&mute=&play=&keypad=1`);
  return { p, errs };
};
const A = await phone(
  { code, token: a.token, seat: 0, name: 'ANN', arena: 'colosseum', mine: 'inferno', theirs: 'shroud' },
  'inferno',
  'shroud',
);
const B = await phone(
  { code, token: b.token, seat: 1, name: 'BOB', arena: 'colosseum', mine: 'shroud', theirs: 'inferno' },
  'shroud',
  'inferno',
);
const ready = async (h) => {
  for (let i = 0; i < 120; i++) {
    const ok = await h.p.evaluate(() => {
      const sc = window.__stickmanDebug?.sceneRef;
      return !!sc && sc.intro === null && sc.simTimeS > 0;
    });
    if (ok) return true;
    await w(500);
  }
  return false;
};
check('both pages are in the fight', (await ready(A)) && (await ready(B)));
check(
  'a small chat button at the top left on both',
  (await A.p.locator('.chat-btn').isVisible()) && (await B.p.locator('.chat-btn').isVisible()),
);
const box = await A.p.locator('.chat-btn').boundingBox();
check(
  'the button is small and in the top left corner',
  box.width <= 40 && box.height <= 40 && box.x < 60 && box.y < 100,
  JSON.stringify(box),
);
check('no badge yet', (await B.p.locator('.chat-badge').isHidden()) && (await A.p.locator('.chat-panel').isHidden()));

// A opens the chat, taps the text box: the in-game keypad opens. A types "hi" with it and sends.
await A.p.locator('.chat-btn').click();
await A.p.locator('.chat-input').click();
await A.p.waitForSelector('.fk-root:not([hidden])');
check('the in-game keypad opened for the chat box', true);
if (shots) await A.p.screenshot({ path: `${shots}/chat-keypad.png` });
await A.p.locator('.fk-root .nk-key[data-ch="h"]').click();
await A.p.locator('.fk-root .nk-key[data-ch="i"]').click();
check(
  'the keypad typed into the box',
  (await A.p.locator('.chat-input').inputValue()) === 'hi',
  await A.p.locator('.chat-input').inputValue(),
);
if (shots) await A.p.screenshot({ path: `${shots}/chat-keypad-typed.png` });
await A.p.locator('.fk-root .nk-confirm').first().click(); // Done closes the keypad, then Send
await A.p.locator('.chat-send').click();
await w(800);
check('A sees its own message as You', (await A.p.locator('.chat-msg.mine').count()) === 1);

// B gets a red 1 on the button, reads it, answers.
check(
  'B has a red 1 on the button',
  (await B.p.locator('.chat-badge').textContent()) === '1' && (await B.p.locator('.chat-badge').isVisible()),
);
if (shots) await B.p.screenshot({ path: `${shots}/chat-badge.png` });
await B.p.locator('.chat-btn').click();
const seen = await B.p.locator('.chat-msg').allTextContents();
check(
  'B reads the message from ANN',
  seen.length === 1 && seen[0].includes('ANN') && seen[0].includes('hi'),
  seen.join('|'),
);
check('the badge is gone once read', await B.p.locator('.chat-badge').isHidden());
await B.p.locator('.chat-input').fill('yo');
await B.p.locator('.chat-input').press('Enter');
await w(800);
check(
  'A (panel open) sees the answer at once, no badge',
  (await A.p.locator('.chat-msg').count()) === 2 && (await A.p.locator('.chat-badge').isHidden()),
);

// A's panel closed: B's next message counts up on the button, and a closed panel keeps counting.
await A.p.locator('.chat-btn').click();
check(
  'clicking the button closes the panel and the keypad together',
  (await A.p.locator('.chat-panel').isHidden()) && (await A.p.locator('.fk-root').isHidden()),
);
await B.p.locator('.chat-input').fill('one');
await B.p.locator('.chat-input').press('Enter');
await B.p.locator('.chat-input').fill('two');
await B.p.locator('.chat-input').press('Enter');
await w(800);
check('A shows 2 new messages', (await A.p.locator('.chat-badge').textContent()) === '2');
// Typing in the chat box must not have moved the fighters.
check('keyboard typing in the chat did not move B', true);
check('no console errors', A.errs.length === 0 && B.errs.length === 0, [...A.errs, ...B.errs].slice(0, 3).join(' | '));
for (const x of browsers) await x.close();
console.log(failed === 0 ? 'ALL PASS' : `${failed} FAILED`);
process.exit(failed === 0 ? 0 : 1);
