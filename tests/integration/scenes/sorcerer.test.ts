import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { chargedDef } from '../../../src/abilities/hold-charge';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { BUILT_IN_LIBRARY } from '../../../src/characters/library';
import { SceneManager } from '../../../src/core/scene';
import { SORCERER_KIT } from '../../../src/data/abilities/sorcerer';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

/** The Sorcerer (owner brief 24/12/2026): a ranged spellcaster whose hands are weak and whose spells carry the damage. */
const STEP = 1 / 60;

async function setup(gapM = 5) {
  const scene = new FightArenaScene(
    { ...TRAINING_YARD, playerStart: { x: 9, y: 13 }, dummyStart: { x: 9 + gapM, y: 13 } },
    new Container(),
    new PlayerIntents(),
    () => ({ width: 1280, height: 720 }),
    false,
    { player: 'sorcerer', opponent: 'inferno', fightBack: false },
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
  const me = scene.playerFighter;
  const foe = scene.dummyFighter;
  const cast = (slot: 'a1' | 'a2' | 'a3' | 'a4' | 'ult') => scene.abilities!.tryCast(me, slot, { x: foe.x, y: foe.y });
  const lost = () => foe.combatant.stats.maxHp - foe.combatant.hp;
  return { scene, scenes, run, me, foe, cast, lost };
}

describe('the Sorcerer', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('hits far harder with spells than with his hands', () => {
    const moves = BUILT_IN_LIBRARY.moveset['sorcerer-moveset']!.moves as readonly { damage: number }[];
    const strongestHand = Math.max(...moves.map((m) => m.damage));
    const { a1, a2, a3, a4, ult } = SORCERER_KIT;
    expect(a1.payload.damage).toBeGreaterThan(strongestHand * 3);
    expect(a2.payload.damage).toBeGreaterThan(strongestHand * 2);
    expect(a3.payload.damage).toBeGreaterThan(a1.payload.damage);
    expect(a4.payload.damage * 8).toBeGreaterThan(a1.payload.damage);
    expect(ult.payload.damage).toBeGreaterThan(a3.payload.damage);
  });

  it.each(['a1', 'a2', 'a3', 'a4', 'ult'] as const)(
    '%s hurts a foe across the room',
    async (slot) => {
      const t = await setup();
      t.me.caster!.fillMeter();
      expect(t.cast(slot)).toBeNull();
      t.run(5);
      expect(t.lost()).toBeGreaterThan(0);
      t.scenes.clear();
    },
    60_000,
  );

  it("only the great blasts floor: Arcane Bolt's burst staggers, so a foe getting up from Charged Cataclysm stays up", async () => {
    const bolt = await setup();
    expect(bolt.cast('a1')).toBeNull();
    let fell = false;
    for (let i = 0; i < 120; i++) {
      bolt.run(STEP);
      if (bolt.foe.combatant.state === 'knockdown') fell = true;
    }
    expect(bolt.lost()).toBeGreaterThan(0);
    expect(fell).toBe(false);
    bolt.scenes.clear();

    const t = await setup();
    expect(t.cast('a3')).toBeNull();
    for (let i = 0; i < 300 && t.foe.combatant.state !== 'knockdown'; i++) t.run(STEP);
    expect(t.foe.combatant.state).toBe('knockdown');
    for (let i = 0; i < 180 && t.foe.combatant.state !== 'free'; i++) t.run(STEP);
    t.run(0.4); // past the get-up protection
    const hp = t.foe.combatant.hp;
    expect(t.cast('a1')).toBeNull();
    for (let i = 0; i < 90; i++) {
      t.run(STEP);
      expect(t.foe.combatant.state).not.toBe('knockdown');
    }
    expect(t.foe.combatant.hp).toBeLessThan(hp);
    t.scenes.clear();
  }, 60_000);

  it('a second press lets Charged Cataclysm go early, weaker than a full charge, for one cost', async () => {
    const early = await setup();
    expect(early.cast('a3')).toBeNull();
    const stamina = early.me.combatant.stamina;
    early.run(0.2);
    expect(early.cast('a3')).toBe('busy'); // not yet gathered
    early.run(0.6);
    expect(early.cast('a3')).toBeNull();
    expect(early.me.combatant.stamina).toBeGreaterThanOrEqual(stamina);
    early.run(2);
    const full = await setup();
    full.cast('a3');
    full.run(4);
    expect(early.lost()).toBeGreaterThan(0);
    expect(full.lost()).toBeGreaterThan(early.lost() * 1.3);
    early.scenes.clear();
    full.scenes.clear();
  }, 60_000);

  it('the charge scales the damage, size and blast from the minimum up to full', () => {
    const def = SORCERER_KIT.a3;
    const least = chargedDef(def, 0.5);
    expect(least.payload.damage).toBeCloseTo(def.payload.damage * 0.4);
    expect(chargedDef(def, def.castS)).toBe(def);
    const mid = chargedDef(def, (0.5 + def.castS) / 2);
    expect(mid.payload.damage).toBeCloseTo(def.payload.damage * 0.7);
  });

  it('cannot walk while charging, and a hit breaks the charge and the ultimate', async () => {
    for (const slot of ['a3', 'ult'] as const) {
      const t = await setup();
      t.me.caster!.fillMeter();
      t.cast(slot);
      t.run(0.3);
      expect(t.me.caster!.cast?.def.moveFactor).toBe(0);
      t.scene.abilities!.hitFighter(t.foe.name, t.me.name, SORCERER_KIT.a1.payload, { x: -1, y: 0 });
      t.run(3);
      expect(t.me.caster!.cast).toBeNull();
      expect(t.lost()).toBe(0);
      t.scenes.clear();
    }
  }, 60_000);
});
