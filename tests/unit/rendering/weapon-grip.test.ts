import { describe, expect, it } from 'vitest';
import { idlePose, runPose, walkPose } from '../../../src/animation/greybox-motion';
import { type Pose, solveSkeleton } from '../../../src/animation/skeleton';
import { loadCharacter } from '../../../src/characters/load';
import { GRIP_CROSS_RAD, gripAngle } from '../../../src/rendering/figure3d/held-items';

const deg = (r: number) => (Math.atan2(Math.sin(r), Math.cos(r)) * 180) / Math.PI;

describe('weapons are held in the fist (owner, 25/12/2026)', () => {
  const { bones } = loadCharacter('skeleton-warrior').def;
  const poses: [string, Pose][] = [];
  for (let i = 0; i < 12; i++) {
    poses.push([`idle ${i}`, idlePose(i / 6, bones, 'swordsman')]);
    poses.push([`walk ${i}`, walkPose(i / 12, bones, 'swordsman')]);
    poses.push([`run ${i}`, runPose(i / 12, bones, 'swordsman')]);
  }

  it.each(poses)('%s: the hilt crosses the fist and the blade stands up in front, clear of the face', (_, pose) => {
    const s = solveSkeleton(pose, bones);
    const [shoulder, elbow, hand] = s.armFront;
    const blade = gripAngle(shoulder, elbow, hand, GRIP_CROSS_RAD.blade);
    const fore = Math.atan2(hand.y - elbow.y, hand.x - elbow.x);
    expect(Math.abs(deg(blade - fore))).toBeGreaterThan(25);
    expect(deg(blade)).toBeGreaterThan(-88);
    expect(deg(blade)).toBeLessThan(-15);
  });

  it('a raised guard leans the blade forward, and the turn is smooth all the way round', () => {
    const at = (a: number) => {
      const elbow = { x: 0.2, y: 0 };
      return gripAngle(
        { x: 0, y: 0 },
        elbow,
        { x: 0.2 + Math.cos(a) * 0.26, y: Math.sin(a) * 0.26 },
        GRIP_CROSS_RAD.sickle,
      );
    };
    const upright = (-80 * Math.PI) / 180;
    expect(deg(at(upright))).toBeGreaterThan(-80);
    for (let a = -3.1; a < 3.1; a += 0.02) expect(Math.abs(deg(at(a + 0.02) - at(a)))).toBeLessThan(6);
  });
});
