import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import type { Loadout } from '../../../src/abilities/loadout';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { kitWithOverrides } from '../../../src/characters/overrides';
import { SceneManager } from '../../../src/core/scene';
import { PUNCTURE_KIT } from '../../../src/data/abilities/puncture';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

/** Dr. Puncture stays on the move (owner, 22/12/2026): darting abilities (Nerve Pin is a thrown needle since 24/12/2026), and an ultimate that sharpens his dodge and his blows (set damage, owner 23/12/2026). */
const STEP = 1 / 60;

async function setup(gapM: number, loadout?: Loadout) {
  const scene = new FightArenaScene(
    { ...TRAINING_YARD, playerStart: { x: 13, y: 13 }, dummyStart: { x: 13 + gapM, y: 13 } },
    new Container(),
    new PlayerIntents(),
    () => ({ width: 1280, height: 720 }),
    false,
    { player: 'puncture', opponent: 'inferno', fightBack: false, loadouts: loadout && { player: loadout } },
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
  me.faceToward(foe.x - me.x, foe.y - me.y);
  me.combatant.stamina = 100;
  return { scene, scenes, run, me, foe };
}

describe('Dr. Puncture on the move', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  for (const [name, slot] of [
    [PUNCTURE_KIT.a2.name, 'a2'],
    [PUNCTURE_KIT.a3.name, 'a3'],
  ] as const)
    it(`${name} dashes in on a curve, strikes and is over in under three quarters of a second`, async () => {
      const t = await setup(2);
      const from = t.me.x;
      const hp = t.foe.combatant.hp;
      t.scene.abilities!.tryCast(t.me, slot);
      let bow = 0;
      for (let i = 0; i < 45; i++) {
        t.run(STEP);
        // He sets off to one side of the straight line (furniture may hold the body, so the heading is what is read).
        bow = Math.max(bow, Math.abs(t.me.driveVelocity?.y ?? 0));
      }
      expect(t.me.x - from).toBeGreaterThan(0.4);
      expect(bow).toBeGreaterThan(3);
      expect(t.foe.combatant.hp).toBeLessThan(hp);
      expect(t.me.caster!.cast).toBeNull();
      t.scenes.clear();
    }, 60_000);

  /** What one blow takes off the dummy: a fresh fight each time, so the dice fall the same way. */
  const blow = async (heavy: boolean, casts: number, waitS = 0) => {
    const t = await setup(0.8);
    for (let i = 0; i < casts; i++)
      t.scene.abilities!.buff('player', PUNCTURE_KIT.a4.delivery as never, 'adrenalinePoint');
    if (waitS) {
      t.run(waitS);
      t.me.faceToward(t.foe.x - t.me.x, t.foe.y - t.me.y);
    }
    const hp = t.foe.combatant.hp;
    const state = { airborne: false, falling: false, forward: false };
    if (heavy) t.me.combo.pressHeavy(state);
    else t.me.combo.press(state);
    let dealt = 0;
    for (let i = 0; i < 90 && dealt === 0; i++) {
      t.run(STEP);
      dealt = hp - t.foe.combatant.hp;
    }
    t.scenes.clear();
    return dealt;
  };

  it('under Iron Pulse a heavy does 80 and a tap 24, in place of 60 and 14, never stacking', async () => {
    const heavy = await blow(true, 0);
    const tap = await blow(false, 0);
    // Health comes off in whole points, so the scaled figures are compared to within one.
    const near = (got: number, want: number) => expect(Math.abs(got - want)).toBeLessThanOrEqual(2);
    near(await blow(true, 1), (heavy * 80) / 60);
    near(await blow(false, 1), (tap * 24) / 14);
    near(await blow(true, 3), (heavy * 80) / 60);
  }, 60_000);

  it('the ordinary damage is back once it runs out', async () => {
    expect(await blow(true, 1, 7)).toBe(await blow(true, 0, 7));
  }, 60_000);

  it('Iron Pulse speeds the dodge for six seconds', async () => {
    const t = await setup(2);
    const plain = t.me.combatant.dodgeCooldownTotalS;
    t.scene.abilities!.buff('player', PUNCTURE_KIT.a4.delivery as never, 'adrenalinePoint');
    t.run(0.1);
    expect(plain / t.me.combatant.dodgeCooldownTotalS).toBeCloseTo(1.2, 5);
    t.run(7);
    expect(t.me.combatant.dodgeCooldownTotalS).toBeCloseTo(plain, 5);
    t.scenes.clear();
  }, 60_000);

  it('Iron Pulse clears what ails him and lets no debuff take hold until it ends (owner, 26/12/2026)', async () => {
    const t = await setup(2);
    const { combatant: me, caster } = t.me;
    const ail = () => {
      me.stun(2);
      me.paralyse(2);
      me.slow(5, 0.5);
      me.poison(3);
      me.bleed(4);
      me.ignite(4, 5);
      me.blind(5);
      me.mute(5);
      me.trapLegs(5, true);
      me.bind(5);
      me.decay(5, 0.7, 0.8);
      me.shroud({ blackS: 1, durationS: 5 });
      return [caster!.sealAbilities(5), caster!.taxCooldowns(1.4), caster!.lock('a1', 5)];
    };
    expect(ail()).toEqual([true, true, true]);
    expect(me.status.active.length).toBeGreaterThan(8);
    t.scene.abilities!.buff('player', PUNCTURE_KIT.a4.delivery as never, 'adrenalinePoint');
    t.run(0.1);
    const free = () => {
      expect(me.status.active).toEqual([]);
      expect(me.stunLeftS).toBe(0);
      expect(caster!.sealedLeftS).toBe(0);
      expect(caster!.cooldownTax).toBe(1);
    };
    free();
    expect(ail()).toEqual([false, false, false]);
    free();
    // Blows still count: he is not invulnerable.
    const hp = me.hp;
    me.receive({ baseDamage: 40, attackerPower: 1, heavy: false, fromFront: true, critRoll: 1 });
    expect(me.hp).toBeLessThan(hp);
    t.run(7);
    me.slow(5, 0.5);
    expect(me.slowed).toBe(true);
    t.scenes.clear();
  }, 60_000);

  it('texts saved for how Nerve Pin used to work are not shown; a new one is', () => {
    const old = PUNCTURE_KIT.a1.retiredDescriptions![0]!;
    const kit = (description: string) =>
      kitWithOverrides('puncture', PUNCTURE_KIT, { puncture: { abilities: { a1: { description } } } });
    expect(kit(old).a1.description).toContain('Flicks a long needle');
    expect(kit('My own words').a1.description).toBe('My own words');
  });
});
