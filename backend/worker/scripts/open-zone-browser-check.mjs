// Two real browsers in the multiplayer Open Zone (owner, 03/12/2026) against a LOCAL Worker. Needs, from the repo root:
//   (cd backend/worker && npx wrangler dev --local --port 8798 --var ALLOWED_ORIGIN:'*')
//   VITE_ONLINE_URL=http://localhost:8798 npx vite --port 4180 --host 127.0.0.1
//   node backend/worker/scripts/open-zone-browser-check.mjs [screenshot-dir]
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
s(a, { t: 'mode', mode: 'open' });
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
  const ctx = await browser.newContext({ viewport: { width: 1000, height: 560 }, deviceScaleFactor: 1 });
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
    // The lobby saved the room when these players joined it; this test skips the lobby, so it saves it the same way.
    const i = JSON.parse(v);
    localStorage.setItem(
      'stickman-arena.online-room.v1',
      JSON.stringify({ code: i.code, token: i.token, host: i.seat === 0 }),
    );
  }, JSON.stringify(info));
  await p.goto(`${page}?character=${mine}&opponent=${theirs}&scene=colosseum&online=&mute=&play=`);
  return { p, errs };
};
const A = await phone(
  { code, token: a.token, seat: 0, name: 'ANN', arena: 'colosseum', mine: 'inferno', theirs: 'shroud', mode: 'open' },
  'inferno',
  'shroud',
);
const B = await phone(
  { code, token: b.token, seat: 1, name: 'BOB', arena: 'colosseum', mine: 'shroud', theirs: 'inferno', mode: 'open' },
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
  'no on-screen Open Zone buttons (Respawn is automatic, Change and Leave are in Settings)',
  (await A.p.locator('.online-open-bar').count()) === 0,
);
check(
  'there is no match HUD result: scene has no match',
  await A.p.evaluate(() => window.__stickmanDebug.sceneRef.match === null),
);
const ids = (h) =>
  h.p.evaluate(() => [
    window.__stickmanDebug.sceneRef.playerFighter.def.id,
    window.__stickmanDebug.sceneRef.dummyFighter.def.id,
  ]);
console.log('A sees', await ids(A), 'B sees', await ids(B));

// A changes fighter through the picker: both screens must follow.
await A.p.locator('[aria-label="Settings"]').first().click();
await A.p.locator('.settings-change-character').click();
await A.p.waitForSelector('.char-picker:not([hidden])');
const options = A.p.locator('.cp-grid button');
const n = await options.count();
let picked = null;
for (let i = 0; i < n && !picked; i++) {
  const o = options.nth(i);
  const name = (await o.textContent()) ?? '';
  if (!/inferno|shroud/i.test(name)) {
    picked = name.trim();
    await o.click();
  }
}
await w(1500);
const [aMine] = await ids(A);
const [, bTheirs] = await ids(B);
check('A changed fighter on A', aMine !== 'inferno', `now ${aMine} (${picked})`);
check('B sees A as the new fighter', bTheirs === aMine, `B sees ${bTheirs}`);
if (shots) await A.p.screenshot({ path: `${shots}/open-a.png` });
if (shots) await B.p.screenshot({ path: `${shots}/open-b.png` });

// B is knocked out and gets back up by itself.
await B.p.evaluate(() => window.__stickmanDebug.sceneRef.playerFighter.combatant.eliminate());
await w(9000);
const hp = await B.p.evaluate(() => {
  const f = window.__stickmanDebug.sceneRef.playerFighter;
  return f.combatant.isKo ? 0 : f.combatant.hp / f.combatant.stats.maxHp;
});
check('B got back up at full health by itself', hp > 0.95, String(hp));

// End: both land in the lobby, in the same room.
// Leave (in Settings) goes back to the lobby; in the Open Zone it ends for both.
await A.p.locator('[aria-label="Settings"]').first().click();
await A.p.locator('.settings-leave').click();
await w(5000);
for (const [name, h] of [
  ['A', A],
  ['B', B],
]) {
  const url = h.p.url();
  const inLobby = await h.p.locator('.ol-room').count();
  check(`${name} is back in the room's lobby`, url.includes('lobby') && inLobby === 1, url);
}
const codeShown = await A.p.locator('.ol-code').first().textContent();
check('the lobby shows the same room code', codeShown?.trim() === code, codeShown ?? '');
check('no console errors', A.errs.length === 0 && B.errs.length === 0, [...A.errs, ...B.errs].slice(0, 3).join(' | '));
for (const x of browsers) await x.close();
console.log(failed === 0 ? 'ALL PASS' : `${failed} FAILED`);
process.exit(failed === 0 ? 0 : 1);
