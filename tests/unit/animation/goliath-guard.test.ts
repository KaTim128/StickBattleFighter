import { describe, expect, it } from 'vitest';
import { abilityPose, kamawFlurryPose } from '../../../src/animation/ability-poses';
import { idlePose, runPose } from '../../../src/animation/greybox-motion';
import type { BoneLengths } from '../../../src/animation/skeleton';
import rampage from '../../../src/data/characters/rampage/character.json';

/** Owner, 03/12/2026: Goliath's ultimate rests in a boxer's guard and his legs keep running while he is steered. */
describe("Who's the Dummy Now? poses", () => {
  const bones = rampage.rig.bones as BoneLengths;
  const idle = idlePose(0.2, bones, 'heavyweight');
  const guardOf = (moving: boolean, loco = idle) =>
    kamawFlurryPose(idle, { blow: -1, sinceS: 99, ageS: 3, guard: true, moving }, 'relentlessBarrage', loco);

  it('stands in a guard: fists up at the chin, leaning forward, one foot back', () => {
    const g = guardOf(false);
    expect(g.lean).toBeLessThan(-0.1);
    expect(g.armFront.root).toBeGreaterThan(0.9);
    expect(g.legFront.root).not.toBe(g.legBack.root);
  });

  it('keeps the run cycle in the legs while moving, whatever blow pose or cast pose is on top', () => {
    const a = runPose(0.1, bones, 'heavyweight');
    const b = runPose(0.35, bones, 'heavyweight');
    expect(a.legFront.root).not.toBeCloseTo(b.legFront.root, 3);
    for (const loco of [a, b]) {
      const frozen = abilityPose(loco, 'relentlessBarrage', 'recovery', 0.1, false, true);
      for (const fl of [
        { blow: -1, sinceS: 99, ageS: 3 },
        { blow: 2, sinceS: 0.05, ageS: 3, upper: false },
        { blow: 5, sinceS: 0.05, ageS: 3, upper: true },
      ]) {
        const p = kamawFlurryPose(frozen, { ...fl, guard: true, moving: true }, 'relentlessBarrage', loco);
        expect(p.legFront).toEqual(loco.legFront);
        expect(p.legBack).toEqual(loco.legBack);
      }
    }
  });
});
