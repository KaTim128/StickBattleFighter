// The online or offline switch end to end (TD-469): the real admin panel, the real Worker (wrangler dev) and a FAKE GitHub that drops the page when the
// project goes private, as GitHub's free plan does. A room is played in before and after, so multiplayer is seen to survive the round trip.
//   (cd backend/worker && npx wrangler dev --local --port 8798 --var ALLOWED_ORIGIN:'*' --var ADMIN_TOKEN:<token> --var GITHUB_TOKEN:fake \
//       --var GITHUB_REPO:owner/repo --var CONFIG_BRANCH:deploy --var GITHUB_API:http://localhost:9099)
//   VITE_ONLINE_URL=http://localhost:8798 npx vite --port 4180 --host 127.0.0.1
//   ADMIN_TOKEN=<token> node backend/worker/scripts/site-switch-check.mjs [screenshot-dir]
import { createServer } from 'node:http';
import { chromium } from 'playwright';

const TOKEN = process.env.ADMIN_TOKEN;
if (!TOKEN || TOKEN.length < 24)
  throw new Error('Set ADMIN_TOKEN (24+ characters) to the value given to wrangler dev.');
const shots = process.argv[2];
const server = 'http://localhost:8798';
const repo = { private: false, pages: true, running: false, calls: [] };
const github = createServer(async (req, res) => {
  let body = '';
  for await (const c of req) body += c;
  const path = req.url.replace('/repos/owner/repo', '');
  repo.calls.push(`${req.method} ${path}`);
  const send = (status, obj) => {
    res.writeHead(status, { 'content-type': 'application/json' });
    res.end(status === 204 ? undefined : JSON.stringify(obj));
  };
  if (path === '') {
    if (req.method === 'PATCH') {
      repo.private = JSON.parse(body).private;
      if (repo.private) repo.pages = false;
    }
    return send(200, { private: repo.private, has_pages: repo.pages });
  }
  if (path === '/pages') {
    if (req.method === 'POST') repo.pages = true;
    return repo.pages ? send(req.method === 'GET' ? 200 : 204, {}) : send(404, {});
  }
  if (path.endsWith('/dispatches')) repo.running = true;
  if (req.method !== 'GET') return send(204);
  return send(200, { workflow_runs: [{ status: repo.running ? 'in_progress' : 'completed' }] });
}).listen(9099);

let bad = 0;
const check = (name, ok, detail = '') => {
  if (!ok) bad++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ` (${detail})` : ''}`);
};

/** Two players meet in a new room, start and get fight snapshots. */
async function play() {
  const { token: V } = await (await fetch(`${server}/api/version`)).json();
  const { code } = await (await fetch(`${server}/api/rooms?v=${V}`, { method: 'POST' })).json();
  let snaps = 0;
  const join = (name) =>
    new Promise((done) => {
      const ws = new WebSocket(`${server.replace('http', 'ws')}/api/rooms/${code}/ws?v=${V}`);
      ws.onmessage = (e) => {
        if (JSON.parse(e.data).t === 'snap') snaps++;
      };
      ws.onopen = () => {
        ws.send(JSON.stringify({ t: 'hello', name }));
        done(ws);
      };
    });
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const seats = [await join('ALICE'), await join('BOB')];
  await wait(300);
  const all = (m) => {
    for (const [i, ws] of seats.entries()) ws.send(JSON.stringify(m(i)));
  };
  all((i) => ({ t: 'pick', fighter: i ? 'shroud' : 'zanei' }));
  await wait(300);
  all(() => ({ t: 'ready', ready: true }));
  await wait(300);
  seats[0].send(JSON.stringify({ t: 'start' }));
  // The fight waits for both players' first input, as it does for a page that is still loading.
  for (let seq = 1; snaps <= 10 && seq < 120; seq++) {
    all(() => ({ t: 'input', frame: { seq, mx: 0, my: 0, melee: false, sprint: false, press: [] } }));
    await wait(100);
  }
  for (const ws of seats) ws.close();
  return { V, snaps };
}

const before = await play();
check('two players fight online before', before.snaps > 10, `${before.snaps} snapshots`);

const browser = await chromium.launch();
const errs = [];
const open = async (url, size) => {
  const p = await (await browser.newContext({ viewport: size })).newPage();
  p.on('pageerror', (e) => errs.push(String(e)));
  p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
  await p.addInitScript(() => {
    localStorage.setItem('stickman-arena.player-name.v1', 'addmen1280');
    Object.defineProperty(navigator, 'webdriver', { get: () => false });
    sessionStorage.setItem('stickman-arena.no-shell', '1');
  });
  await p.goto(url);
  return p;
};
const p = await open('http://127.0.0.1:4180/?mute', { width: 1100, height: 700 });
await p.locator('.front-end [data-screen="title"]').waitFor({ timeout: 60000 });
await p.locator('[data-nav="admin-console"]').click();
await p.locator('.ac-tab', { hasText: 'Publishing Centre' }).click();
await p.locator('[data-tab="pubsite"]').click();
const pane = p.locator('.ac-body');
await pane.locator('input[type=password]').fill(TOKEN);
await pane.getByRole('button', { name: 'Check' }).click();
await pane.getByText('everyone can play').waitFor();
if (shots) await p.screenshot({ path: `${shots}/switch-panel.png` });
await pane.locator('.ac-site-flip').click();
if (shots) await p.screenshot({ path: `${shots}/switch-confirm.png` });
check('the panel asks first', repo.private === false);
await p.getByRole('button', { name: 'Take it offline' }).click();
await pane.getByText('Offline. The GitHub project is private.').waitFor();
check('the panel takes it offline', repo.private && !repo.pages);

const q = await open(`${server}/admin/site`, { width: 390, height: 700 });
await q.locator('#token').fill('wrong');
await q.locator('#check').click();
await q.getByText('not right').waitFor();
check('its own page refuses a wrong token', repo.private);
await q.locator('#token').fill(TOKEN);
await q.locator('#check').click();
await q.getByText('Offline.').waitFor();
if (shots) await q.screenshot({ path: `${shots}/switch-page.png` });
await q.locator('#flip').click();
await q.getByText('Coming online').waitFor();
check('the page puts it back online', !repo.private && repo.pages && repo.running);
repo.running = false;
await q.locator('#check').click();
await q.getByText('Online. Everyone can play.').waitFor();
await browser.close();

const after = await play();
check('two players fight online after', after.snaps > 10, `${after.snaps} snapshots`);
check('the online server never changed', after.V === before.V);
const real = errs.filter((e) => !/401/.test(e));
check('no page errors', real.length === 0, real.join(' | ').slice(0, 300));
console.log(repo.calls.join('\n'));
github.close();
process.exit(bad ? 1 : 0);
