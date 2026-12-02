import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { SceneManager } from '../../../src/core/scene';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

describe('Crystal Armour HUD (spec 5.5)', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('shows the armour apart from HP, counts it down as blows are absorbed, and removes it when it is gone', async () => {
    const scene = new FightArenaScene(
      { ...TRAINING_YARD, props: [], interiorWalls: [], playerStart: { x: 13, y: 13 }, dummyStart: { x: 16, y: 13 } },
      new Container(),
      new PlayerIntents(),
      () => ({ width: 1280, height: 720 }),
      false,
      { player: 'prismor', opponent: 'training-dummy' },
    );
    const scenes = new SceneManager();
    await scenes.switchTo(() => scene);
    for (let i = 0; i < 12; i++) scenes.update(1 / 60);
    const me = scene.playerFighter;
    expect(scene.topHud.left.armour ?? null).toBeNull();
    me.combatant.raiseCrystalArmour(6);
    expect(scene.topHud.left.armour).toEqual({ hits: 6, max: 6 });
    const hp = me.combatant.hp;
    (scene as unknown as { applyStrike: (a: unknown, t: unknown, s: unknown) => boolean }).applyStrike(
      scene.dummyFighter,
      me,
      {
        damage: 50,
        heavy: false,
        knockbackMps: 0,
        dir: { x: -1, y: 0 },
        melee: true,
        impact: 'knuckle-light',
      },
    );
    expect(scene.topHud.left.armour).toEqual({ hits: 5, max: 6 }); // absorbed a blow
    expect(me.combatant.hp).toBe(hp); // HP untouched: the armour took it
    me.combatant.dropCrystalArmour();
    expect(scene.topHud.left.armour ?? null).toBeNull();
    scenes.clear();
  }, 30_000);
});
