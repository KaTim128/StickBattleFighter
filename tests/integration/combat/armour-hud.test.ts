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

  it('shows the armour apart from HP, wears its own health pool down as blows land, and removes it when it breaks', async () => {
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
    me.combatant.raiseCrystalArmour(200, 12);
    expect(scene.topHud.left.armour).toEqual({ hp: 200, max: 200 });
    const hp = me.combatant.hp;
    const blow = (damage: number) =>
      (scene as unknown as { applyStrike: (a: unknown, t: unknown, s: unknown) => boolean }).applyStrike(
        scene.dummyFighter,
        me,
        { damage, heavy: false, knockbackMps: 0, dir: { x: -1, y: 0 }, melee: true, impact: 'knuckle-light' },
      );
    const armourHp = () => scene.topHud.left.armour?.hp ?? 0;
    blow(50);
    const afterFirst = armourHp();
    expect(afterFirst).toBeLessThan(200); // the armour took it, in its own health
    expect(afterFirst).toBeGreaterThan(130);
    expect(scene.topHud.left.armour?.max).toBe(200);
    expect(me.combatant.hp).toBe(hp); // HP untouched
    blow(100);
    expect(armourHp()).toBeLessThan(afterFirst);
    expect(armourHp()).toBeGreaterThan(0);
    expect(me.combatant.hp).toBe(hp);
    blow(100); // more than is left: the armour breaks and the rest goes through to him
    expect(scene.topHud.left.armour ?? null).toBeNull();
    expect(me.combatant.hp).toBeLessThan(hp);
    expect(hp - me.combatant.hp).toBeLessThan(60);
    scenes.clear();
  }, 30_000);
});
