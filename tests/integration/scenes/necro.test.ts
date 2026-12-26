import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { SceneManager } from '../../../src/core/scene';
import { NECRO_KIT } from '../../../src/data/abilities/necro';
import type { ArenaLayout } from '../../../src/data/arenas/arena-layout';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';
import { tunedKit } from '../../support/tuned-kit';

const STEP = 1 / 60;
const K = tunedKit('necro', NECRO_KIT);

async function setup(
  at: { x: number; y: number },
  dummyAt: { x: number; y: number },
  arena: ArenaLayout = TRAINING_YARD,
) {
  const intents = new PlayerIntents();
  const scene = new FightArenaScene(
    { ...arena, playerStart: at, dummyStart: dummyAt },
    new Container(),
    intents,
    () => ({ width: 1280, height: 720 }),
    false,
    { player: 'necro' },
  );
  const scenes = new SceneManager();
  await scenes.switchTo(() => scene);
  const run = (seconds: number) => {
    for (let i = 0; i < Math.round(seconds / STEP); i++) {
      scenes.update(STEP);
      scenes.render(1, STEP);
    }
  };
  const runUntil = (done: () => boolean, limitS = 4) => {
    for (let i = 0; i < limitS / STEP && !done(); i++) run(STEP);
  };
  run(0.2);
  scene.drainEvents();
  /** Face the dummy (soft lock picks it) and cast. */
  const cast = (slot: 'a1' | 'a2' | 'a3' | 'a4' | 'ult') => {
    intents.pressAbility(slot);
    run(STEP * 2);
  };
  return { intents, scene, scenes, run, runUntil, cast };
}

describe('Necro (owner, 12/11/2026): the death mage', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('is a little slower than Inferno and swings a 3-hit staff combo ending in a knockdown', async () => {
    const { intents, scene, scenes, run, runUntil } = await setup({ x: 15, y: 13 }, { x: 16.4, y: 13 });
    expect(scene.playerFighter.def.movement.maxSpeedMps).toBeLessThan(5 * 1.05);
    // Three combo moves on the ground, plus the Heavy Attack (owner, 12/11/2026).
    expect(
      Object.values(scene.playerFighter.def.moves).filter((m) => !m.aerial && m.animationState !== 'HeavyAttack'),
    ).toHaveLength(3);
    const seen: string[] = [];
    for (let k = 0; k < 3; k++) {
      intents.pressMelee();
      runUntil(() => scene.player.attack !== null && !seen.includes(scene.player.attack), 1);
      if (scene.player.attack) seen.push(scene.player.attack);
      run(0.15);
    }
    expect(seen).toEqual(['staff-sweep', 'soul-thrust', 'grave-slam']);
    runUntil(() => scene.dummy.state === 'knockdown' || scene.dummy.state === 'gettingUp', 2);
    expect(['knockdown', 'gettingUp']).toContain(scene.dummy.state);
    scenes.clear();
  });

  type Strike = (a: unknown, t: unknown, s: unknown) => boolean;
  const blow = (scene: unknown, by: unknown, target: unknown, damage: number) =>
    (scene as { applyStrike: Strike }).applyStrike(by, target, {
      damage,
      heavy: false,
      knockbackMps: 0,
      dir: { x: 1, y: 0 },
      melee: false,
      impact: 'knuckle-light',
      noFlinch: true,
    });

  type Summons = {
    list: { summon: { owner: unknown; tag?: string } | null; combatant: { isKo: boolean }; def: { id: string } }[];
  };
  const soulSkeletons = (scene: unknown, necro: unknown) =>
    (scene as { summons: Summons }).summons.list.filter(
      (m) => m.summon?.owner === necro && m.summon?.tag === 'soul-drain' && !m.combatant.isKo,
    );

  it('Soul Drain: a purple bolt that hurts and blinds the target and heals nothing', async () => {
    const { scene, scenes, runUntil, cast } = await setup({ x: 13, y: 13 }, { x: 18, y: 13 });
    scene.playerFighter.combatant.hp = 600;
    expect(K.a1.look?.palette.hot).toBe(0x7a1fe0); // the violet look, richer since TD-416
    cast('a1');
    runUntil(() => scene.dummy.hp < 1000, 3);
    expect(1000 - scene.dummy.hp).toBeGreaterThan(0);
    expect(scene.player.hp).toBe(600);
    expect(scene.dummyFighter.combatant.blinded).toBe(true);
    scenes.clear();
  });

  it('Soul Drain: an admin change to the HP per skeleton changes how many are raised', async () => {
    const { scene, scenes } = await setup({ x: 13, y: 13 }, { x: 18, y: 13 });
    const necro = scene.playerFighter;
    const foe = scene.dummyFighter;
    const sk = K.a1.payload.soulSkeletons!;
    const tuned = { ...K.a1.payload, soulSkeletons: { ...sk, perHp: 20 } };
    let removed = 0;
    for (let i = 0; i < 2; i++) {
      const before = foe.combatant.hp;
      scene.abilities!.hitFighter(necro.name, foe.name, tuned, { x: 1, y: 0 });
      removed += before - foe.combatant.hp;
    }
    const raised = soulSkeletons(scene, necro).length;
    expect(raised).toBe(Math.min(sk.summon.maxAlive, Math.floor(removed / 20)));
    expect(raised).toBeGreaterThan(Math.floor(removed / 50));
    scenes.clear();
  }, 60_000);

  it('Soul Drain: every 50 HP really removed raises one 8 s skeleton at a random spot, capped apart from the ultimate', async () => {
    const { scene, scenes, run } = await setup({ x: 13, y: 13 }, { x: 18, y: 13 });
    const necro = scene.playerFighter;
    const foe = scene.dummyFighter;
    const p = K.a1.payload.soulSkeletons!;
    expect(p.perHp).toBe(50);
    expect(p.summon.lifeS).toBe(8);
    let removed = 0;
    for (let i = 0; i < 3; i++) {
      const before = foe.combatant.hp;
      scene.abilities!.hitFighter(necro.name, foe.name, K.a1.payload, { x: 1, y: 0 });
      removed += before - foe.combatant.hp;
    }
    expect(soulSkeletons(scene, necro)).toHaveLength(Math.min(p.summon.maxAlive, Math.floor(removed / p.perHp)));
    expect(soulSkeletons(scene, necro).length).toBeGreaterThan(0);
    // Blocked or missed damage removes nothing, so it raises nothing.
    const n = soulSkeletons(scene, necro).length;
    necro.soulHp = 0;
    scene.abilities!.hitFighter(necro.name, 'nobody', K.a1.payload, { x: 1, y: 0 });
    expect(soulSkeletons(scene, necro)).toHaveLength(n);
    // The ultimate's own cap is untouched by them.
    const ult = K.ult.delivery;
    if (ult.type !== 'summon') throw new Error('summon');
    expect(scene.abilities!.summonRoom(necro, ult)).toBe(ult.maxAlive);
    // They crumble after 8 s.
    run(10.5);
    expect(soulSkeletons(scene, necro)).toHaveLength(0);
    scenes.clear();
  }, 60_000);

  /** Puts Necro's symbol under the foe, as the cast does. */
  const openSeal = (scene: FightArenaScene) => {
    const necro = scene.playerFighter;
    const foe = scene.dummyFighter;
    const d = K.a5!.delivery;
    if (d.type !== 'soulSeal') throw new Error('soulSeal');
    scene.abilities!.world.seals.open(necro.name, K.a5!, d, { x: foe.x, y: foe.y }, foe.name, scene.abilities!);
    return { necro, foe, seals: scene.abilities!.world.seals };
  };

  it('Soul Tether: a symbol under the foe links after 1 second inside; 80% of all Necro takes is taken from the foe too', async () => {
    const { scene, scenes, run } = await setup({ x: 13, y: 13 }, { x: 18, y: 13 });
    const { necro, foe, seals } = openSeal(scene);
    run(0.8);
    expect(seals.list[0]?.phase).toBe('charge');
    const unlinked = foe.combatant.hp;
    necro.combatant.takeUnguardedDamage(50); // before it is charged nothing comes back
    run(0.4);
    expect(seals.list[0]?.phase).toBe('link');
    expect(foe.combatant.hp).toBe(unlinked); // the link itself does no damage
    const [n0, f0] = [necro.combatant.hp, foe.combatant.hp];
    necro.combatant.takeUnguardedDamage(100); // any source, not only the bound foe
    run(0.05);
    expect(f0 - foe.combatant.hp).toBeCloseTo(80, 5);
    expect(necro.combatant.hp).toBe(n0 - 100);
    // The reflected damage is never itself answered, so two links could not feed each other.
    expect(foe.combatant.linkableLoss).toBeLessThan(foe.combatant.healthLost);
    run(5);
    const f1 = foe.combatant.hp;
    necro.combatant.takeUnguardedDamage(100);
    run(0.05);
    expect(foe.combatant.hp).toBe(f1);
    scenes.clear();
  }, 60_000);

  it('Soul Tether: stepping out before the second is up breaks it for good, even on stepping back', async () => {
    const { scene, scenes, run } = await setup({ x: 13, y: 13 }, { x: 18, y: 13 });
    const { necro, foe, seals } = openSeal(scene);
    const home = { x: foe.x, y: foe.y };
    run(0.5);
    foe.body!.setTranslation({ x: home.x + 4, y: home.y }, true);
    run(0.1);
    foe.body!.setTranslation(home, true);
    run(1.5);
    expect(seals.list.some((s) => s.phase === 'link')).toBe(false);
    const f0 = foe.combatant.hp;
    necro.combatant.takeUnguardedDamage(100);
    run(0.05);
    expect(foe.combatant.hp).toBe(f0);
    scenes.clear();
  }, 60_000);

  it('Necro has no healing anywhere in his kit', () => {
    for (const d of [K.a1, K.a2, K.a3, K.a4, K.a5!, K.ult]) {
      const p = d.payload as unknown as Record<string, unknown>;
      expect(p.lifesteal).toBeUndefined();
      expect(p.absorb).toBeUndefined();
      expect(p.heal).toBeUndefined();
    }
  });

  it('Skeletal Brute: two armoured skeletons with swords and shields fight for exactly 8 seconds, never more than two, and can be killed', async () => {
    const d = K.a4.delivery;
    if (d.type !== 'summon') throw new Error('summon');
    expect(d.count).toBe(2);
    expect(d.lifeS).toBe(8);
    expect(d.maxAlive).toBe(2);
    const { scene, scenes, run, runUntil, cast } = await setup({ x: 13, y: 13 }, { x: 17, y: 13 });
    const necro = scene.playerFighter;
    necro.combatant.stamina = 100;
    const list = () =>
      (
        scene as unknown as {
          summons: {
            list: {
              summon: { owner: unknown } | null;
              combatant: { isKo: boolean; hp: number };
              def: { id: string; effects: { held?: string } };
            }[];
          };
        }
      ).summons.list.filter((m) => m.summon?.owner === necro && !m.combatant.isKo);
    cast('a4');
    runUntil(() => list().length > 0, 2);
    expect(list()).toHaveLength(2);
    expect(list()[0]!.def.id).toBe('skeleton-brute');
    expect(list()[0]!.def.effects.held).toBe('shield-sword'); // sword and shield
    const t0 = (scene as unknown as { simTimeS: number }).simTimeS;
    // They fight: the dummy is hurt.
    runUntil(() => scene.dummy.hp < 1000, 5);
    expect(scene.dummy.hp).toBeLessThan(1000);
    // No third and fourth: another cast is refused while two stand.
    expect(scene.abilities!.tryCast(necro, 'a4')).not.toBeNull();
    runUntil(() => list().length === 0, 10);
    expect(list()).toHaveLength(0);
    expect((scene as unknown as { simTimeS: number }).simTimeS - t0).toBeGreaterThan(7.2); // about 8 s after they rose, not before
    expect((scene as unknown as { simTimeS: number }).simTimeS - t0).toBeLessThan(9.2);
    void run;
    scenes.clear();
  }, 60_000);

  it('Death Eruption: bursts up under the target at range, hurting and trapping it in place', async () => {
    const { scene, scenes, run, runUntil, cast } = await setup({ x: 13, y: 13 }, { x: 18, y: 13 });
    cast('a2');
    run(K.a2.castS);
    const t = scene.abilities!.world.telegraphs[0]!;
    expect(Math.hypot(t.x - 18, t.y - 13)).toBeLessThan(0.8); // under the dummy, not around Necro
    runUntil(() => scene.dummy.hp < 1000, 2);
    expect(scene.dummy.hp).toBeLessThan(1000);
    expect(scene.dummy.state).toBe('stunned'); // trapped
    scenes.clear();
  });

  it('Soul Drain blinds for 3 s: a blinded fighter cannot find its target or attack, then sees again', async () => {
    const { scene, scenes, run, runUntil, cast } = await setup({ x: 13, y: 13 }, { x: 18, y: 13 });
    cast('a1');
    runUntil(() => scene.dummyFighter.combatant.blinded, 3);
    scene.dummyAttacks = true;
    scene.playerFighter.placeAt({ x: 17.2, y: 13 }); // right in its jab's reach
    const hp = scene.player.hp;
    run(2.4);
    expect(scene.player.hp).toBe(hp); // it never swung at him while blind
    runUntil(() => !scene.dummyFighter.combatant.blinded, 2);
    expect(scene.dummyFighter.combatant.blinded).toBe(false);
    scenes.clear();
  });

  // Curse of Decay (owner, 12/11/2026, SUP-25): replaced Teleport on F.
  it('Curse of Decay: a bolt that, on a hit, cuts the target damage by 30% and its defence by 20% for 6 s', async () => {
    const { scene, scenes, run, runUntil, cast } = await setup({ x: 13, y: 13 }, { x: 18, y: 13 });
    expect(scene.pointAimState).toBeNull();
    cast('a3');
    runUntil(() => scene.dummyFighter.combatant.decayLeftS > 0, 3);
    const foe = scene.dummyFighter.combatant;
    expect(foe.decayLeftS).toBeGreaterThan(5.5);
    expect(foe.attackFactor).toBeCloseTo(0.7, 6);
    expect(foe.defenceFactor).toBeCloseTo(0.8, 6);
    expect(scene.playerFighter.caster!.cooldown('a3')).toBeGreaterThan(K.a3.cooldownS - 2);
    // Its blows on Necro land 30% lighter.
    scene.dummyAttacks = true;
    scene.playerFighter.placeAt({ x: 17.2, y: 13 });
    const hp = scene.player.hp;
    runUntil(() => scene.player.hp < hp, 3);
    const cursedBlow = hp - scene.player.hp;
    // The curse runs out: the rot flakes away (its own effect and sound), and it is back to normal.
    scene.dummyAttacks = false;
    scene.abilities!.recentFx.length = 0;
    runUntil(() => foe.decayLeftS === 0, 7);
    run(STEP * 2);
    expect(scene.abilities!.recentFx.some((e) => e.vfx === 'decay-fade' && e.sfx === 'decay-fade')).toBe(true);
    expect(foe.attackFactor).toBe(1);
    expect(foe.defenceFactor).toBe(1);
    scene.playerFighter.combatant.hp = 1000;
    scene.dummyAttacks = true;
    const hp2 = scene.player.hp;
    runUntil(() => scene.player.hp < hp2, 3);
    const normalBlow = hp2 - scene.player.hp;
    expect(cursedBlow).toBeLessThan(normalBlow);
    expect(cursedBlow / normalBlow).toBeCloseTo(0.7, 1);
    scenes.clear();
  });

  it('Curse of Decay: a miss does nothing to anyone', async () => {
    const { scene, scenes, run, cast } = await setup({ x: 13, y: 13 }, { x: 13, y: 3 });
    scene.playerFighter.faceToward(1, 0);
    cast('a3'); // nobody in front: it flies off and misses
    run(2);
    expect(scene.dummyFighter.combatant.decayLeftS).toBe(0);
    expect(scene.dummyFighter.combatant.attackFactor).toBe(1);
    scenes.clear();
  });

  it('Ultimate Undead Army: six skeletons rise in front of the enemy, well apart, and last 20 s (owner, 26/12/2026) unless destroyed first', async () => {
    const { scene, scenes, run, runUntil, cast } = await setup({ x: 8, y: 13 }, { x: 18, y: 13 });
    scene.dummyFighter.faceToward(-1, 0); // the enemy looks toward Necro
    scene.playerFighter.caster!.fillMeter();
    cast('ult');
    runUntil(() => scene.summonStates.length > 0, 3);
    const army = K.ult.delivery as unknown as { count: number; lifeS: number }; // six for 20 s in the base data; a Public Save may retune them
    expect(scene.summonStates).toHaveLength(army.count);
    for (const s of scene.summonStates) {
      // In front of it (owner, 13/11/2026): on the side it faces, never behind or round it...
      expect(s.x).toBeLessThan(18); // on Necro's side of the enemy (more skeletons fan out wider, so the old 1 m margin no longer holds)
      // ...a few steps off, some nearer and some farther.
      const d = Math.hypot(s.x - 18, s.y - 13);
      expect(d).toBeGreaterThan(1.8);
      expect(d).toBeLessThan(6);
      for (const o of scene.summonStates)
        if (o.name !== s.name) expect(Math.hypot(o.x - s.x, o.y - s.y)).toBeGreaterThan(2.1);
      expect(s.team).toBe('player');
      expect(scene.physics!.isFree({ x: s.x, y: s.y }, 0.2)).toBe(true);
    }
    for (const s of scene.summonStates) expect(s.leftS).toBeGreaterThan(army.lifeS - 1);
    scene.respawnDummy({ x: 28, y: 18 }); // out of the way, so they are not fighting
    // Destroyed early: one falls and crumbles away.
    const victim = scene.summonStates[0]!.name;
    const f = (
      scene as unknown as { summons: { list: { name: string; combatant: { expire(): void } }[] } }
    ).summons.list.find((m) => m.name === victim)!;
    f.combatant.expire();
    runUntil(() => scene.summonStates.length === army.count - 1, 3);
    expect(scene.summonStates).toHaveLength(army.count - 1);
    // Time's up: the rest crumble on their own.
    run(army.lifeS + 0.5);
    expect(scene.summonStates.every((s) => s.ko)).toBe(true);
    run(4); // and crumble away
    expect(scene.summonStates).toHaveLength(0);
    scenes.clear();
  }, 30_000); // a heavy scene: on a loaded CI runner it needs more than the 5 s default

  it('a minion whose time runs out fades away without ever falling (not a KO); one knocked out first plays the KO fall (owner 11/12/2026)', async () => {
    const { scene, scenes, run, runUntil, cast } = await setup({ x: 8, y: 13 }, { x: 18, y: 13 });
    scene.dummyFighter.faceToward(-1, 0);
    scene.playerFighter.caster!.fillMeter();
    cast('ult');
    runUntil(() => scene.summonStates.length > 0, 3);
    scene.respawnDummy({ x: 28, y: 18 });
    type Minion = {
      name: string;
      combatant: import('../../../src/combat/combatant').Combatant;
      view?: { root: { alpha: number } };
    };
    const list = (scene as unknown as { summons: { list: Minion[] } }).summons.list;
    // One is knocked out by damage: it plays the KO fall.
    const slain = list[0]!;
    slain.combatant.takeUnguardedDamage(99999);
    run(0.3);
    expect(slain.combatant.isKo).toBe(true);
    expect(slain.combatant.expired).toBe(false);
    expect(slain.combatant.state).toBe('ko');
    // The rest run out their time (20 s in the base data): they fade, never enter the KO state, and cannot act or attack while they go.
    const others = list.filter((m) => m !== slain);
    run((K.ult.delivery as unknown as { lifeS: number }).lifeS + 0.2);
    for (const m of others) {
      expect(m.combatant.isKo).toBe(true);
      expect(m.combatant.expired).toBe(true);
      expect(m.combatant.state).not.toBe('ko');
      expect(m.combatant.canAct).toBe(false);
    }
    run(1.2);
    expect(scene.summonStates.every((m) => !others.some((o) => o.name === m.name))).toBe(true); // gone within a second of expiring
    scenes.clear();
  }, 30_000); // a long deterministic sim: a slow CI runner needs more than the 5 s default (the assertions are unchanged)
});
