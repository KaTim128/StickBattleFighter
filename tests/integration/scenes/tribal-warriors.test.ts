import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { SceneManager } from '../../../src/core/scene';
import { KAHROK_KIT } from '../../../src/data/abilities/kahrok';
import type { ArenaLayout } from '../../../src/data/arenas/arena-layout';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

/** Kahrok's Tribal Spear Warriors (TD-392). */
const STEP = 1 / 60;
const move = KAHROK_KIT.a5!;
if (move.delivery.type !== 'summon' || !move.delivery.spear) throw new Error('the fifth ability calls the warriors');
const spec = move.delivery;

async function setup({ gap = 5, opponent = 'training-dummy', fightBack = true } = {}) {
  const intents = new PlayerIntents();
  const arena: ArenaLayout = {
    ...TRAINING_YARD,
    props: [],
    playerStart: { x: 9, y: 13 },
    dummyStart: { x: 9 + gap, y: 13 },
  };
  const scene = new FightArenaScene(arena, new Container(), intents, () => ({ width: 1280, height: 720 }), false, {
    player: 'kahrok',
    opponent,
    fightBack,
    loadouts: { player: { equipped: ['sharpBoomerang', 'tribalSpearWarriors', 'spearThrow', 'heavyClub'] } },
  });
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
  const call = () => {
    intents.pressAbility('a2');
    run(1);
  };
  const warriors = () => scene.summonStates.filter((s) => s.character.startsWith('tribal-warrior'));
  const lost = () => foe.combatant.stats.maxHp - foe.combatant.hp;
  return { intents, scene, run, me, foe, call, warriors, lost };
}

describe('Tribal Spear Warriors (TD-392)', { timeout: 40_000 }, () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('replaces the side dodge as the fifth ability', () => {
    expect(move.id).toBe('tribalSpearWarriors');
    expect(Object.values(KAHROK_KIT).some((d) => (d as { id?: string }).id === 'acupunctureStep')).toBe(false);
  });

  it('calls two different small warriors, one on each side, on his team', async () => {
    const t = await setup({ gap: 9 });
    t.call();
    const two = t.warriors();
    expect(two.map((w) => w.character).sort()).toEqual(['tribal-warrior', 'tribal-warrior-ochre']);
    expect(two.every((w) => w.team === t.me.team)).toBe(true);
    expect(Math.hypot(two[0]!.x - two[1]!.x, two[0]!.y - two[1]!.y)).toBeGreaterThan(1);
  });

  it('closes on the opponent from two sides, never standing in one another, and hurts it lightly', async () => {
    const t = await setup({ gap: 6 });
    t.call();
    let nearest = Number.POSITIVE_INFINITY;
    let worstBlow = 0;
    let hp = t.foe.combatant.hp;
    let floored = false;
    for (let i = 0; i < 7 / STEP; i++) {
      t.run(STEP);
      const [a, b] = t.warriors();
      if (i > 2 / STEP) nearest = Math.min(nearest, Math.hypot(a!.x - b!.x, a!.y - b!.y));
      worstBlow = Math.max(worstBlow, hp - t.foe.combatant.hp);
      hp = t.foe.combatant.hp;
      floored ||= t.foe.combatant.state === 'knockdown' || t.foe.combatant.state === 'stunned';
    }
    expect(t.lost()).toBeGreaterThan(20);
    // One thrust, one blow: never two damage registrations at once from a warrior.
    expect(worstBlow).toBeLessThanOrEqual(16);
    expect(floored).toBe(false);
    expect(nearest).toBeGreaterThan(0.4);
    expect(t.me.combatant.hp).toBe(t.me.combatant.stats.maxHp);
  });

  it('rests between pokes', async () => {
    const t = await setup({ gap: 6 });
    t.call();
    t.run(11);
    // Two warriors, at most one poke each per rest.
    const rest = spec.spear!.restS * 0.85;
    expect(t.lost()).toBeLessThanOrEqual(2 * Math.ceil(11 / rest) * 9);
  });

  it('shoves only now and then', async () => {
    const t = await setup({ gap: 6 });
    let nudges = 0;
    const world = t.scene as unknown as {
      summons: { poked(f: unknown, o: unknown): void; list: { summon: { push?: unknown } }[] };
    };
    let pokes = 0;
    const poked = world.summons.poked.bind(world.summons);
    world.summons.poked = (f, o) => {
      pokes++;
      poked(f, o);
      if ((f as { summon: { push?: unknown } }).summon.push) nudges++;
    };
    t.call();
    t.run(11);
    expect(pokes).toBeGreaterThan(5);
    expect(nudges).toBeLessThan(pokes * 0.6);
  });

  // Regression (owner, 24/12/2026): the nudge re-added its whole speed every step, so a "small shove" launched the target across the arena.
  it('a nudge moves the opponent a small step, not across the arena', async () => {
    const t = await setup({ gap: 8, fightBack: false });
    t.call();
    const world = t.scene as unknown as { summons: { list: { summon: { push?: unknown; spear?: unknown } }[] } };
    const warrior = world.summons.list[0]!;
    // Nothing else moves the target: no AI, and their own pokes never nudge.
    for (const w of world.summons.list) w.summon.spear = { ...spec.spear!, shoveChance: 0 };
    const x = t.foe.x;
    const y = t.foe.y;
    warrior.summon.push = { targetId: t.foe.name, x: spec.spear!.shoveMps, y: 0, leftS: spec.spear!.shoveS };
    t.run(1);
    const moved = Math.hypot(t.foe.x - x, t.foe.y - y);
    expect(moved).toBeGreaterThan(0.2);
    expect(moved).toBeLessThan(0.8);
  });

  it('leaves when its time is up with nothing left behind', async () => {
    const t = await setup({ gap: 8 });
    t.call();
    // The time in force, which the owner may publish over the kit's own (15 s on 24/12/2026). The test's loadout puts the move on button 2.
    const lifeS = (t.me.caster!.def('a2').delivery as { lifeS: number }).lifeS;
    t.run(lifeS - 1);
    expect(t.warriors()).toHaveLength(2);
    t.run(3);
    expect(t.warriors()).toHaveLength(0);
    const fighters = (t.scene as unknown as { fighters: readonly unknown[] }).fighters;
    expect(fighters).toHaveLength(2);
  });

  it('goes at once when Kahrok falls', async () => {
    const t = await setup({ gap: 8 });
    t.call();
    t.me.combatant.takeUnguardedDamage(99999);
    t.run(STEP * 2);
    expect(t.warriors()).toHaveLength(0);
  });

  it('can be knocked out, and his own team is never its mark', async () => {
    const t = await setup({ gap: 8 });
    t.call();
    const list = (
      t.scene as unknown as {
        summons: { list: { combatant: { takeUnguardedDamage(n: number): void }; summon: { markId?: string } }[] };
      }
    ).summons.list;
    t.run(1);
    for (const w of list) expect(w.summon.markId).toBe(t.foe.name);
    list[0]!.combatant.takeUnguardedDamage(500);
    t.run(3);
    expect(t.warriors()).toHaveLength(1);
  });

  it.each(['gutrot', 'bohemeth', 'quarrion', 'riftwalker'])(
    'runs against %s without error',
    { timeout: 40_000 },
    async (opponent) => {
      const t = await setup({ gap: 5, opponent });
      t.call();
      t.run(13);
      // Any still listed is one that was knocked out late and is finishing its fall.
      expect(t.warriors().filter((w) => !w.ko)).toHaveLength(0);
      t.run(5);
      expect(t.warriors()).toHaveLength(0);
    },
  );
});
