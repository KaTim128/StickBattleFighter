import { describe, expect, it } from 'vitest';
import { idlePose, relaxedPose, runPose, sprintPose, walkPose } from '../../../src/animation/greybox-motion';
import { loadCharacter } from '../../../src/characters/load';
import { StickmanView } from '../../../src/rendering/stickman-view';

/** Owner, 23/12/2026: the scabbard disappeared whenever Kenshiro attacked. It is worn, so it is drawn whatever he does. */
const MOUTH_FITTING = 0xc9ced8;
const BLADE = 0x2a2f38;

const def = loadCharacter('kenshiro').def;
const make = () => {
  const v = new StickmanView(def.bones, def.look, def.effects.head!, def.effects.body!, 1, def.effects.held!);
  v.clockOverrideS = 0;
  return v;
};
const colours = (v: StickmanView): Set<number> => {
  const body = (v as unknown as { body: { context: { instructions: { data: { style?: { color?: number } } }[] } } })
    .body;
  return new Set(body.context.instructions.map((i) => i.data.style?.color ?? -1));
};

const poses = [
  ['idle', idlePose(0.4, def.bones, 'samurai')],
  ['relaxed', relaxedPose(0.4, def.bones, 'samurai')],
  ['walk', walkPose(0.3, def.bones, 'samurai')],
  ['run', runPose(0.3, def.bones, 'samurai')],
  ['sprint', sprintPose(0.3, def.bones, 'samurai')],
] as const;

describe("Kenshiro's scabbard", () => {
  it.each(poses)('is on his hip while %s, with the sword in it or out of it', (_name, pose) => {
    for (const sheathed of [true, false]) {
      const v = make();
      v.sheathed = sheathed;
      v.draw(pose, 1, 0);
      expect(colours(v).has(MOUTH_FITTING), `sheathed=${sheathed}`).toBe(true);
      expect(colours(v).has(BLADE), 'the blade shows only when it is out').toBe(!sheathed);
    }
  });

  it('stays through a jump, a dodge roll, a knockdown and while his hands are busy', () => {
    const v = make();
    const pose = poses[0]![1];
    for (const draw of [
      () => v.draw(pose, -1, 0.8),
      () => v.draw(pose, 1, 0, 0, 0, 0xffffff, { roll: 0.5 }),
      () => v.draw(pose, 1, 0, 1.4),
      () => {
        v.handEmpty = true;
        v.draw(pose, 1, 0);
      },
    ]) {
      draw();
      expect(colours(v).has(MOUTH_FITTING)).toBe(true);
    }
  });

  it('draws the sword in a flick and puts it away unhurriedly', () => {
    const v = make();
    const step = (s: number, sheathed: boolean) => {
      v.clockOverrideS = (v.clockOverrideS ?? 0) + s;
      v.sheathed = sheathed;
      v.draw(poses[0]![1], 1, 0);
    };
    step(0, true);
    expect(v.drawT).toBe(1);
    step(0.04, false);
    expect(v.drawT).toBeGreaterThan(0);
    expect(v.drawT).toBeLessThan(1);
    step(0.07, false);
    expect(v.drawT).toBe(0);
    step(0.1, true);
    step(0.1, true);
    expect(v.drawT).toBeCloseTo(0.4, 5); // still on its way in
    for (let i = 0; i < 4; i++) step(0.1, true);
    expect(v.drawT).toBe(1);
  });
});

describe("Kenshiro's walk", () => {
  /** Where a foot is ahead of the hips, from the leg's two angles. */
  const footX = (leg: { root: number; bend: number }) =>
    def.bones.thigh * Math.sin(leg.root) + def.bones.shin * Math.sin(leg.root + leg.bend);

  it('moves the planted foot back at one steady speed (no sliding) with level hips and still arms', () => {
    const at = (phase: number) => walkPose(phase, def.bones, 'samurai');
    // Phase 0.25 is the lead foot setting down; it is planted for the next 56% of the cycle.
    const steps: number[] = [];
    for (let p = 0.26; p < 0.78; p += 0.05) steps.push(footX(at(p + 0.05).legFront) - footX(at(p).legFront));
    for (const d of steps) expect(d).toBeCloseTo(-1.1 * 0.05, 3); // the walk covers 1.1 m a cycle
    const arms = [0, 0.2, 0.4, 0.6, 0.8].map((p) => at(p).armFront.root);
    for (const a of arms) expect(a).toBe(arms[0]);
  });
});
