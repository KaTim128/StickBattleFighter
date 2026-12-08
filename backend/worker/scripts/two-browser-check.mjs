// Two-phone check of online fighting against a LOCAL Worker (TD-188, TD-190). Needs, from the repo root:
//   (cd backend/worker && npx wrangler dev --local --port 8798 --var ALLOWED_ORIGIN:'*')
//   VITE_ONLINE_URL=http://localhost:8798 npx vite --port 4180 --host 127.0.0.1
//   node backend/worker/scripts/two-browser-check.mjs [screenshot-dir]
// A Node client makes a room and starts the fight; two emulated phones then rejoin their seats on the fight page. Phone A walks in, then punches,
// casts and dodges with the touch buttons. Phone B must see A's attacks and abilities, both phones must show the same health, and A must be drawn
// in nearly the same place on both screens.
import { chromium, devices } from 'playwright';

const base = 'http://localhost:8798';
const page = 'http://127.0.0.1:4180/';
const shots = process.argv[2];
const w = (ms) => new Promise((r) => setTimeout(r, ms));

// 1. Node pre-joins both seats to get their secrets, starts the room, then drops its sockets (seats are held for 30 s).
// Every room request carries the protocol version (src/online/version.ts); ask the Worker which one it speaks.
const { protocol: V } = await (await fetch(`${base}/api/version`)).json();
const { code } = await (await fetch(`${base}/api/rooms?v=${V}`, { method: 'POST' })).json();
const join = (name) =>
  new Promise((res) => {
    const ws = new WebSocket(`ws://localhost:8798/api/rooms/${code}/ws?v=${V}`);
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
const a = await join('ALICE');
const b = await join('BOB');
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

// 2. Two phones rejoin their seats on the fight page.
// Two phones are two foreground screens: each gets its own browser, so neither is throttled as a background tab.
const browsers = [];
const phone = async (info, mine, theirs) => {
  const browser = await chromium.launch();
  browsers.push(browser);
  // Phone screen size and touch, drawn at 1x: this container renders WebGL in software, and the phone's 2.6x density starved both pages to a few frames a second.
  const ctx = await browser.newContext({ ...devices['Pixel 7 landscape'], deviceScaleFactor: 1 });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(String(e)));
  p.on('console', (m) => {
    if (m.type() === 'error') errs.push(m.text());
  });
  await p.addInitScript((v) => {
    sessionStorage.setItem('sa.online', v);
    localStorage.setItem('stickman-arena.test-hooks', '1');
  }, JSON.stringify(info));
  await p.goto(`${page}?character=${mine}&opponent=${theirs}&scene=colosseum&online=&mute=&play=`);
  return { p, errs };
};
const A = await phone(
  { code, token: a.token, seat: 0, name: 'ALICE', arena: 'colosseum', mine: 'inferno', theirs: 'shroud' },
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
      const s = window.__stickmanDebug?.sceneRef;
      return !!s && s.intro === null && s.simTimeS > 0;
    });
    if (ok) return true;
    await w(500);
  }
  return false;
};
console.log('A ready', await ready(A), 'B ready', await ready(B));

// Each phone records, every 50 ms, what it shows: positions, health, and the moves of each fighter.
const record = (h) =>
  h.p.evaluate(() => {
    const s = window.__stickmanDebug.sceneRef;
    const act = (f) => f.caster?.cast?.def.id ?? (f.combo.attack ? `attack:${f.combo.attack.id}` : null);
    window.__log = {
      me: new Set(),
      foe: new Set(),
      samples: [],
      snaps: 0,
      // Takeoffs counted on each screen: A's own jumps, and A's jumps as B sees them (TD-193: the touch JUMP button once jumped only on A's screen).
      meJumps: 0,
      foeJumps: 0,
      air: [false, false],
      frames0: window.__stickmanDebug.framesRendered,
      t0: performance.now(),
    };
    // A snap (the opponent put straight onto the server's spot) is a visible teleport: count them.
    const place = s.dummyFighter.placeAt.bind(s.dummyFighter);
    s.dummyFighter.placeAt = (at) => {
      window.__log.snaps++;
      window.__log.snapInfo = [
        s.dummyFighter.x,
        s.dummyFighter.y,
        at.x,
        at.y,
        act(s.dummyFighter),
        s.dummyFighter.combatant.state,
      ];
      place(at);
    };
    setInterval(() => {
      const me = s.playerFighter;
      const foe = s.dummyFighter;
      const a1 = act(me);
      const a2 = act(foe);
      const air = [me.hop.heightM > 0.05, foe.hop.heightM > 0.05];
      if (air[0] && !window.__log.air[0]) window.__log.meJumps++;
      if (air[1] && !window.__log.air[1]) window.__log.foeJumps++;
      window.__log.air = air;
      if (a1) window.__log.me.add(a1);
      if (a2) window.__log.foe.add(a2);
      window.__log.samples.push({
        t: performance.now(),
        me: [me.x, me.y, me.combatant.hp],
        foe: [foe.x, foe.y, foe.combatant.hp],
        act: a2,
      });
    }, 50);
  });
await record(A);
await record(B);

// Phone A: walk toward B with the joystick for a while, then fight with the touch buttons.
const pa = A.p;
const vp = pa.viewportSize();
const stick = { x: vp.width * 0.15, y: vp.height * 0.72 };
const cdp = await pa.context().newCDPSession(pa);
const touch = (type, x, y) =>
  cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
await touch('touchStart', stick.x, stick.y);
for (let i = 0; i < 20; i++) {
  const pos = await pa.evaluate(() => {
    const s = window.__stickmanDebug.sceneRef;
    return { dx: s.dummyFighter.x - s.playerFighter.x, dy: s.dummyFighter.y - s.playerFighter.y };
  });
  if (Math.hypot(pos.dx, pos.dy) < 1.8) break;
  // Screen direction toward B (the 2.5D view keeps left and right; up the screen is away).
  const sx = Math.sign(pos.dx - pos.dy);
  const sy = Math.sign(pos.dx + pos.dy) * 0.5;
  await touch('touchMove', stick.x + sx * 40, stick.y + sy * 40);
  await w(150);
}
await touch('touchEnd', 0, 0);
await w(400);
const tap = async (sel) => {
  await pa.locator(sel).tap();
  await w(700);
};
for (let i = 0; i < 3; i++) await tap('.melee-button');
await tap('.ability-button[data-slot="a1"]');
await w(1200);
await tap('.ability-button[data-slot="a2"]');
await w(1200);
await tap('.dodge-button');
for (let i = 0; i < 3; i++) await tap('.melee-button');
// Two jumps with the touch JUMP button.
await tap('.util-button');
await w(600);
await tap('.util-button');
await w(2000);
if (shots) {
  await A.p.screenshot({ path: `${shots}/phone-a.png` });
  await B.p.screenshot({ path: `${shots}/phone-b.png` });
}

const read = (h) =>
  h.p.evaluate(() => ({
    ...window.__log,
    me: [...window.__log.me],
    foe: [...window.__log.foe],
    fps:
      ((window.__stickmanDebug.framesRendered - window.__log.frames0) * 1000) / (performance.now() - window.__log.t0),
  }));
const logA = await read(A);
const logB = await read(B);
console.log('frames per second A', logA.fps.toFixed(1), 'B', logB.fps.toFixed(1));
// A's moves on A's screen and on B's screen.
console.log('A sees itself do', logA.me, '| B sees A do', logB.foe);
const missing = logA.me.filter((x) => !logB.foe.includes(x));
// Health of both fighters at the end on both phones.
const endA = logA.samples.at(-1);
const endB = logB.samples.at(-1);
const hpGap = Math.max(Math.abs(endA.me[2] - endB.foe[2]), Math.abs(endA.foe[2] - endB.me[2]));
const posGap = Math.hypot(endA.me[0] - endB.foe[0], endA.me[1] - endB.foe[1]);
// Smoothness on B: the biggest step of A between samples, as a speed (a walk is about 4 m/s, a dash much more), and the snaps counted.
let fastest = 0;
for (let i = 1; i < logB.samples.length; i++) {
  const s0 = logB.samples[i - 1];
  const s1 = logB.samples[i];
  const dt = Math.max(1e-3, (s1.t - s0.t) / 1000);
  fastest = Math.max(fastest, Math.hypot(s1.foe[0] - s0.foe[0], s1.foe[1] - s0.foe[1]) / dt);
}
const gaps = logB.samples
  .slice(1)
  .map((s, i) => s.t - logB.samples[i].t)
  .sort((x, y) => x - y);
console.log('jumps: A on its own screen', logA.meJumps, '| A on B', logB.foeJumps);
console.log('health A/B', endA.me[2], endB.foe[2], '|', endA.foe[2], endB.me[2], 'gap', hpGap.toFixed(2));
console.log(
  'A position gap at rest (m)',
  posGap.toFixed(3),
  '| A on B: fastest m/s',
  fastest.toFixed(1),
  'snaps',
  logB.snaps,
  '| sample gap median/max ms',
  gaps[gaps.length >> 1]?.toFixed(0),
  gaps.at(-1)?.toFixed(0),
);
if (logB.snaps) console.log('last snap on B: from, to, move, state', logB.snapInfo);
console.log('errors A', A.errs.slice(0, 3), 'B', B.errs.slice(0, 3));
for (const b of browsers) await b.close();
const ok =
  logA.me.length >= 3 &&
  logA.meJumps >= 2 &&
  logB.foeJumps === logA.meJumps &&
  missing.length === 0 &&
  hpGap < 1 &&
  posGap < 0.3 &&
  logB.snaps === 0 &&
  !A.errs.length &&
  !B.errs.length;
console.log(ok ? 'PASS' : `FAIL (missing on B: ${missing.join(', ') || 'none'})`);
process.exit(ok ? 0 : 1);
