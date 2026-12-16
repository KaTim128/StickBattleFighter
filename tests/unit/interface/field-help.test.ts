import { describe, expect, it } from 'vitest';
import { AI_FIELDS, BRAIN_FIELDS } from '../../../src/config/field-tables';
import { helpForField } from '../../../src/interface/field-help';

describe('Guide notes for fighter settings', () => {
  it.each([
    ['stats:maxHp', 'Max HP'],
    ['stats:power', 'Power'],
    ['ab:a1:payload.damage', 'Damage'],
    ['ab:a1:payload.knockbackMps', 'Knockback (m/s)'],
    ['ab:a1:castS', 'Wind-up (s)'],
    ['ab:a1:cooldownS', 'Cooldown (s)'],
    ['ab:a1:survivesKnockdown', 'Allow'],
    ['move:jab:startupS', 'Wind-up (s)'],
    ['ab:a2:delivery.telegraphS', 'Warning'],
  ])('%s has a note', (key, label) => {
    const note = helpForField(key, label);
    expect(note).toBeTruthy();
    expect(note).not.toMatch(/payload|hitbox/i);
  });
  it('falls back on the unit in the name for settings with no note of their own', () => {
    expect(helpForField('ab:a3:delivery.fooS', 'Foo (s)')).toMatch(/seconds/);
    expect(helpForField('ab:a3:delivery.fooM', 'Foo (m)')).toMatch(/metres/);
    expect(helpForField('ab:a3:delivery.fooFactor', 'Foo')).toMatch(/multiplier/);
    expect(helpForField('ab:a3:name', 'Name')).toBeNull();
  });
  it('every opponent-behaviour and brain setting explains itself, with its range and what raising or lowering does', () => {
    for (const [p, label] of AI_FIELDS) expect(helpForField(`ai:${p}`, label), p).toMatch(/higher|lower|more|less/i);
    for (const [p, label] of BRAIN_FIELDS) {
      const note = helpForField(`brain:${p}`, label);
      expect(note, p).toBeTruthy();
      expect(note, p).toMatch(/raise|higher|lower|closest|furthest|below|beyond/i);
    }
  });
});
