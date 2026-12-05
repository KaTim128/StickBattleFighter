import { describe, expect, it } from 'vitest';
import { BUILT_IN_LIBRARY } from '../../../src/characters/library';
import { checkOverride, withOverrides } from '../../../src/characters/overrides';
import { playableFighters } from '../../../src/characters/roster';
import { checkConfig, rosterProblems } from '../../../src/config/config-check';
import { describeChanges } from '../../../src/config/config-diff';
import { cleanConfig, emptyConfig, mergeConfig } from '../../../src/config/game-config';
import { BRAIN_DESIGNS, brainDesignFor, brainLimit } from '../../../src/data/ai/brains';

/** Plan Phase 3 (06/12/2026): the computer's brain and the roster, tuned from the admin screens and held to limits. */
const lib = BUILT_IN_LIBRARY;
const cfg = (fighters: Record<string, unknown>) => cleanConfig({ version: 1, fighters, settings: {} });

describe('AI profile and brain tuning', () => {
  it("a tuned AI profile keeps the fighter's own brain design (it used to fall back to the generic one)", () => {
    const { library } = withOverrides(lib, { inferno: { ai: { aggression: 0.9 } } });
    const ai = library.ai[library.characters.inferno!.profiles.ai]!;
    expect(ai.id).toBe('inferno-ai-custom');
    expect(ai.designId).toBe('inferno-ai');
    expect(brainDesignFor(ai.designId ?? ai.id)).toBe(BRAIN_DESIGNS['inferno-ai']);
  });

  it('brain changes reach the design the fight uses, and only for that fighter', () => {
    const { library } = withOverrides(lib, {
      inferno: { brain: { meleeBias: 0.1, 'tactics.a1.weight': 2.5, 'preferredRangeM.0': 2 } },
    });
    const ai = library.ai[library.characters.inferno!.profiles.ai]!;
    const d = brainDesignFor(ai.designId ?? ai.id, undefined, ai.brain);
    expect(d.meleeBias).toBe(0.1);
    expect(d.tactics.a1.weight).toBe(2.5);
    expect(d.preferredRangeM).toEqual([2, BRAIN_DESIGNS['inferno-ai']!.preferredRangeM[1]]);
    expect(BRAIN_DESIGNS['inferno-ai']!.meleeBias).toBe(0.65); // the built-in design is untouched
    expect(library.ai[library.characters.rawa!.profiles.ai]!.brain).toBeUndefined();
  });

  it('refuses a value outside its limit, a ranges that run backwards, and a path that is not a brain setting', () => {
    expect(brainLimit('meleeBias')).toEqual([0, 1]);
    expect(brainLimit('style')).toBeNull();
    expect(checkOverride(lib, 'inferno', { brain: { meleeBias: 1.5 } }).join(' ')).toContain(
      'outside the allowed range',
    );
    expect(checkOverride(lib, 'inferno', { brain: { 'preferredRangeM.0': 9 } }).join(' ')).toContain('starts');
    expect(checkOverride(lib, 'inferno', { brain: { 'tactics.a2.minM': 20 } }).join(' ')).toContain('a2 range starts');
    expect(checkOverride(lib, 'inferno', { brain: { hitAndRunS: 1 } })).toEqual([]);
  });

  it('is part of the config: cleaned, merged, diffed and checked like every other fighter setting', () => {
    const a = cfg({ inferno: { brain: { meleeBias: 0.2, nonsense: 'x' }, ai: { reactionS: 0.4 } } });
    expect(a.fighters.inferno?.brain).toEqual({ meleeBias: 0.2 });
    expect(a.fighters.inferno?.ai).toEqual({ reactionS: 0.4 });
    const merged = mergeConfig(a, cfg({ inferno: { brain: { heavyBias: 0.9 } } }));
    expect(merged.fighters.inferno?.brain).toEqual({ meleeBias: 0.2, heavyBias: 0.9 });
    const rows = describeChanges(emptyConfig(), merged);
    expect(rows.some((r) => r.scope.includes('Opponent brain') && r.field.includes('Fights hand to hand'))).toBe(true);
    expect(checkConfig(merged)).toEqual([]);
    expect(checkConfig(cfg({ inferno: { brain: { meleeBias: 3 } } })).join(' ')).toContain('outside the allowed range');
  });
});

describe('roster availability', () => {
  it('a fighter switched off leaves the player roster but stays in the library', () => {
    const { library } = withOverrides(lib, { rawa: { definition: { 'capabilities.isPlayable': false } } });
    expect(playableFighters(library).some((c) => c.id === 'rawa')).toBe(false);
    expect(library.characters.rawa).toBeDefined();
  });

  it('the tutorial fighter and at least two fighters must stay available', () => {
    expect(rosterProblems(lib)).toEqual([]);
    const noTutorial = withOverrides(lib, { inferno: { definition: { 'capabilities.isPlayable': false } } }).library;
    expect(rosterProblems(noTutorial).join(' ')).toContain('tutorial fighter');
    const all = Object.fromEntries(
      playableFighters(lib)
        .filter((c) => c.id !== 'inferno')
        .map((c) => [c.id, { definition: { 'capabilities.isPlayable': false } }]),
    );
    expect(rosterProblems(withOverrides(lib, all).library).join(' ')).toContain('At least 2');
    expect(checkConfig(cfg(all)).join(' ')).toContain('At least 2');
  });
});
