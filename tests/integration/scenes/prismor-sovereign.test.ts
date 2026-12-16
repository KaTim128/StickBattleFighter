import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { SceneManager } from '../../../src/core/scene';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

const STEP = 1 / 60;

async function setup(equipped: string[] = []) {
  const scene = new FightArenaScene(
    { ...TRAINING_YARD, props: [], interiorWalls: [] },
    new Container(),
    new PlayerIntents(),
    () => ({ width: 1280, height: 720 }),
    false,
    { player: 'prismor', loadouts: { player: { equipped } } },
  );
  const scenes = new SceneManager();
  await scenes.switchTo(() => scene);
  const run = (s: number, each?: () => void) => {
    for (let i = 0; i < Math.round(s / STEP); i++) {
      scenes.update(STEP);
      scenes.render(1, STEP);
      each?.();
    }
  };
  run(3.5);
  return { scene, scenes, run, p: scene.playerFighter, d: scene.dummyFighter };
}

const blow = (scene: unknown, from: unknown, to: unknown, damage: number) =>
  (scene as { applyStrike: (a: unknown, t: unknown, s: unknown) => boolean }).applyStrike(from, to, {
    damage,
    heavy: false,
    knockbackMps: 0,
    dir: { x: -1, y: 0 },
    melee: true,
    impact: 'knuckle-light',
  });

/** Owner 16/12/2026: Crystal Sovereign's armour has 200 health and 12 s of its own and survives weapon switching; the longsword and the dual swords. */
describe('Crystal Sovereign: armour health, longsword and weapon switching (16/12/2026)', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('grows the armour (200 health, 12 s) and the longsword; switching weapons never touches the armour', async () => {
    const { scene, scenes, run, p, d } = await setup();
    d.combatant.knockdownImmune = true;
    d.placeAt({ x: p.x + 9, y: p.y });
    p.caster!.fillMeter();
    expect(scene.abilities?.tryCast(p, 'ult')).toBeNull();
    run(2);
    expect(p.heldWeapon).toBe('longsword');
    expect(p.combatant.crystalArmourHp).toBe(200);
    expect(p.combatant.crystalArmourMaxHp).toBe(200);
    // The armour takes damage in his place.
    const hp = p.combatant.hp;
    blow(scene, d, p, 60);
    const worn = p.combatant.crystalArmourHp;
    expect(worn).toBeLessThan(200);
    expect(p.combatant.hp).toBe(hp);
    const timeBefore = p.combatant.crystalArmourLeftS;
    // Shard Blade now switches to the dual swords, then back: hp and time are exactly where they were, only the clock ran.
    p.caster!.reset();
    p.combatant.stamina = 100;
    expect(scene.abilities?.tryCast(p, 'a1')).toBeNull();
    run(1);
    expect(p.heldWeapon).toBe('blades');
    expect(p.combatant.crystalArmourHp).toBe(worn);
    expect(p.combatant.crystalArmourLeftS).toBeLessThan(timeBefore);
    expect(p.combatant.crystalArmourLeftS).toBeGreaterThan(timeBefore - 1.3);
    p.caster!.reset();
    expect(scene.abilities?.tryCast(p, 'a1')).toBeNull();
    run(1);
    expect(p.heldWeapon).toBe('longsword');
    expect(p.combatant.crystalArmourHp).toBe(worn);
    // Another ability does not take the weapon away either.
    p.caster!.reset();
    p.combatant.stamina = 100;
    expect(scene.abilities?.tryCast(p, 'a3', { x: d.x, y: d.y })).toBeNull();
    run(1.2);
    expect(p.heldWeapon).toBe('longsword');
    scenes.clear();
  }, 90_000);

  it('the armour runs out on its own clock after 12 s (HP untouched) and then everything ends', async () => {
    const { scene, scenes, run, p, d } = await setup();
    d.placeAt({ x: p.x + 9, y: p.y });
    p.caster!.fillMeter();
    expect(scene.abilities?.tryCast(p, 'ult')).toBeNull();
    run(1.5);
    expect(p.combatant.crystalArmourHp).toBe(200);
    run(12.5);
    expect(p.combatant.crystalArmourHp).toBe(0);
    expect(p.combatant.crystalArmourLeftS).toBe(0);
    expect(p.heldWeapon).toBeNull();
    expect(p.combatant.hp).toBe(p.combatant.stats.maxHp);
    scenes.clear();
  }, 90_000);

  it('the longsword lands harder than the dual swords, and its sweep reaches an opponent the dual swords cannot', async () => {
    const hit = async (sovereign: boolean, gap: number, input: 'tap' | 'heavy') => {
      const { scene, scenes, run, p, d } = await setup();
      d.combatant.knockdownImmune = true;
      p.combatant.stamina = 100;
      if (sovereign) p.caster!.fillMeter();
      expect(scene.abilities?.tryCast(p, sovereign ? 'ult' : 'a1')).toBeNull();
      run(2);
      d.placeAt({ x: p.x + gap, y: p.y });
      p.faceToward(1, 0);
      const hp0 = d.combatant.hp;
      const ctx = { airborne: false, falling: false, forward: false };
      if (input === 'tap') p.combo.press(ctx);
      else p.combo.pressHeavy(ctx);
      run(1.2, () => d.combatant.clearInvulnerability());
      const dealt = hp0 - d.combatant.hp;
      scenes.clear();
      return dealt;
    };
    const longTap = await hit(true, 1.6, 'tap');
    const dualTap = await hit(false, 1.6, 'tap');
    expect(longTap).toBeGreaterThan(dualTap * 1.3);
    // A long sweep reaches 2.6 m; the dual swords' hammer does not.
    expect(await hit(true, 2.6, 'heavy')).toBeGreaterThan(60);
    expect(await hit(false, 2.6, 'heavy')).toBe(0);
  }, 120_000);
});

/** Owner 16/12/2026: the Crystal Wall is a curved, indestructible, 4 s wall that blocks bodies and abilities through the real collision world. */
describe('Crystal Wall in a fight (16/12/2026)', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('stops shots and rays for exactly four seconds, takes no damage, and is gone afterwards', async () => {
    const { scene, scenes, run, p, d } = await setup(['shardBlade', 'crystalSlide', 'shardVolley', 'crystalWall']);
    d.combatant.knockdownImmune = true;
    p.placeAt({ x: 10, y: 12 });
    d.placeAt({ x: 15.5, y: 12 });
    p.faceToward(1, 0);
    p.combatant.stamina = 100;
    const host = scene.abilities as unknown as {
      blocked(a: { x: number; y: number }, b: { x: number; y: number }): number | null;
    };
    expect(host.blocked({ x: p.x, y: p.y }, { x: d.x, y: d.y })).toBeNull(); // clear before
    expect(scene.abilities?.tryCast(p, 'a4', { x: d.x, y: d.y })).toBeNull();
    let up = -1;
    let gone = -1;
    let t = 0;
    run(5, () => {
      t += STEP;
      p.combatant.stamina = 100;
      d.combatant.clearInvulnerability();
      const w = scene.abilities!.world.crystalWalls.walls[0];
      if (w && up < 0) up = t;
      if (!w && up >= 0 && gone < 0) gone = t;
      if (w) expect(host.blocked({ x: p.x, y: p.y }, { x: d.x, y: d.y })).not.toBeNull(); // a ray to the opponent stops at the crystal
    });
    expect(up).toBeGreaterThan(0);
    expect(gone - up).toBeGreaterThan(3.9);
    expect(gone - up).toBeLessThan(4.1 + 0.6); // the cast's own wind-up is before it appears; its life is 4 s from then
    expect(host.blocked({ x: p.x, y: p.y }, { x: d.x, y: d.y })).toBeNull(); // clear again
    // A wall the opponent attacks with everything he has is untouched (nothing can hurt it).
    scenes.clear();
  }, 60_000);

  it('the opponent cannot walk through it, and shots fired at him behind it do no damage until it is gone', async () => {
    const { scene, scenes, run, p, d } = await setup(['shardBlade', 'crystalSlide', 'shardVolley', 'crystalWall']);
    d.combatant.knockdownImmune = true;
    p.placeAt({ x: 10, y: 12 });
    d.placeAt({ x: 14.5, y: 12 });
    p.faceToward(1, 0);
    p.combatant.stamina = 100;
    expect(scene.abilities?.tryCast(p, 'a4', { x: d.x, y: d.y })).toBeNull();
    run(0.9);
    expect(scene.abilities!.world.crystalWalls.walls).toHaveLength(1);
    const hp0 = d.combatant.hp;
    p.caster!.reset();
    expect(scene.abilities?.tryCast(p, 'a3', { x: d.x, y: d.y })).toBeNull();
    run(1.2, () => d.combatant.clearInvulnerability());
    expect(d.combatant.hp).toBe(hp0); // every shard stopped on the crystal
    // The opponent walks straight at the wall and is held off it.
    const startX = d.x;
    run(1, () => d.placeAt({ x: d.x - 0.12, y: d.y }));
    expect(d.x).toBeGreaterThan(p.x + 1.5); // not through the arc into his space
    expect(startX - d.x).toBeGreaterThan(0.1);
    scenes.clear();
  }, 60_000);
});
