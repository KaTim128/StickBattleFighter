import { describe, expect, it } from 'vitest';
import { ABILITY_KITS } from '../../../src/abilities/kits';
import { buildSearchIndex, SEARCH_KINDS, searchEntries } from '../../../src/admin/dashboard-search';

const index = buildSearchIndex({
  fighters: [
    { id: 'aerion', name: 'Aerion', role: 'Skirmisher', kit: ABILITY_KITS['aerion-kit'] ?? null },
    { id: 'rawa', name: 'Rawa', kit: ABILITY_KITS['rawa-kit'] ?? null },
  ],
  modes: [{ id: 'parkour', title: 'Parkour Challenge', category: 'fun' }],
  arenas: [{ id: 'colosseum', name: 'Colosseum' }],
  settings: [
    { id: 'punchClash.mashS', label: 'Mashing time (s)', group: 'Punch Clash', category: 'combat' },
    { id: 'objects.lift', label: 'Lift speed', group: 'Objects', category: 'combat' },
  ],
});

describe('Admin Dashboard search', () => {
  it('covers every category the dashboard lists', () => {
    for (const [kind] of SEARCH_KINDS)
      expect(
        index.some((e) => e.kind === kind),
        kind,
      ).toBe(true);
  });

  it('finds an ability by name, a fighter by name and a mode by keyword', () => {
    expect(searchEntries(index, 'sky dive').some((e) => e.kind === 'ability' && e.subtitle.startsWith('Aerion'))).toBe(
      true,
    );
    expect(searchEntries(index, 'aerion')[0]?.title).toBe('Aerion');
    expect(searchEntries(index, 'race parkour')).toHaveLength(0);
    expect(searchEntries(index, 'parkour').map((e) => e.kind)).toContain('mode');
  });

  it('filters by kind, and ultimates are their own kind', () => {
    const ults = searchEntries(index, '', 'ultimate');
    expect(ults.length).toBe(2);
    expect(ults.every((e) => e.kind === 'ultimate')).toBe(true);
    expect(searchEntries(index, 'clash', 'combat').map((e) => e.title)).toEqual(['Mashing time (s)']);
  });

  it('every word must match, case does not matter, and a title match ranks first', () => {
    expect(searchEntries(index, 'AERION ultimate').every((e) => e.subtitle.includes('Aerion'))).toBe(true);
    const hits = searchEntries(index, 'rawa');
    expect(hits[0]?.title).toBe('Rawa');
  });

  it('the Allow Ability Activation While Knocked Down setting is found through the ability keywords', () => {
    expect(searchEntries(index, 'knocked down').some((e) => e.kind === 'ultimate')).toBe(true);
  });
});

describe('where a search hit leads', () => {
  it('every hit opens a Game Configuration category, and an ability hit names its fighter and slot', () => {
    for (const e of index) expect(e.workspace).toBe('config');
    const ult = index.find((e) => e.kind === 'ultimate' && e.fighter === 'rawa');
    expect(ult).toMatchObject({ tab: 'abilities', view: 'directory', slot: 'ult', fighter: 'rawa' });
    const mode = index.find((e) => e.kind === 'mode');
    expect(mode).toMatchObject({ tab: 'modes', view: 'switches' });
    expect(index.find((e) => e.kind === 'arena')?.tab).toBe('arenas');
  });
});
