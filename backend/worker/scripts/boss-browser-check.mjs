// Online Boss Battle in a real browser against a LOCAL Worker (owner, 18/12/2026). Needs, from the repo root:
//   (cd backend/worker && npx wrangler dev --local --port 8798 --var ALLOWED_ORIGIN:'*')
//   VITE_ONLINE_URL=http://localhost:8798 npx vite --port 4180 --host 127.0.0.1
//   node backend/worker/scripts/boss-browser-check.mjs [screenshot-dir]
// Two games: one player (the server gives an AI partner) and two players, each against the boss the host picked. The page is seat 0: it must load a fight with
// you, a partner and the boss only, the boss must stay on its feet, and nothing errors.
import { chromium } from 'playwright';

const base = 'http://localhost:8798';
// The server refuses a client of another protocol version: ask it for its own token, as the game does through its build.
const { token: V } = await (await fetch(`${base}/api/version`)).json();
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
    const ws = new WebSocket(`ws://localhost:8798/api/rooms/${code}/ws?v=${V}`);
    const c = { ws, token: null, errors: [], start: null, snap: null, room: null };
    ws.onmessage = (e) => {
      const m = JSON.parse(e.data);
      if (m.t === 'room') {
        c.token = m.room.token;
        c.room = m.room;
      }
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
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });

async function game(label, twoPlayers) {
  const { code } = await (await fetch(`${base}/api/rooms?v=${V}`, { method: 'POST' })).json();
  const a = await join(code, 'ANN');
  const b = twoPlayers ? await join(code, 'BOB') : null;
  await w(300);
  s(a, { t: 'mode', mode: '2v2' });
  await w(200);
  s(a, { t: 'bots', fill: 'boss', difficulty: 'hard', boss: 'rampage' });
  await w(200);
  s(a, { t: 'pick', fighter: 'inferno' });
  if (b) s(b, { t: 'pick', fighter: 'shroud' });
  await w(300);
  s(a, { t: 'ready', ready: true });
  if (b) s(b, { t: 'ready', ready: true });
  await w(300);
  check(
    `${label}: the lobby view carries the boss`,
    a.room?.boss === 'rampage' && a.room?.bots === 'boss',
    `${a.errors}`,
  );
  s(a, { t: 'start' });
  await w(1500);
  const seats = a.start?.seats ?? [];
  check(
    `${label}: the start message says boss, with four seats`,
    a.start?.boss === true && seats.length === 4,
    `${a.errors}`,
  );
  check(`${label}: seat 2 is the boss`, seats[2]?.fighter === 'rampage' && seats[2]?.bot === true);
  check(
    `${label}: seat 1 is ${twoPlayers ? 'the second player' : 'an AI partner'}`,
    twoPlayers ? !seats[1]?.bot : seats[1]?.bot === true && !!seats[1]?.fighter,
  );
  // The server holds the countdown until every human seat has sent its first controls (its phone has loaded the arena): the second player's stand-in does.
  let seq = 0;
  const idle = b
    ? setInterval(
        () => s(b, { t: 'input', frame: { seq: ++seq, mx: 0, my: 0, melee: false, sprint: false, press: [] } }),
        200,
      )
    : null;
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
    boss: true,
    botSeats: seats.flatMap((x, i) => (x.bot ? [i] : [])),
    difficulty: 'hard',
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
    `${page}?character=${info.mine}&opponent=${info.theirs}&mode=boss&ally=${info.ally}&scene=colosseum&online=&mute=&play=`,
  );
  const read = () =>
    p.evaluate(() => {
      const sc = window.__stickmanDebug?.sceneRef;
      if (!sc || sc.squad.length < 1) return null;
      const at = (f) => [Math.round(f.x * 10) / 10, Math.round(f.y * 10) / 10];
      return {
        t: sc.simTimeS,
        squad: sc.squad.length,
        me: at(sc.playerFighter),
        ally: at(sc.squad[0]),
        boss: at(sc.dummyFighter),
        neverFalls: sc.dummyFighter.combatant.neverFalls,
      };
    });
  let first = null;
  for (let i = 0; i < 120; i++) {
    first = await read();
    if (first && first.t > 2) break;
    await w(500);
  }
  check(`${label}: the page loaded the fight`, !!first && first.t > 2);
  check(`${label}: it is you, one partner and the boss`, first?.squad === 1 && first?.neverFalls === true);
  await w(7000);
  const later = await read();
  const dist = (u, v) => Math.hypot(u[0] - v[0], u[1] - v[1]);
  check(`${label}: the boss moves on the page`, dist(first.boss, later.boss) > 0.5);
  const server = (b ?? a).snap;
  check(`${label}: the server sends three fighters`, server?.fighters?.length === 3, `${server?.fighters?.length}`);
  if (server) {
    const off = dist(later.boss, [server.fighters[2].x, server.fighters[2].y]);
    check(`${label}: the page's boss stays close to the server's`, off < 4, off.toFixed(1));
  }
  if (shots) await p.screenshot({ path: `${shots}/boss-${label.replace(/\s/g, '-')}.png` });
  check(`${label}: no console errors`, errs.length === 0, errs.slice(0, 3).join(' | '));
  if (idle) clearInterval(idle);
  await ctx.close();
  a.ws.close();
  b?.ws.close();
}
await game('one player', false);
await game('two players', true);
await browser.close();
console.log(failed === 0 ? 'ALL PASS' : `${failed} FAILED`);
process.exit(failed === 0 ? 0 : 1);
