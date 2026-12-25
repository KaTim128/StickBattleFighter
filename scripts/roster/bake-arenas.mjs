/**
 * Draws every arena card into `assets/arena-cards/` with the game's own renderer: `node scripts/roster/bake-arenas.mjs`. Run it after changing an arena's
 * layout or how arenas are drawn (then also raise `THUMB_RENDERER_VERSION`). Needs Playwright's Chromium and Python with Pillow.
 */
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('../..', import.meta.url));
const vite = await createServer({ root, server: { port: 5310, hmr: false, watch: null }, logLevel: 'error' });
await vite.listen();
const browser = await chromium.launch(
  process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : undefined,
);
const page = await browser.newPage();
page.on('pageerror', (e) => console.error(e.message));
await page.route('**/blank.html', (r) => r.fulfill({ contentType: 'text/html', body: '<html></html>' }));
await page.goto(`http://localhost:${vite.config.server.port}/blank.html`);
const cards = await page.evaluate(async () => {
  const get = (m) => import(`/src/rendering/${m}.ts`);
  const [thumbs, { PICTURED_ARENAS }] = await Promise.all(['arena-thumbnails', 'ready-arena-pictures'].map(get));
  const pixiUrl = (await (await fetch('/src/rendering/arena-thumbnails.ts')).text()).match(
    /from "([^"]*pixi[^"]*)"/,
  )[1];
  const { Application } = await import(pixiUrl);
  const app = new Application();
  await app.init({ width: 64, height: 64, preference: 'webgl', antialias: true });
  const out = [];
  for (const arena of PICTURED_ARENAS) {
    const bytes = new Uint8Array(await (await thumbs.renderArenaThumbnail(app, arena, async () => {})).arrayBuffer());
    let s = '';
    for (const b of bytes) s += String.fromCharCode(b);
    out.push({ id: arena.id, key: thumbs.arenaThumbKey(arena), data: btoa(s) });
  }
  return out;
});
const save =
  'import sys,io;from PIL import Image;Image.open(io.BytesIO(sys.stdin.buffer.read())).save(sys.argv[1],quality=86,method=6)';
for (const c of cards)
  execFileSync('python3', ['-c', save, join(root, 'assets/arena-cards', `${c.id}.webp`)], {
    input: Buffer.from(c.data, 'base64'),
  });
const keys = Object.fromEntries(cards.map((c) => [c.id, c.key]).sort(([a], [b]) => (a < b ? -1 : 1)));
writeFileSync(join(root, 'src/data/presentation/arena-pictures.json'), `${JSON.stringify(keys, null, 2)}\n`);
await browser.close();
await vite.close();
