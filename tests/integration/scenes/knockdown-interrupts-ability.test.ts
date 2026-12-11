import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import type { AbilitySlot } from '../../../src/abilities/ability-def';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { SceneManager } from '../../../src/core/scene';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

const STEP = 1 / 60;
const HEAVY = { baseDamage: 20, attackerPower: 1, heavy: true, fromFront: true, critRoll: 1, sure: true } as const;

async function setup(player: string) {
  const scene = new FightArenaScene(
    TRAINING_YARD,
    new Container(),
    new PlayerIntents(),
    () => ({ width: 1280, height: 720 }),
    false,
    { player },
  );
  const scenes = new SceneManager();
  await scenes.switchTo(() => scene);
  const run = (s: number) => {
    for (let i = 0; i < Math.round(s / STEP); i++) {
      scenes.update(STEP);
      scenes.render(1, STEP);
    }
  };
  run(3.5);
  return { scene, scenes, run, p: scene.playerFighter, d: scene.dummyFighter };
}

/** Owner 13/12/2026: a registered knockdown ends the ability at once, with nothing landing afterwards. */
describe('a knockdown interrupts the ability being performed', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it("Aerion's Sky Dive, knocked down midway, never lands its smash and he can cast again after getting up", async () => {
    const { scene, scenes, run, p, d } = await setup('aerion');
    d.placeAt({ x: p.x + 5, y: p.y });
    d.combatant.knockdownImmune = true;
    expect(scene.abilities?.tryCast(p, 'a1', { x: d.x, y: d.y })).toBeNull();
    run(0.9); // wind-up done, in the air
    expect(scene.abilities!.world.drivingDef(p.name)?.id).toBe('skyDive');
    const before = d.combatant.hp;
    p.combatant.clearInvulnerability();
    expect(p.combatant.receive(HEAVY).outcome).not.toBe('blocked');
    expect(p.combatant.state).toBe('knockdown');
    run(1 / 30);
    expect(scene.abilities!.world.drivingDef(p.name)).toBeNull();
    expect(p.caster!.cast).toBeNull();
    run(3);
    expect(d.combatant.hp).toBe(before);
    expect(scene.abilities!.world.telegraphs.filter((t) => t.casterId === p.name)).toHaveLength(0);
    scenes.clear();
  }, 60_000);

  it("Rawa's ultimate carries on once released, even when he is knocked down", async () => {
    const { scene, scenes, run, p, d } = await setup('rawa');
    d.placeAt({ x: p.x + 3, y: p.y });
    d.combatant.knockdownImmune = true;
    p.caster!.fillMeter();
    expect(scene.abilities?.tryCast(p, 'ult')).toBeNull();
    run(1); // past the cast: the roots are rising
    expect(scene.abilities!.world.telegraphs.some((t) => t.casterId === p.name)).toBe(true);
    p.combatant.clearInvulnerability();
    p.combatant.receive(HEAVY);
    expect(p.combatant.state).toBe('knockdown');
    run(0.1);
    expect(scene.abilities!.world.telegraphs.some((t) => t.casterId === p.name)).toBe(true);
    scenes.clear();
  }, 60_000);

  it.each(['a1', 'a2', 'a3', 'a4', 'ult'] as AbilitySlot[])(
    'every ability stops and leaves nothing running (slot %s)',
    async (slot) => {
      const { scene, scenes, run, p, d } = await setup('inferno');
      d.placeAt({ x: p.x + 4, y: p.y });
      d.combatant.knockdownImmune = true;
      p.caster!.fillMeter();
      scene.abilities?.tryCast(p, slot, { x: d.x, y: d.y });
      run(0.7);
      p.combatant.clearInvulnerability();
      p.combatant.receive(HEAVY);
      run(1 / 30);
      expect(p.caster!.cast).toBeNull();
      expect(scene.abilities!.world.drivingDef(p.name)).toBeNull();
      scenes.clear();
    },
    60_000,
  );
});
