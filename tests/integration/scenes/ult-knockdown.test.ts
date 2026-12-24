import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { BUILT_IN_LIBRARY } from '../../../src/characters/library';
import { allPlayableFighters } from '../../../src/characters/roster';
import { SceneManager } from '../../../src/core/scene';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

/** While an ultimate attack is under way, a fighter who is down stays down and is hit (owner, 24/12/2026). */
const STEP = 1 / 60;

async function setup(player: string, gap: number) {
  const intents = new PlayerIntents();
  const scene = new FightArenaScene(
    { ...TRAINING_YARD, props: [], playerStart: { x: 10, y: 13 }, dummyStart: { x: 10 + gap, y: 13 } },
    new Container(),
    intents,
    () => ({ width: 1280, height: 720 }),
    false,
    { player, opponent: 'training-dummy', fightBack: false },
  );
  const scenes = new SceneManager();
  await scenes.switchTo(() => scene);
  const run = (s: number) => {
    for (let i = 0; i < Math.round(s / STEP); i++) {
      scenes.update(STEP);
      scenes.render(1, STEP);
    }
  };
  run(0.2);
  const me = scene.playerFighter;
  const foe = scene.dummyFighter;
  const floor = () =>
    foe.combatant.receive({ baseDamage: 1, attackerPower: 1, heavy: true, fromFront: true, critRoll: 1 });
  return { intents, scene, run, me, foe, floor };
}

describe('an ultimate against a fighter who is down', { timeout: 120_000 }, () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('holds them on the floor, past when they would have risen, and lets them up once it is over', async () => {
    const t = await setup('goliath', 1.2);
    t.floor();
    t.me.caster!.fillMeter();
    t.intents.pressAbility('ult');
    t.run(3); // a knockdown, get-up and its protection are over in under 2 s
    expect(t.foe.combatant.state).toBe('knockdown');
    expect(t.foe.combatant.invulnerable).toBe(false);
    expect(t.foe.combatant.tryDodge()).toBe(false);
    t.run(12);
    expect(t.foe.combatant.state).not.toBe('knockdown');
  });

  it('does not change a knockdown when no ultimate is under way', async () => {
    const t = await setup('goliath', 1.2);
    t.floor();
    t.run(2.5);
    expect(t.foe.combatant.state).toBe('free');
  });

  it('every ultimate that does damage connects with a fallen fighter', async () => {
    const missed: string[] = [];
    for (const { id, displayName } of allPlayableFighters(BUILT_IN_LIBRARY)) {
      let outcome = '';
      for (const gap of [1.2, 3, 5]) {
        const t = await setup(id, gap);
        const spec = t.me.caster?.def('ult').delivery.type;
        if (!spec || ['buff', 'summon', 'illusion', 'timeStop', 'persona'].includes(spec)) break;
        outcome = `${displayName} ${spec}`;
        t.floor();
        const floored = t.foe.combatant.hp;
        t.me.caster!.fillMeter();
        t.intents.pressAbility('ult');
        t.run(0.3);
        if (t.scene.ultAim) t.intents.pressAbility('ult'); // a leaping ultimate is aimed first
        t.run(14);
        if (t.foe.combatant.hp < floored) {
          outcome = '';
          break;
        }
      }
      if (outcome) missed.push(`${id}: ${outcome}`);
    }
    expect(missed).toEqual([]);
  });
});
