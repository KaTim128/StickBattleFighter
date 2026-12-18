import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { SceneManager } from '../../../src/core/scene';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import { BOSS_AURA_COLOUR, BOSS_RULES } from '../../../src/data/modes/boss-rules';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

async function setup(boss: boolean) {
  const scene = new FightArenaScene(
    TRAINING_YARD,
    new Container(),
    new PlayerIntents(),
    () => ({ width: 1280, height: 720 }),
    false,
    { player: 'inferno', opponent: 'rampage', match: { spectate: false }, boss },
  );
  const scenes = new SceneManager();
  await scenes.switchTo(() => scene);
  for (let i = 0; i < 12; i++) {
    scenes.update(1 / 60);
    scenes.render(1, 1 / 60);
  }
  return scene;
}

type Entity = {
  def: { sizeScale?: number; stats: { maxHp: number }; movement: { maxSpeedMps: number } };
  view?: { aura: { colour: number; strength: number; outline?: boolean } | null };
};

describe('Boss Battle in the arena', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('the opponent is a large, slower, tougher boss with a red aura; the player is a normal fighter', async () => {
    const plain = (await setup(false)) as unknown as { dummyFighter: Entity; playerFighter: Entity };
    const boss = (await setup(true)) as unknown as { dummyFighter: Entity; playerFighter: Entity };
    expect(boss.dummyFighter.def.sizeScale).toBeCloseTo(
      (plain.dummyFighter.def.sizeScale ?? 1) * BOSS_RULES.sizeMultiplier,
      10,
    );
    expect(boss.dummyFighter.def.stats.maxHp).toBeGreaterThan(plain.dummyFighter.def.stats.maxHp);
    expect(boss.dummyFighter.def.movement.maxSpeedMps).toBeLessThan(plain.dummyFighter.def.movement.maxSpeedMps);
    expect(boss.dummyFighter.view?.aura?.colour).toBe(BOSS_AURA_COLOUR);
    // Only a rim of red light round the body, never a filled cloud (owner, 18/12/2026: it was too bright).
    expect(boss.dummyFighter.view?.aura?.outline).toBe(true);
    expect(boss.dummyFighter.view?.aura?.strength).toBeLessThanOrEqual(1);
    expect(plain.dummyFighter.view?.aura).toBeNull();
    expect(boss.playerFighter.def.stats.maxHp).toBe(plain.playerFighter.def.stats.maxHp);
    expect(boss.playerFighter.view?.aura).toBeNull();
  });

  it('2 vs 1: an AI ally fights beside the player, the boss stands alone, and the fight ends when the boss falls', async () => {
    const scene = new FightArenaScene(
      TRAINING_YARD,
      new Container(),
      new PlayerIntents(),
      () => ({ width: 1280, height: 720 }),
      false,
      { player: 'inferno', opponent: 'rampage', match: { spectate: true }, boss: true, squad: { ally: 'necro' } },
    );
    const scenes = new SceneManager();
    await scenes.switchTo(() => scene);
    expect(scene.squad).toHaveLength(1);
    expect(scene.squad[0]!.team).toBe('player');
    expect(scene.dummyFighter.view?.aura?.colour).toBe(BOSS_AURA_COLOUR);
    let winner: string | null = null;
    scene.onMatchEnd = (w) => {
      winner = w;
    };
    scene.startIntro();
    for (let i = 0; i < 60 * 240 && !winner; i++) {
      scenes.update(1 / 60);
      scenes.render(1, 1 / 60);
    }
    expect(winner).not.toBeNull();
    const ally = scene.squad[0]!.combatant;
    expect(ally.hp < ally.stats.maxHp || scene.dummyFighter.combatant.isKo).toBe(true); // the ally was in the fight
    scenes.clear();
  }, 300_000);

  /** Owner, 18/12/2026: a boss is never knocked down, stumbled or pushed by anything, but it takes every point of damage. */
  it('a boss takes the full damage of a floored blow but is never knocked down, stunned or pushed; a plain fighter is', async () => {
    const heavy = { damage: 60, knockbackMps: 9, heavy: true, strength: 600, impact: 'knuckle-heavy' as const };
    for (const boss of [true, false]) {
      const scene = await setup(boss);
      const p = scene.playerFighter;
      const d = scene.dummyFighter;
      d.placeAt({ x: p.x + 1.5, y: p.y });
      d.combatant.clearInvulnerability();
      const hp0 = d.combatant.hp;
      expect(scene.abilities!.hitFighter(p.name, d.name, heavy, { x: 1, y: 0 })).toBe(true);
      d.combatant.stun(1);
      expect(d.combatant.hp).toBeLessThan(hp0); // damage is never refused
      if (boss) {
        expect(d.combatant.state).not.toBe('knockdown');
        expect(d.combatant.canAct).toBe(true); // not stunned either
        expect(Math.hypot(d.body!.linvel().x, d.body!.linvel().y)).toBeLessThan(0.5);
      } else expect(d.combatant.state).toBe('knockdown');
    }
  }, 60_000);

  it('a boss swings and casts at a heavier, slower pace than a normal fighter', async () => {
    const boss = (await setup(true)) as unknown as { dummyFighter: { combatant: { abilityPace: number } } };
    const plain = (await setup(false)) as unknown as { dummyFighter: { combatant: { abilityPace: number } } };
    expect(plain.dummyFighter.combatant.abilityPace).toBe(1);
    expect(boss.dummyFighter.combatant.abilityPace).toBeLessThan(1);
  }, 60_000);
});
