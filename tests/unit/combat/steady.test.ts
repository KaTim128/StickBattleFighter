import { describe, expect, it } from 'vitest';
import { tuneZombie } from '../../../src/app/scenes/scene-horde';
import { loadCharacter } from '../../../src/characters/load';
import { Combatant } from '../../../src/combat/combatant';
import { HORDE_TUNING } from '../../../src/modes/survival/waves';

/** Owner (22/12/2026): Expert zombies resist knockdown, stun and repeated knockback, without being immune. */
describe('Expert zombie steadiness', () => {
  const zombie = (difficulty: 'normal' | 'expert') =>
    new Combatant(tuneZombie(loadCharacter('zombie-walker').def, HORDE_TUNING[difficulty]!).stats);
  const heavy = { baseDamage: 10, attackerPower: 1, heavy: true, fromFront: true, critRoll: 1 };
  const wait = (c: Combatant, s: number) => {
    for (let i = 0; i < Math.round(s * 60); i++) c.update(1 / 60);
  };

  it('can be floored once, then not again until the gap has passed', () => {
    const c = zombie('expert');
    c.receive(heavy);
    expect(c.state).toBe('knockdown');
    wait(c, 3);
    c.receive(heavy);
    expect(c.state).toBe('stunned');
    wait(c, 4);
    c.receive(heavy);
    expect(c.state).toBe('knockdown');
  });

  it('is stunned for much less time and pushed much less, but still is', () => {
    const tough = zombie('expert');
    const plain = zombie('normal');
    tough.stun(1);
    plain.stun(1);
    wait(tough, 0.5);
    wait(plain, 0.5);
    expect(plain.state).toBe('stunned');
    expect(tough.state).toBe('free');
    const push = (c: Combatant) => c.receive({ ...heavy, heavy: false }).knockbackScale;
    expect(push(tough)).toBeGreaterThan(0);
    expect(push(tough)).toBeLessThan(push(plain) * 0.5);
  });
});
