import { describe, expect, it } from 'vitest';
import { findProblemField } from '../../../src/interface/problem-field';

const fields = [
  { key: 'stats:maxHp', label: 'Max health' },
  { key: 'stats:power', label: 'Power' },
  { key: 'ab:a1:cooldownS', label: 'Cooldown (s)' },
  { key: 'ab:a2:cooldownS', label: 'Cooldown (s)' },
  { key: 'ab:a2:buttonScale', label: 'Touch button size' },
];

/** Owner, 15/12/2026: a genuine validation error comes with a button to the field that caused it. */
describe('findProblemField', () => {
  it('finds a field by the label the message names', () => {
    expect(findProblemField('Max health must be between 1 and 5000.', fields)).toBe('stats:maxHp');
  });

  it('finds a field by the setting path the message names', () => {
    expect(findProblemField('stats.maxHp = 90000 is outside the allowed range 1–5000.', fields)).toBe('stats:maxHp');
  });

  it('picks the ability slot the message names', () => {
    expect(findProblemField('a2: cooldownS must be a number.', fields)).toBe('ab:a2:cooldownS');
    expect(findProblemField('a1: cooldownS must be a number.', fields)).toBe('ab:a1:cooldownS');
  });

  it('offers nothing for a message that names no field', () => {
    expect(findProblemField('At least 2 fighters must stay available to players.', fields)).toBeNull();
  });
});
