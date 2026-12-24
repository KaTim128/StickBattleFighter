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

/** Owner, 24/12/2026: a knockdown ends any attack of Rawa's at once, whatever it has reached; he fights normally once up. */
describe('Rawa’s attacks are cut off by a knockdown', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  type World = NonNullable<Awaited<ReturnType<typeof setup>>['scene']['abilities']>['world'];
  const knockDown = (p: Awaited<ReturnType<typeof setup>>['p']) => {
    p.combatant.clearInvulnerability();
    expect(p.combatant.receive(HEAVY).outcome).not.toBe('blocked');
    expect(p.combatant.state).toBe('knockdown');
  };

  /** Cast `slot` at the dummy `gap` metres off, fell him once `when` is true, and check nothing of the attack happens afterwards. */
  async function cutAt(slot: 'a1' | 'a2' | 'a3' | 'ult', gap: number, when: (w: World, name: string) => boolean) {
    const t = await setup('rawa');
    const { scene, run, p, d } = t;
    const world = scene.abilities!.world;
    d.placeAt({ x: p.x + gap, y: p.y });
    d.combatant.knockdownImmune = true;
    if (slot === 'ult') p.caster!.fillMeter();
    expect(scene.abilities!.tryCast(p, slot, { x: d.x, y: d.y })).toBeNull();
    let n = 0;
    while (!when(world, p.name) && n++ < 240) run(STEP);
    expect(n, 'the attack reached the moment being tested').toBeLessThan(240);
    const hp = d.combatant.hp;
    knockDown(p);
    run(0.2); // past the blow's own freeze
    expect([...world.executingIds(p.name)]).toEqual([]);
    expect(p.caster!.cast).toBeNull();
    const stood = { x: p.x, y: p.y };
    run(0.5); // still on the floor
    expect(Math.hypot(p.x - stood.x, p.y - stood.y)).toBeLessThan(0.6); // no leap or lunge carries on
    run(2.5);
    // Bleeding from a cut already made may still tick; no further blow lands.
    expect(hp - d.combatant.hp).toBeLessThan(20);
    expect(p.abilityLift).toBe(0);
    return t;
  }

  it('the sabit in the air, before it bites: no bite, no leap', async () => {
    const t = await cutAt('a1', 5, (w, n) => w.projectiles.some((s) => s.casterId === n));
    t.scenes.clear();
  }, 60_000);

  it('the leap on the chain: he falls where he is and the slash never lands, and he can attack again afterwards', async () => {
    const t = await cutAt('a1', 5, (w, n) => w.drivingDef(n)?.delivery.type === 'leap');
    t.run(14);
    t.d.placeAt({ x: t.p.x + 4, y: t.p.y });
    const hp = t.d.combatant.hp;
    expect(t.scene.abilities!.tryCast(t.p, 'a1', { x: t.d.x, y: t.d.y })).toBeNull();
    t.run(3);
    expect(hp - t.d.combatant.hp).toBeGreaterThan(80);
    t.scenes.clear();
  }, 60_000);

  it('the haul and the knee: the target is let go', async () => {
    const t = await cutAt('a3', 5, (w, n) => w.executingIds(n).has('jeratRawa') && !w.projectiles.length);
    t.scenes.clear();
  }, 60_000);

  it('the spinning cuts, mid swing', async () => {
    const t = await cutAt('a2', 1.5, (w, n) => w.drivingDef(n)?.id === 'pusaranSabit');
    t.scenes.clear();
  }, 60_000);

  it('the ultimate, its roots already spreading', async () => {
    const t = await cutAt('ult', 3, (w, n) => w.telegraphs.some((x) => x.casterId === n));
    t.scenes.clear();
  }, 60_000);

  it('a sabit swing in mid-air of the blow never lands', async () => {
    const { scenes, run, p, d } = await setup('rawa');
    d.placeAt({ x: p.x + 1.2, y: p.y });
    d.combatant.knockdownImmune = true;
    p.faceToward(1, 0);
    p.combo.press({ airborne: false, falling: false, forward: false });
    run(STEP);
    expect(p.combo.attack).not.toBeNull();
    const hp = d.combatant.hp;
    knockDown(p);
    run(1);
    expect(p.combo.attack).toBeNull();
    expect(d.combatant.hp).toBe(hp);
    scenes.clear();
  }, 60_000);

  it('nothing of his can be started from the floor', async () => {
    const { scene, scenes, p, d } = await setup('rawa');
    p.caster!.fillMeter();
    knockDown(p);
    expect(scene.abilities!.startableWhileDown(p, 'ult')).toBe(false);
    expect(scene.abilities!.tryCast(p, 'ult', { x: d.x, y: d.y })).not.toBeNull();
    scenes.clear();
  }, 60_000);
});
