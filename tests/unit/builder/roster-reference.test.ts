import { describe, expect, it } from 'vitest';
import {
  cleanCustomFighter,
  customCharacter,
  startFrom,
  withCustomFighters,
} from '../../../src/builder/custom-fighter';
import {
  FACED_HEADS,
  FEATURELESS_HEADS,
  isFeaturelessHead,
  referencesFor,
  rosterIssues,
  rosterMeasures,
} from '../../../src/builder/roster-reference';
import { BUILT_IN_LIBRARY } from '../../../src/characters/library';
import { resolveCharacter } from '../../../src/characters/resolve';
import { playableFighters } from '../../../src/characters/roster';
import { HEAD_STYLES } from '../../../src/characters/schema';
import { PREMIUM_SKINS } from '../../../src/rendering/premium-model';

const lib = BUILT_IN_LIBRARY;

describe('roster reference (every new stickman follows the existing fighters)', () => {
  it('knows which head styles carry a face, and offers only plain ones', () => {
    expect(FACED_HEADS).toEqual(['mask']);
    expect(FEATURELESS_HEADS.length).toBe(HEAD_STYLES.length - 1);
    expect(isFeaturelessHead('mask')).toBe(false);
    expect(isFeaturelessHead('round')).toBe(true);
    expect(isFeaturelessHead(null)).toBe(true);
  });

  it('Gutrot has a featureless head: no eyes on his skin, and he stands about as tall as Titan', () => {
    expect('eye' in PREMIUM_SKINS.rotten!).toBe(false);
    // Every Gutrot minion body is plain too: no eyes, and no hood that would pass for Necro's (owner, 10/12/2026).
    for (const body of ['rotten', 'ghoul', 'shambler']) {
      const minion = PREMIUM_SKINS[body]!;
      expect('eye' in minion).toBe(false);
      expect(minion.head === 'cowl' || minion.head === 'stalker').toBe(false);
      expect('eyes' in minion).toBe(false);
    }
    const gutrot = lib.characters.gutrot!;
    // A little bigger than Bohemeth (owner, 26/12/2026).
    expect(gutrot.rig.scale).toBeGreaterThan(lib.characters.bohemeth!.rig.scale ?? 1);
    // Bigger again on the same day ("its not big enough in ratio"): he stoops, so it takes longer bones than Titan's to reach Titan's height.
    expect(gutrot.rig.scale ?? 1).toBeLessThanOrEqual((lib.characters.rampage!.rig.scale ?? 1) * 1.15);
  });

  it('the roster measures span every built-in fighter and Gutrot sits inside them', () => {
    const m = rosterMeasures(lib);
    expect(m.fighters).toBe(playableFighters(lib).length);
    expect(m.scale.max).toBeGreaterThanOrEqual(1.1);
    expect(rosterIssues(lib.characters.gutrot!, null, lib)).toEqual([]);
  });

  it('a character taller than the roster or with a face head is reported', () => {
    const gutrot = lib.characters.gutrot!;
    const tall = { ...gutrot, rig: { ...gutrot.rig, scale: 3 } };
    expect(rosterIssues(tall, null, lib)).toContain('Taller than the tallest roster fighter.');
    expect(rosterIssues(gutrot, 'mask', lib)).toContain('The head must be plain: no eyes, mouth, nose or mask.');
  });

  it('references start with the base fighter and add the closest roster fighters', () => {
    const refs = referencesFor(lib.characters.bohemeth!, lib, 3);
    expect(refs[0]!.id).toBe('bohemeth');
    expect(refs).toHaveLength(3);
    expect(new Set(refs.map((r) => r.id)).size).toBe(3);
  });

  it('a custom fighter is always drawn featureless, and a face head is turned into the plain round head', () => {
    const base = playableFighters(lib)[0]!.id;
    const f = startFrom(base, 'Plain One', new Set(), lib)!;
    expect(customCharacter(f, lib).rig.featureless).toBe(true);
    const masked = cleanCustomFighter({ ...f, head: 'mask' }, lib)!;
    expect(masked.head).toBe('round');
    expect(cleanCustomFighter({ ...f, head: 'skull' }, lib)!.head).toBe('skull');
  });

  it('the featureless flag reaches the drawn look', () => {
    const base = playableFighters(lib)[0]!.id;
    const f = startFrom(base, 'Plain Two', new Set(), lib)!;
    const withLib = withCustomFighters(lib, [f]);
    expect(resolveCharacter(f.id, withLib).look.featureless).toBe(true);
    expect(resolveCharacter(base, lib).look.featureless).toBeUndefined();
  });
});
