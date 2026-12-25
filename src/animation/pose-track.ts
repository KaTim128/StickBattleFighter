import type { Limb, Pose } from './skeleton';

/** A short sequence of key poses played through one phase of a cast. */
export const deg = (d: number): number => (d * Math.PI) / 180;
export const limb = (root: number, bend: number): Limb => ({ root: deg(root), bend: deg(bend) });
export const ease = (x: number): number => {
  const c = Math.min(1, Math.max(0, x));
  return c * c * (3 - 2 * c);
};

export function mix(a: Pose, b: Pose, k: number): Pose {
  const n = (x: number, y: number): number => x + (y - x) * k;
  const l = (x: Limb, y: Limb): Limb => ({ root: n(x.root, y.root), bend: n(x.bend, y.bend) });
  return {
    ...a,
    lean: n(a.lean, b.lean),
    head: n(a.head, b.head),
    armFront: l(a.armFront, b.armFront),
    armBack: l(a.armBack, b.armBack),
    legFront: l(a.legFront, b.legFront),
    legBack: l(a.legBack, b.legBack),
  };
}

/** Key poses at points 0..1 through a phase; null is the fighter's own stance. */
export type Track = readonly (readonly [number, Partial<Pose> | null])[];

/** The pose `k` of the way through a track, over the fighter's own stance. */
export function sampleTrack(base: Pose, track: Track, k: number): Pose {
  const full = (p: Partial<Pose> | null): Pose => (p ? { ...base, ...p } : base);
  let [fromK, from] = track[0]!;
  for (const [toK, to] of track) {
    if (k <= toK) return toK === fromK ? full(to) : mix(full(from), full(to), ease((k - fromK) / (toK - fromK)));
    [fromK, from] = [toK, to];
  }
  return full(from);
}
