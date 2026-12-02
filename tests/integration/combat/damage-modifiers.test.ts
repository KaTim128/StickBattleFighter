import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { SceneManager } from '../../../src/core/scene';
import { RAMPAGE_KIT } from '../../../src/data/abilities/rampage';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

/** Spec 5.5: Titan +10 % outgoing damage only while Rampage Mode is active (once per hit); Bohemeth +5 % outgoing damage. */
async function setup(player: string) {
  const scene = new FightArenaScene(
    { ...TRAINING_YARD, props: [], interiorWalls: [], playerStart: { x: 13, y: 13 }, dummyStart: { x: 16, y: 13 } },
    new Container(),
    new PlayerIntents(),
    () => ({ width: 1280, height: 720 }),
    false,
    { player, opponent: 'training-dummy' },
  );
  const scenes = new SceneManager();
  await scenes.switchTo(() => scene);
  for (let i = 0; i < 12; i++) scenes.update(1 / 60);
  const strike = () => {
    const foe = scene.dummyFighter;
    const hp = foe.combatant.hp;
    foe.combatant.setHpForDebug(foe.combatant.stats.maxHp);
    (scene as unknown as { rng: () => number }).rng = () => 0.99; // never a critical hit
    (scene as unknown as { applyStrike: (a: unknown, t: unknown, s: unknown) => boolean }).applyStrike(
      scene.playerFighter,
      foe,
      {
        damage: 100,
        heavy: false,
        knockbackMps: 0,
        dir: { x: 1, y: 0 },
        melee: false,
        impact: 'knuckle-light',
        noFlinch: true,
      },
    );
    void hp;
    return foe.combatant.stats.maxHp - foe.combatant.hp;
  };
  return { scene, scenes, strike };
}

describe('outgoing damage modifiers (spec 5.5)', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('Titan deals 10 % more only while the Rampage Mode buff is active, applied once', async () => {
    const { scene, scenes, strike } = await setup('rampage');
    const before = strike();
    const buff = RAMPAGE_KIT.ult.delivery;
    expect(buff.type === 'buff' && buff.outgoingDamageFactor).toBe(1.1);
    scene.playerFighter.buff = { ...(buff as unknown as Record<string, unknown>), leftS: 5 } as never;
    const during = strike();
    expect(during / before).toBeCloseTo(1.1, 1);
    scene.playerFighter.buff = null;
    expect(strike()).toBe(before); // gone with the buff
    scenes.clear();
  }, 30_000);

  it('Bohemeth outgoing power is 5 % above the old baseline', async () => {
    const bo = await setup('bohemeth');
    expect(bo.scene.playerFighter.def.stats.power).toBeCloseTo(1.05, 5);
    bo.scenes.clear();
  }, 30_000);
});
