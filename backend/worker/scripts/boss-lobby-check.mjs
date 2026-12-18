// Online Boss Battle through the real lobby screens, in a real browser, against a LOCAL Worker (owner, 18/12/2026). Needs, from the repo root:
//   (cd backend/worker && npx wrangler dev --local --port 8798 --var ALLOWED_ORIGIN:'*')
//   VITE_ONLINE_URL=http://localhost:8798 npx vite --port 4180 --host 127.0.0.1
//   node backend/worker/scripts/boss-lobby-check.mjs [screenshot-dir]
// The host taps through the lobby as a player would: Host game, 2 vs 2, Boss Battle, picks the boss and their own fighter, Ready, Start. The fight page must
// open as a boss fight with three fighters (you, an AI partner, the boss), the boss must never fall, and nothing errors.
import { chromium } from 'playwright';

const { token: V } = await (await fetch('http://localhost:8798/api/version')).json();
const shots = process.argv[2];
let failed = 0;
const check = (name, ok, extra = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? `  (${extra})` : ''}`);
  if (!ok) failed++;
};
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
p.on('pageerror', (e) => errors.push(String(e)));
p.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
await p.addInitScript(() => {
  localStorage.setItem('stickman-arena.test-hooks', '1');
  localStorage.setItem('stickman-arena.player-name.v1', 'HOSTY');
});
const text = (s) =>
  p
    .getByText(new RegExp(`^\\s*${s}\\s*$`, 'i'))
    .filter({ visible: true })
    .first();
const action = (s) => p.locator('.ol-actions button', { hasText: new RegExp(`^${s}$`, 'i') }).first();
const shot = async (name) => shots && (await p.screenshot({ path: `${shots}/${name}.png` }));

// The dev server can still be compiling on the first load: try a few times.
for (let i = 0; i < 3; i++) {
  await p.goto(`http://127.0.0.1:4180/?lobby&v=${V}`);
  try {
    await text('Host game').click({ timeout: 15000 });
    break;
  } catch {
    if (i === 2) throw new Error('the lobby never showed Host game');
  }
}
await p.waitForTimeout(1500);
await text('2 vs 2').click();
await p.waitForTimeout(500);
await text('Boss Battle').click();
await p.waitForTimeout(800);
const before = (await p.locator('.ol-boss').first().textContent())?.trim() ?? '';
check('team B shows the boss seat before one is chosen', /^Boss/.test(before) && /not chosen/i.test(before), before);
await p.locator('.ol-boss-pick').first().click();
await p.waitForTimeout(1500);
await text('Titan').click();
await p.waitForTimeout(500);
await text('Select').click();
await p.waitForTimeout(1500);
const slot = (await p.locator('.ol-boss-pick').first().textContent())?.trim() ?? '';
const row = (await p.locator('.ol-boss').first().textContent())?.trim() ?? '';
check('the BOSS slot shows the picked boss', /Titan/.test(slot), slot);
check('team B names the boss', /Titan/.test(row) && /AI/.test(row), row);
await shot('boss-lobby-picked');
await text('Your fighter').click();
await p.waitForTimeout(800);
await p.locator('.ol-fighter-pick').first().click();
await p.waitForTimeout(1500);
await text('Inferno').click();
await p.waitForTimeout(500);
await text('Select').click();
await p.waitForTimeout(1500);
await action('Ready').click();
await p.waitForTimeout(1200);
check('Start is enabled for a lone ready player', await action('Start').isEnabled());
await action('Start').click({ timeout: 10000 });
const opened = await p
  .waitForURL(/mode=boss/, { timeout: 30000 })
  .then(() => true)
  .catch(() => false);
check('the fight page opens as a boss fight', opened, p.url().replace(/^http:\/\/[^/]+/, ''));
check('the boss is the fighter the host picked', /opponent=rampage/.test(p.url()));
await p.waitForTimeout(10000);
const scene = await p.evaluate(() => {
  const s = window.__stickmanDebug?.sceneRef;
  return s ? { n: s.fighters?.length ?? 0, neverFalls: s.fighters?.map((f) => !!f.combatant?.neverFalls) ?? [] } : null;
});
check('three fighters: you, an AI partner and the boss', scene?.n === 3, JSON.stringify(scene));
check('exactly one of them (the boss) never falls', scene?.neverFalls.filter(Boolean).length === 1);
await shot('boss-lobby-fight');
check('no console errors', errors.length === 0, errors.slice(0, 3).join(' | '));
await browser.close();
console.log(failed === 0 ? 'ALL PASSED' : `${failed} FAILED`);
process.exit(failed === 0 ? 0 : 1);
