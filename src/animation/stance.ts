import type { StanceBeat } from '../data/presentation/select-acts';
import type { SelectStance } from '../data/presentation/select-stances';
import { armIk, type BoneLengths, type Limb, legIk, type Pose } from './skeleton';

const rad = (d: number): number => (d * Math.PI) / 180;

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

const smooth = (k: number): number => k * k * (3 - 2 * k);
/** From one angle to another by the shorter way round. */
const turnTo = (a: number, b: number, k: number): number => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;
const limb = (a: Limb, b: Limb, k: number): Limb => ({
  root: turnTo(a.root, b.root, k),
  bend: a.bend + (b.bend - a.bend) * k,
});

/** The fighter `phase` (0..1) of the way through its select-screen routine: from its stance through each beat and back into the stance. */
export function actPose(s: SelectStance, bones: BoneLengths, breath: number, phase: number): Pose {
  const beats = s.beats ?? [];
  if (beats.length === 0) return stancePose(s, bones, breath, phase);
  const i = beats.findIndex((b) => b.at > phase);
  const from: StanceBeat = i === 0 ? { at: 0 } : beats[i < 0 ? beats.length - 1 : i - 1]!;
  const to: StanceBeat = i < 0 ? { at: 1 } : beats[i]!;
  const k = smooth((phase - from.at) / (to.at - from.at));
  // Hands swing on their arcs; the feet are placed afresh, so a planted one never slides.
  const [p, q] = [from, to].map((b) =>
    stancePose({ ...s, ...b, idle: b.at > 0 && b.at < 1 ? undefined : s.idle }, bones, breath, phase),
  ) as [Pose, Pose];
  const at = (read: (b: StanceBeat) => number | undefined, rest: number): number => {
    const [a, b] = [read(from) ?? rest, read(to) ?? rest];
    return a + (b - a) * k;
  };
  const leg = bones.thigh + bones.shin;
  const pelvis = at((b) => b.pelvis, s.pelvis) + s.breath.pelvis * breath;
  const foot = (x: number, up: number) => legIk(x * leg, (pelvis - up) * leg, bones.thigh, bones.shin);
  return {
    lean: p.lean + (q.lean - p.lean) * k,
    head: p.head + (q.head - p.head) * k,
    armFront: limb(p.armFront, q.armFront, k),
    armBack: limb(p.armBack, q.armBack, k),
    ...(p.armFront2 && q.armFront2 ? { armFront2: limb(p.armFront2, q.armFront2, k) } : {}),
    ...(p.armBack2 && q.armBack2 ? { armBack2: limb(p.armBack2, q.armBack2, k) } : {}),
    legFront: foot(
      at((b) => b.leadFoot, s.leadFoot),
      at((b) => b.leadLift, 0),
    ),
    legBack: foot(
      at((b) => b.rearFoot, s.rearFoot),
      at((b) => b.rearLift, 0),
    ),
    liftM: at((b) => b.hopM, 0),
  };
}
