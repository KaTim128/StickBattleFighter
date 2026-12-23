import { describe, expect, it } from 'vitest';
import { AbilityCaster } from '../../../src/abilities/ability-caster';
import { ABILITY_KITS } from '../../../src/abilities/kits';

/** Owner, 23/12/2026: a switch so the ultimate and abilities can be used at once, with no charge or cooldown. */
describe('No cooldowns', () => {
  const ready = { canAct: true, stamina: 100, airborne: false };
  const kit = Object.values(ABILITY_KITS)[0]!;
  const finish = (c: AbilityCaster) => {
    for (let i = 0; i < 600; i++) c.update(1 / 60);
  };

  it('has the ultimate charged at once and again as soon as it ends', () => {
    const c = new AbilityCaster(kit);
    expect(c.check('ult', ready)).toBe('meter');
    c.setFree(true);
    expect(c.check('ult', ready)).toBeNull();
    c.start('ult');
    expect(c.check('ult', ready)).toBe('busy');
    finish(c);
    expect(c.check('ult', ready)).toBeNull();
    c.start('a1');
    finish(c);
    expect(c.cooldown('a1')).toBe(0);
  });

  it('brings the waits back when switched off', () => {
    const c = new AbilityCaster(kit);
    c.setFree(true);
    c.setFree(false);
    c.start('a1');
    c.update(c.def('a1').castS + c.def('a1').recoveryS);
    c.update(1 / 60);
    expect(c.cooldown('a1')).toBeGreaterThan(0);
  });
});
