import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { SceneManager } from '../../../src/core/scene';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

const STEP = 1 / 60;
type Slot = 'a1' | 'a2' | 'a3' | 'a4' | 'ult';

async function setup(opponent = 'training-dummy', gap = 4) {
  const intents = new PlayerIntents();
  const scene = new FightArenaScene(
    { ...TRAINING_YARD, playerStart: { x: 13, y: 13 }, dummyStart: { x: 13 + gap, y: 13 } },
    new Container(),
    intents,
    () => ({ width: 1280, height: 720 }),
    false,
    { player: 'mimic', opponent },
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
  const me = () => scene.playerFighter;
  const foe = () => scene.dummyFighter;
  const cast = (slot: Slot) => {
    intents.pressAbility(slot);
    run(0.12);
  };
  const beast = () => scene.abilities!.world.beast.of(me().name);
  /** The spare fifth ability, put straight into play. */
  const castBear = () => {
    scene.abilities!.world.release(me().name, me().caster!.kit.a5!, { x: foe().x, y: foe().y }, scene.abilities!);
    run(0.12);
  };
  return { scene, scenes, run, me, foe, cast, castBear, beast };
}

describe('Mimic', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  for (const [slot, animal, gap] of [
    ['a1', 'gorilla', 5],
    ['a2', 'panther', 4],
    ['a3', 'crocodile', 3],
    ['a4', 'eagle', 5],
    ['a5', 'bear', 1.8],
  ] as const) {
    it(`${animal}: reshapes at once, hurts with its attack, keeps one health pool and is himself again after 6 s`, async () => {
      const t = await setup('training-dummy', gap);
      t.me().combatant.stamina = t.me().combatant.stats.maxStamina;
      t.me().combatant.hp -= 100;
      const mine = t.me().combatant.hp;
      const hp = t.foe().combatant.hp;
      if (slot === 'a5') t.castBear();
      else t.cast(slot);
      expect(t.beast()?.d.beast).toBe(animal);
      expect(t.me().buff?.beast).toBe(animal);
      t.run(4);
      expect(hp - t.foe().combatant.hp).toBeGreaterThan(60);
      expect(t.beast()?.phase).toBe('free');
      expect(t.me().combatant.hp).toBe(mine);
      t.run(3.2);
      expect(t.beast()).toBeNull();
      expect(t.me().buff).toBeNull();
      expect(t.me().driveVelocity).toBeNull();
      expect(t.me().combatant.hp).toBe(mine);
      t.scenes.clear();
    }, 60_000);
  }

  it('crocodile: a heavy fighter stays on the floor but takes the whole roll', async () => {
    const roll = async (opponent: string) => {
      const t = await setup(opponent, 3);
      t.foe().brain = null;
      const hp = t.foe().combatant.hp;
      t.cast('a3');
      let highest = 0;
      for (let i = 0; i < 200; i++) {
        t.run(STEP);
        if (t.beast()?.phase === 'grip') highest = Math.max(highest, t.foe().abilityLift);
      }
      t.scenes.clear();
      return { lost: hp - t.foe().combatant.hp, highest };
    };
    const light = await roll('sorcerer');
    const heavy = await roll('training-dummy'); // 140 kg
    expect(heavy.lost).toBeGreaterThan(60);
    expect(heavy.highest).toBe(0);
    expect(light.highest).toBeGreaterThan(0.1);
    expect(light.lost).toBeGreaterThan(60);
  }, 60_000);

  it('Stolen Persona: an exact copy behind a shield at 90% damage, and himself again after 12 s with his health', async () => {
    const t = await setup('inferno', 8);
    t.foe().brain = null;
    const own = t.me().def.id;
    t.me().combatant.hp -= 200;
    t.me().caster!.fillMeter();
    t.cast('ult');
    t.run(0.6);
    const hp = t.me().combatant.hp;
    expect(t.me().def.id).toBe('inferno');
    expect(t.me().persona?.damageFactor).toBe(0.9);
    expect(t.me().combatant.barrierHp).toBeCloseTo(t.me().combatant.stats.maxHp * 0.2, 5);
    expect(t.me().caster!.disabled('ult')).toBe(true);
    expect(t.foe().def.id).toBe('inferno');
    // The opponent is held far off, so nothing but the clock ends the copy.
    for (let n = 0; n < 720; n++) {
      t.foe().body!.setTranslation({ x: 3, y: 3 }, true);
      t.me().body!.setTranslation({ x: 20, y: 20 }, true);
      t.run(STEP);
    }
    expect(t.me().def.id).toBe(own);
    expect(t.me().persona).toBeNull();
    expect(t.me().combatant.barrierHp).toBe(0);
    expect(t.me().combatant.hp).toBe(hp);
    t.scenes.clear();
  }, 60_000);

  it('Stolen Persona ends at once when Mimic is knocked down, keeping the health he has left', async () => {
    const t = await setup('inferno', 8);
    t.me().caster!.fillMeter();
    t.cast('ult');
    t.run(0.6);
    expect(t.me().persona).not.toBeNull();
    t.me().combatant.receive({ baseDamage: 260, attackerPower: 1, heavy: true, fromFront: true, critRoll: 1 });
    t.run(0.3);
    expect(t.me().persona).toBeNull();
    expect(t.me().def.id).toBe('mimic');
    expect(t.me().combatant.barrierHp).toBe(0);
    t.scenes.clear();
  }, 60_000);

  it('an online screen takes on the shape the server says, and drops it when the server does', async () => {
    const t = await setup('mimic', 8);
    const foe = t.foe();
    foe.brain = null;
    const at = (f: ReturnType<typeof t.me>) => ({
      ...{ x: f.x, y: f.y, h: 0, facing: f.facing, hp: f.combatant.hp, stamina: f.combatant.stamina, state: 'idle' },
    });
    const view = (other: object) => ({
      me: at(t.me()),
      meStamina: null,
      caughtUp: true,
      deadzoneM: 1,
      latencyS: 0,
      others: [{ ...at(t.foe()), ...other }],
      illusions: [],
      rifts: [],
      timeS: 1,
      props: [],
      broken: null,
      fresh: true,
      team: null,
    });
    const apply = (other: object, seconds: number) => {
      for (let i = 0; i < seconds / STEP; i++) {
        t.scene.applyOnlineState(view(other), STEP);
        t.run(STEP);
      }
    };
    apply({ bs: ['predatorPounce', 2, 7, 0, 0] }, 1);
    expect(t.scene.abilities!.world.beast.of(foe.name)?.d.beast).toBe('panther');
    expect(foe.buff?.beast).toBe('panther');
    apply({}, 0.2);
    expect(t.scene.abilities!.world.beast.of(foe.name)).toBeNull();
    expect(foe.buff).toBeNull();
    apply({ pe: [8, 100] }, 1);
    expect(foe.persona).not.toBeNull();
    expect(foe.def.id).toBe('mimic');
    apply({}, 0.2);
    expect(foe.persona).toBeNull();
    t.scenes.clear();
  }, 60_000);
});
