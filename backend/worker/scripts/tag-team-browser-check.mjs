// Online Tag Team in two real browsers against a LOCAL Worker (owner, 03/12/2026). Needs, from the repo root:
//   (cd backend/worker && npx wrangler dev --local --port 8798 --var ALLOWED_ORIGIN:'*')
//   VITE_ONLINE_URL=http://localhost:8798 npx vite --port 4180 --host 127.0.0.1
//   node backend/worker/scripts/tag-team-browser-check.mjs [screenshot-dir]
// Two players each bring three fighters. A presses Tag (H) and B must see A's teammate come in; B taps the on-screen TAG button and A sees it; the team
// strips show on both; the Tag button is shown.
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
const CREW_A = ['inferno', 'shroud', 'voltar'];
const CREW_B = ['magix', 'kenshiro', 'necro'];
const { code } = await (await fetch(`${base}/api/rooms`, { method: 'POST' })).json();
const join = (name) =>
  new Promise((res) => {
    const ws = new WebSocket(`ws://localhost:8798/api/rooms/${code}/ws`);
    const c = { ws, token: null, errors: [], start: null };
    ws.onmessage = (e) => {
      const m = JSON.parse(e.data);
      if (m.t === 'room') c.token = m.room.token;
      if (m.t === 'error') c.errors.push(m.code);
      if (m.t === 'start') c.start = m;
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
s(a, { t: 'mode', mode: 'tag' });
await w(300);
s(a, { t: 'crew', fighters: CREW_A });
s(b, { t: 'crew', fighters: CREW_B });
await w(300);
s(a, { t: 'ready', ready: true });
s(b, { t: 'ready', ready: true });
await w(300);
s(a, { t: 'start' });
await w(1500);
check(
  'the server started a Tag Team fight with both teams',
  a.start?.mode === 'tag' && a.start.seats[1]?.crew?.join() === CREW_B.join(),
  a.errors.join(),
);
a.ws.close();
b.ws.close();
await w(300);

const browsers = [];
const phone = async (info) => {
  const browser = await chromium.launch();
  browsers.push(browser);
  const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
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
    const i = JSON.parse(v);
    localStorage.setItem(
      'stickman-arena.online-room.v1',
      JSON.stringify({ code: i.code, token: i.token, host: i.seat === 0 }),
    );
  }, JSON.stringify(info));
  await p.goto(`${page}?character=${info.mine}&opponent=${info.theirs}&scene=colosseum&online=&mute=&play=`);
  return { p, errs };
};
const A = await phone({
  code,
  token: a.token,
  seat: 0,
  name: 'ANN',
  arena: 'colosseum',
  mine: CREW_A[0],
  theirs: CREW_B[0],
  mode: 'tag',
  crew: CREW_A,
  foeCrew: CREW_B,
});
const B = await phone({
  code,
  token: b.token,
  seat: 1,
  name: 'BOB',
  arena: 'colosseum',
  mine: CREW_B[0],
  theirs: CREW_A[0],
  mode: 'tag',
  crew: CREW_B,
  foeCrew: CREW_A,
});
const ids = (h) =>
  h.p.evaluate(() => {
    const sc = window.__stickmanDebug?.sceneRef;
    return sc ? [sc.playerFighter.def.id, sc.dummyFighter.def.id, sc.simTimeS] : null;
  });
for (const h of [A, B]) {
  for (let i = 0; i < 120; i++) {
    const r = await ids(h);
    if (r && r[2] > 3) break;
    await w(500);
  }
}
const a0 = await ids(A);
const b0 = await ids(B);
check(
  'both phones start with the two leads',
  a0?.[0] === 'inferno' && a0?.[1] === 'magix' && b0?.[0] === 'magix' && b0?.[1] === 'inferno',
  `${a0} | ${b0}`,
);
check(
  'the team strips and the TAG button show on both',
  (await A.p.locator('.team-hud').isVisible()) &&
    (await B.p.locator('.tag-button').isVisible()) &&
    (await A.p.locator('.team-strip').count()) >= 2,
);
if (shots) await A.p.screenshot({ path: `${shots}/tag-start.png` });

await A.p.keyboard.press('h');
await w(1500);
const a1 = await ids(A);
const b1 = await ids(B);
check('A pressed Tag: A shows shroud in the arena', a1?.[0] === 'shroud', String(a1));
check("B sees A's teammate come in and keeps its own lead", b1?.[1] === 'shroud' && b1?.[0] === 'magix', String(b1));

await w(5000); // the Tag cooldown
await B.p.locator('.tag-button').tap();
await w(1500);
const a2 = await ids(A);
const b2 = await ids(B);
check(
  'B tapped TAG: B shows kenshiro and A sees it',
  b2?.[0] === 'kenshiro' && a2?.[1] === 'kenshiro',
  `${b2} | ${a2}`,
);
if (shots) await B.p.screenshot({ path: `${shots}/tag-after.png` });
check('no console errors', A.errs.length === 0 && B.errs.length === 0, [...A.errs, ...B.errs].slice(0, 3).join(' | '));
for (const x of browsers) await x.close();
console.log(failed === 0 ? 'ALL PASS' : `${failed} FAILED`);
process.exit(failed === 0 ? 0 : 1);
