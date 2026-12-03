// Phase 4 (owner, 03/12/2026): every multiplayer lobby page fits one landscape phone screen with no scrolling. Real browser, LOCAL Worker. Needs, from the repo root:
//   (cd backend/worker && npx wrangler dev --local --port 8798 --var ALLOWED_ORIGIN:'*')
//   VITE_ONLINE_URL=http://localhost:8798 npx vite --port 4180 --host 127.0.0.1
//   node backend/worker/scripts/lobby-fit-check.mjs [screenshot-dir]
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
const SIZES = [
  ['844x390', { width: 844, height: 390 }],
  ['740x360', { width: 740, height: 360 }],
  ['667x375', { width: 667, height: 375 }],
  ['568x320', { width: 568, height: 320 }],
];
const join = (code, name, token) =>
  new Promise((res) => {
    const ws = new WebSocket(`ws://localhost:8798/api/rooms/${code}/ws`);
    const c = { ws, token: null };
    ws.onmessage = (e) => {
      const m = JSON.parse(e.data);
      if (m.t === 'room') c.token = m.room.token;
    };
    ws.onopen = () => {
      ws.send(JSON.stringify({ t: 'hello', name, ...(token ? { token } : {}) }));
      res(c);
    };
  });
const send = (c, m) => c.ws.send(JSON.stringify(m));
/** A room in `mode` with `n` players; the host's seat is left for the page to take over. */
async function room(mode, n, bots) {
  const { code } = await (await fetch(`${base}/api/rooms`, { method: 'POST' })).json();
  const host = await join(code, 'HOSTY');
  const guests = [];
  for (let i = 1; i < n; i++) guests.push(await join(code, `GUEST${i}`));
  await w(300);
  send(host, { t: 'mode', mode });
  await w(300);
  if (bots) {
    send(host, { t: 'bots', fill: bots, difficulty: 'hard' });
    await w(300);
  }
  if (mode === 'tag') send(host, { t: 'crew', fighters: ['inferno', 'shroud', 'voltar'] });
  else send(host, { t: 'pick', fighter: 'inferno' });
  await w(300);
  host.ws.close();
  return { code, token: host.token, guests };
}
/** Does the page's lobby fit: nothing scrolls, nothing sticks out past the screen. */
const fit = (p) =>
  p.evaluate(() => {
    const o = document.querySelector('.ol-overlay');
    if (!o) return { ok: false, why: 'no lobby' };
    const vh = window.innerHeight;
    const vw = window.innerWidth;
    const out = [];
    for (const e of o.querySelectorAll('*')) {
      const r = e.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      if (r.bottom > vh + 0.5 || r.right > vw + 0.5 || r.top < -0.5 || r.left < -0.5)
        out.push(`${e.className || e.tagName}`);
    }
    return {
      ok: o.scrollHeight <= o.clientHeight + 1 && o.scrollWidth <= o.clientWidth + 1 && out.length === 0,
      why: `scroll ${o.scrollHeight}/${o.clientHeight}, outside: ${out.slice(0, 3).join(',')}`,
    };
  });

const browser = await chromium.launch();
const open = async (size, saved) => {
  const ctx = await browser.newContext({ viewport: size });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(String(e)));
  await p.addInitScript((v) => {
    localStorage.setItem('stickman-arena.test-hooks', '1');
    localStorage.setItem('stickman-arena.player-name.v1', 'HOSTY');
    if (v) localStorage.setItem('stickman-arena.online-room.v1', JSON.stringify(v));
  }, saved ?? null);
  await p.goto(`${page}?lobby=&mute=`);
  return { p, ctx, errs };
};

const ROOMS = {};
const KINDS = [
  ['duel', 2],
  ['2v2', 4],
  ['2v2', 2, 'foes'],
  ['2v2', 2, 'partners'],
  ['open', 2],
  ['tag', 2],
];
const keyOf = (mode, bots) => (bots ? `${mode}-${bots}` : mode);
for (const [mode, n, bots] of KINDS) ROOMS[keyOf(mode, bots)] = await room(mode, n, bots);
for (const [label, size] of SIZES) {
  // Host / Join pages.
  let { p, ctx, errs } = await open(size, null);
  await p.waitForSelector('.ol-overlay');
  let r = await fit(p);
  check(`${label}: host or join page fits`, r.ok, r.why);
  if (shots && label === '844x390') await p.screenshot({ path: `${shots}/lobby-choose.png` });
  await p.getByRole('button', { name: 'Join game' }).click();
  await w(200);
  r = await fit(p);
  check(`${label}: join page fits`, r.ok, r.why);
  check(`${label}: no page errors (entry)`, errs.length === 0, errs.join('|'));
  await ctx.close();
  for (const [mode, n, bots] of KINDS) {
    const key = keyOf(mode, bots);
    const rm = ROOMS[key];
    ({ p, ctx, errs } = await open(size, { code: rm.code, token: rm.token, host: true }));
    await p.waitForSelector('.ol-room', { timeout: 20000 });
    await w(500);
    for (const tab of ['match', 'you']) {
      await p.locator(`[data-tab=${tab}]`).click();
      await w(150);
      r = await fit(p);
      check(`${label}: ${key} room (${n} players), ${tab} tab fits`, r.ok, r.why);
      if (shots && (label === '844x390' || label === '568x320'))
        await p.screenshot({ path: `${shots}/lobby-${key}-${tab}-${label}.png` });
    }
    check(`${label}: ${key} Ready button shows`, (await p.getByRole('button', { name: /Ready/ }).count()) > 0);
    check(`${label}: ${key} no page errors`, errs.length === 0, errs.join('|'));
    await ctx.close();
  }
}
await browser.close();
console.log(failed === 0 ? 'ALL PASS' : `${failed} FAILED`);
process.exit(failed === 0 ? 0 : 1);
