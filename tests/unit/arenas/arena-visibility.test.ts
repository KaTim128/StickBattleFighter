import { afterEach, describe, expect, it } from 'vitest';
import { categoryMap } from '../../../src/admin/config-pages';
import { arenaSettingId, arenaShown, shownArenas } from '../../../src/arenas/arena-visibility';
import { checkConfig } from '../../../src/config/config-check';
import { emptyConfig } from '../../../src/config/game-config';
import { applySettings, SETTINGS, SETTINGS_BY_ID } from '../../../src/config/settings-registry';
import { ARENA_SHOWN } from '../../../src/data/arenas/arena-flags';
import { Room } from '../../../src/online/room';

const ARENAS = [
  { id: 'colosseum', name: 'Colosseum' },
  { id: 'office', name: 'Office' },
  { id: 'house', name: 'The House' },
];

describe('arena hide and show (Game Config, Arenas)', () => {
  afterEach(() => applySettings({}));

  it('registers one shown/hidden switch per arena, on the Arenas page of the admin panel', () => {
    const map = categoryMap(SETTINGS);
    for (const id of Object.keys(ARENA_SHOWN)) {
      const s = SETTINGS_BY_ID.get(arenaSettingId(id));
      expect(s, id).toBeDefined();
      expect([s?.min, s?.max]).toEqual([0, 1]);
      expect(map.get(arenaSettingId(id))).toBe('arenas');
    }
  });

  it('a saved 0 hides the arena from the pickers, the rest stay in order', () => {
    applySettings({ [arenaSettingId('office')]: 0 });
    expect(arenaShown('office')).toBe(false);
    expect(arenaShown('colosseum')).toBe(true);
    expect(shownArenas(ARENAS).map((a) => a.id)).toEqual(['colosseum', 'house']);
    applySettings({});
    expect(shownArenas(ARENAS).map((a) => a.id)).toEqual(['colosseum', 'office', 'house']);
  });

  it('never leaves a picker empty', () => {
    expect(shownArenas(ARENAS, () => false)).toEqual(ARENAS);
  });

  it('refuses a config that hides every arena', () => {
    const all = emptyConfig();
    const none = {
      ...all,
      settings: Object.fromEntries(Object.keys(ARENA_SHOWN).map((id) => [arenaSettingId(id), 0])),
    };
    expect(checkConfig(none)).toContain('At least one arena must stay shown.');
    const one = { ...all, settings: { [arenaSettingId('office')]: 0 } };
    expect(checkConfig(one)).toEqual([]);
  });

  it('an online room refuses a hidden arena and starts in the first shown one', () => {
    const r = new Room('ABCDE', new Set(['inferno']), 0, (id) => id !== 'colosseum');
    expect(r.arena).toBe('office');
    r.join('a', 'Alice', 0);
    const hidden = r.setArena('a', 'colosseum');
    expect(hidden.ok).toBe(false);
    expect(r.setArena('a', 'house').ok).toBe(true);
    expect(r.arena).toBe('house');
  });
});
