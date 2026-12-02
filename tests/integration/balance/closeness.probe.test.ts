import * as fsx from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Container } from 'pixi.js';
import { it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { BUILT_IN_LIBRARY } from '../../../src/characters/library';
import { seededRandom } from '../../../src/combat/combatant';
import { SceneManager } from '../../../src/core/scene';
import { COLOSSEUM } from '../../../src/data/arenas/colosseum';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

/** Probe (not part of the suite unless CLOSE_PROBE=1): how close are watched AI fights? Writes closeness.out into the system temp folder. */
const RUN = process.env.CLOSE_PROBE === '1';
(RUN ? it : it.skip)(
  'closeness of AI battles',
  async () => {
    await initPhysics();
    const ids = Object.values(BUILT_IN_LIBRARY.characters)
      .filter((c) => c.template !== undefined && c.capabilities.isPlayable && c.characterType === 'fighter')
      .map((c) => c.id);
    const rng = seededRandom(Number(process.env.CLOSE_SEED ?? 7));
    const rows: string[] = [];
    const N = Number(process.env.CLOSE_N ?? 30);
    const margins: number[] = [];
    for (let n = 0; n < N; n++) {
      const a = ids[Math.floor(rng() * ids.length)]!;
      let b = ids[Math.floor(rng() * ids.length)]!;
      if (b === a) b = ids[(ids.indexOf(a) + 1) % ids.length]!;
      const scene = new FightArenaScene(
        { ...COLOSSEUM, props: [] },
        new Container(),
        new PlayerIntents(),
        () => ({ width: 1280, height: 720 }),
        false,
        { player: a, opponent: b, match: { spectate: true }, difficulty: 'hard' },
      );
      (scene as unknown as { rng: () => number }).rng = seededRandom(1000 + n);
      const scenes = new SceneManager();
      await scenes.switchTo(() => scene);
      while (!scene.fastForward(1000)) {
        /* run */
      }
      const pa = scene.playerFighter.combatant;
      const pb = scene.dummyFighter.combatant;
      const fa = pa.hp / pa.stats.maxHp;
      const fb = pb.hp / pb.stats.maxHp;
      const winnerFrac = scene.matchResult?.winner === 'player' ? fa : fb;
      margins.push(winnerFrac);
      rows.push(
        `${a} vs ${b}: winner ${scene.matchResult?.winner} by ${scene.matchResult?.by} at ${scene.matchResult?.atS.toFixed(0)}s, winner hp left ${(winnerFrac * 100).toFixed(0)}%`,
      );
      scenes.clear();
    }
    margins.sort((x, y) => x - y);
    const med = margins[Math.floor(margins.length / 2)]!;
    const lopsided = margins.filter((m) => m > 0.6).length;
    fsx.writeFileSync(
      join(tmpdir(), 'closeness.out'),
      rows.join('\n') +
        `\nmedian winner hp left ${(med * 100).toFixed(0)}%, fights won with >60% hp left: ${lopsided}/${N}\n`,
    );
  },
  3_000_000,
);
