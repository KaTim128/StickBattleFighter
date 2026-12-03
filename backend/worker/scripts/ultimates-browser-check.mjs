// Ultimates on both screens at the same moment, in two real browsers against a LOCAL Worker (owner, 03/12/2026). Needs, from the repo root:
//   (cd backend/worker && npx wrangler dev --local --port 8798 --var ALLOWED_ORIGIN:'*')
//   VITE_ONLINE_URL=http://localhost:8798 npx vite --port 4180 --host 127.0.0.1
//   node backend/worker/scripts/ultimates-browser-check.mjs [screenshot-dir]
// A 1v1 is played until both meters are full (the server's meter: nothing is faked), then BOTH players tap their ULT button at once. Each page must show
// BOTH ultimates (its own and the other's) casting, start them within 0.7 s of the other page, flash the showcase, and not throw.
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
s(a, { t: 'pick', fighter: 'inferno' });
s(b, { t: 'pick', fighter: 'shroud' });
await w(300);
s(a, { t: 'ready', ready: true });
s(b, { t: 'ready', ready: true });
await w(300);
s(a, { t: 'start' });
await w(1500);
check('the server started the fight', a.start?.seats.length === 2, a.errors.join());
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
  mine: 'inferno',
  theirs: 'shroud',
});
const B = await phone({
  code,
  token: b.token,
  seat: 1,
  name: 'BOB',
  arena: 'colosseum',
  mine: 'shroud',
  theirs: 'inferno',
});
const state = (h) =>
  h.p.evaluate(() => {
    const sc = window.__stickmanDebug?.sceneRef;
    if (!sc) return null;
    return {
      t: sc.simTimeS,
      mine: sc.playerFighter.caster.meter,
      full: sc.playerFighter.caster.meterFull,
      foeFull: sc.dummyFighter.caster.meterFull,
    };
  });
for (const h of [A, B]) for (let i = 0; i < 120 && !((await state(h))?.t > 2); i++) await w(500);

// Fight: both walk at each other and punch, so the meters fill from real hits (and the clock).
await A.p.keyboard.down('d');
await B.p.keyboard.down('a');
let ready = false;
const t0 = Date.now();
for (let i = 0; i < 400 && !ready; i++) {
  for (const h of [A, B]) {
    await h.p.keyboard.press('j').catch(() => {}); // melee, so there are hits
  }
  const sa = await state(A);
  const sb = await state(B);
  if (i % 20 === 0)
    console.log(
      `   ${Math.round((Date.now() - t0) / 1000)} s: meters ${Math.round(sa?.mine ?? 0)} / ${Math.round(sb?.mine ?? 0)}`,
    );
  ready = !!sa?.full && !!sb?.full;
  await w(300);
}
await A.p.keyboard.up('d');
await B.p.keyboard.up('a');
check('both meters filled from the server (nothing faked)', ready, `${Math.round((Date.now() - t0) / 1000)} s`);
if (!ready) {
  for (const x of browsers) await x.close();
  process.exit(1);
}

// In each page: log when each fighter's ultimate begins casting (wall clock) and how many times the showcase flashed.
for (const h of [A, B])
  await h.p.evaluate(() => {
    const sc = window.__stickmanDebug.sceneRef;
    const log = { mine: null, theirs: null, flashes: 0, mineEnd: 0, theirsEnd: 0 };
    window.__ult = log;
    const show = document.querySelector('.ult-showcase');
    new MutationObserver(() => {
      if (show.classList.contains('on')) log.flashes++;
    }).observe(show, { attributes: true, attributeFilter: ['class'] });
    const tick = () => {
      const m = sc.playerFighter.caster.cast?.def.id === sc.playerFighter.caster.def('ult').id;
      const t = sc.dummyFighter.caster.cast?.def.id === sc.dummyFighter.caster.def('ult').id;
      if (m) {
        log.mine ??= Date.now();
        log.mineEnd = Date.now();
      }
      if (t) {
        log.theirs ??= Date.now();
        log.theirsEnd = Date.now();
      }
      requestAnimationFrame(tick);
    };
    tick();
  });
// Both players tap ULT at the same moment.
await Promise.all([A.p.locator('.ability-button.ult').tap(), B.p.locator('.ability-button.ult').tap()]);
await w(1200);
if (shots) {
  await A.p.screenshot({ path: `${shots}/ult-A.png` });
  await B.p.screenshot({ path: `${shots}/ult-B.png` });
}
await w(5000);
const la = await A.p.evaluate(() => window.__ult);
const lb = await B.p.evaluate(() => window.__ult);
console.log('   A saw', JSON.stringify(la), '\n   B saw', JSON.stringify(lb));
const ms = (l, who) => (l[who] === null ? 0 : l[`${who}End`] - l[who]);
check('page A shows its own ultimate casting', ms(la, 'mine') >= 150, `${ms(la, 'mine')} ms`);
check("page A shows B's ultimate casting", ms(la, 'theirs') >= 150, `${ms(la, 'theirs')} ms`);
check('page B shows its own ultimate casting', ms(lb, 'mine') >= 150, `${ms(lb, 'mine')} ms`);
check("page B shows A's ultimate casting", ms(lb, 'theirs') >= 150, `${ms(lb, 'theirs')} ms`);
check(
  "A's ultimate runs about as long on both screens",
  Math.abs(ms(la, 'mine') - ms(lb, 'theirs')) < 400,
  `${ms(la, 'mine')} vs ${ms(lb, 'theirs')} ms`,
);
check(
  "B's ultimate runs about as long on both screens",
  Math.abs(ms(lb, 'mine') - ms(la, 'theirs')) < 400,
  `${ms(lb, 'mine')} vs ${ms(la, 'theirs')} ms`,
);
const apart = (x, y) => Math.abs(x - y);
check(
  "A's ultimate starts on both screens within 0.7 s",
  apart(la.mine, lb.theirs) < 700,
  `${apart(la.mine, lb.theirs)} ms`,
);
check(
  "B's ultimate starts on both screens within 0.7 s",
  apart(lb.mine, la.theirs) < 700,
  `${apart(lb.mine, la.theirs)} ms`,
);
check('the showcase flashes on both screens', la.flashes > 0 && lb.flashes > 0, `${la.flashes} / ${lb.flashes}`);
check('no console errors', A.errs.length === 0 && B.errs.length === 0, [...A.errs, ...B.errs].slice(0, 3).join(' | '));
for (const x of browsers) await x.close();
console.log(failed === 0 ? 'ALL PASS' : `${failed} FAILED`);
process.exit(failed === 0 ? 0 : 1);
