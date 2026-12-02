// Two-browser check of online fighting against a LOCAL Worker (TD-188). Needs, from the repo root:
//   (cd backend/worker && npx wrangler dev --local --port 8798 --var ALLOWED_ORIGIN:'*')
//   VITE_ONLINE_URL=http://localhost:8798 npx vite --port 4180 --host 127.0.0.1
//   node backend/worker/scripts/two-browser-check.mjs
// A Node client makes a room and starts the fight; two real Chromium pages then rejoin their seats on the fight page, one walks, and both must agree where it is.
import { chromium } from 'playwright';

const base = 'http://localhost:8798',
  page = 'http://127.0.0.1:4180/';
const w = (ms) => new Promise((r) => setTimeout(r, ms));
// 1. Node pre-joins both seats to get their secrets, starts the room, then drops its sockets (seats are held for 30 s).
const { code } = await (await fetch(`${base}/api/rooms`, { method: 'POST' })).json();
const join = (name) =>
  new Promise((res) => {
    const ws = new WebSocket(`ws://localhost:8798/api/rooms/${code}/ws`);
    const c = { ws, token: null, seat: null };
    ws.onmessage = (e) => {
      const m = JSON.parse(e.data);
      if (m.t === 'room') {
        c.token = m.room.token;
        c.seat = m.room.you;
      }
    };
    ws.onopen = () => {
      ws.send(JSON.stringify({ t: 'hello', name }));
      res(c);
    };
  });
const a = await join('ALICE'),
  b = await join('BOB');
await w(300);
a.ws.send(JSON.stringify({ t: 'pick', fighter: 'inferno' }));
b.ws.send(JSON.stringify({ t: 'pick', fighter: 'shroud' }));
a.ws.send(JSON.stringify({ t: 'arena', arena: 'colosseum' }));
await w(300);
a.ws.send(JSON.stringify({ t: 'ready', ready: true }));
b.ws.send(JSON.stringify({ t: 'ready', ready: true }));
await w(300);
a.ws.send(JSON.stringify({ t: 'start' }));
await w(1500);
a.ws.close();
b.ws.close();
await w(300);
// 2. Two real browsers rejoin their seats on the fight page.
const browser = await chromium.launch();
const mk = async (info, mine, theirs, idx) => {
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 640 } });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(String(e)));
  p.on('console', (m) => {
    if (m.type() === 'error') errs.push(m.text());
  });
  await p.addInitScript((v) => {
    sessionStorage.setItem('sa.online', v);
    localStorage.setItem('stickman.testHooks', '1');
  }, JSON.stringify(info));
  await p.goto(`${page}?character=${mine}&opponent=${theirs}&scene=colosseum&online=&mute=&play=`);
  return { p, errs, idx };
};
const A = await mk(
  { code, token: a.token, seat: 0, name: 'ALICE', arena: 'colosseum', mine: 'inferno', theirs: 'shroud' },
  'inferno',
  'shroud',
  0,
);
const B = await mk(
  { code, token: b.token, seat: 1, name: 'BOB', arena: 'colosseum', mine: 'shroud', theirs: 'inferno' },
  'shroud',
  'inferno',
  1,
);
const ready = async (h) => {
  for (let i = 0; i < 120; i++) {
    const ok = await h.p.evaluate(() => {
      const s = window.__stickmanDebug?.sceneRef;
      return !!s && s.intro === null && s.simTimeS > 0;
    });
    if (ok) return true;
    await w(500);
  }
  return false;
};
console.log('A ready', await ready(A), 'B ready', await ready(B));
const pos = async (h) =>
  h.p.evaluate(() => {
    const s = window.__stickmanDebug?.sceneRef;
    return s
      ? {
          me: [+s.playerFighter.x.toFixed(2), +s.playerFighter.y.toFixed(2)],
          foe: [+s.dummyFighter.x.toFixed(2), +s.dummyFighter.y.toFixed(2)],
        }
      : null;
  });
await w(1500);
await A.p.keyboard.down('d');
await w(1000);
await A.p.keyboard.up('d');
await w(6000);
const pa = await pos(A),
  pb = await pos(B);
const gap = Math.hypot(pa.me[0] - pb.foe[0], pa.me[1] - pb.foe[1]);
console.log('A', JSON.stringify(pa), 'B', JSON.stringify(pb), 'gap m', gap.toFixed(2));
console.log('errors A', A.errs.slice(0, 3), 'B', B.errs.slice(0, 3));
await browser.close();
process.exit(gap < 0.7 && !A.errs.length && !B.errs.length ? 0 : 1);
