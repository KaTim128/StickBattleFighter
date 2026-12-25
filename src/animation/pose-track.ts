import { curveAt } from './curve';
import { blendPose, type Limb, type Pose } from './skeleton';

/** A short sequence of key poses played through one phase of a cast. */
export const deg = (d: number): number => (d * Math.PI) / 180;
export const limb = (root: number, bend: number): Limb => ({ root: deg(root), bend: deg(bend) });
export const ease = (x: number): number => {
  const c = Math.min(1, Math.max(0, x));
  return c * c * (3 - 2 * c);
};

export const mix = blendPose;

/** Key poses at points 0..1 through a phase; null is the fighter's own stance. */
export type Track = readonly (readonly [number, Partial<Pose> | null])[];

/** The pose `k` of the way through a track, over the fighter's own stance: one motion through every key, not a stop at each. */
export function sampleTrack(base: Pose, track: Track, k: number): Pose {
  if (track.length === 1) return track[0]![1] ? { ...base, ...track[0]![1] } : base;
  const at = track.map(([t]) => t);
  const keys = track.map(([, p]) => (p ? { ...base, ...p } : base));
  const n = (read: (p: Pose) => number): number => curveAt(at, keys.map(read), k);
  const l = (name: 'armFront' | 'armBack' | 'legFront' | 'legBack'): Limb => ({
    root: n((p) => p[name].root),
    bend: n((p) => p[name].bend),
  });
  return {
    ...base,
    lean: n((p) => p.lean),
    head: n((p) => p.head),
    armFront: l('armFront'),
    armBack: l('armBack'),
    legFront: l('legFront'),
    legBack: l('legBack'),
    twist: n((p) => p.twist ?? 0),
    hips: n((p) => p.hips ?? 0),
    shiftM: n((p) => p.shiftM ?? 0),
  };
}
