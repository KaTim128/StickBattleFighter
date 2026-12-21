import { afterEach, describe, expect, it } from 'vitest';
import { BUILT_IN_LIBRARY } from '../../../src/characters/library';
import { adminCharacters, playableFighters } from '../../../src/characters/roster';
import { checkConfig } from '../../../src/config/config-check';
import { emptyConfig } from '../../../src/config/game-config';
import { applySettings } from '../../../src/config/settings-registry';

/** Owner, 21/12/2026: an admin switch takes a fighter out of the pool (pickers, random draws, tournaments) without deleting it. */
afterEach(() => applySettings({}));
const ids = () => playableFighters(BUILT_IN_LIBRARY).map((c) => c.id);

describe('fighter pool', () => {
  it('a removed fighter is no longer offered, but the Admin Panel still lists it so it can be put back', () => {
    expect(ids()).toContain('kahrok');
    applySettings({ 'fighters.kahrok.inPool': 0 });
    expect(ids()).not.toContain('kahrok');
    expect(adminCharacters(BUILT_IN_LIBRARY).map((c) => c.id)).toContain('kahrok');
    applySettings({});
    expect(ids()).toContain('kahrok');
  });
  it('the tutorial fighter and at least two fighters must stay in the pool', () => {
    const cfg = (s: Record<string, number>) => ({ ...emptyConfig(), settings: s });
    expect(checkConfig(cfg({ 'fighters.inferno.inPool': 0 })).join(' ')).toMatch(/tutorial fighter/);
    expect(checkConfig(cfg({ 'fighters.kahrok.inPool': 0 }))).toEqual([]);
  });
});
