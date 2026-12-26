import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import type { BeastKind } from '../../../src/abilities/ability-def';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { fighterEffects } from '../../../src/app/scenes/fighter-effects';
import { SceneManager } from '../../../src/core/scene';
import { MIMIC_KIT } from '../../../src/data/abilities/mimic';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

const STEP = 1 / 60;
type Slot = 'a1' | 'a2' | 'a3' | 'a4' | 'ult';

async function setup(opponent = 'training-dummy', gap = 4, props: readonly unknown[] = TRAINING_YARD.props) {
  const intents = new PlayerIntents();
  const scene = new FightArenaScene(
    { ...TRAINING_YARD, props, playerStart: { x: 13, y: 13 }, dummyStart: { x: 13 + gap, y: 13 } } as never,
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
  /** Become an animal and wait until the change is complete (the bear is the spare fifth ability, put straight into play). */
  const become = (animal: BeastKind) => {
    const { a1, a2, a3, a4, a5 } = MIMIC_KIT;
    const def = [a1, a2, a3, a4, a5!].find((d) => d.delivery.type === 'shift' && d.delivery.beast === animal)!;
    scene.abilities!.world.release(me().name, def, { x: foe().x, y: foe().y }, scene.abilities!);
    for (let i = 0; i < 60 && beast()?.phase !== 'free'; i++) run(STEP);
    expect(beast()?.phase).toBe('free');
  };
  const hit = (baseDamage: number, heavy = false) =>
    me().combatant.receive({ baseDamage, attackerPower: 1, heavy, fromFront: true, critRoll: 1 });
  /** Both on open floor, `gap` metres apart. */
  const place = (gap: number) => {
    scene.abilities!.teleport(me().name, { x: 8, y: 13 });
    scene.abilities!.teleport(foe().name, { x: 8 + gap, y: 13 });
    run(STEP);
    me().faceToward(1, 0);
  };
  /** His stamina full and the foe held still, so only what is being measured happens. */
  const still = () => {
    const idle = {
      move: { x: 0, y: 0 },
      jump: false,
      dodge: false,
      guard: false,
      ability: null,
      heavy: false,
      melee: false,
      sprint: false,
    };
    (foe() as unknown as { brain: unknown }).brain = { think: () => idle };
    me().combatant.stamina = me().combatant.stats.maxStamina;
  };
  return { intents, scene, scenes, run, me, foe, cast, become, hit, place, still, beast };
}

describe('Mimic', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  const HEALTH = { gorilla: 350, crocodile: 250, panther: 200, eagle: 150, bear: 300 } as const;
  const ANIMALS = Object.keys(HEALTH) as (keyof typeof HEALTH)[];

  it('is an old man with 700 health who can only become an animal', async () => {
    const t = await setup();
    expect(t.me().combatant.stats.maxHp).toBe(700);
    for (const slot of ['a1', 'a2', 'a3', 'a4'] as const)
      expect(t.me().caster!.def(slot).delivery.type, slot).toBe('shift');
    // None of an animal's abilities work on him.
    t.scene.abilities!.world.release(
      t.me().name,
      MIMIC_KIT.forms!.gorilla!.a1,
      { x: t.foe().x, y: t.foe().y },
      t.scene.abilities!,
    );
    const hp = t.foe().combatant.hp;
    t.run(1.5);
    expect(t.beast()).toBeNull();
    expect(t.foe().combatant.hp).toBe(hp);
    t.scenes.clear();
  }, 60_000);

  it.each(ANIMALS)(
    '%s: its own health, exactly 15 s, and the old man again with the health he had',
    async (animal) => {
      const t = await setup('training-dummy', 9);
      t.still();
      t.hit(100);
      const mine = t.me().combatant.hp;
      expect(mine).toBeLessThan(700);
      t.run(0.5);
      t.become(animal);
      expect(t.me().combatant.health).toBe(HEALTH[animal]);
      expect(t.me().combatant.healthMax).toBe(HEALTH[animal]);
      t.hit(40);
      expect(t.me().combatant.health).toBeLessThan(HEALTH[animal]);
      expect(t.me().combatant.hp).toBe(mine);
      let s = 0;
      while (t.beast()?.phase !== 'revert' && s < 20) {
        t.run(STEP);
        s += STEP;
      }
      expect(s).toBeGreaterThan(15 - 3 * STEP);
      expect(s).toBeLessThan(15 + 3 * STEP);
      t.run(0.7);
      expect(t.beast()).toBeNull();
      expect(t.me().buff).toBeNull();
      expect(t.me().driveVelocity).toBeNull();
      expect(t.me().combatant.health).toBe(mine);
      // Another transformation starts at full health.
      t.become(animal);
      expect(t.me().combatant.health).toBe(HEALTH[animal]);
      t.scenes.clear();
    },
    60_000,
  );

  it('the 15 s run on through a knockdown', async () => {
    const t = await setup('training-dummy', 9);
    t.still();
    t.become('gorilla');
    t.run(5);
    t.hit(30, true);
    expect(t.me().combatant.state).toBe('knockdown');
    t.run(9.8);
    expect(t.beast()?.phase).toBe('free');
    t.run(0.4);
    expect(t.beast()?.phase ?? 'revert').toBe('revert');
    t.scenes.clear();
  }, 60_000);

  it('an animal that is beaten leaves the old man standing with his own health, and what was left of the blow is lost', async () => {
    const t = await setup('training-dummy', 9);
    t.still();
    t.become('eagle');
    t.hit(2000);
    expect(t.me().combatant.hp).toBe(700);
    // The animal is seen to faint before the old man is back (owner, 25/12/2026).
    t.run(0.8);
    expect(t.beast()?.phase).toBe('revert');
    t.run(0.3);
    expect(t.beast()).toBeNull();
    expect(t.me().combatant.isKo).toBe(false);
    expect(t.me().combatant.health).toBe(700);
    // Not invulnerable now: the next blow is his.
    t.run(1.5);
    t.hit(50);
    expect(t.me().combatant.hp).toBeLessThan(700);
    t.scenes.clear();
  }, 60_000);

  it('a blow that floors him in the change breaks it: no escape and no protection', async () => {
    const t = await setup('training-dummy', 9);
    t.still();
    t.cast('a1');
    expect(t.beast()?.phase).toBe('morph');
    t.hit(60, true);
    expect(t.me().combatant.hp).toBeLessThan(700);
    t.run(0.1);
    expect(t.beast()).toBeNull();
    expect(t.me().combatant.state).toBe('knockdown');
    // That change alone is ready again after 5 s; the others were never touched.
    expect(t.me().caster!.cooldown('a1')).toBeLessThanOrEqual(5);
    expect(t.me().caster!.cooldown('a1')).toBeGreaterThan(4);
    expect(t.me().caster!.cooldown('a2')).toBe(0);
    t.scenes.clear();
  }, 60_000);

  it('a transformation starts its own 30 s the moment it is used, and nothing done as the animal touches it or the others', async () => {
    const timersWhenHe = async (end: 'leaves' | 'beaten') => {
      const t = await setup('training-dummy', 9);
      t.still();
      t.cast('a1');
      const own = () => t.me().caster!.formCooldowns!.slice(0, 4);
      const [used, ...others] = own();
      expect(used).toBeGreaterThan(29);
      expect(others).toEqual([0, 0, 0]);
      t.run(1);
      // As the gorilla: all three of its abilities are ready, and using them leaves his own four alone.
      for (const slot of ['a1', 'a2', 'a3'] as const) expect(t.me().caster!.cooldown(slot)).toBe(0);
      t.cast('a1');
      t.run(1.5);
      expect(t.me().caster!.cooldown('a1')).toBeGreaterThan(3);
      expect(own()[0]).toBeCloseTo(used! - 2.62, 0);
      expect(own().slice(1)).toEqual([0, 0, 0]);
      if (end === 'beaten') t.hit(2000);
      else t.scene.abilities!.world.beast.leave(t.me().name, t.scene.abilities!);
      const change = end === 'beaten' ? 1.1 : 0.6;
      t.run(change);
      expect(t.beast()).toBeNull();
      const left = used! - 2.62 - change;
      expect(t.me().caster!.cooldown('a1'), 'as himself: his own timer, still running').toBeCloseTo(left, 0);
      // Another animal can be taken at once, and its first ability is still recovering from the gorilla's.
      t.cast('a3');
      t.run(1);
      expect(t.beast()?.d.beast).toBe('crocodile');
      expect(t.me().caster!.cooldown('a1')).toBeGreaterThan(0.5);
      expect(t.me().caster!.cooldown('a1')).toBeLessThan(5);
      expect(t.me().caster!.cooldown('a3')).toBe(0);
      t.scenes.clear();
    };
    await timersWhenHe('leaves');
    await timersWhenHe('beaten');
  }, 60_000);

  it('the animals share their cooldowns slot by slot, across a change and while he is himself', async () => {
    const t = await setup('training-dummy', 9);
    t.still();
    t.cast('a1');
    t.run(1);
    t.cast('a3');
    t.run(1.6);
    const left = t.me().caster!.cooldown('a3');
    expect(left).toBeGreaterThan(6);
    expect(t.me().caster!.cooldown('a2')).toBe(0);
    t.scene.abilities!.world.beast.leave(t.me().name, t.scene.abilities!);
    t.run(0.6);
    // As the old man the button is a transformation again, with a wait of its own.
    expect(t.me().caster!.def('a3').id).toBe('crocodileForm');
    t.become('panther');
    const later = t.me().caster!.cooldown('a3');
    expect(t.me().caster!.def('a3').id).toBe('huntersLeap');
    expect(later).toBeGreaterThan(left - 2);
    expect(later).toBeLessThan(left - 0.5);
    t.scenes.clear();
  }, 60_000);

  describe.each(ANIMALS)('%s', (animal) => {
    it.each(['a1', 'a2', 'a3'] as const)(
      '%s: warns, connects in reach, misses out of reach, and lets go',
      async (slot) => {
        const def = MIMIC_KIT.forms![animal]![slot];
        const use = async (gap: number) => {
          const t = await setup('sorcerer', gap);
          t.still();
          t.become(animal);
          t.place(gap);
          const hp = t.foe().combatant.hp;
          let warnedS = 0;
          t.cast(slot);
          for (let i = 0; i < 240; i++) {
            if (t.foe().combatant.hp === hp) warnedS += STEP;
            t.run(STEP);
          }
          expect(t.beast()?.phase).toBe('free');
          expect(t.foe().driveVelocity).toBeNull();
          expect(t.foe().abilityLift).toBe(0);
          const lost = hp - t.foe().combatant.hp;
          t.scenes.clear();
          return { lost, warnedS };
        };
        const near = await use(Math.min(2, def.aimRangeM * 0.6));
        expect(near.lost, 'in reach').toBeGreaterThan(20);
        expect(near.warnedS, 'time to see it coming').toBeGreaterThan(0.15);
        const far = await use(11);
        expect(far.lost, 'out of reach').toBe(0);
      },
      60_000,
    );
  });

  it('an animal is never drawn into a clash, and the old man still can be', async () => {
    const t = await setup('sorcerer', 2);
    t.still();
    const trade = () => {
      t.place(1.2);
      for (let i = 0; i < 6; i++) {
        t.scene.clashes.contact(t.me(), t.foe(), 100 + i * 0.1);
        t.scene.clashes.contact(t.foe(), t.me(), 100 + i * 0.1 + 0.05);
      }
      return t.scene.clashes.maybeStart(100.6);
    };
    t.become('gorilla');
    expect(trade()).toBe(false);
    t.scene.abilities!.world.beast.end(t.me().name, t.scene.abilities!);
    t.run(0.5);
    expect(trade()).toBe(true);
    t.scenes.clear();
  }, 60_000);

  it('a grip is only for those it can lift: a heavy fighter stays on the floor and is flung aside', async () => {
    const roll = async (opponent: string) => {
      const t = await setup(opponent, 2);
      t.still();
      t.become('crocodile');
      t.place(2);
      const hp = t.foe().combatant.hp;
      t.cast('a1');
      let highest = 0;
      let held = false;
      for (let i = 0; i < 200; i++) {
        t.run(STEP);
        held ||= t.beast()?.phase === 'grip';
        if (t.beast()?.phase === 'grip') highest = Math.max(highest, t.foe().abilityLift);
      }
      t.scenes.clear();
      return { lost: hp - t.foe().combatant.hp, highest, held };
    };
    const light = await roll('sorcerer');
    const heavy = await roll('training-dummy'); // 140 kg
    expect(light.highest).toBeGreaterThan(0.1);
    expect(light.lost).toBeGreaterThan(60);
    expect(heavy.held).toBe(false);
    expect(heavy.lost).toBeGreaterThan(60);
  }, 60_000);

  it('Sky Reposition is out of reach for a moment only', async () => {
    const t = await setup('training-dummy', 4);
    t.still();
    t.become('eagle');
    t.cast('a3');
    let safe = 0;
    for (let i = 0; i < 180; i++) {
      t.run(STEP);
      if (t.me().combatant.invulnerable) safe += STEP;
    }
    expect(safe).toBeGreaterThan(0.1);
    expect(safe).toBeLessThan(0.6);
    expect(t.me().abilityLift).toBe(0);
    t.scenes.clear();
  }, 60_000);

  it('Stolen Persona: an exact copy behind a shield at 90% damage, and himself again after 12 s with his health', async () => {
    const t = await setup('inferno', 8);
    t.still();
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
    const pantherHp = (foe.caster!.def('a2').delivery as { hp: number }).hp;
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
      seals: [],
      witch: [],
      shades: [],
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
    apply({ bs: ['pantherForm', 2, 1, 0, 0, 120, -1], fc: [0, 9, 0, 0, 0, 3, 0] }, 1);
    expect(t.scene.abilities!.world.beast.of(foe.name)?.d.beast).toBe('panther');
    expect(foe.buff?.beast).toBe('panther');
    expect(foe.combatant.health).toBe(120);
    // The panther's health is whatever is configured (the owner's saved values included).
    expect(foe.combatant.healthMax).toBe(pantherHp);
    expect(foe.caster!.cooldown('a2')).toBeGreaterThan(1.5);
    apply({}, 0.2);
    expect(t.scene.abilities!.world.beast.of(foe.name)).toBeNull();
    expect(foe.buff).toBeNull();
    expect(foe.combatant.health).toBe(700);
    apply({ pe: [8, 100] }, 1);
    expect(foe.persona).not.toBeNull();
    expect(foe.def.id).toBe('mimic');
    apply({}, 0.2);
    expect(foe.persona).toBeNull();
    t.scenes.clear();
  }, 60_000);
});

describe('only the gorilla has hands (owner, 25/12/2026)', () => {
  beforeAll(initPhysics);
  it.each(['gorilla', 'panther', 'crocodile', 'eagle', 'bear'] as const)(
    '%s and a chair',
    async (animal) => {
      const t = await setup('training-dummy', 7, [{ kind: 'office-chair', x: 13.6, y: 13 }]);
      const hands = animal === 'gorilla';
      t.run(0.3);
      const press = () => {
        t.intents.interactPress();
        t.run(STEP * 2);
        t.intents.interactRelease();
        t.run(1);
      };
      press();
      expect(t.me().carrying).not.toBeNull();
      t.become(animal);
      t.run(STEP * 2);
      // What he held as a man falls from an animal without hands, and it can pick nothing up again.
      if (!hands) expect(t.me().carrying).toBeNull();
      if (!t.me().carrying) press();
      expect(t.me().carrying !== null).toBe(hands);
      t.scenes.clear();
    },
    60_000,
  );

  it('every animal has a strength and a weakness of its own, and names both on the effects list (owner, 26/12/2026)', async () => {
    const t = await setup('training-dummy', 9);
    t.still();
    const ANIMALS = ['gorilla', 'panther', 'crocodile', 'eagle', 'bear'] as const;
    const names = new Set<string>();
    for (const animal of ANIMALS) {
      t.become(animal);
      const trait = t.me().buff!.trait!;
      expect(t.foe().combatant.hp).toBeGreaterThan(0);
      names.add(trait.strength).add(trait.weakness);
      const listed = fighterEffects(t.me(), t.scene.abilities!.world).map((e) => e.text);
      expect(listed).toEqual(expect.arrayContaining([trait.strength, trait.weakness]));
      // The form's own time, not the longer life of the buff behind it.
      for (const e of fighterEffects(t.me(), t.scene.abilities!.world))
        if (typeof e.leftS === 'number') expect(e.leftS, e.text).toBeLessThanOrEqual(15);
      t.scene.abilities!.world.beast.leave(t.me().name, t.scene.abilities!);
      t.run(1);
    }
    expect(names.size).toBe(ANIMALS.length * 2);
    t.scenes.clear();
  }, 60_000);

  it('no animal gets health back by itself (owner, 26/12/2026)', async () => {
    for (const animal of ['gorilla', 'panther', 'crocodile', 'eagle', 'bear'] as const) {
      const t = await setup('training-dummy', 9);
      t.still();
      t.become(animal);
      t.hit(60);
      const hurt = t.me().combatant.health;
      t.run(6);
      expect(t.me().combatant.health, animal).toBe(hurt);
      t.scenes.clear();
    }
  }, 60_000);

  it("the panther's claws leave a wound that goes on costing health", async () => {
    const t = await setup('training-dummy', 1.2);
    t.still();
    t.become('panther');
    t.intents.meleePress();
    t.run(STEP * 2);
    t.intents.meleeRelease();
    t.run(0.6);
    const after = t.foe().combatant.hp;
    expect(after).toBeLessThan(t.foe().combatant.stats.maxHp);
    t.run(2);
    expect(t.foe().combatant.hp).toBeLessThan(after - 5);
    t.scenes.clear();
  }, 60_000);

  it("the gorilla's leap is slow and high even at short range", async () => {
    const t = await setup('training-dummy', 2.5);
    t.still();
    t.become('gorilla');
    t.intents.pressAbility('a2');
    let airborne = 0;
    for (let i = 0; i < 180; i++) {
      t.run(STEP);
      const beast = t.scene.abilities!.world.beast.list[0];
      if (beast?.phase === 'travel') airborne += STEP;
    }
    expect(airborne).toBeGreaterThan(0.8);
    t.scenes.clear();
  }, 60_000);

  it.each(['gorilla', 'persona'] as const)(
    'what he holds as the %s drops when he turns back (owner, 26/12/2026)',
    async (shape) => {
      const t = await setup('training-dummy', 7, [{ kind: 'office-chair', x: 13.6, y: 13 }]);
      t.still();
      if (shape === 'gorilla') t.become('gorilla');
      else {
        t.me().caster!.fillMeter();
        t.cast('ult');
        t.run(2);
        expect(t.me().persona).not.toBeNull();
      }
      t.run(0.3);
      t.intents.interactPress();
      t.run(STEP * 2);
      t.intents.interactRelease();
      t.run(1);
      expect(t.me().carrying).not.toBeNull();
      if (shape === 'gorilla') t.scene.abilities!.world.beast.leave(t.me().name, t.scene.abilities!);
      else t.me().persona!.leftS = 0;
      t.run(1.5);
      expect(shape === 'gorilla' ? t.me().buff : t.me().persona).toBeNull();
      expect(t.me().carrying).toBeNull();
      t.scenes.clear();
    },
    60_000,
  );

  it('the old man cannot lift a crate, and the gorilla can (owner, 26/12/2026)', async () => {
    const t = await setup('training-dummy', 7, [{ kind: 'crate', x: 13.6, y: 13 }]);
    t.still();
    const press = () => {
      t.intents.interactPress();
      t.run(STEP * 2);
      t.intents.interactRelease();
      t.run(1);
    };
    t.run(0.3);
    press();
    expect(t.me().carrying).toBeNull();
    t.become('gorilla');
    t.run(STEP * 2);
    press();
    expect(t.me().carrying).not.toBeNull();
    t.scenes.clear();
  }, 60_000);
});
