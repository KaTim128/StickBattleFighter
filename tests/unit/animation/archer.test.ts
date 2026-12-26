import { describe, expect, it } from 'vitest';
import { abilityPose } from '../../../src/animation/ability-poses';
import { bowDrawAt } from '../../../src/animation/archer-poses';
import { idlePose } from '../../../src/animation/greybox-motion';
import { solveSkeleton } from '../../../src/animation/skeleton';
import { BUILT_IN_LIBRARY } from '../../../src/characters/library';
import { resolveCharacter } from '../../../src/characters/resolve';
import { bowBend } from '../../../src/rendering/ink-props';

/** Owner, 26/12/2026: "Make sure ink creature bow holders hold and pull the bow right". */
describe("the ink archer's shot", () => {
  const { bones } = resolveCharacter('ink-clone-bow', BUILT_IN_LIBRARY);
  const at = (phase: 'windup' | 'recovery', k: number) =>
    solveSkeleton(abilityPose(idlePose(0, bones, 'archer'), 'inkArrow', phase, k, false), bones);
  const bow = (k: number) => at('windup', k).armBack[2];
  const fingers = (k: number) => at('windup', k).armFront[2];

  it('takes hold of the string where it hangs, not of the air', () => {
    const string = bowBend(bow(0.3), 0, 0).middle;
    expect(Math.hypot(fingers(0.3).x - string.x, fingers(0.3).y - string.y)).toBeLessThan(0.08);
  });

  it('pulls it back to the jaw in one movement, the bow arm out straight', () => {
    let last = fingers(0.3).x;
    for (let k = 0.32; k < 0.82; k += 0.02) {
      expect(fingers(k).x).toBeLessThanOrEqual(last + 1e-3);
      last = fingers(k).x;
    }
    const { neck, armBack } = at('windup', 0.9);
    expect(Math.hypot(fingers(0.9).x - neck.x, fingers(0.9).y - neck.y)).toBeLessThan(0.2);
    expect(armBack[2].x - armBack[0].x).toBeGreaterThan(0.95 * (bones.upperArm + bones.foreArm));
    // Fingers and grip in line, so that the arrow flies the way it is drawn.
    expect(Math.abs(fingers(0.9).y - bow(0.9).y)).toBeLessThan(0.06);
  });

  it('is slack until the fingers have it and at full draw before the arrow goes', () => {
    expect(bowDrawAt(0.2)).toBe(0);
    expect(bowDrawAt(0.5)).toBeGreaterThan(0.1);
    expect(bowDrawAt(0.9)).toBe(1);
    // Then the hand flies on back, still open.
    expect(at('recovery', 0.3).armFront[2].x).toBeLessThan(fingers(0.9).x);
  });
});
