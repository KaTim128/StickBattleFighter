import { readdirSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { idlePose } from '../../../src/animation/greybox-motion';
import { solveSkeleton } from '../../../src/animation/skeleton';
import { loadCharacter } from '../../../src/characters/load';
import { readModelFile } from '../../../src/rendering/figure3d/figure-model';
import { FIGURE_BONES, poseBones } from '../../../src/rendering/figure3d/figure-pose';
import { easeHand, HAND_NUMBERS, HAND_POSES, poseHands } from '../../../src/rendering/figure3d/hand-pose';
import RIG from '../../../src/rendering/figure3d/hand-rig.json';

const DIR = 'assets/models';
const header = (style: string) => {
  const raw = gunzipSync(readFileSync(`${DIR}/${style}.bin`));
  return readModelFile(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer).header;
};
const FIGHTERS = readdirSync('src/data/characters').filter(
  (id) => !id.includes('.') && !['shared', 'base-stickman', 'rabbit'].includes(id),
);

describe('hands with fingers (owner, 26/12/2026)', () => {
  it('every stickman has them but Goliath and the Training Dummy ("goliath and training dummy shouldnt have fingers")', () => {
    const plain = FIGHTERS.filter((id) => header(loadCharacter(id).def.effects.body ?? 'solid').hand === undefined);
    expect(plain.filter((id) => !id.startsWith('skeleton-') && id !== 'ink-monster').sort()).toEqual([
      'goliath',
      'training-dummy',
    ]);
  });

  it('bodies are modelled with the same bones as the game poses', () => {
    expect(header('samurai').bones).toEqual([...FIGURE_BONES]);
  });

  it('palms face inwards, except to push at the opponent or to hold something up', () => {
    for (const [shape, p] of Object.entries(HAND_POSES))
      if (shape !== 'palm' && shape !== 'cup') expect(Math.abs(p.roll), shape).toBeLessThan(0.35);
  });

  it('a fist brings the fingertips back to the palm, and an open hand reaches past the knuckles', () => {
    const { bones } = loadCharacter('kenshiro').def;
    const { hand = 0, rest } = header('samurai');
    const tipToPalm = (shape: keyof typeof HAND_POSES): number => {
      const out = new Float32Array(FIGURE_BONES.length * 12);
      poseBones(solveSkeleton(idlePose(0, bones), bones), rest, out);
      const now = new Float32Array(HAND_NUMBERS);
      easeHand(now, shape, null);
      poseHands([now, now], rest, hand, out);
      const wristY = rest.thigh + rest.shin + rest.spine - rest.upperArm - rest.foreArm;
      const place = (bone: 'f2N' | 'haN', y: number): number[] => {
        const o = FIGURE_BONES.indexOf(bone) * 12;
        return [0, 4, 8].map((r) => out[o + r + 1]! * (wristY + y * hand) + out[o + r + 2]! * 0.187 + out[o + r + 3]!);
      };
      const tip = place('f2N', -(RIG.knuckleM + RIG.jointM + RIG.tipM));
      const palm = place('haN', -0.05);
      return Math.hypot(...tip.map((x, i) => x - palm[i]!)) / hand;
    };
    expect(tipToPalm('chop')).toBeGreaterThan(0.09);
    expect(tipToPalm('fist')).toBeLessThan(0.05);
    expect(tipToPalm('grip')).toBeLessThan(0.065);
  });

  it('fingers move to a new shape quickly but not at once', () => {
    const now = new Float32Array(HAND_NUMBERS);
    easeHand(now, 'chop', null);
    const from = now[2]!;
    easeHand(now, 'fist', 1 / 60);
    const to = HAND_POSES.fist.fingers[0];
    expect(now[2]!).toBeGreaterThan(from + 0.2);
    expect(now[2]!).toBeLessThan(to - 0.2);
    for (let i = 0; i < 12; i++) easeHand(now, 'fist', 1 / 60);
    expect(now[2]!).toBeCloseTo(to, 1);
  });
});
