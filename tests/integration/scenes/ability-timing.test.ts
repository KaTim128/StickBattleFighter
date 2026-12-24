import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import type { FighterEntity } from '../../../src/app/scenes/fighter-entity';
import { seededRandom } from '../../../src/combat/combatant';
import { SceneManager } from '../../../src/core/scene';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import { PlayerIntents } from '../../../src/input/intents';
import { FightSim } from '../../../src/online/fight-sim';
import { initPhysics } from '../../../src/physics/physics-world';

/** The computer's ability timing in real fights (owner brief 24/12/2026, TD-408): long wind-ups are started when nobody can stop them. */
const STEP = 1 / 60;

/** Watches one fighter with its ultimate always charged: how many wind-ups it starts, and how many a blow breaks. */
function watch(f: FighterEntity) {
  const seen = { started: 0, broken: 0 };
  let winding = false;
  return {
    seen,
    step() {
      if (f.combatant.isKo) return;
      f.combatant.hp = Math.max(f.combatant.hp, f.combatant.stats.maxHp * 0.5);
      f.caster!.fillMeter();
      const cast = f.caster!.cast;
      const now = cast?.def.slot === 'ult' && cast.phase === 'windup';
      if (now && !winding) seen.started++;
      if (winding && !cast) seen.broken++;
      winding = now;
    },
  };
}

async function duel(player: string, opponent: string, difficulty: string, seconds: number) {
  const total = { started: 0, broken: 0 };
  for (const seed of [1, 2, 3, 4]) {
    const scene = new FightArenaScene(
      { ...TRAINING_YARD, props: [] },
      new Container(),
      new PlayerIntents(),
      () => ({ width: 1280, height: 720 }),
      false,
      { player, opponent, match: { spectate: true }, difficulty },
    );
    (scene as unknown as { rng: () => number }).rng = seededRandom(seed);
    const scenes = new SceneManager();
    await scenes.switchTo(() => scene);
    const w = watch(scene.playerFighter);
    for (let i = 0; i < seconds / STEP && !scene.matchResult; i++) {
      scene.dummyFighter.combatant.hp = scene.dummyFighter.combatant.stats.maxHp * 0.6;
      w.step();
      scenes.update(STEP);
      scene.drainEvents();
    }
    total.started += w.seen.started;
    total.broken += w.seen.broken;
    scenes.clear();
  }
  return total;
}

describe('ability timing in a fight', { timeout: 120_000 }, () => {
  beforeAll(initPhysics);

  it('Expert Kahrok calls the Ancients often, and is seldom broken, whoever he meets', async () => {
    const all = { started: 0, broken: 0 };
    for (const foe of ['inferno', 'rampage', 'shroud']) {
      const one = await duel('kahrok', foe, 'expert', 60);
      expect(one.started, foe).toBeGreaterThanOrEqual(1);
      all.started += one.started;
      all.broken += one.broken;
    }
    expect(all.started).toBeGreaterThanOrEqual(10);
    expect(all.broken / all.started).toBeLessThanOrEqual(0.2);
  });

  it.each(['necro', 'psion', 'aerion'])(
    'Expert %s still uses its long ultimate, and mostly gets it off',
    async (who) => {
      const { started, broken } = await duel(who, 'inferno', 'expert', 60);
      expect(started).toBeGreaterThanOrEqual(2);
      expect(broken / started).toBeLessThanOrEqual(0.4);
    },
  );

  it('a computer Kahrok online, two against two, minds both enemies and still calls the bison', async () => {
    const sim = await FightSim.create({
      arena: 'colosseum',
      mode: '2v2',
      seats: [
        { fighter: 'inferno' }, // the host's seat: always a human's
        { fighter: 'necro', bot: true },
        { fighter: 'kahrok', bot: true },
        { fighter: 'rampage', bot: true },
      ],
      difficulty: 'expert',
    });
    const scene = (sim as unknown as { scene: FightArenaScene }).scene;
    const all = [scene.playerFighter, scene.dummyFighter, ...scene.squad];
    const w = watch(all.find((f) => f.def.id === 'kahrok')!);
    for (let i = 0; i < 60 * 60; i++) {
      for (const f of all) f.combatant.hp = Math.max(f.combatant.hp, f.combatant.stats.maxHp * 0.6);
      w.step();
      sim.advance(STEP);
    }
    sim.dispose();
    expect(w.seen.started).toBeGreaterThanOrEqual(1);
    expect(w.seen.broken).toBeLessThanOrEqual(Math.ceil(w.seen.started * 0.4));
  });
});
