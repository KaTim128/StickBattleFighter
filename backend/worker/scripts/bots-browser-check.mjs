// Online 2 vs 2 with AI bots in a real browser against a LOCAL Worker (owner, 03/12/2026). Needs, from the repo root:
//   (cd backend/worker && npx wrangler dev --local --port 8798 --var ALLOWED_ORIGIN:'*')
//   VITE_ONLINE_URL=http://localhost:8798 npx vite --port 4180 --host 127.0.0.1
//   node backend/worker/scripts/bots-browser-check.mjs [screenshot-dir]
// Two games: two players against two bots, and one player a side with a bot partner each. The server says which seats are bots and how smart; the page
// plays those fighters with the scene's own AI and keeps them close to the server's copy; nothing errors.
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
const join = (code, name) =>
  new Promise((res) => {
    const ws = new WebSocket(`ws://localhost:8798/api/rooms/${code}/ws`);
    const c = { ws, token: null, errors: [], start: null, snap: null };
    ws.onmessage = (e) => {
      const m = JSON.parse(e.data);
      if (m.t === 'room') c.token = m.room.token;
      if (m.t === 'error') c.errors.push(m.code);
      if (m.t === 'start') c.start = m;
      if (m.t === 'snap') c.snap = m.s;
    };
    ws.onopen = () => {
      ws.send(JSON.stringify({ t: 'hello', name }));
      res(c);
    };
  });
const s = (c, m) => c.ws.send(JSON.stringify(m));
const browser = await chromium.launch();

async function game(fill, level) {
  const { code } = await (await fetch(`${base}/api/rooms`, { method: 'POST' })).json();
  const a = await join(code, 'ANN');
  const b = await join(code, 'BOB');
  await w(300);
  s(a, { t: 'mode', mode: '2v2' });
  await w(200);
  s(a, { t: 'bots', fill, difficulty: level });
  await w(200);
  s(a, { t: 'pick', fighter: 'inferno' });
  s(b, { t: 'pick', fighter: 'shroud' });
  await w(300);
  s(a, { t: 'ready', ready: true });
  s(b, { t: 'ready', ready: true });
  await w(300);
  s(a, { t: 'start' });
  await w(1500);
  const bots = a.start?.seats.flatMap((x, i) => (x.bot ? [i] : [])) ?? [];
  const want = fill === 'foes' ? '2,3' : '1,3';
  check(`${fill}: the server starts the fight with bots in seats ${want}`, bots.join() === want, `${bots} ${a.errors}`);
  check(`${fill}: the start message carries the bot level`, a.start?.difficulty === level);
  check(
    `${fill}: every bot has a fighter`,
    a.start?.seats.every((x) => x.fighter),
  );
  // The page is seat 0 (host ANN). It is told which seats are bots and plays them with the scene's AI.
  const seats = a.start.seats;
  const info = {
    code,
    token: a.token,
    seat: 0,
    name: 'ANN',
    arena: 'colosseum',
    mine: seats[0].fighter,
    theirs: seats[2].fighter,
    mode: '2v2',
    ally: seats[1].fighter,
    foe2: seats[3].fighter,
    botSeats: bots,
    difficulty: level,
  };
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
    localStorage.setItem('stickman-arena.player-name.v1', 'ANN');
    const i = JSON.parse(v);
    localStorage.setItem('stickman-arena.online-room.v1', JSON.stringify({ code: i.code, token: i.token, host: true }));
  }, JSON.stringify(info));
  await p.goto(
    `${page}?character=${info.mine}&opponent=${info.theirs}&mode=2v2&ally=${info.ally}&foe=${info.foe2}&scene=colosseum&online=&mute=&play=`,
  );
  const positions = () =>
    p.evaluate(() => {
      const sc = window.__stickmanDebug?.sceneRef;
      if (!sc || sc.squad.length < 2) return null;
      const at = (f) => [Math.round(f.x * 10) / 10, Math.round(f.y * 10) / 10];
      return {
        t: sc.simTimeS,
        me: at(sc.playerFighter),
        ally: at(sc.squad[0]),
        foeA: at(sc.dummyFighter),
        foeB: at(sc.squad[1]),
      };
    });
  let first = null;
  for (let i = 0; i < 120; i++) {
    first = await positions();
    if (first && first.t > 2) break;
    await w(500);
  }
  check(`${fill}: the page loaded the fight`, !!first && first.t > 2);
  await w(7000);
  const later = await positions();
  const server = b.snap;
  const dist = (u, v) => Math.hypot(u[0] - v[0], u[1] - v[1]);
  const botKeys = fill === 'foes' ? ['foeA', 'foeB'] : ['ally', 'foeB'];
  const botSeat = { ally: 1, foeA: 2, foeB: 3 };
  const moved = botKeys.reduce((n, k) => n + dist(first[k], later[k]), 0);
  check(`${fill}: the bots move on the page by themselves`, moved > 1, `moved ${moved.toFixed(1)} m`);
  const off = botKeys.map((k) => dist(later[k], [server.fighters[botSeat[k]].x, server.fighters[botSeat[k]].y]));
  check(
    `${fill}: the bots on the page stay close to the server's copy`,
    off.every((d) => d < 4),
    off.map((d) => d.toFixed(1)).join(', '),
  );
  if (shots) await p.screenshot({ path: `${shots}/bots-${fill}.png` });
  check(`${fill}: no console errors`, errs.length === 0, errs.slice(0, 3).join(' | '));
  await ctx.close();
  a.ws.close();
  b.ws.close();
}
await game('foes', 'hard');
await game('partners', 'easy');
await browser.close();
console.log(failed === 0 ? 'ALL PASS' : `${failed} FAILED`);
process.exit(failed === 0 ? 0 : 1);
