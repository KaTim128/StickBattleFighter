/**
 * Draws every fighter's card and select-screen loop into `assets/roster/` with the game's own renderer: `node scripts/roster/bake.mjs [id ...]`.
 * Run it after changing a fighter's look, pose or model, or `STRIP_RENDERER_VERSION`. With ids, only those are drawn. `--share=i/n` draws one part of the
 * roster, so several can run at once; finish with `--index`, which writes the list of what the pictures were drawn from.
 * Needs Playwright's Chromium and Python with Pillow.
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('../..', import.meta.url));
const FRAMES = 120;
const CELL_H = 440;
const args = process.argv.slice(2);
const only = args.filter((a) => !a.startsWith('--'));
const [share, shares] = (args.find((a) => a.startsWith('--share='))?.slice(8) ?? '0/1').split('/').map(Number);

// Its own page and port, and no reload while it draws.
const vite = await createServer({ root, server: { port: 5300 + share, hmr: false, watch: null }, logLevel: 'error' });
await vite.listen();
const browser = await chromium.launch(
  process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : undefined,
);
const page = await browser.newPage();
page.on('pageerror', (e) => console.error(e.message));
await page.route('**/blank.html', (r) => r.fulfill({ contentType: 'text/html', body: '<html></html>' }));
await page.goto(`http://localhost:${vite.config.server.port}/blank.html`);

const roster = await page.evaluate(async () => {
  const get = (m) => import(`/src/${m}.ts`);
  const [portraits, library, overrides, resolve, roster, stances, pictures, models] = await Promise.all(
    [
      'rendering/portraits',
      'characters/library',
      'characters/overrides',
      'characters/resolve',
      'characters/roster',
      'data/presentation/select-stances',
      'rendering/roster-pictures',
      'rendering/figure3d/load-models',
    ].map(get),
  );
  models.enableFigureModels();
  const pixiUrl = (await (await fetch('/src/rendering/portraits.ts')).text()).match(/from "([^"]*pixi[^"]*)"/)[1];
  const { Application } = await import(pixiUrl);
  const app = new Application();
  await app.init({ width: 64, height: 64, preference: 'webgl', antialias: true, backgroundAlpha: 0 });
  // As the published game has them.
  const lib = overrides.withOverrides(library.BUILT_IN_LIBRARY).library;
  const defOf = (id) => resolve.resolveCharacter(id, lib);
  const data = async (blob) => {
    const bytes = new Uint8Array(await blob.arrayBuffer());
    let s = '';
    for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768));
    return btoa(s);
  };
  window.drawFace = async (id) => (await portraits.renderPortraits(app, [defOf(id)]))[0];
  window.drawLoop = async (id, frames, cellH) => {
    const [s] = await portraits.renderIdleStrips(app, [defOf(id)], (d) => stances.SELECT_STANCES[d.id], frames, cellH);
    return { ...s, blob: await data(s.blob) };
  };
  const playable = new Set(roster.playableFighters(lib).map((c) => c.id));
  window.selectWindow = portraits.SELECT_WINDOW;
  return roster
    .adminCharacters(lib)
    .map((c) => ({ id: c.id, playable: playable.has(c.id), key: pictures.lookKey(defOf(c.id)) }));
});

if (args.includes('--index')) {
  const looks = Object.fromEntries(roster.map((f) => [f.id, f.key]).sort(([a], [b]) => (a < b ? -1 : 1)));
  const win = await page.evaluate(() => window.selectWindow);
  const cellW = Math.round((win.widthM * CELL_H) / win.heightM);
  const out = join(root, 'src/data/presentation/roster-pictures.json');
  writeFileSync(out, `${JSON.stringify({ cellW, cellH: CELL_H, looks }, null, 2)}\n`);
} else {
  const temp = mkdtempSync(join(tmpdir(), 'roster-'));
  const todo = roster.filter((f, i) => (only.length > 0 ? only.includes(f.id) : i % shares === share));
  for (const f of todo) {
    const out = join(root, 'assets/roster', f.id);
    const face = await page.evaluate((id) => window.drawFace(id), f.id);
    const type = face.slice(11, face.indexOf(';'));
    const raw = join(temp, `${f.id}.${type}`);
    writeFileSync(raw, Buffer.from(face.split(',')[1], 'base64'));
    if (type === 'webp') writeFileSync(`${out}-face.webp`, Buffer.from(face.split(',')[1], 'base64'));
    else
      execFileSync('python3', [
        '-c',
        'import sys;from PIL import Image;Image.open(sys.argv[1]).save(sys.argv[2],quality=92)',
        raw,
        `${out}-face.webp`,
      ]);
    if (f.playable) {
      const s = await page.evaluate(([id, n, h]) => window.drawLoop(id, n, h), [f.id, FRAMES, CELL_H]);
      const sheet = join(temp, `${f.id}-sheet.png`);
      writeFileSync(sheet, Buffer.from(s.blob, 'base64'));
      const cut = [sheet, out, s.frames, s.cols, s.cellW, s.cellH, Math.round((s.spanS * 1000) / s.frames)];
      execFileSync('python3', [join(root, 'scripts/roster/encode.py'), ...cut.map(String)]);
    }
    console.log(f.id);
  }
  rmSync(temp, { recursive: true });
}
await browser.close();
await vite.close();
