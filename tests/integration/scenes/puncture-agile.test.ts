import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { kitWithOverrides } from '../../../src/characters/overrides';
import { SceneManager } from '../../../src/core/scene';
import { PUNCTURE_KIT } from '../../../src/data/abilities/puncture';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

/** Dr. Puncture stays on the move (owner, 22/12/2026): darting abilities, and an ultimate that sharpens his dodge and heavy attacks. */
const STEP = 1 / 60;

async function setup(gapM: number) {
  const scene = new FightArenaScene(
    { ...TRAINING_YARD, playerStart: { x: 13, y: 13 }, dummyStart: { x: 13 + gapM, y: 13 } },
    new Container(),
    new PlayerIntents(),
    () => ({ width: 1280, height: 720 }),
    false,
    { player: 'puncture', opponent: 'inferno', fightBack: false },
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
  me.faceToward(foe.x - me.x, foe.y - me.y);
  me.combatant.stamina = 100;
  return { scene, scenes, run, me, foe };
}

describe('Dr. Puncture on the move', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  for (const slot of ['a1', 'a2', 'a3'] as const)
    it(`${PUNCTURE_KIT[slot].name} dashes in, strikes and is over in under half a second`, async () => {
      const t = await setup(2);
      const from = t.me.x;
      const hp = t.foe.combatant.hp;
      t.scene.abilities!.tryCast(t.me, slot);
      t.run(0.5);
      expect(t.me.x - from).toBeGreaterThan(0.6);
      expect(t.foe.combatant.hp).toBeLessThan(hp);
      expect(t.me.caster!.cast).toBeNull();
      t.scenes.clear();
    });

  it('Critical Point strikes from several places and stuns with the last blow', async () => {
    const t = await setup(2);
    const hp = t.foe.combatant.hp;
    const spots = new Set<string>();
    let stunned = 0;
    t.scene.abilities!.tryCast(t.me, 'a4');
    for (let i = 0; i < 70; i++) {
      t.run(STEP);
      spots.add(`${t.me.x.toFixed(1)},${t.me.y.toFixed(1)}`);
      stunned = Math.max(stunned, t.foe.combatant.paralysedLeftS);
    }
    expect(spots.size).toBeGreaterThan(5);
    expect(hp - t.foe.combatant.hp).toBeGreaterThan(60);
    expect(stunned).toBeGreaterThan(0.8);
    t.scenes.clear();
  });

  it('Adrenaline Point speeds the dodge and adds to heavy attacks for fifteen seconds', async () => {
    const heavy = async (buffed: boolean) => {
      const t = await setup(0.8);
      if (buffed) t.scene.abilities!.buff('player', PUNCTURE_KIT.ult.delivery as never, 'adrenalinePoint');
      const hp = t.foe.combatant.hp;
      let notCrit = 0;
      t.me.combo.pressHeavy({ airborne: false, falling: false, forward: false });
      for (let i = 0; i < 90 && notCrit === 0; i++) {
        t.run(STEP);
        notCrit = hp - t.foe.combatant.hp;
      }
      const cooldown = t.me.combatant.dodgeCooldownTotalS;
      t.run(16);
      const after = t.me.combatant.dodgeCooldownTotalS;
      t.scenes.clear();
      return { dealt: notCrit, cooldown, after };
    };
    const plain = await heavy(false);
    const rush = await heavy(true);
    expect(rush.dealt / plain.dealt).toBeCloseTo(1.4, 1);
    expect(plain.cooldown / rush.cooldown).toBeCloseTo(1.3, 5);
    expect(rush.after).toBeCloseTo(plain.cooldown, 5);
  }, 60_000);

  it('texts saved for how Nerve Pin used to work are not shown; a new one is', () => {
    const old = PUNCTURE_KIT.a1.retiredDescriptions![0]!;
    const kit = (description: string) =>
      kitWithOverrides('puncture', PUNCTURE_KIT, { puncture: { abilities: { a1: { description } } } });
    expect(kit(old).a1.description).toContain('Darts forward');
    expect(kit('My own words').a1.description).toBe('My own words');
  });
});
