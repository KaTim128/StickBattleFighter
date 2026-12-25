import type { Graphics } from 'pixi.js';
import type { Point, SolvedSkeleton } from '../animation/skeleton';
import { hammerForm } from '../animation/wield';
import type { PropMesh } from './figure3d/figure-mesh';
import { angleOf, HELD_ROLL_RAD } from './figure3d/held-items';
import { type BladeAt, drawSlashRibbon } from './slash-ribbon';

/**
 * Prismor's crystal weapons (owner, 25/12/2026: "physically connected to his hand", "proper grip", "realistic swinging arcs"). Every weapon has a real hilt with
 * the middle of its grip in his fist; the pose's wrists decide where it points (`wield.ts`). A fast blade leaves a pale streak along the arc it cut.
 */
export interface CrystalArmsState {
  readonly kind: string;
  /** 0..1 how far the crystal has grown. */
  readonly form: number;
  readonly strike: { readonly kind: 'finale' | 'hammer'; readonly k: number } | null;
  /** How far each hand turns its weapon up from the forearm, radians. */
  readonly wrists: readonly [front: number, back: number];
  readonly solid: ((item: string, behind?: boolean) => PropMesh | null) | undefined;
  readonly t: number;
}

const BLADE_M = { sword: 0.96, longsword: 1.54 } as const;
/** From the leading hand to the middle of the hammer's head, and from its butt to that hand. */
const HAMMER = { ahead: 0.72, behind: 0.52 } as const;
const STREAK = { colour: 0x8f84ff, edge: 0xd8d2ff, ink: null, alpha: 0.72 } as const;
const STREAK_S = 0.16;
/** A tip slower than this is being carried, not swung, m/s. */
const SWUNG_MPS = 7;
const GLOW = 0x9fd8ff;

interface Moment extends BladeAt {
  readonly t: number;
}

const along = (p: Point, a: number, m: number): Point => ({ x: p.x + Math.cos(a) * m, y: p.y + Math.sin(a) * m });

export class CrystalArms {
  private readonly cuts = new Map<'front' | 'back', Moment[]>();

  draw(g: Graphics, fire: Graphics, s: SolvedSkeleton, st: CrystalArmsState): void {
    const { form, strike, wrists } = st;
    const [front, back] = [s.armFront[2], s.armBack[2]];
    const fa = angleOf(s.armFront[1], front) - wrists[0];
    const ba = angleOf(s.armBack[1], back) - wrists[1];
    if (st.kind === 'longsword') {
      this.sword(g, fire, st, 'crystal-longsword', front, fa, form);
      this.streak(g, st, 'front', along(front, fa, BLADE_M.longsword * form), along(front, fa, 0.75 * form));
      return;
    }
    const hammer = strike?.kind === 'hammer' ? hammerForm(strike.k) : 0;
    if (hammer > 0.02) {
      const head = this.hammer(g, fire, st, front, fa, hammer * form);
      this.streak(g, st, 'front', along(head, fa, 0.18), along(front, fa, HAMMER.ahead * 0.55));
    }
    // The swords run into the hammer as it grows, and out of it again.
    const blades = form * (1 - Math.min(1, hammer * 1.6));
    if (blades < 0.03) return;
    if (strike?.kind === 'finale') {
      // The striking hand itself has become the blade, from the wrist out.
      const reach = 1.25 * Math.min(1, 0.35 + strike.k * 2.2) * form;
      const wrist = along(s.armBack[1], ba, Math.hypot(back.x - s.armBack[1].x, back.y - s.armBack[1].y) * 0.55);
      const solid = st.solid?.('crystal-blade', true);
      if (solid) solid.lay({ ...wrist, angle: ba, long: reach, wide: 0.24, roll: HELD_ROLL_RAD });
      else flatBlade(g, wrist, ba, reach, 0.2);
      this.streak(g, st, 'back', along(wrist, ba, reach), along(wrist, ba, reach * 0.5));
    } else {
      this.sword(g, fire, st, 'crystal-sword', back, ba, blades, true);
      this.streak(g, st, 'back', along(back, ba, BLADE_M.sword * blades), along(back, ba, 0.42 * blades));
    }
    this.sword(g, fire, st, 'crystal-sword', front, fa, blades);
    if (hammer <= 0.02)
      this.streak(g, st, 'front', along(front, fa, BLADE_M.sword * blades), along(front, fa, 0.42 * blades));
  }

  /** A sword in a fist: the hilt is whole at once, the blade grows out of its guard. */
  private sword(
    g: Graphics,
    fire: Graphics,
    st: CrystalArmsState,
    item: 'crystal-sword' | 'crystal-longsword',
    hand: Point,
    angle: number,
    form: number,
    far = false,
  ): void {
    const long = item === 'crystal-longsword' ? BLADE_M.longsword : BLADE_M.sword;
    const guard = along(hand, angle, 0.08);
    // The far hand's sword is on the far side of him.
    const solid = st.solid?.(item, far);
    const hilt = Math.min(1, form * 3);
    if (solid)
      solid
        .lay({ ...guard, angle, long: form, wide: 0.4 + 0.6 * form, roll: HELD_ROLL_RAD })
        .lay({ ...hand, angle, long: hilt, wide: hilt, roll: HELD_ROLL_RAD }, 1);
    else flatBlade(g, along(hand, angle, -0.08), angle, long * form, item === 'crystal-longsword' ? 0.2 : 0.13);
    if (form < 0.98) {
      const tip = along(hand, angle, long * form);
      fire.circle(tip.x, tip.y, 0.14 * (1.4 - form)).fill({ color: GLOW, alpha: 0.6 * (1 - form) + 0.1 });
    }
  }

  /** The hammer in both fists: its haft runs through them and on to the head. Gives the middle of the head. */
  private hammer(g: Graphics, fire: Graphics, st: CrystalArmsState, hand: Point, angle: number, form: number): Point {
    const butt = along(hand, angle, -HAMMER.behind * Math.min(1, form * 1.6));
    const head = along(hand, angle, HAMMER.ahead * form);
    const solid = st.solid?.('crystal-hammer');
    const size = 0.15 + 0.85 * form;
    if (solid)
      solid
        .lay({ ...butt, angle, long: Math.hypot(head.x - butt.x, head.y - butt.y), roll: HELD_ROLL_RAD })
        .lay({ ...head, angle, long: size, wide: size, roll: HELD_ROLL_RAD }, 1);
    else {
      flatBlade(g, butt, angle, Math.hypot(head.x - butt.x, head.y - butt.y) * 1.1, 0.08);
      flatBlade(g, along(head, angle + Math.PI / 2, -0.32 * size), angle + Math.PI / 2, 0.64 * size, 0.4 * size);
    }
    if (form < 0.98) fire.circle(head.x, head.y, 0.42 * size).fill({ color: GLOW, alpha: 0.5 * (1 - form) });
    return head;
  }

  /** Remembers where a blade has just been, and draws the streak it left if it went fast enough. */
  private streak(g: Graphics, st: CrystalArmsState, hand: 'front' | 'back', tip: Point, inner: Point): void {
    let cut = this.cuts.get(hand);
    if (!cut) {
      cut = [];
      this.cuts.set(hand, cut);
    }
    const last = cut[cut.length - 1];
    // The clock was turned back or stood still for long: this is another moment altogether.
    if (last && (st.t < last.t || st.t - last.t > 0.12)) cut.length = 0;
    const at = { x: tip.x, y: tip.y, ix: inner.x, iy: inner.y, t: st.t };
    const [p, q] = [cut[cut.length - 2], cut[cut.length - 1]];
    if (!q) cut.push(at);
    else if (st.t > q.t && Math.hypot(at.x - q.x, at.y - q.y) > 0.04) {
      // Drawn back and then swung: the cut begins where the blade turned round.
      if (p && (q.x - p.x) * (at.x - q.x) + (q.y - p.y) * (at.y - q.y) < 0) cut.splice(0, cut.length - 1);
      cut.push(at);
    }
    while (cut.length > 0 && st.t - cut[0]!.t > STREAK_S) cut.shift();
    if (cut.length < 3) return;
    let far = 0;
    for (let i = 1; i < cut.length; i++) far += Math.hypot(cut[i]!.x - cut[i - 1]!.x, cut[i]!.y - cut[i - 1]!.y);
    const speed = far / Math.max(0.02, st.t - cut[0]!.t);
    drawSlashRibbon(g, cut, Math.min(1, Math.max(0, speed / SWUNG_MPS - 1)), 1, STREAK);
  }
}

/** A plain crystal blade, for before the solid ones have arrived. */
function flatBlade(g: Graphics, at: Point, angle: number, long: number, wide: number): void {
  if (long < 0.03) return;
  const q = (a: number, b: number): number[] => {
    const p = along(along(at, angle, long * a), angle + Math.PI / 2, wide * b);
    return [p.x, p.y];
  };
  g.poly([
    ...q(0, -0.35),
    ...q(0.12, -0.5),
    ...q(0.8, -0.32),
    ...q(1, 0),
    ...q(0.8, 0.32),
    ...q(0.12, 0.5),
    ...q(0, 0.35),
  ])
    .fill(0x4338c9)
    .stroke({ width: 0.016, color: 0x120d38, join: 'round' });
  g.poly([...q(0, -0.35), ...q(0.12, -0.5), ...q(0.8, -0.32), ...q(1, 0), ...q(0, 0)]).fill(0xb9b0ff);
}
