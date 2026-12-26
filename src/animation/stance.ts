import type { HandPair, StanceBeat } from '../data/presentation/select-acts';
import type { SelectStance } from '../data/presentation/select-stances';
import { curveAt } from './curve';
import type { Hands } from './hands';
import { armIk, type BoneLengths, type Limb, legIk, type Pose } from './skeleton';

const rad = (d: number): number => (d * Math.PI) / 180;

const shapes = ([handFront, handBack]: HandPair = ['loose', 'loose']): Hands => ({ handFront, handBack });

/**
 * A fighter's select-screen stance on its own rig (owner, 13/11/2026). `breath` 0..1 is the
 * breath: the chest rises, the hips lift a little, the hands float up. Feet and hands are placed
 * with IK, so the same stance fits any build.
 */
export function stancePose(s: SelectStance, bones: BoneLengths, breath: number, phase = 0): Pose {
  const leg = bones.thigh + bones.shin;
  const arm = bones.upperArm + bones.foreArm;
  const idle = s.idle;
  const turn = Math.sin(phase * Math.PI * 2);
  const sway = Math.sin(phase * Math.PI * 2 + 1.2);
  const lean = rad(s.lean + s.breath.lean * breath + (idle?.shoulder ?? 0) * sway);
  const pelvisM = (s.pelvis + s.breath.pelvis * breath) * leg;
  const shift = (idle?.weight ?? 0) * turn;
  // The occasional adjustment: one smooth move of the free hand and back, over a fifth of the loop.
  const f = phase > 0.6 && phase < 0.8 ? Math.sin(((phase - 0.6) / 0.2) * Math.PI) ** 2 : 0;
  // Hands are aimed in world space; the rig hangs arms from the torso, so take the lean back out.
  const hand = (h: { x: number; y: number; elbowOut?: boolean }) => {
    const hx =
      (h.x + (idle?.sway ? idle.sway.x * sway : 0) + (h === s.back && idle?.fidget ? idle.fidget.x * f : 0)) * arm;
    const hy =
      (h.y -
        s.breath.hands * breath +
        (idle?.sway ? idle.sway.y * sway : 0) +
        (h === s.back && idle?.fidget ? idle.fidget.y * f : 0)) *
      arm;
    const ik = armIk(hx, hy, bones.upperArm, bones.foreArm);
    if (!h.elbowOut) return { root: ik.root - lean, bend: ik.bend };
    // The other elbow solution: mirror the upper arm about the shoulder-to-hand line.
    const toHand = Math.atan2(hx, hy);
    return { root: 2 * toHand - ik.root - lean, bend: -ik.bend };
  };
  return {
    ...shapes(s.hands),
    lean,
    head: rad(s.head + (idle?.head ?? 0) * Math.sin(phase * Math.PI * 2 + 0.6)),
    armFront: hand(s.front),
    armBack: hand(s.back),
    ...(s.front2 ? { armFront2: hand(s.front2) } : {}),
    ...(s.back2 ? { armBack2: hand(s.back2) } : {}),
    legFront: legIk((s.leadFoot + shift) * leg, pelvisM, bones.thigh, bones.shin),
    legBack: legIk((s.rearFoot + shift) * leg, pelvisM, bones.thigh, bones.shin),
  };
}

/** The fighter `phase` (0..1) of the way through its select-screen routine: from its stance through each beat and back into the stance. */
export function actPose(s: SelectStance, bones: BoneLengths, breath: number, phase: number): Pose {
  if (!s.beats?.length) return stancePose(s, bones, breath, phase);
  const beats: readonly StanceBeat[] = [{ at: 0 }, ...s.beats];
  const at = beats.map((b) => b.at);
  const poses = beats.map((b) => stancePose({ ...s, ...b, idle: b.at > 0 ? undefined : s.idle }, bones, breath, phase));
  const now = phase % 1;
  const along = (read: (i: number) => number): number =>
    curveAt(
      at,
      beats.map((_, i) => read(i)),
      now,
      1,
    );
  // The arms swing on their joints, always round the front of the shoulder and never over it; the feet are placed afresh, so a planted one never slides.
  const arm = (read: (p: Pose) => Limb): Limb => ({
    root: along((i) => read(poses[i]!).root),
    bend: along((i) => read(poses[i]!).bend),
  });
  // The hands belong to the moment nearest in time (the loop comes round to the stance), and the figure eases its fingers between them.
  const apart = (b: StanceBeat): number => Math.min(Math.abs(b.at - now), b.at === 0 ? 1 - now : 1);
  const nearest = beats.reduce((a, b) => (apart(b) < apart(a) ? b : a));
  const leg = bones.thigh + bones.shin;
  const pelvis = along((i) => beats[i]!.pelvis ?? s.pelvis) + s.breath.pelvis * breath;
  const foot = (x: number, up: number) => legIk(x * leg, (pelvis - up) * leg, bones.thigh, bones.shin);
  return {
    ...shapes(nearest.hands ?? s.hands),
    lean: along((i) => poses[i]!.lean),
    head: along((i) => poses[i]!.head),
    armFront: arm((p) => p.armFront),
    armBack: arm((p) => p.armBack),
    ...(s.front2 ? { armFront2: arm((p) => p.armFront2!) } : {}),
    ...(s.back2 ? { armBack2: arm((p) => p.armBack2!) } : {}),
    legFront: foot(
      along((i) => beats[i]!.leadFoot ?? s.leadFoot),
      along((i) => beats[i]!.leadLift ?? 0),
    ),
    legBack: foot(
      along((i) => beats[i]!.rearFoot ?? s.rearFoot),
      along((i) => beats[i]!.rearLift ?? 0),
    ),
    liftM: along((i) => beats[i]!.hopM ?? 0),
  };
}
