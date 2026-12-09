import { afterEach, describe, expect, it } from 'vitest';
import { SETTINGS } from '../../../src/config/settings-registry';
import { MODE_ENABLED } from '../../../src/data/modes/mode-flags';
import { MODES, modeEnabled, visibleModes } from '../../../src/modes/registry';

const saved = { ...MODE_ENABLED };
afterEach(() => Object.assign(MODE_ENABLED, saved));

describe('mode registry (plan Phase 7)', () => {
  it('lists competitive modes before fun ones, and hides the admin-only mode from players', () => {
    const ids = visibleModes(false).map((m) => m.id);
    expect(ids).not.toContain('hide-seek');
    expect(visibleModes(true).map((m) => m.id)).toContain('hide-seek');
    const firstFun = visibleModes(false).findIndex((m) => m.category === 'fun');
    expect(
      visibleModes(false)
        .slice(firstFun)
        .every((m) => m.category === 'fun'),
    ).toBe(true);
    expect(ids).toEqual(expect.arrayContaining(['tournament', 'battle', '2v2', '3v3', 'parkour', 'survival']));
  });

  it('a switched-off mode disappears but keeps its entry', () => {
    MODE_ENABLED.parkour = 0;
    expect(modeEnabled('parkour')).toBe(false);
    expect(visibleModes(true).some((m) => m.id === 'parkour')).toBe(false);
    expect(MODES.some((m) => m.id === 'parkour')).toBe(true);
  });

  it('every mode has an admin on/off setting limited to 0 or 1', () => {
    for (const m of MODES) {
      const s = SETTINGS.find((x) => x.id === `modes.${m.id}.enabled`);
      expect(s, m.id).toBeDefined();
      expect([s?.min, s?.max]).toEqual([0, 1]);
    }
  });
});
