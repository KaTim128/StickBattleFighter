import { describe, expect, it } from 'vitest';
import { idlePose, idleStyleFor, runPose, walkPose } from '../../../src/animation/greybox-motion';
import { solveSkeleton } from '../../../src/animation/skeleton';
import { BUILT_IN_LIBRARY } from '../../../src/characters/library';
import { resolveCharacter } from '../../../src/characters/resolve';

describe('the Ink Monster looms, it does not guard (owner, 25/12/2026)', () => {
  it('keeps both claws clear of its face, standing, walking and running', () => {
    const monster = resolveCharacter('ink-monster', BUILT_IN_LIBRARY);
    const style = 'looming';
    expect(monster.animation.clips.Idle[0]).toMatchObject({ kind: 'procedural', id: 'proc.idle.looming' });
    expect(idleStyleFor('proc.idle.looming')).toBe(style);
    for (let i = 0; i < 24; i++) {
      for (const pose of [
        idlePose(i / 4, monster.bones, style),
        walkPose(i / 24, monster.bones, style),
        runPose(i / 24, monster.bones, style),
      ]) {
        const s = solveSkeleton(pose, monster.bones);
        for (const [, , fist] of [s.armFront, s.armBack])
          expect(Math.hypot(fist.x - s.head.x, fist.y - s.head.y)).toBeGreaterThan(monster.bones.headRadius * 1.3);
      }
    }
  });
});
