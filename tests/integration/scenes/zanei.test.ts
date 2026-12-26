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
      // Any of his eight can be equipped; a bench one is put on the first button here.
      (me.caster!.kit as unknown as Record<string, AbilityDef>).a1 = def;
      (me.caster as unknown as { cooldowns: Map<string, number> }).cooldowns.clear();
      intents.pressAbility('a1');
    }
    run(def.castS + STEP * 3);
  };
  const of = (kind: string) => shades.list.filter((s) => s.kind === kind && s.goneS === null);
  return { scene, scenes, run, me, foe, abilities, shades, cast, of };
}

describe('Zanei (owner, 23/12/2026)', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('Shadow Veil: runs through the opponent, comes out behind them facing them, and blinds without damage', async () => {
    const { scenes, run, me, foe, cast, of } = await setup();
    const hp = foe.combatant.hp;
    cast('shadowVeil');
    expect(of('rush')).toHaveLength(1);
    run(0.5);
    expect(of('rush')).toHaveLength(0);
    expect(me.x).toBeGreaterThan(foe.x + 0.4);
    expect(foe.combatant.veilLeftS).toBeGreaterThan(2);
    expect(foe.combatant.hp).toBe(hp);
    expect(me.combatant.canAct).toBe(true);
    scenes.clear();
  });

  it('Shadow Zone: slows and dims whoever is inside, speeds him up, and lets go of them outside it', async () => {
    const { scenes, run, me, foe, cast, of } = await setup();
    cast('shadowZone');
    run(0.8);
    const zone = of('zone')[0]!;
    expect(Math.hypot(foe.x - zone.x, foe.y - zone.y)).toBeLessThan(zone.radiusM);
    expect(foe.combatant.gloomLeftS).toBeGreaterThan(0);
    expect(me.combatant.gloomLeftS).toBe(0);
    foe.body!.setTranslation({ x: zone.x + zone.radiusM + 1.5, y: zone.y }, true);
    run(0.6);
    expect(foe.combatant.gloomLeftS).toBe(0);
    run(6.5);
    expect(of('zone')).toHaveLength(0);
    scenes.clear();
  });

  it('Shadow Storm: two tornadoes that go their own ways, blur whoever they catch and do no damage', async () => {
    const { scenes, run, foe, cast, of } = await setup();
    const hp = foe.combatant.hp;
    cast('shadowStorm');
    const [a, b] = of('storm');
    const from = [a!, b!].map((s) => ({ x: s.x, y: s.y }));
    run(1.5);
    const went = [a!, b!].map((s, i) => Math.atan2(s.y - from[i]!.y, s.x - from[i]!.x));
    expect(Math.abs(went[0]! - went[1]!)).toBeGreaterThan(0.15);
    foe.body!.setTranslation({ x: a!.x, y: a!.y }, true);
    run(0.1);
    expect(foe.combatant.veilLeftS).toBeGreaterThan(5);
    expect(foe.combatant.hp).toBe(hp);
    scenes.clear();
  });

  it('Shadow Substitution: leaves a statue where he stood; only a strike on it sets it off', async () => {
    const { scenes, run, me, foe, cast, of, shades, abilities } = await setup(1.2);
    const from = { x: me.x, y: me.y };
    cast('shadowSubstitution');
    const statue = of('statue')[0]!;
    expect(Math.hypot(statue.x - from.x, statue.y - from.y)).toBeLessThan(0.3);
    expect(Math.hypot(me.x - from.x, me.y - from.y)).toBeGreaterThan(1.5);
    run(1);
    expect(foe.combatant.veilLeftS).toBe(0);
    shades.strike(statue.id, foe.name, abilities);
    run(0.05);
    expect(foe.combatant.veilLeftS).toBeGreaterThan(2);
    run(0.6);
    expect(shades.list).toHaveLength(0);
    // Left alone the next one crumbles and hurts nobody.
    foe.combatant.adoptVeil(null);
    cast('shadowSubstitution');
    run(5.2);
    expect(of('statue')).toHaveLength(0);
    expect(foe.combatant.veilLeftS).toBe(0);
    scenes.clear();
  });

  it('Shadow Step Feint: rushes in and never lands a blow; whoever strikes it is stunned', async () => {
    const { scenes, run, foe, cast, of, shades, abilities } = await setup();
    const hp = foe.combatant.hp;
    cast('shadowStepFeint');
    run(0.7);
    const feint = of('feint')[0]!;
    expect(Math.hypot(feint.x - foe.x, feint.y - foe.y)).toBeLessThan(1.8);
    expect(feint.act).toBe('feint');
    run(2.5);
    expect(of('feint')).toHaveLength(0);
    expect(foe.combatant.hp).toBe(hp);
    expect(foe.combatant.state).not.toBe('stunned');
    cast('shadowStepFeint');
    run(0.4);
    shades.strike(of('feint')[0]!.id, foe.name, abilities);
    run(0.05);
    expect(foe.combatant.canAct).toBe(false);
    expect(foe.combatant.veilLeftS).toBeGreaterThan(1);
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

  it('Shadow Impale: warns first, can be walked off, and its last spike throws whoever stayed', async () => {
    const { scenes, run, foe, cast, of } = await setup();
    const hp = foe.combatant.hp;
    cast('shadowImpale');
    expect(of('spikes')).toHaveLength(1);
    run(0.5);
    expect(foe.combatant.hp).toBe(hp);
    run(1.2);
    expect(foe.combatant.hp).toBeLessThan(hp - 40);
    run(3);
    const left = foe.combatant.hp;
    cast('shadowImpale');
    foe.body!.setTranslation({ x: foe.x, y: foe.y + 3 }, true);
    run(2);
    expect(foe.combatant.hp).toBeGreaterThanOrEqual(left);
    scenes.clear();
  });

  it('Shadow Orb flies straight and throws them back (the dummy weighs 140 kg)', async () => {
    const { scenes, run, foe, cast } = await setup();
    const [hp, x] = [foe.combatant.hp, foe.x];
    cast('shadowOrb');
    run(0.8);
    expect(foe.combatant.hp).toBeLessThan(hp - 30);
    expect(foe.x).toBeGreaterThan(x + 0.15);
    scenes.clear();
  });

  it('Shadow Realm: dims every opponent, never him, for its ten seconds, and does no damage', async () => {
    const { scenes, run, me, foe, cast } = await setup();
    const hp = foe.combatant.hp;
    cast('shadowRealm');
    run(0.3);
    expect(foe.combatant.gloomLeftS).toBeGreaterThan(0);
    expect(me.combatant.gloomLeftS).toBe(0);
    run(9);
    expect(foe.combatant.gloomLeftS).toBeGreaterThan(0);
    run(1.6);
    expect(foe.combatant.gloomLeftS).toBe(0);
    expect(foe.combatant.hp).toBe(hp);
    scenes.clear();
  });

  it('his abilities stand together: zone, storm, statue, clones and realm at once', async () => {
    const { scenes, run, foe, cast, of } = await setup();
    for (const id of ['shadowRealm', 'shadowZone', 'shadowStorm', 'shadowSubstitution', 'shadowJutsu']) {
      cast(id);
      run(0.3);
    }
    expect(['zone', 'storm', 'statue', 'clone'].map((k) => of(k).length)).toEqual([1, 2, 1, 2]);
    expect(foe.combatant.gloomLeftS).toBeGreaterThan(0);
    run(12);
    expect(foe.combatant.gloomLeftS).toBe(0);
    scenes.clear();
  });

  it('in 2 vs 2 the realm dims both opponents and leaves his partner alone; the veil blinds everyone he runs through', async () => {
    const { scenes, run, me, foe, cast, scene } = await setup(4, { ally: 'necro', foe: 'shroud' });
    const [ally, foe2] = scene.squad;
    cast('shadowRealm');
    expect([foe, foe2!].every((f) => f.combatant.gloomLeftS > 0)).toBe(true);
    expect([me, ally!].every((f) => f.combatant.gloomLeftS === 0)).toBe(true);
    run(11);
    // Both opponents in his path, his partner too.
    me.body!.setTranslation({ x: 10, y: 9 }, true);
    foe.body!.setTranslation({ x: 12, y: 9 }, true);
    ally!.body!.setTranslation({ x: 13, y: 9 }, true);
    foe2!.body!.setTranslation({ x: 14, y: 9 }, true);
    for (const f of [foe, foe2!, ally!]) f.combatant.adoptVeil(null);
    cast('shadowVeil');
    run(0.5);
    expect(foe.combatant.veilLeftS).toBeGreaterThan(1);
    expect(ally!.combatant.veilLeftS).toBe(0);
    scenes.clear();
  }, 30_000);
});
