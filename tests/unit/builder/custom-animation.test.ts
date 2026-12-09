import { afterEach, describe, expect, it } from 'vitest';
import { CLIPS } from '../../../src/animation/clips';
import {
  cleanAnimation,
  customProfile,
  editedClipId,
  editFromClip,
  editToClip,
  IDLE_STYLES,
  registerCustomClips,
} from '../../../src/builder/custom-animation';
import { startFrom, withCustomFighters } from '../../../src/builder/custom-fighter';
import { BUILT_IN_LIBRARY } from '../../../src/characters/library';
import { resolveAnimation } from '../../../src/characters/resolve';
import { playableFighters } from '../../../src/characters/roster';

const lib = BUILT_IN_LIBRARY;
const strikeId = Object.keys(CLIPS).find((k) => CLIPS[k]!.kind === 'strike' && k !== 'safe.strike')!;
afterEach(() => registerCustomClips([]));

describe('custom animation', () => {
  it('drops unknown moves, clips and idle styles, and clamps angles', () => {
    const a = cleanAnimation({
      idle: 'proc.idle.nope',
      mix: { Jab: strikeId, Bogus: strikeId, Hook: 'no-such-clip', Uppercut: 'proc.walk', FrontKick: 'custom.x.Jab' },
      edits: { Jab: { chamber: { lean: 500, armFront: { root: 999, bend: -999 } }, strike: {} }, Nope: {} },
    });
    expect(a.idle).toBeNull();
    expect(a.mix).toEqual({ Jab: strikeId });
    expect(Object.keys(a.edits)).toEqual(['Jab']);
    expect(a.edits.Jab?.chamber.lean).toBe(60);
    expect(a.edits.Jab?.chamber.armFront).toEqual({ root: 180, bend: -170 });
    expect(cleanAnimation(null)).toEqual({ idle: null, mix: {}, edits: {} });
    expect(cleanAnimation({ idle: IDLE_STYLES[0] }).idle).toBe(IDLE_STYLES[0]);
  });

  it('seeds an edit from an existing clip and converts it back to radians', () => {
    const e = editFromClip(strikeId);
    const clip = editToClip(e);
    expect(clip.kind).toBe('strike');
    expect(editFromClip('proc.walk')).toEqual({ chamber: {}, strike: {} });
  });

  it('registers edited clips, never touching built-in ones, and removes them again', () => {
    const before = Object.keys(CLIPS).length;
    const snapshot = CLIPS[strikeId];
    registerCustomClips([
      { id: 'custom-a', animation: { idle: null, mix: {}, edits: { Jab: editFromClip(strikeId) } } },
    ]);
    expect(CLIPS[editedClipId('custom-a', 'Jab')]).toBeDefined();
    expect(CLIPS[strikeId]).toBe(snapshot);
    registerCustomClips([]);
    expect(Object.keys(CLIPS).length).toBe(before);
  });

  it('plays the edited clip, the mixed clip and the chosen idle on a custom fighter, and leaves the base alone', () => {
    const baseId = playableFighters(lib)[0]!.id;
    const f0 = startFrom(baseId, 'Anim Test', new Set(), lib)!;
    const f = {
      ...f0,
      animation: cleanAnimation({
        idle: 'proc.idle.samurai',
        mix: { Hook: strikeId },
        edits: { Jab: { chamber: { lean: 10 }, strike: { lean: -20 } } },
      }),
    };
    registerCustomClips([f]);
    const merged = withCustomFighters(lib, [f]);
    expect(customProfile(f.id, 'x', f.animation).extends).toBe('x');
    const warnings: string[] = [];
    const resolved = resolveAnimation(`${f.id}-anim`, merged, warnings);
    expect(resolved.clipIds.Jab).toEqual([editedClipId(f.id, 'Jab')]);
    expect(resolved.clipIds.Hook).toEqual([strikeId]);
    expect(resolved.clipIds.Idle).toEqual(['proc.idle.samurai']);
    expect(warnings.filter((w) => w.includes('unknown clip'))).toEqual([]);
    // Every other move still comes from the base fighter, and the base fighter itself resolves exactly as before.
    const baseProfile = lib.characters[baseId]!.profiles.animation;
    expect(resolved.clipIds.Walk).toEqual(resolveAnimation(baseProfile, lib, []).clipIds.Walk);
    expect(JSON.stringify(resolveAnimation(baseProfile, merged, []).clipIds)).toBe(
      JSON.stringify(resolveAnimation(baseProfile, lib, []).clipIds),
    );
  });
});
