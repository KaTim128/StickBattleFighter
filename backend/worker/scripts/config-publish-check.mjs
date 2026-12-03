// End-to-end check of Local Save and Public Save (TD-194): the real game in a browser, the real Worker (wrangler dev) and a FAKE GitHub that records what it receives.
// From the repo root:
//   node backend/worker/scripts/config-publish-check.mjs          (starts the fake GitHub itself and prints the commands it needs)
//   (cd backend/worker && npx wrangler dev --local --port 8798 --var ALLOWED_ORIGIN:'*' --var ADMIN_TOKEN:<token> --var GITHUB_TOKEN:fake \
//       --var GITHUB_REPO:owner/repo --var CONFIG_BRANCH:deploy --var GITHUB_API:http://localhost:9099)
//   VITE_ONLINE_URL=http://localhost:8798 npx vite build && npx vite preview --port 4180 --host 127.0.0.1
// ADMIN_TOKEN is read from the environment (at least 24 characters), never written to a file.
import { createServer } from 'node:http';
import { chromium } from 'playwright';

const TOKEN = process.env.ADMIN_TOKEN;
if (!TOKEN || TOKEN.length < 24)
  throw new Error('Set ADMIN_TOKEN (24+ characters) to the same value given to wrangler dev.');
const page = 'http://127.0.0.1:4180/';
const w = (ms) => new Promise((r) => setTimeout(r, ms));

// ---- the fake GitHub: files by path, commits, every request recorded
const CONFIG_FILE = 'src/data/config/published.json';
const LORE_FILE = 'src/data/lore/published.json';
const gh = { files: new Map(), commits: [], calls: [] };
Object.defineProperty(gh, 'text', {
  get: () => gh.files.get(CONFIG_FILE)?.text ?? null,
  set: (v) => gh.files.set(CONFIG_FILE, { text: v, sha: `x${Math.random()}` }),
});
createServer(async (req, res) => {
  let body = '';
  for await (const c of req) body += c;
  gh.calls.push({
    method: req.method,
    url: req.url,
    auth: req.headers.authorization,
    body: body ? JSON.parse(body) : null,
  });
  const send = (status, obj) => {
    res.writeHead(status, { 'content-type': 'application/json' });
    res.end(JSON.stringify(obj));
  };
  const url = new URL(req.url, 'http://x');
  if (url.pathname.endsWith('/commits')) {
    const path = url.searchParams.get('path');
    return send(
      200,
      gh.commits
        .filter((c) => c.path === path)
        .map((c) => ({ sha: c.sha, commit: { message: c.message, committer: { date: c.date } } })),
    );
  }
  const path = decodeURIComponent(url.pathname.split('/contents/')[1] ?? '');
  if (req.method === 'GET') {
    const at = gh.commits.find((c) => c.sha === url.searchParams.get('ref'));
    const f = at ? { text: at.text, sha: 'old' } : gh.files.get(path);
    return f ? send(200, { sha: f.sha, content: Buffer.from(f.text).toString('base64') }) : send(404, {});
  }
  const b = JSON.parse(body);
  const had = gh.files.get(path);
  if (had && b.sha !== had.sha) return send(409, {});
  const text = Buffer.from(b.content, 'base64').toString('utf8');
  const sha = `cafe${String(gh.commits.length + 1).padStart(4, '0')}`;
  gh.files.set(path, { text, sha: `blob${gh.commits.length + 1}` });
  gh.commits.unshift({ sha, path, text, message: b.message, date: new Date().toISOString() });
  return send(200, { commit: { sha, html_url: `https://example.test/commit/${sha}` } });
}).listen(9099);

const results = [];
const check = (name, ok, detail = '') => {
  results.push(ok);
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ` (${detail})` : ''}`);
};

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1100, height: 800 } });
const p = await ctx.newPage();
const errs = [];
p.on('pageerror', (e) => errs.push(String(e)));
await p.addInitScript(() => {
  localStorage.setItem('stickman-arena.player-name.v1', 'addmen1280');
  Object.defineProperty(navigator, 'webdriver', { get: () => false }); // the title screen only opens for what looks like a person
  sessionStorage.setItem('stickman-arena.no-shell', '1');
});
await p.goto(`${page}?mute`);
await p.waitForSelector('#status[data-state="ready"]', { state: 'attached', timeout: 60000 });
await p.evaluate(() => {
  for (const k of Object.keys(localStorage)) if (k !== 'stickman-arena.player-name.v1') localStorage.removeItem(k);
});
await p.reload();
await p.waitForSelector('#status[data-state="ready"]', { state: 'attached', timeout: 60000 });
await p.locator('.front-end [data-screen="title"]').waitFor();
await p.locator('[data-nav="admin-console"]').click();
await p.locator('.ac-tab', { hasText: 'Game Config' }).click();
const body = p.locator('.ac-body');
const ensureOpen = async (title) => {
  const d = p.locator('.ac-body details', { has: p.locator('summary', { hasText: title }) });
  if (!(await d.evaluate((e) => e.open))) await d.locator('summary').click();
};
const note = () => p.locator('.ac-note').textContent();

// 1. Local Save reaches nothing.
await body.locator('input[data-setting="clash.mashS"]').fill('6');
await body.locator('input[data-setting="throwing.reachM"]').fill('1.2');
await body.locator('.ac-btn', { hasText: 'Local Save settings' }).click();
await w(300);
check('Local Save sent nothing to GitHub', gh.calls.length === 0, `${gh.calls.length} calls`);

// 2. Public Save is guarded: review needs the right token.
await ensureOpen('3 · Public Save');
check('the Public Save button is not there before a review', (await body.locator('.ac-publish').count()) === 0);
await body.locator('input[type="password"]').fill('not-the-token');
await body.locator('.ac-btn', { hasText: 'Review against GitHub' }).click();
await w(600);
check('a wrong admin token is refused', /not right/.test(await note()), await note());
check('a wrong token reached GitHub never', gh.calls.length === 0);

await ensureOpen('3 · Public Save');
await body.locator('input[type="password"]').fill(TOKEN);
await body.locator('.ac-btn', { hasText: 'Review against GitHub' }).click();
await body.locator('.ac-review').waitFor();
const reviewText = await body.locator('.ac-review').textContent();
check(
  'the review lists both changes, public to local',
  /Button-mashing time/.test(reviewText) &&
    /Pick-up reach/.test(reviewText) &&
    /Public Save will change 2 values/.test(reviewText),
);
const go = body.locator('.ac-publish');
check('Public Save is disabled until confirmed', await go.isDisabled());
await body.locator('.ac-sure').check();
check('still disabled with only the tick', await go.isDisabled());
await body.locator('.ac-word').fill('publish');
check('still disabled with the word in the wrong case', await go.isDisabled());
await body.locator('.ac-word').fill('PUBLISH');
check('enabled once reviewed, ticked and typed', !(await go.isDisabled()));

// 3. Changing the local config after the review cancels it.
await p.evaluate(() => localStorage.setItem('stickman-arena.settings-local.v1', '{"clash.mashS":7}'));
await go.click();
await w(300);
check(
  'a change after the review voids it and nothing is published',
  /Review them again/.test(await note()) && !gh.calls.some((c) => c.method === 'PUT'),
);
await p.evaluate(() =>
  localStorage.setItem('stickman-arena.settings-local.v1', '{"clash.mashS":6,"throwing.reachM":1.2}'),
);

// 4. A real Public Save.
await p.locator('.ac-tab', { hasText: 'Game Config' }).click();
await ensureOpen('3 · Public Save');
await body.locator('input[type="password"]').fill(TOKEN);
await body.locator('.ac-btn', { hasText: 'Review against GitHub' }).click();
await body.locator('.ac-review').waitFor();
await body.locator('.ac-sure').check();
await body.locator('.ac-word').fill('PUBLISH');
await body.locator('.ac-publish').click();
await w(1200);
const puts = gh.calls.filter((c) => c.method === 'PUT');
check('exactly one commit was made', puts.length === 1, `${puts.length}`);
check(
  'to the right file on the right branch',
  puts[0]?.url.includes('/contents/src/data/config/published.json') && puts[0]?.body.branch === 'deploy',
);
check('with the service token, not the admin token', puts[0]?.auth === 'Bearer fake');
check(
  'with the reviewed values',
  gh.text &&
    JSON.parse(gh.text).settings['clash.mashS'] === 6 &&
    JSON.parse(gh.text).settings['throwing.reachM'] === 1.2,
  gh.text?.replace(/\s+/g, ' '),
);
check(
  'and a label in the commit message',
  /^Config: 2 changes/.test(gh.commits[0]?.message ?? ''),
  gh.commits[0]?.message,
);
check('the console says it was published', /Published to GitHub/.test(await note()), await note());
check('the admin token never appears in anything GitHub received', !JSON.stringify(gh.calls).includes(TOKEN));

// 5. A stale review is refused (someone else published in between).
await p.evaluate(() =>
  localStorage.setItem(
    'stickman-arena.settings-local.v1',
    '{"clash.mashS":6,"throwing.reachM":1.2,"clash.cooldownS":9}',
  ),
);
await p.locator('.ac-tab', { hasText: 'Game Config' }).click();
await ensureOpen('3 · Public Save');
await body.locator('input[type="password"]').fill(TOKEN);
await body.locator('.ac-btn', { hasText: 'Review against GitHub' }).click();
await body.locator('.ac-review').waitFor();
await body.locator('.ac-sure').check();
await body.locator('.ac-word').fill('PUBLISH');
const before = gh.calls.filter((c) => c.method === 'PUT').length;
gh.text = `${JSON.stringify({ version: 1, fighters: {}, settings: { 'tournament.regulationS': 200 } }, null, 2)}\n`; // changed behind the admin's back
await body.locator('.ac-publish').click();
await w(1000);
check(
  'a publish against a changed public config is refused',
  /changed since you reviewed/.test(await note()) && gh.calls.filter((c) => c.method === 'PUT').length === before,
  await note(),
);

// 6. Restore a public version as a LOCAL change.
await p.locator('.ac-tab', { hasText: 'Game Config' }).click();
await ensureOpen('3 · Public Save');
await body.locator('input[type="password"]').fill(TOKEN);
await ensureOpen('4 · Restore');
await body.locator('.ac-btn', { hasText: 'Load public history' }).click();
await body.locator('.ac-item', { hasText: 'Config: 2 changes' }).waitFor();
const putsBefore = gh.calls.filter((c) => c.method === 'PUT').length;
await body
  .locator('.ac-item', { hasText: 'Config: 2 changes' })
  .locator('.ac-btn', { hasText: 'Load as local' })
  .click();
await w(800);
check('loading a public version publishes nothing', gh.calls.filter((c) => c.method === 'PUT').length === putsBefore);
check('and is announced as a local change', /Loaded as local changes/.test(await note()), await note());

// 7. Lore goes to GitHub the same way: edit, review against GitHub, confirm, publish.
const putsConfig = gh.calls.filter((c) => c.method === 'PUT').length;
await p.locator('.ac-tab', { hasText: 'Lore Management' }).click();
await p.locator('.ac-body summary').first().click();
const bio = p.locator('.ac-body .ac-text').first();
await bio.fill('A brand new biography written in the admin console.');
await p.locator('.ac-body .ac-btn', { hasText: 'Save temporary' }).first().click();
await p.locator('.ac-tab', { hasText: 'Permanent Configuration' }).click();
check('lore: the temporary edit is waiting', /1 temporary lore edit/.test(await body.textContent()));
check(
  'lore: no download button when a server is set up',
  (await body.locator('.ac-btn', { hasText: 'Download' }).count()) === 0,
);
check('lore: no Public Save button before the review', (await body.locator('.ac-publish').count()) === 0);
await body.locator('input[type="password"]').fill('not-the-token');
await body.locator('.ac-btn', { hasText: 'Review against GitHub' }).click();
await w(600);
check('lore: a wrong token is refused', /not right/.test(await note()), await note());
await body.locator('input[type="password"]').fill(TOKEN);
await body.locator('.ac-btn', { hasText: 'Review against GitHub' }).click();
await body.locator('.ac-review').waitFor();
check('lore: the review shows the change', /brand new biography/.test(await body.locator('.ac-review').textContent()));
check('lore: still locked until confirmed', await body.locator('.ac-publish').isDisabled());
await body.locator('.ac-sure').check();
await body.locator('.ac-word').fill('PUBLISH');
await body.locator('.ac-publish').click();
await w(1200);
const lorePuts = gh.calls.filter((c) => c.method === 'PUT').slice(putsConfig);
check('lore: exactly one commit', lorePuts.length === 1, `${lorePuts.length}`);
check(
  'lore: to the lore file on the deploy branch',
  lorePuts[0]?.url.includes(`/contents/${LORE_FILE}`) && lorePuts[0]?.body.branch === 'deploy',
);
const loreSaved = gh.files.get(LORE_FILE)?.text;
check(
  'lore: the new text is in the file',
  /brand new biography/.test(loreSaved ?? ''),
  loreSaved?.replace(/\s+/g, ' ').slice(0, 120),
);
check(
  'lore: with a Lore commit label',
  /^Lore: 1 lore text/.test(gh.commits[0]?.message ?? ''),
  gh.commits[0]?.message,
);
check('lore: the console says published', /Published to GitHub/.test(await note()), await note());
check('lore: the config file was not touched by it', gh.files.get(CONFIG_FILE)?.text !== loreSaved);
check('lore: the admin token never reached GitHub', !JSON.stringify(gh.calls).includes(TOKEN));

// 8. Lore history comes from GitHub and loading one publishes nothing.
await p.locator('.ac-tab', { hasText: 'Version History' }).click();
await body.locator('input[type="password"]').fill(TOKEN);
await body.locator('.ac-btn', { hasText: 'Load history from GitHub' }).click();
await body.locator('.ac-item', { hasText: 'Lore: 1 lore text' }).waitFor();
const loreBefore = gh.calls.filter((c) => c.method === 'PUT').length;
await body.locator('.ac-item', { hasText: 'Lore: 1 lore text' }).locator('.ac-btn').click();
await w(600);
check('lore history: loading publishes nothing', gh.calls.filter((c) => c.method === 'PUT').length === loreBefore);
check('lore history: announced as temporary edits', /as temporary edits/.test(await note()), await note());

check('no console errors', errs.length === 0, errs.join(' | ').slice(0, 200));
await browser.close();
const ok = results.every(Boolean);
console.log(ok ? 'PASS' : 'FAIL');
process.exit(ok ? 0 : 1);
