import { describe, expect, it } from 'vitest';
import { changeTarget } from '../../../src/admin/change-jump';

const row = (key: string, kind: 'fighter' | 'setting' = 'fighter') => ({ key, kind });

describe('where a recorded change lives', () => {
  it('maps each fighter category to the field the fighter panel shows', () => {
    expect(changeTarget(row('titan|stats||maxHp'))).toEqual({
      kind: 'fighter',
      fighter: 'titan',
      fieldKey: 'stats:maxHp',
    });
    expect(changeTarget(row('titan|abilities|a1|payload.damage'))).toEqual({
      kind: 'fighter',
      fighter: 'titan',
      fieldKey: 'ab:a1:payload.damage',
      slot: 'a1',
    });
    expect(changeTarget(row('titan|moves|jab|damage'))?.kind).toBe('fighter');
    expect((changeTarget(row('titan|moves|jab|damage')) as { fieldKey: string }).fieldKey).toBe('move:jab:damage');
    expect((changeTarget(row('titan|ai||reactionS')) as { fieldKey: string }).fieldKey).toBe('ai:reactionS');
    expect((changeTarget(row('titan|brain||aggression')) as { fieldKey: string }).fieldKey).toBe('brain:aggression');
    expect((changeTarget(row('titan|definition||capabilities.canJump')) as { fieldKey: string }).fieldKey).toBe(
      'def:capabilities.canJump',
    );
  });
  it('maps a game setting to its id', () => {
    expect(changeTarget(row('|setting||clash.mashS', 'setting'))).toEqual({
      kind: 'setting',
      settingId: 'clash.mashS',
    });
  });
  it('gives up (no button) rather than guess when the key is incomplete', () => {
    expect(changeTarget(row('titan|abilities||x'))).toBeNull();
    expect(changeTarget(row('titan|stats|'))).toBeNull();
    expect(changeTarget(row('titan|nonsense|a|b'))).toBeNull();
  });
});
