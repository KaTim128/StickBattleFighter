/** Bakes the 3D bodies into `assets/models/*.bin`: `node scripts/models/bake.mjs [style ...]` (`props` = everything they hold). Run it after changing a model or a fighter's stored look. */
import { readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { createServer } from 'vite';
import { beast } from './beast.mjs';
import { bison, INK_BULL } from './bison.mjs';
import { gutrot } from './gutrot.mjs';
import { inferno } from './inferno.mjs';
import { props } from './props.mjs';
import { rabbit } from './rabbit.mjs';
import { fighter } from './roster.mjs';
import { skeleton } from './skeleton.mjs';
import { snake } from './snake.mjs';

const root = fileURLToPath(new URL('../..', import.meta.url));
const vite = await createServer({
  root,
  server: { middlewareMode: true, ws: false },
  appType: 'custom',
  logLevel: 'error',
});
const { PREMIUM_SKINS } = await vite.ssrLoadModule('/src/rendering/premium-model.ts');
const { RABBIT_JOINTS } = await vite.ssrLoadModule('/src/rendering/figure3d/rabbit-pose.ts');
const { BEAST_BODIES } = await vite.ssrLoadModule('/src/data/presentation/beast-bodies.ts');
const { BISON_BONES, BISON_REST } = await vite.ssrLoadModule('/src/rendering/figure3d/bison-rig.ts');
const { loadCharacter } = await vite.ssrLoadModule('/src/characters/load.ts');
console.info = console.warn = () => {};

/** Body style → the first fighter that wears it; fighters that share a style share its body, stretched to their own bones. */
const wearers = new Map();
for (const id of readdirSync(`${root}/src/data/characters`)) {
  if (['README.md', 'shared', 'base-stickman'].includes(id)) continue;
  const def = loadCharacter(id).def;
  const style = def.effects.body ?? 'solid';
  if (!wearers.has(style)) wearers.set(style, def);
}
/** Bodies with their own hand-made model; all others are built from their stored look. */
const OWN = {
  magma: (def) => inferno(def.bones),
  rotten: (def) => gutrot(def.bones, PREMIUM_SKINS.rotten),
  rabbit: (def) => rabbit(RABBIT_JOINTS).file({ rest: def.bones }),
  bones: (def) => skeleton(def.bones, { bone: 0xd9ceb2, dark: 0x8a7653 }),
  'bones-brute': (def) => skeleton(def.bones, { bone: 0xc4b8d8, dark: 0x6d5f8a, wide: 1.2, armour: 0x4a3d66 }),
};
const only = process.argv.slice(2);
const wanted = (name) => !only.length || only.includes(name);
function bake(style, file) {
  const packed = gzipSync(file, { level: 9 });
  writeFileSync(`${root}/assets/models/${style}.bin`, packed);
  const h = JSON.parse(file.subarray(4, 4 + file.readUInt32LE(0)).toString());
  console.log(
    style.padEnd(16),
    `${(packed.length / 1024).toFixed(0)} KB`,
    `${h.vertices} vertices`,
    `${(h.solid + h.trim + h.flame) / 3} triangles`,
  );
}
for (const [style, def] of wearers)
  if (wanted(style))
    bake(
      style,
      OWN[style]?.(def) ?? fighter(style, PREMIUM_SKINS[style], { ...def.look, head: def.effects.head }, def.bones),
    );
// Prismor in Crystal Sovereign's armour: his own body, darker so that the plates stand out, with the suit on.
if (wanted('crystal-suit')) {
  const { look, bones } = wearers.get('crystal');
  const skin = PREMIUM_SKINS.crystal;
  const gear = { ...skin.gear, kneeGuards: false, shinGuards: false, belt: false };
  const palette = { ...skin.palette, skin: 0x352b8a, armour: 0x2c2478 };
  bake(
    'crystal-suit',
    fighter('crystal', { ...skin, palette, gear, crown: undefined }, { ...look, head: 'own' }, bones, { suit: true }),
  );
}
if (wanted('props')) bake('props', props());
for (const [kind, body] of Object.entries(BEAST_BODIES))
  if (wanted(`beast-${kind}`)) bake(`beast-${kind}`, beast(kind, body).file());
if (wanted('bison')) bake('bison', bison(BISON_REST, BISON_BONES).file());
if (wanted('ink-bull')) bake('ink-bull', bison(BISON_REST, BISON_BONES, INK_BULL).file());
if (wanted('ink-snake')) bake('ink-snake', snake().file());
await vite.close();
