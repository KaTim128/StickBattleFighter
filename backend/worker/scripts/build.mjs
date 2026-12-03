// Bundles the Worker with esbuild (TD-188). wrangler's own bundler cannot load the game: the fight scene imports audio/image files and Rapier's WASM.
//  - Asset imports (audio, images, fonts) become empty strings: the server never plays or draws them.
//  - Rapier's wasm-bindgen entry is rewritten: workerd hands a `.wasm` import over as a WebAssembly.Module, not a namespace, so the module is instantiated by hand.

import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../../..');
const out = resolve(here, '../dist');
const vendor = resolve(here, '../vendor/rapier2d');
const rapierDir = dirname(createRequire(join(root, 'package.json')).resolve('@dimforge/rapier2d/package.json'));

rmSync(vendor, { recursive: true, force: true });
mkdirSync(dirname(vendor), { recursive: true });
cpSync(rapierDir, vendor, { recursive: true });
const entry = join(vendor, 'rapier_wasm2d.js');
const src = readFileSync(entry, 'utf8');
const wanted =
  'import * as wasm from "./rapier_wasm2d_bg.wasm";\nimport { __wbg_set_wasm } from "./rapier_wasm2d_bg.js";\n\n__wbg_set_wasm(wasm);';
if (!src.includes(wanted)) throw new Error('Rapier entry changed: update scripts/build.mjs');
writeFileSync(
  entry,
  src.replace(
    wanted,
    'import wasmModule from "./rapier_wasm2d_bg.wasm";\nimport * as bg from "./rapier_wasm2d_bg.js";\nbg.__wbg_set_wasm(new WebAssembly.Instance(wasmModule, { "./rapier_wasm2d_bg.js": bg }).exports);',
  ),
);

const stubAssets = {
  name: 'stub-assets',
  setup(b) {
    b.onResolve({ filter: /\.(mp3|ogg|wav|webp|png|jpe?g|svg|woff2?)(\?.*)?$/ }, (a) => ({
      path: a.path,
      namespace: 'stub',
    }));
    b.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({ contents: 'export default ""', loader: 'js' }));
  },
};

rmSync(out, { recursive: true, force: true });
await build({
  entryPoints: [resolve(here, '../src/index.ts')],
  bundle: true,
  format: 'esm',
  platform: 'neutral',
  mainFields: ['module', 'main'],
  conditions: ['worker', 'browser'],
  outfile: join(out, 'worker.mjs'),
  external: ['*.wasm', 'cloudflare:*'],
  plugins: [stubAssets],
  alias: {
    '@dimforge/rapier2d': join(vendor, 'rapier.js'),
    'game-sim': resolve(here, '../../../src/online/fight-sim.ts'),
    'config-service': resolve(here, '../../../src/config/publish-service.ts'),
  },
  define: {
    'import.meta.env.BASE_URL': '"/"',
    'import.meta.env.VITE_ONLINE_URL': 'undefined',
    'import.meta.env.DEV': 'false',
    'import.meta.env.PROD': 'true',
  },
  logLevel: 'warning',
});
cpSync(join(vendor, 'rapier_wasm2d_bg.wasm'), join(out, 'rapier_wasm2d_bg.wasm'));
console.log('worker built');
