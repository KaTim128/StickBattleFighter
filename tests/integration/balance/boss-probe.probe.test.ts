import { appendFileSync } from 'node:fs';
import { Container } from 'pixi.js';
import { beforeAll, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { SceneManager } from '../../../src/core/scene';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import { BOSS_RULES, BOSS_TRAITS } from '../../../src/data/modes/boss-rules';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

beforeAll(async () => {
  await initPhysics();
});

async function run(boss: string, hero: string, foe?: string) {
  const scene = new FightArenaScene(
    TRAINING_YARD,
    new Container(),
    new PlayerIntents(),
    () => ({ width: 1280, height: 720 }),
    false,
    {
      player: boss,
      opponent: hero,
      match: { spectate: true },
      boss: 'player',
      difficulty: 'hard',
      ...(foe ? { squad: { foe } } : {}),
    },
  );
  const scenes = new SceneManager();
  await scenes.switchTo(() => scene);
  let winner: string | null = null;
  scene.onMatchEnd = (w) => {
    winner = w;
  };
  scene.startIntro();
  let t = 0;
  for (; t < 60 * 300 && !winner; t++) scenes.update(1 / 60);
  const hp = scene.playerFighter.combatant.hp / scene.playerFighter.combatant.stats.maxHp;
  scenes.clear();
  return { winner, s: t / 60, hp };
}

/**
 * Playable boss balance probe (owner, 18/12/2026): an AI boss against one and against two AI heroes, hard difficulty, results appended to the file named by BOSS_PROBE_OUT. Runs only when that is set (like the other probes), so CI and the Worker deploy skip it.
 * `BH` and `BX` try other health and per-extra-opponent figures. Not part of the normal suite (balance probes are run by hand).
 */
const OUT = process.env.BOSS_PROBE_OUT ?? '';

it.skipIf(!OUT)(
  'boss probe',
  async () => {
    BOSS_RULES.healthMultiplier = Number(process.env.BH ?? BOSS_RULES.healthMultiplier);
    BOSS_TRAITS.extraFoeHealth = Number(process.env.BX ?? BOSS_TRAITS.extraFoeHealth);
    appendFileSync(OUT, `health ${BOSS_RULES.healthMultiplier} extra ${BOSS_TRAITS.extraFoeHealth}\n`);
    const bosses = ['rampage', 'inferno', 'goliath', 'vesper'];
    const heroes = ['kenshiro', 'voltar', 'aerion', 'necro'];
    for (const n of [1, 2]) {
      let wins = 0;
      let total = 0;
      for (const b of bosses)
        for (let i = 0; i < heroes.length; i++) {
          const h = heroes[i]!;
          if (h === b) continue;
          const r = await run(b, h, n === 2 ? heroes[(i + 1) % heroes.length] : undefined);
          total++;
          if (r.winner === 'player') wins++;
          appendFileSync(
            OUT,
            `vs${n} ${b} vs ${h}: ${r.winner} in ${r.s.toFixed(0)} s, boss hp ${(r.hp * 100).toFixed(0)}%` + '\n',
          );
        }
      appendFileSync(OUT, `BOSS vs ${n}: ${wins}/${total}` + '\n');
    }
  },
  3_600_000,
);
