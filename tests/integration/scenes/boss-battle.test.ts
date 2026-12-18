import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { SceneManager } from '../../../src/core/scene';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import { BOSS_AURA_COLOUR, BOSS_TRAITS, bossRulesFor, bossTraitsFor } from '../../../src/data/modes/boss-rules';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

async function setup(boss: boolean | 'player' | 'both', squad?: { ally?: string; foe?: string }) {
  const scene = new FightArenaScene(
    TRAINING_YARD,
    new Container(),
    new PlayerIntents(),
    () => ({ width: 1280, height: 720 }),
    false,
    { player: 'inferno', opponent: 'rampage', match: { spectate: false }, boss, ...(squad ? { squad } : {}) },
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
      (plain.dummyFighter.def.sizeScale ?? 1) * bossRulesFor('rampage').sizeMultiplier,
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

  /**
   * Owner, 18/12/2026 (players may be the boss; this replaces the earlier "never pushed or stunned" rule): a boss is never knocked down by an ordinary blow and
   * takes every point of damage, but it is pushed a share of the way (BossTraits.knockbackTaken) and a stun lasts a share of its length (stunTaken).
   */
  it('a boss takes full damage, is never floored, is pushed less and stunned shorter; a plain fighter falls', async () => {
    const heavy = { damage: 60, knockbackMps: 9, heavy: true, strength: 600, impact: 'knuckle-heavy' as const };
    const pushOf: Record<string, number> = {};
    for (const boss of [true, false]) {
      const scene = await setup(boss);
      const p = scene.playerFighter;
      const d = scene.dummyFighter;
      d.placeAt({ x: p.x + 1.5, y: p.y });
      d.combatant.clearInvulnerability();
      const hp0 = d.combatant.hp;
      expect(scene.abilities!.hitFighter(p.name, d.name, heavy, { x: 1, y: 0 })).toBe(true);
      pushOf[String(boss)] = Math.hypot(d.body!.linvel().x, d.body!.linvel().y);
      expect(d.combatant.hp).toBeLessThan(hp0); // damage is never refused
      if (boss) {
        expect(d.combatant.state).not.toBe('knockdown');
        expect(d.combatant.canAct).toBe(true); // the blow itself never flinches it
        expect(pushOf.true).toBeGreaterThan(0); // pushed a little, not rooted
        d.combatant.stun(1);
        expect(d.combatant.stunned).toBeCloseTo(bossTraitsFor('rampage').stunTaken, 5);
      } else expect(d.combatant.state).toBe('knockdown');
    }
    expect(pushOf.true!).toBeLessThan(pushOf.false! * 0.6);
  }, 60_000);

  it('a boss heavy blow that hits nobody leaves it open; a normal fighter swinging at air is not', async () => {
    for (const boss of [true, false]) {
      const scene = await setup(boss);
      const d = scene.dummyFighter;
      d.placeAt({ x: scene.playerFighter.x + 8, y: scene.playerFighter.y });
      const heavy = Object.values(d.def.attacks).find((a) => a.heavy)!;
      expect(heavy).toBeDefined();
      (scene as unknown as { resolveHit(a: unknown, b: unknown): void }).resolveHit(d, heavy);
      if (boss) {
        expect(d.combatant.canAct).toBe(false);
        expect(d.combatant.stunned).toBeCloseTo(bossTraitsFor('rampage').whiffRecoveryS, 5);
      } else expect(d.combatant.canAct).toBe(true);
    }
  }, 60_000);

  it('the player can be the boss: only the player gets the boss body, aura and guard', async () => {
    const plain = await setup(false);
    const scene = await setup('player');
    expect(scene.playerFighter.def.sizeScale).toBeCloseTo(
      (plain.playerFighter.def.sizeScale ?? 1) * bossRulesFor('inferno').sizeMultiplier,
      10,
    );
    expect(scene.playerFighter.def.stats.maxHp).toBe(
      Math.round(plain.playerFighter.def.stats.maxHp * bossRulesFor('inferno').healthMultiplier),
    );
    expect(scene.playerFighter.def.movement.accelMps2).toBeCloseTo(
      plain.playerFighter.def.movement.accelMps2 * bossTraitsFor('inferno').agility,
      10,
    );
    expect(scene.playerFighter.combatant.bossGuard).not.toBeNull();
    expect(scene.playerFighter.combatant.abilityPace).toBe(bossTraitsFor('inferno').pace);
    expect(scene.playerFighter.view?.aura?.colour).toBe(BOSS_AURA_COLOUR);
    // The heroes are untouched.
    expect(scene.dummyFighter.def.stats.maxHp).toBe(plain.dummyFighter.def.stats.maxHp);
    expect(scene.dummyFighter.combatant.bossGuard).toBeNull();
    expect(scene.dummyFighter.view?.aura).toBeNull();
  }, 60_000);

  it('a boss against two heroes stands alone with more health; both heroes are on the other side', async () => {
    const one = await setup('player');
    const two = await setup('player', { foe: 'necro' });
    expect(two.squad).toHaveLength(1);
    expect(two.squad[0]!.team).toBe('opponent');
    expect(two.squad[0]!.combatant.bossGuard).toBeNull();
    const base = one.playerFighter.def.stats.maxHp / bossRulesFor('inferno').healthMultiplier;
    expect(two.playerFighter.def.stats.maxHp).toBe(
      Math.round(base * bossRulesFor('inferno').healthMultiplier * (1 + BOSS_TRAITS.extraFoeHealth)),
    );
  }, 60_000);

  it('boss against boss: each side plays by its own boss profile, and a mirror match is even', async () => {
    const scene = await setup('both');
    const own = (id: string) => {
      const t = bossTraitsFor(id);
      return {
        knockbackTaken: t.knockbackTaken,
        stunTaken: t.stunTaken,
        knockbackDealt: t.knockbackDealt,
        whiffRecoveryS: t.whiffRecoveryS,
      };
    };
    expect(scene.playerFighter.combatant.bossGuard).toEqual(own('inferno'));
    expect(scene.dummyFighter.combatant.bossGuard).toEqual(own('rampage'));
    expect(scene.playerFighter.combatant.abilityPace).toBe(bossTraitsFor('inferno').pace);
    expect(scene.dummyFighter.combatant.abilityPace).toBe(bossTraitsFor('rampage').pace);
    expect(scene.playerFighter.view?.aura?.colour).toBe(BOSS_AURA_COLOUR);
    expect(scene.dummyFighter.view?.aura?.colour).toBe(BOSS_AURA_COLOUR);
    const mirror = new FightArenaScene(
      TRAINING_YARD,
      new Container(),
      new PlayerIntents(),
      () => ({ width: 1280, height: 720 }),
      false,
      { player: 'rampage', opponent: 'rampage', match: { spectate: false }, boss: 'both' },
    );
    const scenes = new SceneManager();
    await scenes.switchTo(() => mirror);
    expect(mirror.playerFighter.combatant.bossGuard).toEqual(mirror.dummyFighter.combatant.bossGuard);
    expect(mirror.playerFighter.def.stats.maxHp).toBe(mirror.dummyFighter.def.stats.maxHp);
    scenes.clear();
  }, 60_000);

  it('a boss and two AI heroes fight it out to a result (AI on both sides)', async () => {
    const scene = new FightArenaScene(
      TRAINING_YARD,
      new Container(),
      new PlayerIntents(),
      () => ({ width: 1280, height: 720 }),
      false,
      { player: 'rampage', opponent: 'inferno', match: { spectate: true }, boss: 'player', squad: { foe: 'necro' } },
    );
    const scenes = new SceneManager();
    await scenes.switchTo(() => scene);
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
    expect(scene.playerFighter.combatant.hp).toBeLessThan(scene.playerFighter.combatant.stats.maxHp); // the heroes fought back
    scenes.clear();
  }, 300_000);

  it('a boss swings and casts at a heavier, slower pace than a normal fighter', async () => {
    const boss = (await setup(true)) as unknown as { dummyFighter: { combatant: { abilityPace: number } } };
    const plain = (await setup(false)) as unknown as { dummyFighter: { combatant: { abilityPace: number } } };
    expect(plain.dummyFighter.combatant.abilityPace).toBe(1);
    expect(boss.dummyFighter.combatant.abilityPace).toBeLessThan(1);
  }, 60_000);
});
