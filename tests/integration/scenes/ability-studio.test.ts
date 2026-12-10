import { Container } from 'pixi.js';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import {
  type CustomAbility,
  cleanCustomAbility,
  newAbility,
  registerCustomAbilities,
} from '../../../src/builder/custom-ability';
import {
  cleanCustomFighter,
  registerCustomKits,
  startFrom,
  withCustomFighters,
} from '../../../src/builder/custom-fighter';
import { BUILT_IN_LIBRARY } from '../../../src/characters/library';
import { SceneManager } from '../../../src/core/scene';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

const STEP = 1 / 60;

/** A custom ability, built from scratch, equipped on a custom Inferno in the real fight scene against the training dummy. */
async function setup(ability: CustomAbility, gap = 1.2, fightBack = false) {
  registerCustomAbilities([ability]);
  const start = startFrom('inferno', 'Tester', new Set(), BUILT_IN_LIBRARY)!;
  const fighter = cleanCustomFighter(
    { ...start, abilities: { ...start.abilities, a1: { kit: ability.id, slot: 'a1' } } },
    BUILT_IN_LIBRARY,
  )!;
  registerCustomKits([fighter], BUILT_IN_LIBRARY);
  const library = withCustomFighters(BUILT_IN_LIBRARY, [fighter]);
  const intents = new PlayerIntents();
  const scene = new FightArenaScene(
    { ...TRAINING_YARD, playerStart: { x: 13, y: 13 }, dummyStart: { x: 13 + gap, y: 13 } },
    new Container(),
    intents,
    () => ({ width: 1280, height: 720 }),
    false,
    { player: fighter.id, opponent: 'training-dummy', fightBack, library },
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
  scene.drainEvents();
  const me = () => scene.playerFighter;
  const foe = () => scene.dummyFighter;
  me().combatant.stamina = 100;
  const press = () => {
    intents.pressAbility('a1');
    run(STEP * 2);
  };
  return { scene, run, press, me, foe };
}

const make = (patch: (a: CustomAbility) => CustomAbility): CustomAbility =>
  cleanCustomAbility(patch(newAbility('Probe', new Set())))!;

describe('Ability Studio abilities in a real fight', () => {
  beforeAll(async () => {
    await initPhysics();
  });
  afterEach(() => {
    registerCustomAbilities([]);
    registerCustomKits([], BUILT_IN_LIBRARY);
  });

  it("a close blow deals the damage set, in proportion (the fighter's own power and the dummy's defence apply to both alike)", async () => {
    const blow = (max: number, min: number) =>
      make((x) => ({
        ...x,
        shape: 'strike',
        timing: { ...x.timing, castS: 0.1 },
        behaviour: { ...x.behaviour, rangeM: 2, radiusM: 1 },
        mechanics: { ...x.mechanics, damage: { on: true, max, min, fullWithinM: 2 } },
      }));
    const dealt = async (a: CustomAbility) => {
      const t = await setup(a, 1.2);
      const hp = t.foe().combatant.hp;
      t.press();
      t.run(1);
      return hp - t.foe().combatant.hp;
    };
    const big = await dealt(blow(80, 80));
    const small = await dealt(blow(40, 40));
    expect(small).toBeGreaterThan(10);
    expect(big / small).toBeGreaterThan(1.8);
    expect(big / small).toBeLessThan(2.2);
  });

  it('stun without damage or knockback stuns the dummy and does not hurt it', async () => {
    const a = make((x) => ({
      ...x,
      shape: 'strike',
      timing: { ...x.timing, castS: 0.1 },
      behaviour: { ...x.behaviour, rangeM: 2, radiusM: 1 },
      mechanics: {
        ...x.mechanics,
        damage: { ...x.mechanics.damage, on: false },
        knockback: { ...x.mechanics.knockback, on: false },
        stun: { on: true, durationS: 2 },
      },
    }));
    const t = await setup(a, 1.2);
    const hp = t.foe().combatant.hp;
    const x0 = t.foe().x;
    t.press();
    t.run(0.5);
    expect(t.foe().combatant.state).toBe('stunned');
    expect(t.foe().combatant.hp).toBe(hp);
    expect(Math.abs(t.foe().x - x0)).toBeLessThan(0.3);
  });

  it('a power-up heals over time and can make the caster invulnerable', async () => {
    const a = make((x) => ({
      ...x,
      shape: 'buff',
      timing: { ...x.timing, castS: 0.1, activeS: 4 },
      mechanics: { ...x.mechanics, heal: { on: true, perS: 20 }, invulnerable: { on: true } },
    }));
    const t = await setup(a, 1.2, true);
    t.me().combatant.hp = 300;
    t.press();
    t.run(2);
    expect(t.me().combatant.hp).toBeGreaterThanOrEqual(300 + 20 * 1.2); // healing, and the dummy's punches did not take it back
    expect(t.me().combatant.hp).toBeLessThanOrEqual(300 + 20 * 2.1);
  });

  it('refuses to start when its condition does not hold, spending nothing', async () => {
    const a = make((x) => ({
      ...x,
      shape: 'strike',
      timing: { ...x.timing, castS: 0.1, staminaCost: 30 },
      behaviour: { ...x.behaviour, rangeM: 2, radiusM: 1 },
      conditions: { enemyWithinM: 3, ownHpBelowPct: null, enemyHpBelowPct: null },
    }));
    const far = await setup(a, 8);
    const stamina = far.me().combatant.stamina;
    far.press();
    far.run(0.3);
    expect(far.me().combatant.stamina).toBeGreaterThanOrEqual(stamina);
    expect(far.scene.drainEvents().some((e) => e.kind === 'condition')).toBe(true);
    const near = await setup(a, 1.2);
    const before = near.me().combatant.stamina;
    near.press();
    near.run(0.3);
    expect(near.me().combatant.stamina).toBeLessThan(before);
  });
});
