import { describe, expect, it } from 'vitest';
import { ABILITY_KITS } from '../../../src/abilities/kits';
import { abilityRows, filterAbilities, filterFighters } from '../../../src/admin/directory';

const fighters = [
  { id: 'aerion', name: 'Aerion', role: 'Skirmisher', kit: ABILITY_KITS['aerion-kit'] ?? null },
  { id: 'rawa', name: 'Rawa', kit: ABILITY_KITS['rawa-kit'] ?? null },
  { id: 'dummy', name: 'Training Dummy', kit: null },
];
const rows = abilityRows(fighters);

describe('ability directory (owner, 13/12/2026)', () => {
  it('lists every ability and ultimate of every fighter with its status', () => {
    expect(rows.length).toBeGreaterThanOrEqual(10);
    expect(rows.some((r) => r.fighterId === 'aerion' && r.kind === 'ultimate' && r.slot === 'ult')).toBe(true);
    expect(rows.every((r) => r.name.length > 0 && r.cooldownS >= 0)).toBe(true);
    expect(rows.some((r) => r.fighterId === 'dummy')).toBe(false);
    for (const r of rows) {
      expect(typeof r.carriesOn).toBe('boolean');
      expect(typeof r.knocksDown).toBe('boolean');
    }
  });

  it('finds an ability by name, filters by fighter and by kind', () => {
    const one = rows.find((r) => r.fighterId === 'rawa' && r.kind === 'ability')!;
    expect(filterAbilities(rows, { query: one.name, fighter: '', kind: 'all' }).map((r) => r.name)).toContain(one.name);
    const aerion = filterAbilities(rows, { query: '', fighter: 'aerion', kind: 'all' });
    expect(aerion.length).toBeGreaterThan(3);
    expect(aerion.every((r) => r.fighterId === 'aerion')).toBe(true);
    const ults = filterAbilities(rows, { query: '', fighter: '', kind: 'ultimate' });
    expect(ults.map((r) => r.fighterId).sort()).toEqual(['aerion', 'rawa']);
  });

  it('every word must match, whatever the case', () => {
    expect(filterAbilities(rows, { query: 'RAWA zzzz', fighter: '', kind: 'all' })).toHaveLength(0);
    expect(
      filterAbilities(rows, { query: 'rawa ult', fighter: '', kind: 'all' }).every((r) => r.fighterId === 'rawa'),
    ).toBe(true);
  });

  it('finds a fighter by name, id or role', () => {
    expect(filterFighters(fighters, 'skirm').map((f) => f.id)).toEqual(['aerion']);
    expect(filterFighters(fighters, 'dummy').map((f) => f.id)).toEqual(['dummy']);
    expect(filterFighters(fighters, '')).toHaveLength(3);
    expect(filterFighters(fighters, 'nobody')).toHaveLength(0);
  });
});
