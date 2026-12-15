import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { SceneManager } from '../../../src/core/scene';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

const STEP = 1 / 60;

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

/** A heavy staggering blow from the dummy at the player; `extra` adds a counter property. */
function hit(scene: FightArenaScene, extra: Record<string, unknown> = {}) {
  const { p, d } = { p: scene.playerFighter, d: scene.dummyFighter };
  p.combatant.clearInvulnerability();
  const apply = (scene as unknown as Record<string, (...a: unknown[]) => boolean>).applyStrike!.bind(scene);
  return apply(d, p, {
    damage: 8,
    heavy: true,
    knockbackMps: 6,
    dir: { x: -1, y: 0 },
    melee: false,
    impact: 'knuckle-heavy',
    sure: true,
    ...extra,
  } satisfies Record<string, unknown>);
}

/** Owner 15/12/2026: Titan's Charge is only stopped by lightning, a stun or a counter ability; every other dash keeps the stagger rule. */
describe('ability resistance: Titan Charge', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('an ordinary heavy blow neither stops nor floors a charging Titan, but still hurts him', async () => {
    const { scene, scenes, run, p, d } = await setup('rampage');
    d.placeAt({ x: p.x + 9, y: p.y + 6 });
    d.combatant.knockdownImmune = true;
    expect(scene.abilities?.tryCast(p, 'a2', { x: p.x + 8, y: p.y })).toBeNull();
    run(0.75);
    expect(scene.abilities!.world.drivingDef(p.name)?.id).toBe('rampageCharge');
    const hp = p.combatant.hp;
    hit(scene);
    run(1 / 30);
    expect(p.combatant.hp).toBeLessThan(hp);
    expect(p.combatant.state).not.toBe('knockdown');
    expect(p.combatant.state).not.toBe('stunned');
    expect(scene.abilities!.world.drivingDef(p.name)?.id).toBe('rampageCharge');
    scenes.clear();
  }, 60_000);

  it.each([{ electric: true }, { stunS: 1 }, { interrupts: true }])(
    '%o stops the charge',
    async (extra) => {
      const { scene, scenes, run, p, d } = await setup('rampage');
      d.placeAt({ x: p.x + 9, y: p.y + 6 });
      d.combatant.knockdownImmune = true;
      expect(scene.abilities?.tryCast(p, 'a2', { x: p.x + 8, y: p.y })).toBeNull();
      run(0.75);
      expect(scene.abilities!.world.drivingDef(p.name)?.id).toBe('rampageCharge');
      hit(scene, extra);
      run(1 / 30);
      expect(scene.abilities!.world.drivingDef(p.name)).toBeNull();
      scenes.clear();
    },
    60_000,
  );

  it("another fighter's dash is still stopped by an ordinary staggering hit", async () => {
    const { scene, scenes, run, p, d } = await setup('inferno');
    d.placeAt({ x: p.x + 9, y: p.y + 6 });
    d.combatant.knockdownImmune = true;
    expect(scene.abilities?.tryCast(p, 'a2', { x: p.x + 8, y: p.y })).toBeNull();
    run(0.4);
    expect(scene.abilities!.world.drivingDef(p.name)?.delivery.type).toBe('dash');
    hit(scene);
    run(1 / 30);
    expect(scene.abilities!.world.drivingDef(p.name)).toBeNull();
    scenes.clear();
  }, 60_000);
});
