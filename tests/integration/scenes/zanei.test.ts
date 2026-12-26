import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import type { AbilityDef } from '../../../src/abilities/ability-def';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import type { SceneAbilities } from '../../../src/app/scenes/scene-abilities';
import { SceneManager } from '../../../src/core/scene';
import { ZANEI_KIT } from '../../../src/data/abilities/zanei';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

const STEP = 1 / 60;
const named = (id: string): AbilityDef =>
  Object.values(ZANEI_KIT).find((d) => (d as AbilityDef)?.id === id) as AbilityDef;

/** Zanei (`me`) against the training dummy. */
async function setup(gapM = 4, squad?: { ally: string; foe: string }) {
  const intents = new PlayerIntents();
  const scene = new FightArenaScene(
    { ...TRAINING_YARD, playerStart: { x: 12, y: 13 }, dummyStart: { x: 12 + gapM, y: 13 } },
    new Container(),
    intents,
    () => ({ width: 1280, height: 720 }),
    false,
    { player: 'zanei', ...(squad ? { squad, match: { spectate: false } } : {}) },
  );
  const scenes = new SceneManager();
  await scenes.switchTo(() => scene);
  const run = (seconds: number) => {
    for (let i = 0; i < Math.round(seconds / STEP); i++) {
      scenes.update(STEP);
      scenes.render(1, STEP);
    }
  };
  run(0.2);
  const [me, foe] = [scene.playerFighter, scene.dummyFighter];
  const abilities = (scene as unknown as { abilities: SceneAbilities }).abilities;
  const shades = abilities.world.shades;
  const cast = (id: string) => {
    const def = named(id);
    me.combatant.stamina = me.combatant.stats.maxStamina;
    if (def.slot === 'ult') {
      me.caster!.fillMeter();
      intents.pressAbility('ult');
    } else {
      // Any of his five can be equipped; whichever is asked for is put on the first button here.
      (me.caster!.kit as unknown as Record<string, AbilityDef>).a1 = def;
      (me.caster as unknown as { cooldowns: Map<string, number> }).cooldowns.clear();
      intents.pressAbility('a1');
    }
    run(def.castS + STEP * 3);
  };
  const of = (kind: string) => shades.list.filter((s) => s.kind === kind && s.goneS === null);
  return { scene, scenes, run, me, foe, abilities, shades, cast, of };
}

describe('Zanei (owner briefs 23/12/2026 and 26/12/2026)', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('Shadow Veil: runs through the opponent, comes out behind them, and blacks out their sight for a second without damage', async () => {
    const { scenes, run, me, foe, cast, of } = await setup();
    const hp = foe.combatant.hp;
    expect(named('shadowVeil').delivery).toMatchObject({ veil: { blackS: 1 } });
    cast('shadowVeil');
    expect(foe.combatant.veilLeftS).toBeGreaterThan(1.5); // at once, not only when he has come through
    expect(me.combatant.veilLeftS).toBe(0);
    expect(of('rush')).toHaveLength(1);
    run(0.5);
    expect(of('rush')).toHaveLength(0);
    expect(me.x).toBeGreaterThan(foe.x + 0.4);
    expect(foe.combatant.hp).toBe(hp);
    expect(me.combatant.canAct).toBe(true);
    run(1.5);
    expect(foe.combatant.veilLeftS).toBe(0); // never left in the dark
    scenes.clear();
  });

  it('Shadow Storm: a second of darkness for every opponent, then two tornadoes that go their own ways and blur whoever they catch', async () => {
    const { scenes, run, me, foe, cast, of } = await setup();
    const hp = foe.combatant.hp;
    expect(named('shadowStorm').delivery).toMatchObject({ dark: { blackS: 1 }, veil: { blackS: 0 } });
    cast('shadowStorm');
    expect(foe.combatant.veilLeftS).toBeGreaterThan(4);
    expect(foe.combatant.veilOf.blackS).toBe(1);
    expect(me.combatant.veilLeftS).toBe(0);
    const [a, b] = of('storm');
    const from = [a!, b!].map((s) => ({ x: s.x, y: s.y }));
    run(1.5);
    const went = [a!, b!].map((s, i) => Math.atan2(s.y - from[i]!.y, s.x - from[i]!.x));
    expect(Math.abs(went[0]! - went[1]!)).toBeGreaterThan(0.15);
    foe.combatant.adoptVeil(null);
    foe.body!.setTranslation({ x: a!.x, y: a!.y }, true);
    run(0.1);
    expect(foe.combatant.veilLeftS).toBeGreaterThan(2);
    expect(foe.combatant.veilOf.blackS).toBe(0); // caught in one: blurred, never blacked out again
    expect(foe.combatant.hp).toBe(hp);
    scenes.clear();
  });

  it('Shadow Shuriken: three stars, one after another, each a light blow and a short check', async () => {
    const { scenes, run, foe, cast, abilities } = await setup(5);
    const hits: number[] = [];
    let hp = foe.combatant.hp;
    let most = 0;
    cast('shadowShuriken');
    for (let i = 0; i < 120; i++) {
      run(STEP);
      most = Math.max(most, abilities.world.projectiles.length);
      if (foe.combatant.hp < hp - 3) hits.push(i);
      hp = foe.combatant.hp;
    }
    expect(hits).toHaveLength(3);
    expect(Math.min(hits[1]! - hits[0]!, hits[2]! - hits[1]!)).toBeGreaterThan(15); // thrown in turn, never together
    expect(most).toBeLessThanOrEqual(2);
    expect(foe.combatant.state).not.toBe('knockdown');
    scenes.clear();
  });

  it('Shadow Shuriken: goes under a jump and past whoever has stepped aside', async () => {
    const { scenes, run, foe, cast } = await setup(5);
    const hp = foe.combatant.hp;
    cast('shadowShuriken');
    for (let i = 0; i < 100; i++) {
      foe.hop.heightM = 1;
      foe.hop.verticalSpeedMps = 0;
      run(STEP);
    }
    expect(foe.combatant.hp).toBe(hp);
    foe.hop.heightM = 0;
    run(0.5);
    cast('shadowShuriken');
    foe.body!.setTranslation({ x: foe.x, y: foe.y + 3 }, true);
    run(0.3);
    expect(foe.combatant.hp).toBeGreaterThanOrEqual(hp - 23); // at most the one already on its way
    scenes.clear();
  });

  it('Shadow Step Feint: he is away and the copy stands in his place; only a blow on it sets it off, hurting and staggering the striker', async () => {
    const { scenes, run, me, foe, cast, of, shades, abilities } = await setup(1.4);
    const hp = foe.combatant.hp;
    const from = { x: me.x, y: me.y };
    cast('shadowStepFeint');
    run(0.2);
    const feint = of('feint')[0]!;
    expect(Math.hypot(feint.x - from.x, feint.y - from.y)).toBeLessThan(1);
    expect(Math.hypot(me.x - from.x, me.y - from.y)).toBeGreaterThan(2);
    run(5.5);
    expect(of('feint')).toHaveLength(0);
    expect(foe.combatant.hp).toBe(hp); // left alone it does nothing
    foe.body!.setTranslation({ x: me.x + 1.4, y: me.y }, true);
    run(0.1);
    cast('shadowStepFeint');
    run(0.2);
    shades.strike(of('feint')[0]!.id, foe.name, abilities);
    run(0.05);
    expect(foe.combatant.hp).toBeLessThan(hp - 20);
    expect(foe.combatant.canAct).toBe(false);
    expect(of('feint')).toHaveLength(0);
    run(0.9);
    expect(foe.combatant.canAct).toBe(true); // briefly
    scenes.clear();
  });

  it('Shadow Jutsu: two clones take different sides, land their blows and end on a knockdown; one blow cuts a clone down', async () => {
    const { scenes, run, foe, cast, of, shades, abilities } = await setup();
    const hp = foe.combatant.hp;
    cast('shadowJutsu');
    expect(of('clone')).toHaveLength(2);
    let apart = 0;
    let down = false;
    for (let i = 0; i < 330; i++) {
      run(STEP);
      const [a, b] = of('clone');
      if (a && b) apart = Math.max(apart, Math.abs(a.y - b.y));
      down ||= foe.combatant.state === 'knockdown';
    }
    expect(apart).toBeGreaterThan(1);
    expect(down).toBe(true);
    expect(foe.combatant.hp).toBeLessThan(hp);
    expect(shades.list).toHaveLength(0);
    cast('shadowJutsu');
    shades.strike(of('clone')[0]!.id, foe.name, abilities);
    expect(of('clone')).toHaveLength(1);
    scenes.clear();
  });

  it('Shadow Execution: twelve seconds of smoke; clones stand round an opponent inside it and come in one or two at a time', async () => {
    const { scenes, run, foe, cast, of, shades } = await setup(3);
    const hp = foe.combatant.hp;
    cast('shadowExecution');
    const field = of('field')[0]!;
    let most = 0;
    let attacking = 0;
    const acts = new Set<string>();
    let lasted = 0;
    for (let i = 0; i < 60 * 13; i++) {
      run(STEP);
      lasted = Math.max(lasted, field.ageS);
      const wraiths = of('wraith');
      most = Math.max(most, wraiths.length);
      attacking = Math.max(attacking, wraiths.filter((w) => w.act !== null).length);
      for (const w of wraiths) {
        if (w.act) acts.add(w.act);
        expect(Math.hypot(w.x - field.x, w.y - field.y)).toBeLessThan(field.radiusM + 0.3);
      }
    }
    expect(lasted).toBeCloseTo(12, 0);
    expect(of('field')).toHaveLength(0);
    expect(most).toBe(4);
    expect(attacking).toBeGreaterThan(0);
    expect(attacking).toBeLessThanOrEqual(2);
    expect([...acts].some((a) => a === 'slash' || a === 'thrust' || a === 'crossCut')).toBe(true);
    expect(acts.size).toBeGreaterThan(4);
    expect(foe.combatant.hp).toBeLessThan(hp - 40);
    run(1.5);
    expect(shades.list).toHaveLength(0); // nothing left behind
    scenes.clear();
  });

  it('Shadow Execution: a single blow is enough for a clone, and an opponent outside the smoke meets none', async () => {
    const { scenes, run, foe, cast, of, shades, abilities } = await setup(3);
    cast('shadowExecution');
    run(2.5);
    const field = of('field')[0]!;
    const before = of('wraith');
    expect(before.length).toBeGreaterThan(1);
    shades.strike(before[0]!.id, foe.name, abilities);
    expect(of('wraith')).not.toContain(before[0]);
    foe.body!.setTranslation({ x: field.x + field.radiusM + 2, y: field.y }, true);
    run(1.2);
    const hp = foe.combatant.hp;
    expect(of('wraith')).toHaveLength(0);
    run(3);
    expect(foe.combatant.hp).toBeGreaterThanOrEqual(hp);
    scenes.clear();
  });

  it('his arts stand together, and all of them clear away', async () => {
    const { scenes, run, foe, cast, of, shades } = await setup();
    for (const id of ['shadowExecution', 'shadowStorm', 'shadowStepFeint', 'shadowJutsu']) {
      cast(id);
      run(0.3);
    }
    expect(['field', 'storm', 'feint', 'clone'].map((k) => of(k).length)).toEqual([1, 2, 1, 2]);
    run(14);
    expect(shades.list).toHaveLength(0);
    expect(foe.combatant.veilLeftS).toBe(0);
    scenes.clear();
  });

  it('in 2 vs 2 the dark falls on both opponents and never on his partner', async () => {
    const { scenes, run, me, foe, cast, scene } = await setup(4, { ally: 'necro', foe: 'shroud' });
    const [ally, foe2] = scene.squad;
    for (const id of ['shadowVeil', 'shadowStorm']) {
      run(1);
      for (const f of [foe, foe2!, ally!, me]) f.combatant.adoptVeil(null);
      cast(id);
      expect([foe, foe2!].every((f) => f.combatant.veilLeftS > 1)).toBe(true);
      expect([me, ally!].every((f) => f.combatant.veilLeftS === 0)).toBe(true);
    }
    scenes.clear();
  }, 30_000);
});
