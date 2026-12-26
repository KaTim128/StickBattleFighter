import type { Graphics } from 'pixi.js';
import type { SolvedSkeleton } from '../animation/skeleton';
import { seeded } from './painted-light';

/**
 * Gutrot's infection on a fighter's body (owner, 26/12/2026): torn bites that weep, blackened veins that branch out of them along the limbs and up the neck,
 * bruised and rotting skin round the veins, and a sick shimmer that beats along them like a pulse. It starts at the bitten arm and has taken the whole body
 * at six stacks. Everything follows the drawn bones, so it moves with the fighter. Colours are plum, black-red and rust, never green. Presentation only.
 */
type P = { readonly x: number; readonly y: number };

const VEIN = 0x24060f;
const SORE = 0xd98a62;
const PULSE = 0xff6a48;
const BRUISE = [0x5b2342, 0x74304a, 0x8a5a2c, 0x431a34] as const;
/** The infection is fully grown at this many stacks. */
const MOST = 6;

/** Fixed random numbers per limb, so the pattern never flickers; worked out once. */
const NOISE: readonly (readonly number[])[] = Array.from({ length: 6 }, (_, i) => {
  const r = seeded(411, i);
  return Array.from({ length: 48 }, () => r());
});

/** A point `t` (0..1) of the way along a chain of bones, `off` metres to its side. */
function along(pts: readonly P[], t: number, off: number): P {
  const k = Math.min(pts.length - 2, Math.floor(t * (pts.length - 1)));
  const f = t * (pts.length - 1) - k;
  const [a, b] = [pts[k]!, pts[k + 1]!];
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  const n = Math.hypot(dx, dy) || 1;
  return { x: a.x + dx * f - (dy / n) * off, y: a.y + dy * f + (dx / n) * off };
}

/** How far a limb has been taken, 0..1: it starts at `from` stacks and is gone one and a half stacks later. */
const taken = (level: number, from: number): number => Math.max(0, Math.min(1, (level - from) / 1.5));

export function drawInfectedBody(
  g: Graphics,
  s: SolvedSkeleton,
  /** Eased stacks, 0..6. */
  level: number,
  stacks: number,
  timeS: number,
  headRadius: number,
  limbWidth: number,
): void {
  const w = limbWidth;
  // Each limb from where the rot enters it: the bitten front arm first, then the body, and the head last.
  const limbs: readonly { pts: readonly P[]; from: number; width: number }[] = [
    { pts: [s.armBack[2], s.armBack[1], s.armBack[0]], from: 3, width: w * 0.42 },
    { pts: [s.pelvis, s.legBack[1], s.legBack[2]], from: 3.4, width: w * 0.5 },
    {
      pts: [s.chest, { x: (s.chest.x + s.pelvis.x) / 2, y: (s.chest.y + s.pelvis.y) / 2 }, s.pelvis],
      from: 0.4,
      width: w * 0.95,
    },
    { pts: [s.pelvis, s.legFront[1], s.legFront[2]], from: 1.6, width: w * 0.5 },
    { pts: [s.armFront[2], s.armFront[1], s.armFront[0]], from: -0.6, width: w * 0.42 },
  ];
  const beat = 0.5 + 0.5 * Math.sin(timeS * 6.2);
  limbs.forEach((limb, i) => {
    const grown = taken(level, limb.from);
    if (grown <= 0.02) return;
    const n = NOISE[i]!;
    // Bruised, rotting skin: overlapping uneven patches, wider than they are tall, lying along the limb.
    for (let k = 0; k < 6; k++) {
      const t = (k + 0.5) / 6;
      if (t > grown) break;
      const p = along(limb.pts, t, (n[k]! - 0.5) * limb.width * 0.8);
      const q = along(limb.pts, Math.min(1, t + 0.05), 0);
      const size = limb.width * (0.75 + n[k + 6]! * 0.7);
      const turn = Math.atan2(q.y - p.y, q.x - p.x);
      const patch: number[] = [];
      for (let e = 0; e < 7; e++) {
        const a = (e / 7) * Math.PI * 2;
        const rr = size * (0.72 + n[(k * 7 + e) % 48]! * 0.5);
        const [u, v] = [Math.cos(a) * rr * 1.5, Math.sin(a) * rr * 0.8];
        patch.push(p.x + u * Math.cos(turn) - v * Math.sin(turn), p.y + u * Math.sin(turn) + v * Math.cos(turn));
      }
      g.poly(patch).fill({ color: BRUISE[(k + i) % 4]!, alpha: 0.5 });
    }
    // Two veins winding along the limb, with twigs; a hot pulse runs up them.
    for (const side of [-1, 1]) {
      const vein: P[] = [];
      const steps = 9;
      for (let k = 0; k <= steps; k++) {
        const t = (k / steps) * grown;
        vein.push(along(limb.pts, t, side * limb.width * (0.2 + 0.6 * n[(k + (side > 0 ? 12 : 24)) % 48]!)));
      }
      const line = (width: number, color: number, alpha: number, a = 0, b = steps): void => {
        g.moveTo(vein[a]!.x, vein[a]!.y);
        for (let k = a + 1; k <= b; k++) g.lineTo(vein[k]!.x, vein[k]!.y);
        g.stroke({ width, color, alpha, cap: 'round', join: 'round' });
      };
      // A sore, inflamed edge first, so the veins read on dark clothes as well as on pale skin.
      line(w * 0.32, SORE, 0.5);
      line(w * 0.17, VEIN, 0.95);
      for (let k = 1; k < steps; k += 2) {
        const p = vein[k]!;
        const t = along(
          limb.pts,
          Math.min(1, ((k + 0.9) / steps) * grown),
          side * limb.width * (1.05 - 1.5 * n[k + 30]!),
        );
        g.moveTo(p.x, p.y)
          .lineTo(t.x, t.y)
          .stroke({ width: w * 0.085, color: VEIN, alpha: 0.85, cap: 'round' });
      }
      const at = Math.floor(((timeS * 0.9 + i * 0.23 + (side > 0 ? 0.4 : 0)) % 1) * (steps - 1));
      line(w * 0.1, PULSE, 0.55 + 0.35 * beat, at, at + 2);
    }
  });

  // The bites: a ragged wet hole ringed with tooth marks, weeping down the body. One for every two stacks.
  const wounds: readonly (readonly [P, number])[] = [
    [along([s.armFront[0], s.armFront[1], s.armFront[2]], 0.62, 0), 0],
    [along([s.chest, s.pelvis], 0.38, w * 0.25), 1],
    [along([s.legFront[0], s.legFront[1], s.legFront[2]], 0.3, 0), 3],
  ];
  wounds.forEach(([p, from], i) => {
    const open = Math.max(0, Math.min(1, level - from));
    if (open <= 0.02) return;
    const r = w * 0.42 * open;
    const n = NOISE[5]!;
    const hole = (k: number): number[] =>
      Array.from({ length: 9 }, (_, e) => {
        const a = (e / 9) * Math.PI * 2 + i;
        const rr = r * k * (0.72 + n[e + i * 9]! * 0.56);
        return [p.x + Math.cos(a) * rr * 1.15, p.y + Math.sin(a) * rr * 0.85];
      }).flat();
    g.poly(hole(1.35)).fill({ color: 0x4a1020, alpha: 0.9 });
    g.poly(hole(0.95)).fill(0x9a1f22);
    g.poly(hole(0.55)).fill(0x2a060a);
    for (let e = 0; e < 6; e++) {
      const a = (e / 6) * Math.PI * 2 + 0.4;
      g.ellipse(p.x + Math.cos(a) * r * 1.6, p.y + Math.sin(a) * r * 1.2, r * 0.17, r * 0.24).fill(0x3a0a12);
    }
    g.ellipse(p.x - r * 0.3, p.y - r * 0.35, r * 0.26, r * 0.13).fill({ color: 0xffb7a0, alpha: 0.75 });
    // It runs, gathers and falls.
    const fall = (timeS * 0.7 + i * 0.37) % 1;
    g.moveTo(p.x, p.y + r * 0.5)
      .lineTo(p.x + r * 0.12, p.y + r * (1.5 + Math.min(1, fall * 2) * 1.2))
      .stroke({ width: r * 0.32, color: 0x6e1420, alpha: 0.9, cap: 'round' });
    if (fall > 0.5) {
      const f = (fall - 0.5) * 2;
      g.ellipse(p.x + r * 0.12, p.y + r * 2.7 + f * f * 0.5, r * 0.2, r * 0.32).fill({ color: 0x8a1a24, alpha: 1 - f });
    }
  });

  // At last it climbs the neck: veins fan over the jaw and the eye on that side clouds.
  const face = taken(level, 4);
  if (face > 0.02) {
    const r = headRadius;
    const n = NOISE[5]!;
    for (let k = 0; k < 5; k++) {
      const a = Math.PI * (0.18 + k * 0.16);
      const reach = r * (0.55 + n[k]! * 0.4) * face;
      const root = { x: s.head.x + Math.cos(a) * r * 0.92, y: s.head.y + Math.sin(a) * r * 0.92 };
      const mid = {
        x: root.x - Math.cos(a) * reach * 0.5 + r * 0.1 * (n[k + 9]! - 0.5),
        y: root.y - Math.sin(a) * reach * 0.6,
      };
      g.moveTo(root.x, root.y)
        .lineTo(mid.x, mid.y)
        .lineTo(root.x - Math.cos(a) * reach + r * 0.16 * (n[k + 14]! - 0.5), root.y - Math.sin(a) * reach * 1.15)
        .stroke({ width: w * 0.1, color: VEIN, alpha: 0.88, cap: 'round', join: 'round' });
    }
  }

  // Foul breath of it hanging round the body, a little more with every stack.
  for (let i = 0; i < 4; i++) {
    const t = (timeS * 0.28 + i / 4) % 1;
    const y = s.pelvis.y + (s.head.y - s.pelvis.y) * t * 1.2;
    const x = s.pelvis.x + Math.sin(i * 2.6 + timeS * 0.9) * headRadius * (1.2 + t);
    g.circle(x, y, headRadius * (0.45 + t * 0.7)).fill({
      color: 0x6a3a4c,
      alpha: 0.13 * Math.min(1, level / 3) * Math.sin(t * Math.PI),
    });
  }

  // How bad it is, over the head: six slim marks that fill one by one.
  const y = s.head.y - headRadius * 1.95;
  const [mw, mh] = [headRadius * 0.42, headRadius * 0.24];
  for (let i = 0; i < MOST; i++) {
    const x = s.head.x + (i - 2.5) * headRadius * 0.4;
    const mark = [x - mw * 0.35, y + mh, x + mw * 0.05, y - mh, x + mw * 0.55, y - mh, x + mw * 0.15, y + mh];
    g.poly(mark)
      .fill({ color: i < stacks ? (stacks === MOST ? PULSE : 0xb8344a) : 0x1a1216, alpha: i < stacks ? 0.95 : 0.4 })
      .stroke({ width: headRadius * 0.05, color: 0x14060a, alpha: 0.8 });
  }
}
