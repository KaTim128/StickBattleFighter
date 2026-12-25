import type { Point } from '../animation/skeleton';

/**
 * Overdrive Protocol's two hammer arms (owner, 25/12/2026): they unfold out of his backpack, hang over his shoulders, and take turns to hit; the last blow is
 * both together, brought down from overhead. Worked out in his own drawing's metres: +x ahead of him, y down, from his feet.
 */
export interface HammerState {
  /** Which blow, how many there are, and how far through its share of the time it is (0 as it lands). Null while they only stand ready. */
  readonly blow: number | null;
  readonly blows: number;
  readonly t: number;
  /** Where the blows land. */
  readonly at: Point;
}

export interface HammerArm {
  readonly root: Point;
  readonly elbow: Point;
  readonly fist: Point;
  /** The way the hammer's face points, radians. */
  readonly angle: number;
}

const add = (a: Point, x: number, y: number): Point => ({ x: a.x + x, y: a.y + y });
const mix = (a: Point, b: Point, k: number): Point => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k });
const smooth = (k: number): number => {
  const u = Math.min(1, Math.max(0, k));
  return u * u * (3 - 2 * u);
};
/** Runs a little past the end and settles. */
const spring = (k: number): number => {
  const u = Math.min(1, Math.max(0, k)) - 1;
  return 1 + 2.7 * u * u * u + 1.7 * u * u;
};

interface Bend {
  readonly elbow: Point;
  readonly fist: Point;
  readonly angle: number;
}
const between = (a: Bend, b: Bend, k: number): Bend => ({
  elbow: mix(a.elbow, b.elbow, k),
  fist: mix(a.fist, b.fist, k),
  angle: a.angle + (b.angle - a.angle) * k,
});

/** Arm 0 is the near one, 1 the far one. `out` is how far they have unfolded (0..1). */
export function hammerArm(arm: 0 | 1, root: Point, out: number, s: HammerState, clock: number): HammerArm {
  const bob = Math.sin(clock * 5 + arm * 2) * 0.015;
  const rest: Bend = {
    elbow: add(root, -0.3 - 0.06 * arm, -0.4 - 0.06 * arm),
    fist: add(root, 0.2 - 0.22 * arm, -0.72 - 0.1 * arm + bob),
    angle: 0.25,
  };
  const drawn: Bend = { elbow: add(root, -0.52, -0.3), fist: add(root, -0.42, -0.76), angle: -0.25 };
  const raised: Bend = { elbow: add(root, -0.3, -0.62), fist: add(root, 0.02 - 0.16 * arm, -1.12), angle: -0.9 };
  const last = s.blows - 1;
  const hits = (n: number): boolean => n === last || (n < last && n % 2 === arm);
  const cocked = (n: number): Bend => (n === last ? raised : drawn);
  let now = rest;
  if (s.blow !== null) {
    const n = s.blow;
    const next = n < last && hits(n + 1) ? cocked(n + 1) : rest;
    if (hits(n)) {
      const to = n === last ? add(s.at, -0.08 * arm, 0.3) : s.at;
      const mid = mix(root, to, 0.45);
      const angle = Math.atan2(to.y - root.y, to.x - root.x) + (n === last ? 0.55 : 0);
      const struck: Bend = { elbow: add(mid, -0.05, n === last ? -0.42 : -0.24), fist: to, angle };
      now =
        s.t < 0.42
          ? between(cocked(n), struck, smooth(0.75 + s.t / 0.2))
          : between(struck, next, smooth((s.t - 0.42) / 0.5));
    } else now = between(rest, next, smooth((s.t - 0.25) / 0.6));
  }
  const k = spring(out);
  return { root, elbow: mix(root, now.elbow, k), fist: mix(root, now.fist, k), angle: now.angle };
}
