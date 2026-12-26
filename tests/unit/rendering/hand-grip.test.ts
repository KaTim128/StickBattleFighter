import { describe, expect, it } from 'vitest';
import { idlePose } from '../../../src/animation/greybox-motion';
import { solveSkeleton } from '../../../src/animation/skeleton';
import { BUILT_IN_LIBRARY } from '../../../src/characters/library';
import { resolveCharacter } from '../../../src/characters/resolve';
import { drawnAlong, FIGURE_BONES, poseBones } from '../../../src/rendering/figure3d/figure-pose';
import {
  HAND_NUMBERS,
  HAND_POSES,
  handNumbers,
  poseHands,
  tiltHand,
  wristTilt,
} from '../../../src/rendering/figure3d/hand-pose';

/** Owner, 26/12/2026: "Make sure stickman are holding weapons correctly and not sticking". */
describe('a hand closed round a weapon', () => {
  const bones = resolveCharacter('kahrok', BUILT_IN_LIBRARY).bones;
  const slot = FIGURE_BONES.indexOf('haN') * 12;

  /** How far the thumb's side of the near fist is drawn from `angle`, radians, with the wrist bent for it or not. */
  const missOf = (angle: number, tilted: boolean): number => {
    const out = new Float32Array(FIGURE_BONES.length * 12);
    const grip = new Float32Array(HAND_NUMBERS);
    handNumbers(HAND_POSES.grip, grip);
    poseBones(solveSkeleton(idlePose(0, bones, 'boxer'), bones), bones, out);
    poseHands([grip, grip], bones, 1, out);
    if (tilted) tiltHand(0, angle, bones, out);
    const d = drawnAlong([out[slot]!, out[slot + 4]!, out[slot + 8]!]);
    const off = Math.atan2(d.y, d.x) - angle;
    return Math.abs(Math.atan2(Math.sin(off), Math.cos(off)));
  };
  /** The way the fist faces before the wrist bends. */
  const own = [...Array(63)]
    .map((_, i) => i / 10 - Math.PI)
    .reduce((a, b) => (missOf(a, false) < missOf(b, false) ? a : b));

  it('bends at the wrist until the handle runs through its fingers', () => {
    for (const off of [-0.5, -0.25, 0.25, 0.5]) {
      expect(missOf(own + off, false)).toBeGreaterThan(0.15);
      expect(missOf(own + off, true)).toBeLessThan(0.03);
    }
  });

  it('never bends farther than a wrist can, and never jumps from one frame to the next', () => {
    for (let a = -3.14; a < 3.14; a += 0.01) {
      expect(Math.abs(wristTilt(a))).toBeLessThanOrEqual(0.7201);
      expect(Math.abs(wristTilt(a + 0.01) - wristTilt(a))).toBeLessThan(0.05);
    }
  });
});
