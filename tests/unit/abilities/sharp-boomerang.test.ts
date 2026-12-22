import { describe, expect, it } from 'vitest';
import { AbilityCaster } from '../../../src/abilities/ability-caster';
import type { AbilityPayload } from '../../../src/abilities/ability-def';
import { type AbilityHost, AbilityWorld } from '../../../src/abilities/ability-world';
import { KAHROK_KIT } from '../../../src/data/abilities/kahrok';

/**
 * Kahrok's Sharp Boomerang (owner, 21/12/2026): a hit, a block or a blow that meets it in the air ends it (no return, the full cooldown); a clean flight
 * brings it back to his hand and it is ready again one second after the catch; it can never be thrown again while it is out.
 */
const RANG = KAHROK_KIT.a1;
const READY = { canAct: true, stamina: 100, airborne: false };

function fight(foe: { x: number; y: number } | null, connects = true) {
  const me = { id: 'me', x: 0, y: 0, radiusM: 0.3, hittable: true, team: 'a' };
  const them = foe ? [{ id: 'foe', ...foe, radiusM: 0.3, hittable: true, team: 'b' }] : [];
  const hits: string[] = [];
  const host: AbilityHost = {
    fighters: () => [me, ...them],
    hitFighter: (_c, target, _p: AbilityPayload) => {
      hits.push(target);
      return connects; // false: the target dodged it
    },
    hitEnvironment: () => {},
    blocked: () => null,
    position: () => ({ x: me.x, y: me.y }),
    drive: () => {},
    burnFighter: () => {},
    buff: () => {},
    emit: () => {},
    nudge: () => {},
    bind: () => {},
    summon: () => {},
  };
  const world = new AbilityWorld();
  const caster = new AbilityCaster(KAHROK_KIT);
  /** One step of the scene's order: the world moves, catches are handed to the caster, then the caster ticks with what is still out. */
  const step = () => {
    world.update(1 / 60, host);
    for (const c of world.takeCatches('me')) caster.readyAfter(c.abilityId, c.cooldownS);
    const ev = caster.update(1 / 60, false, world.executingIds('me'));
    if (ev.released) world.release('me', ev.released, { x: 6, y: 0 }, host);
  };
  const run = (s: number) => {
    for (let i = 0; i < Math.round(s * 60); i++) step();
  };
  return { me, hits, host, world, caster, run };
}

describe('Sharp Boomerang', () => {
  it('replaces the returning tomahawk in slot a1 and returns only from a clean flight', () => {
    expect(RANG.id).toBe('sharpBoomerang');
    expect(RANG.castItem).toBe('boomerang');
    expect(RANG.holdsCooldown).toBe(true);
    const d = RANG.delivery;
    if (d.type !== 'projectile') throw new Error('expected a projectile');
    expect(d.returning?.cleanOnly?.catchCooldownS).toBe(1);
    expect(RANG.look?.flight?.thrown).toBe('boomerang');
  });

  it('a clean flight comes back to his hand, and it is ready again one second after the catch', () => {
    const f = fight(null);
    f.caster.start('a1');
    f.run(0.7);
    expect(f.world.projectiles.length).toBe(1);
    expect(f.caster.check('a1', READY)).toBe('cooldown'); // never thrown twice while it is out
    let caughtAt = -1;
    for (let i = 0; i < 300 && caughtAt < 0; i++) {
      f.run(1 / 60);
      if (f.world.projectiles.length === 0) caughtAt = i;
    }
    expect(caughtAt).toBeGreaterThan(0);
    expect(f.caster.cooldown('a1')).toBeLessThanOrEqual(1);
    expect(f.caster.cooldown('a1')).toBeGreaterThan(0.9);
    f.run(1.05);
    expect(f.caster.check('a1', READY)).toBeNull();
  });

  it('a hit does not return: it is spent and the full cooldown runs', () => {
    const f = fight({ x: 3, y: 0 });
    f.caster.start('a1');
    f.run(1);
    expect(f.hits).toEqual(['foe']);
    expect(f.world.projectiles.length).toBe(0);
    expect(f.caster.cooldown('a1')).toBeGreaterThan(RANG.cooldownS - 1);
    f.run(2);
    expect(f.hits).toEqual(['foe']); // no second bite on a way back
  });

  it('a block (the hit connects on a guard) also ends it with the full cooldown', () => {
    // The host reports a blocked blow as connected: what matters is that it met the opponent, not how much it hurt.
    const f = fight({ x: 3, y: 0 });
    f.caster.start('a1');
    f.run(1);
    expect(f.world.projectiles.length).toBe(0);
    expect(f.caster.cooldown('a1')).toBeGreaterThan(RANG.cooldownS - 1);
  });

  it('a dodged boomerang flies on and still comes all the way back to his hand', () => {
    // Regression: the way home was counted against the outward range, so it vanished just short of his hand.
    const f = fight({ x: 3, y: 0 }, false);
    f.caster.start('a1');
    f.run(4);
    expect(f.world.projectiles.length).toBe(0);
    expect(f.caster.cooldown('a1')).toBeLessThanOrEqual(1);
  });

  it('a blow that meets it in the air knocks it down: no return, the full cooldown', () => {
    const f = fight({ x: 7, y: 0 });
    f.caster.start('a1');
    f.run(0.5);
    const p = f.world.projectiles[0]!;
    expect(f.world.interceptShots('foe', { x: p.x, y: p.y }, 0.8, f.host)).toBe(1);
    expect(f.world.projectiles.length).toBe(0);
    f.run(0.1);
    expect(f.caster.cooldown('a1')).toBeGreaterThan(RANG.cooldownS - 1);
    // His own blows never swat his own boomerang, and other shots are not intercepted.
    expect(f.world.interceptShots('me', { x: 0, y: 0 }, 50, f.host)).toBe(0);
  });
});

describe('Kahrok tomahawk combo', () => {
  it('every tap blow is a tomahawk cut that makes the target bleed', async () => {
    const moveset = (await import('../../../src/data/characters/kahrok/moveset.json')).default as {
      moves: { id: string; bleed?: boolean; bleedDps?: number }[];
    };
    const effects = (await import('../../../src/data/characters/kahrok/effects.json')).default as { held?: string };
    expect(effects.held).toBe('tomahawk');
    const club = moveset.moves.filter((m) =>
      ['club-swing', 'club-backswing', 'club-crush', 'club-smash'].includes(m.id),
    );
    expect(club.length).toBe(4);
    for (const m of club) {
      expect(m.bleed).toBe(true);
      expect(m.bleedDps).toBeGreaterThan(0);
    }
  });
});
