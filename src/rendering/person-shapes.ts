/**
 * A stickman as solid volumes, for Mimic's reshaping (owner brief 24/12/2026): himself as he swells into an animal, and one person turning into another for
 * Stolen Persona. Every body has the same parts, each a chain of rounded sections, so one becomes another part by part. Pure numbers; `person-view.ts` draws them.
 */

/** A section of a part: metres forward, up and to the side, and how thick. */
export type Node = readonly [number, number, number, number];

export const PARTS = ['spine', 'neck', 'head', 'foreL', 'foreR', 'hindL', 'hindR'] as const;
export type Part = (typeof PARTS)[number];
export type Shape = Record<Part, Node[]>;

export interface PersonPose {
  readonly walking: boolean;
  /** Stride phase, radians. */
  readonly stride: number;
}

const n = (f: number, z: number, s: number, r: number): Node => [f, z, s, r];
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const ease = (k: number) => k * k * (3 - 2 * k);
const clamp = (k: number) => Math.min(1, Math.max(0, k));

export interface PersonBuild {
  readonly heightK: number;
  /** Limb and body thickness. */
  readonly widthK: number;
  /** 0 upright, 1 Mimic's old back. */
  readonly hunch: number;
}

/** A stickman, to the game's proportions: bent with age at `hunch` 1. */
export function personShape(b: PersonBuild, pose: PersonPose): Shape {
  const h = b.heightK;
  const w = 0.062 * b.widthK;
  const bend = b.hunch;
  const sw = pose.walking ? Math.sin(pose.stride) * 0.24 : 0;
  const pelvis = n(-0.05 * bend, mix(0.86, 0.74, bend) * h, 0, w * 1.5);
  const back = n(-0.07 * bend, mix(1.08, 1.0, bend) * h, 0, w * 1.55);
  const chest = n(mix(0, 0.14, bend), mix(1.3, 1.17, bend) * h, 0, w * 1.7);
  const head = n(mix(0.02, 0.45, bend), mix(1.66, 1.34, bend) * h, 0, 0.165 * Math.sqrt(b.widthK) * h);
  const arm = (side: number): Node[] => {
    const s = side * 0.17 * b.widthK;
    // His right hand rests out on the stick.
    const cane = bend > 0 && side > 0;
    const hand = cane ? n(0.55, 0.82 * h, s, w * 1.1) : n(0.08 - side * sw, 0.78 * h, s * 1.3, w * 1.1);
    return [
      n(chest[0], chest[1], s * 0.8, w * 1.25),
      n((chest[0] + hand[0]) / 2 - 0.08, (chest[1] + hand[1]) / 2, s * 1.25, w),
      hand,
      n(hand[0] + 0.03, hand[1] - 0.03, hand[2], w * 1.05),
    ];
  };
  const leg = (side: number): Node[] => {
    const s = side * 0.1 * b.widthK;
    const step = side * sw;
    return [
      n(pelvis[0], pelvis[1], s, w * 1.35),
      n(0.1 * bend + step * 0.6, mix(0.46, 0.42, bend) * h, s * 1.1, w * 1.1),
      n(-0.02 + step, 0.08, s * 1.2, w),
      n(0.11 + step, 0.05, s * 1.2, w),
    ];
  };
  const neck = [
    n(chest[0] + 0.03, chest[1] + 0.06, 0, w * 1.1),
    n(mix(head[0], chest[0], 0.35), mix(head[1], chest[1], 0.35), 0, w),
  ];
  return {
    spine: [
      pelvis,
      n((pelvis[0] + back[0]) / 2, (pelvis[1] + back[1]) / 2, 0, w * 1.45),
      back,
      n((back[0] + chest[0]) / 2, (back[1] + chest[1]) / 2 + 0.05 * bend, 0, w * 1.6),
      chest,
    ],
    neck,
    head: [head, n(head[0] + 0.02, head[1], 0, head[3] * 0.9)],
    foreL: arm(-1),
    foreR: arm(1),
    hindL: leg(-1),
    hindR: leg(1),
  };
}

/** One body `k` of the way into another, part by part. */
export function morphShape(from: Shape, to: Shape, k: number): Shape {
  const t = ease(clamp(k));
  const out = {} as Shape;
  for (const part of PARTS)
    out[part] = from[part].map((a, i) => {
      const b = to[part][i]!;
      return n(mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t), mix(a[3], b[3], t));
    });
  return out;
}

/** The same body swollen: its limbs and trunk `by` times as thick, and stooping lower (a man on his way to being an animal). */
export function swollen(shape: Shape, by: number, stoop: number): Shape {
  const out = {} as Shape;
  for (const part of PARTS)
    out[part] = shape[part].map(([f, z, s, r]) =>
      n(
        f + stoop * Math.max(0, z - 0.7) * 0.7,
        z - stoop * Math.max(0, z - 0.7) * 0.45,
        s * (1 + (by - 1) * 0.5),
        r * (part === 'head' ? 1 + (by - 1) * 0.3 : by),
      ),
    );
  return out;
}
