import type { Graphics } from 'pixi.js';
import { INK, inked } from './graphic-black';

/**
 * 2.5D volume for every stickman (owner, 20/12/2026: "more convincing 2.5D, not flat drawings"). Two presentation-only passes read the solved skeleton, so they work
 * the same for every fighter model and every animation, and change no colours, proportions or gameplay:
 *  - `castPoseShadow`: the figure's own pose, projected onto the ground away from the light (up-left), so arms, legs and jumps are seen on the floor;
 *  - `drawVolume`: soft form shading over the limbs, torso and head: a core shadow on the side away from the light, a thin highlight on the lit side, a darker crease
 *    where limbs bend, and a shadow under the head and chin, so each part reads as a rounded solid rather than a flat band.
 */

export interface P {
  x: number;
  y: number;
}

/** The skeleton parts the passes need (the shape `solveSkeleton` returns). */
export interface VolumeSkeleton {
  readonly pelvis: P;
  readonly chest: P;
  readonly neck: P;
  readonly head: P;
  readonly armFront: readonly P[];
  readonly armBack: readonly P[];
  readonly legFront: readonly P[];
  readonly legBack: readonly P[];
}

/** Light from the upper left on screen: shadows fall down and to the right. */
const LIGHT_X = -0.62;
const LIGHT_Y = -0.78;
/** A point `h` metres above the floor casts its shadow this far right and down the ground. */
const THROW_X = 0.75;
const THROW_Y = 0.2;

/** The whole pose as one soft dark silhouette on the floor. Points are figure-local (feet at y = 0, up is negative); `liftM` is the hop above the floor. */
export function castPoseShadow(
  g: Graphics,
  s: VolumeSkeleton,
  facing: number,
  widthM: number,
  liftM: number,
  alpha: number,
): void {
  if (alpha <= 0.005) return;
  const ink = inked ? INK.colour : 0x120c06;
  const at = (p: P): P => {
    const h = Math.max(0, -p.y + liftM);
    return { x: p.x * facing + h * THROW_X, y: 0.02 + h * THROW_Y };
  };
  const chains: [readonly P[], number][] = [
    [[s.pelvis, s.chest, s.neck], widthM * 1.7],
    [s.legBack, widthM * 0.95],
    [s.legFront, widthM * 0.95],
    [s.armBack, widthM * 0.8],
    [s.armFront, widthM * 0.8],
  ];
  for (const [pts, w] of chains) {
    const q = pts.map(at);
    g.moveTo(q[0]!.x, q[0]!.y);
    for (const p of q.slice(1)) g.lineTo(p.x, p.y);
    g.stroke({ width: w, color: ink, alpha, cap: 'round', join: 'round' });
  }
  const h = at(s.head);
  g.ellipse(h.x, h.y, widthM * 0.95, widthM * 0.55).fill({ color: ink, alpha });
}

/** Width at each point of a limb, as a multiple of the limb width. */
const ARM_K = [1.2, 0.92, 0.72] as const;
const LEG_K = [1.4, 1.02, 0.78] as const;
const TORSO_K = [1.55, 2.15, 0.85] as const;

/** A body part to shade: a limb (its three joints), the torso or the head. */
export type VolumePart = readonly P[] | 'torso' | 'head';

/**
 * Form shading of ONE part, drawn right after that part (and before whatever is drawn over it) so that a nearer limb, the torso or a garment drawn later covers it. Drawing all
 * the shading in one pass over the finished body made the shading of far limbs and of hidden parts show through the near ones, so fighters looked see-through (owner, 20/12/2026).
 * `facing` mirrors the light so it always comes from the upper left of the screen.
 */
export function drawPartVolume(
  g: Graphics,
  s: VolumeSkeleton,
  part: VolumePart,
  facing: number,
  widthM: number,
  headRadius: number,
  /** 1 = standard; High graphics passes more (stronger shade and highlight, plus a rim light on the shadow side). */
  boost = 1,
  /** False for a hugely heavy build (Gutrot): joint discs read as stray circles on a body that large, so only the long form shading stays. */
  joints = true,
): void {
  const lx = LIGHT_X * facing;
  if (part === 'head') {
    // A shadow it casts under the chin onto the neck and shoulders, then a rounded crescent of shade and a soft highlight.
    const h = s.head;
    g.ellipse(s.neck.x - lx * 0.02, s.neck.y + 0.01, headRadius * 0.95, headRadius * 0.34).fill({
      color: 0x000000,
      alpha: 0.2,
    });
    g.ellipse(
      h.x - lx * headRadius * 0.22,
      h.y - LIGHT_Y * headRadius * 0.22,
      headRadius * 0.78,
      headRadius * 0.78,
    ).fill({
      color: 0x000000,
      alpha: 0.16,
    });
    g.circle(h.x + lx * headRadius * 0.42, h.y + LIGHT_Y * headRadius * 0.42, headRadius * 0.3).fill({
      color: 0xffffff,
      alpha: 0.2,
    });
    return;
  }
  const torso = part === 'torso';
  const pts: readonly P[] = torso ? [s.pelvis, s.chest, s.neck] : part;
  const k: readonly number[] = torso ? TORSO_K : pts === s.legFront || pts === s.legBack ? LEG_K : ARM_K;
  for (let i = 0; i + 1 < pts.length; i++) {
    const p = pts[i]!;
    const q = pts[i + 1]!;
    const dx = q.x - p.x;
    const dy = q.y - p.y;
    const l = Math.hypot(dx, dy) || 1;
    let nx = -dy / l;
    let ny = dx / l;
    if (nx * lx + ny * LIGHT_Y < 0) {
      nx = -nx;
      ny = -ny;
    }
    const a = (k[i] ?? 1) * widthM * 0.5;
    const b = (k[i + 1] ?? 1) * widthM * 0.5;
    // Core shadow on the side away from the light, with a softer wider band beneath it.
    for (const [off, wk, al] of [
      [-0.45, 0.7, 0.16 * boost],
      [-0.62, 0.38, 0.26 * boost],
    ] as const)
      g.moveTo(p.x + nx * a * off, p.y + ny * a * off)
        .lineTo(q.x + nx * b * off, q.y + ny * b * off)
        .stroke({ width: Math.min(a, b) * 2 * wk, color: 0x000000, alpha: al, cap: 'round' });
    // A thin highlight on the lit edge, brighter on the torso's shoulder side.
    g.moveTo(p.x + nx * a * 0.52, p.y + ny * a * 0.52)
      .lineTo(q.x + nx * b * 0.52, q.y + ny * b * 0.52)
      .stroke({
        width: Math.min(a, b) * 2 * 0.16,
        color: 0xffffff,
        alpha: (torso ? 0.22 : 0.13) * boost,
        cap: 'round',
      });
    if (boost > 1)
      // High graphics: a faint warm rim of bounced light on the shadow side, so the part reads as a round solid lit from two directions.
      g.moveTo(p.x - nx * a * 0.8, p.y - ny * a * 0.8)
        .lineTo(q.x - nx * b * 0.8, q.y - ny * b * 0.8)
        .stroke({ width: Math.min(a, b) * 2 * 0.1, color: 0xffd9a0, alpha: 0.12, cap: 'round' });
  }
  if (torso || !joints) return;
  // A crease where the limb bends (elbow, knee): darker on the inside of the bend.
  if (pts.length === 3) {
    const m = pts[1]!;
    g.circle(m.x - lx * widthM * 0.08, m.y - LIGHT_Y * widthM * 0.08, widthM * 0.42).fill({
      color: 0x000000,
      alpha: 0.11,
    });
    g.circle(m.x + lx * widthM * 0.12, m.y + LIGHT_Y * widthM * 0.12, widthM * 0.12).fill({
      color: 0xffffff,
      alpha: 0.14,
    });
  }
  // A rounded shoulder or hip where the limb roots into the torso.
  const j = pts[0]!;
  g.circle(j.x, j.y, widthM * 0.56).fill({ color: 0x000000, alpha: 0.07 });
  g.circle(j.x + lx * widthM * 0.16, j.y + LIGHT_Y * widthM * 0.16, widthM * 0.22).fill({
    color: 0xffffff,
    alpha: 0.13,
  });
}
