import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { SceneManager } from '../../../src/core/scene';
import { AERION_KIT } from '../../../src/data/abilities/aerion';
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

/** Owner 15/12/2026 (supersedes the 13/12 rule): a released ability completes through a knockdown; the checkbox allows starting one while down. */
describe('knockdown and ability activation', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  const knockDown = (p: Awaited<ReturnType<typeof setup>>['p']) => {
    p.combatant.clearInvulnerability();
    expect(p.combatant.receive(HEAVY).outcome).not.toBe('blocked');
    expect(p.combatant.state).toBe('knockdown');
  };

  it("Aerion's Sky Dive, released and then knocked down, still runs to its landing", async () => {
    const { scene, scenes, run, p, d } = await setup('aerion');
    d.placeAt({ x: p.x + 5, y: p.y });
    d.combatant.knockdownImmune = true;
    expect(scene.abilities?.tryCast(p, 'a1', { x: d.x, y: d.y })).toBeNull();
    run(0.9);
    expect(scene.abilities!.world.drivingDef(p.name)?.id).toBe('skyDive');
    knockDown(p);
    run(1 / 30);
    expect(scene.abilities!.world.drivingDef(p.name)?.id).toBe('skyDive');
    scenes.clear();
  }, 60_000);

  it("Rawa's ultimate can be started while she is knocked down, and its roots rise", async () => {
    const { scene, scenes, run, p, d } = await setup('rawa');
    d.placeAt({ x: p.x + 3, y: p.y });
    d.combatant.knockdownImmune = true;
    p.caster!.fillMeter();
    knockDown(p);
    expect(scene.abilities?.startableWhileDown(p, 'ult')).toBe(true);
    expect(scene.abilities?.tryCast(p, 'ult')).toBeNull();
    run(0.9);
    expect(scene.abilities!.world.telegraphs.some((t) => t.casterId === p.name)).toBe(true);
    scenes.clear();
  }, 60_000);

  it("Rawa's ultimate carries on when she is knocked down after releasing it", async () => {
    const { scene, scenes, run, p, d } = await setup('rawa');
    d.placeAt({ x: p.x + 3, y: p.y });
    d.combatant.knockdownImmune = true;
    p.caster!.fillMeter();
    expect(scene.abilities?.tryCast(p, 'ult')).toBeNull();
    run(1);
    expect(scene.abilities!.world.telegraphs.some((t) => t.casterId === p.name)).toBe(true);
    knockDown(p);
    run(0.1);
    expect(scene.abilities!.world.telegraphs.some((t) => t.casterId === p.name)).toBe(true);
    scenes.clear();
  }, 60_000);

  it('the checkbox decides whether an ability can be started from the floor', async () => {
    const { scene, scenes, p, d } = await setup('aerion');
    d.combatant.knockdownImmune = true;
    knockDown(p);
    expect(scene.abilities?.tryCast(p, 'a2', { x: d.x, y: d.y })).not.toBeNull();
    (p.caster!.def('a2') as { survivesKnockdown?: boolean }).survivesKnockdown = true;
    try {
      expect(scene.abilities?.startableWhileDown(p, 'a2')).toBe(true);
      expect(scene.abilities?.tryCast(p, 'a2', { x: d.x, y: d.y })).toBeNull();
    } finally {
      delete (AERION_KIT.a2 as { survivesKnockdown?: boolean }).survivesKnockdown;
    }
    scenes.clear();
  }, 60_000);

  it("Stacey's Ex still steps out when she is knocked down during the wind-up", async () => {
    const { scene, scenes, run, p } = await setup('crazella');
    const before = scene.summonStates.filter((m) => m.team === p.team).length;
    p.caster!.fillMeter();
    expect(scene.abilities?.tryCast(p, 'ult')).toBeNull();
    run(0.3);
    knockDown(p);
    run(1.5);
    expect(scene.summonStates.filter((m) => m.team === p.team).length).toBeGreaterThan(before);
    scenes.clear();
  }, 60_000);
});

describe('abilities that end on knockdown', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it("Aerion's Wind Blade stops the instant he is knocked down: no spin, wings or cuts over the body on the floor (owner, 17/12/2026)", async () => {
    const { scene, scenes, run, p, d } = await setup('aerion');
    d.placeAt({ x: p.x + 1.5, y: p.y });
    d.combatant.knockdownImmune = true;
    expect(scene.abilities?.tryCast(p, 'a2')).toBeNull();
    run(0.5);
    expect(scene.abilities!.world.whirlOf(p.name)).not.toBeNull();
    p.combatant.clearInvulnerability();
    expect(p.combatant.receive(HEAVY).outcome).not.toBe('blocked');
    expect(p.combatant.state).toBe('knockdown');
    run(1 / 20);
    expect(scene.abilities!.world.whirlOf(p.name)).toBeNull();
    expect(p.caster!.cast).toBeNull();
    const hpBefore = d.combatant.hp;
    run(0.9);
    expect(scene.abilities!.world.whirlOf(p.name)).toBeNull();
    expect(d.combatant.hp).toBe(hpBefore);
    expect(p.view!.spinAngle).toBe(0);
    scenes.clear();
  }, 60_000);

  it('Wind Blade still runs its full spin when he is not knocked down', async () => {
    const { scene, scenes, run, p, d } = await setup('aerion');
    d.placeAt({ x: p.x + 1.5, y: p.y });
    d.combatant.knockdownImmune = true;
    expect(scene.abilities?.tryCast(p, 'a2')).toBeNull();
    run(0.5);
    expect(scene.abilities!.world.whirlOf(p.name)).not.toBeNull();
    scenes.clear();
  }, 60_000);
});
