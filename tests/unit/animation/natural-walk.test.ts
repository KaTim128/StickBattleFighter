import { describe, expect, it } from 'vitest';
import type { IdleStyle } from '../../../src/animation/greybox-motion';
import { RUN_STRIDE_M, runPose, SPRINT_STRIDE_M, sprintPose, walkPose } from '../../../src/animation/greybox-motion';
import { solveSkeleton } from '../../../src/animation/skeleton';

/**
 * W1 (owner 19/11/2026): natural walking for the newer fighters, with real elbow bends and arms that swing against the legs.
 */
const BONES = { spine: 0.5, neck: 0.08, headRadius: 0.145, upperArm: 0.3, foreArm: 0.28, thigh: 0.44, shin: 0.44 };
const deg = (r: number) => Math.abs((r * 180) / Math.PI);

function elbowRange(style: IdleStyle, gait: typeof walkPose) {
  let min = 999;
  let max = 0;
  for (let i = 0; i < 48; i++) {
    const p = gait(i / 48, BONES, style);
    for (const arm of [p.armFront, p.armBack]) {
      const b = deg(arm.bend > Math.PI ? arm.bend - Math.PI * 2 : arm.bend);
      min = Math.min(min, b);
      max = Math.max(max, b);
    }
  }
  return { min, max };
}

describe('natural walks (W1)', () => {
  // Prismor crystal, Chronos temporal, Reson sonic, Geargrind mechanic, Kenshiro samurai, Vexoris karate, Psion psychic, Aerion aerial.
  for (const style of ['crystal', 'temporal', 'sonic', 'mechanic', 'samurai', 'karate', 'psychic', 'aerial'] as const) {
    it(`${style}: the elbows stay bent (25-105 degrees) all through the walk`, () => {
      const { min, max } = elbowRange(style, walkPose);
      expect(min, `${style} min`).toBeGreaterThanOrEqual(25);
      expect(max, `${style} max`).toBeLessThanOrEqual(105);
    });
    it(`${style}: the run keeps real elbow bends too`, () => {
      const { min } = elbowRange(style, runPose);
      expect(min, `${style} run min`).toBeGreaterThanOrEqual(25);
    });
  }

  // Owner, 25/12/2026: natural running for every fighter. The fixed sums that used to pin the original four fighters' old gaits are replaced by what
  // makes any gait right: both legs do the same thing half a cycle apart, and a planted foot stays where it was put.
  // A stance may set the lead foot a few centimetres ahead of the other, no more.
  it.each(['pyro', 'heavyweight', 'mage', 'stalker', 'swordsman', 'boxer'] as const)(
    '%s: both legs step alike',
    (style) => {
      for (const gait of [walkPose, runPose])
        for (let i = 0; i < 24; i++) {
          const foot = (at: number, leg: 'legFront' | 'legBack') => {
            const p = solveSkeleton(gait(at, BONES, style), BONES);
            return { x: p[leg][2].x - p.pelvis.x, y: p[leg][2].y };
          };
          const [a, b] = [foot(i / 24, 'legFront'), foot(i / 24 + 0.5, 'legBack')];
          expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeLessThan(0.08);
        }
    },
  );
});

const RUNNERS: readonly IdleStyle[] = [
  'boxer',
  'taekwondo',
  'heavyweight',
  'mage',
  'stalker',
  'samurai',
  'karate',
  'pyro',
  'mechanic',
  'sonic',
  'temporal',
  'crystal',
  'calligrapher',
  'magician',
  'fourarm',
  'storm',
  'vampire',
  'silat',
  'gunslinger',
  'bruiser',
  'kungfu',
  'cheer',
  'acupuncture',
  'hunter',
  'rift',
  'swordsman',
];

describe('natural running (owner, 25/12/2026)', () => {
  const N = 120;
  it.each(RUNNERS)(
    '%s: extends the leg to land and push off, keeps a planted foot still, folds the knee between',
    (style) => {
      for (const [gait, strideM] of [
        [runPose, RUN_STRIDE_M],
        [sprintPose, SPRINT_STRIDE_M],
      ] as const) {
        const leg = BONES.thigh + BONES.shin;
        const at = Array.from({ length: N }, (_, i) => {
          const s = solveSkeleton(gait(i / N, BONES, style), BONES);
          const [hip, , foot] = s.legFront;
          return { x: foot.x - hip.x, y: foot.y, long: Math.hypot(foot.x - hip.x, foot.y - hip.y) / leg };
        });
        // Nearly straight out in front and again behind, well bent in between.
        expect(Math.max(...at.filter((f) => f.x > 0.12).map((f) => f.long)), 'reach').toBeGreaterThan(0.9);
        expect(Math.max(...at.filter((f) => f.x < -0.12).map((f) => f.long)), 'push').toBeGreaterThan(0.93);
        expect(Math.min(...at.map((f) => f.long)), 'fold').toBeLessThan(0.82);
        // With its whole sole down it moves back exactly as fast as the body moves forward: it never slides.
        let planted = 0;
        for (let i = 0; i < N; i++) {
          const [a, b] = [at[i]!, at[(i + 1) % N]!];
          if (a.y < -0.004 || b.y < -0.004 || a.x > 0.2 || b.x < -0.15) continue;
          planted++;
          expect(Math.abs((a.x - b.x) * N - strideM), 'slide').toBeLessThan(strideM * 0.12);
        }
        expect(planted, 'time on the floor').toBeGreaterThan(N * 0.08);
      }
    },
  );

  it.each(['aerial', 'psychic'] as const)('%s floats: the legs hang together and never step', (style) => {
    for (const gait of [walkPose, runPose, sprintPose]) {
      const roots = Array.from({ length: 40 }, (_, i) => gait(i / 40, BONES, style));
      for (const of of ['legFront', 'legBack'] as const) {
        const angles = roots.map((p) => (p[of].root * 180) / Math.PI);
        expect(Math.max(...angles) - Math.min(...angles)).toBeLessThan(15);
      }
    }
  });
});
