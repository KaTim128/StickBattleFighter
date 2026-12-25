import { Graphics } from 'pixi.js';
import { describe, expect, it } from 'vitest';
import type { BeastKind, BeastMove } from '../../../src/abilities/ability-def';
import { MIMIC_KIT } from '../../../src/data/abilities/mimic';
import { BEAST_BODIES } from '../../../src/data/presentation/beast-bodies';
import type { MovePart } from '../../../src/rendering/beast-moves';
import {
  type BeastAct,
  type BeastAnim,
  beastPose,
  blendPose,
  otherSideLeads,
  strikeCurve,
} from '../../../src/rendering/beast-pose';
import { Skeleton } from '../../../src/rendering/beast-skeleton';
import { drawBeast } from '../../../src/rendering/beast-view';

/** Mimic's five animals: solid bodies built like Kahrok's bison, and how each of them moves (TD-406). */
const KINDS = Object.keys(BEAST_BODIES) as BeastKind[];
const ANIMS: BeastAnim[] = ['idle', 'walk', 'run', 'leap', 'land', 'swipe', 'strike'];
const act = (o: Partial<BeastAct> = {}): BeastAct => ({ anim: 'idle', k: 0, stride: 0, t: 0, hurt: 0, down: 0, ...o });

function box(kind: BeastKind, a: BeastAct, heading = 0) {
  const g = new Graphics();
  drawBeast(g, { kind, pose: beastPose(kind, a), heading, lead: 1, alpha: 1, wide: 1, tall: 1 }, 0);
  const { minX, minY, maxX, maxY } = g.context.bounds;
  return { minX, minY, maxX, maxY, w: maxX - minX, h: maxY - minY };
}

describe.each(KINDS)('%s', (kind) => {
  it('draws a whole body in every action, from every side', () => {
    for (const anim of ANIMS)
      for (const k of [0, 0.3, 0.6, 1]) {
        const b = box(kind, act({ anim, k, stride: k * 6, t: k * 3 }), k * 6);
        expect(Object.values(b).every(Number.isFinite)).toBe(true);
        expect(Math.min(b.w, b.h)).toBeGreaterThan(0.35); // metres
      }
  });

  it('has depth: head on it is still a body, not a card on edge', () => {
    const wide = Math.max(...[0, 1, 2, 3, 4, 5].map((h) => box(kind, act(), h).w));
    const thin = Math.min(...[0, 1, 2, 3, 4, 5].map((h) => box(kind, act(), h).w));
    expect(thin / wide).toBeGreaterThan(0.2);
  });

  it('walks, runs, strikes and falls in poses of their own', () => {
    const seen = new Set(
      [
        act(),
        act({ anim: 'walk', stride: 1 }),
        act({ anim: 'run', stride: 1 }),
        act({ anim: 'strike', k: 0.5 }),
        act({ hurt: 1 }),
        act({ down: 1 }),
      ].map((a) => JSON.stringify(beastPose(kind, a))),
    );
    expect(seen.size).toBe(6);
  });

  it('blends from one pose into the next without a jump at either end', () => {
    const from = beastPose(kind, act());
    const to = beastPose(kind, act({ anim: 'strike', k: 0.4 }));
    const at = (p: ReturnType<typeof beastPose>) => {
      const s = new Skeleton(BEAST_BODIES[kind]);
      s.bend(p);
      return Object.values(s.bones).flatMap((m) => [...m]);
    };
    const near = (a: number[], b: number[]) => a.every((v, i) => Math.abs(v - b[i]!) < 1e-6);
    expect(near(at(blendPose(from, to, 0)), at(from))).toBe(true);
    expect(near(at(blendPose(from, to, 1)), at(to))).toBe(true);
  });

  it('leads with either side: changed over twice it is the same pose', () => {
    const p = beastPose(kind, act({ anim: 'swipe', k: 0.5 }));
    expect(otherSideLeads(otherSideLeads(p))).toEqual(p);
  });
});

const PARTS: MovePart[] = ['windup', 'hop', 'travel', 'strike', 'grip', 'recover'];
const MOVES = Object.entries(MIMIC_KIT.forms!).flatMap(([kind, f]) =>
  [f!.a1, f!.a2, f!.a3].map((d) => [d.id as BeastMove, kind as BeastKind] as const),
);

describe('the fifteen abilities', () => {
  const pose = (move: BeastMove, kind: BeastKind, part: MovePart, k: number) =>
    act({ anim: 'move', move: { move, part, k, s: k * 0.4 }, k });

  it.each(MOVES)('%s: a whole body in every part of it', (move, kind) => {
    for (const part of PARTS)
      for (const k of [0, 0.5, 1]) {
        const b = box(kind, pose(move, kind, part, k), k * 6);
        expect(Object.values(b).every(Number.isFinite)).toBe(true);
        expect(Math.min(b.w, b.h)).toBeGreaterThan(0.3);
      }
  });

  it.each(MOVES)('%s: the warning is not the blow', (move, kind) => {
    const [warn, go] = [pose(move, kind, 'windup', 0.8), pose(move, kind, 'travel', 0.6)].map((a) =>
      beastPose(kind, a),
    );
    const strike = beastPose(kind, pose(move, kind, 'strike', 0.4));
    expect(JSON.stringify(warn)).not.toBe(JSON.stringify(go));
    expect(JSON.stringify(warn)).not.toBe(JSON.stringify(strike));
  });

  it('no two are acted alike', () => {
    const acted = MOVES.map(([m, k]) => PARTS.map((p) => JSON.stringify(beastPose(k, pose(m, k, p, 0.4)))).join());
    expect(new Set(acted).size).toBe(15);
  });
});

describe('the animals together', () => {
  it('a blow is drawn back, thrown forward, then settled', () => {
    expect(strikeCurve(0)).toBeCloseTo(0);
    expect(strikeCurve(0.3)).toBeLessThan(-0.3);
    expect(strikeCurve(0.55)).toBeCloseTo(1);
    expect(strikeCurve(1)).toBeCloseTo(0);
  });

  it('each strikes in its own way', () => {
    const strikes = KINDS.map((k) => JSON.stringify(beastPose(k, act({ anim: 'strike', k: 0.5 }))));
    expect(new Set(strikes).size).toBe(KINDS.length);
  });

  it('the eagle is the smallest of them and the four-legged ones lie lower when felled', () => {
    const area = (k: BeastKind) => box(k, act()).w * box(k, act()).h;
    for (const k of KINDS) if (k !== 'eagle') expect(area(k)).toBeGreaterThan(area('eagle'));
    for (const k of KINDS) if (k !== 'eagle') expect(box(k, act({ down: 1 })).minY).toBeGreaterThan(box(k, act()).minY);
  });

  it('the crocodile shuts its mouth at rest and opens it wide to bite', () => {
    const jaw = (a: BeastAct) => Math.abs(beastPose('crocodile', a).bones.jaw ?? 0);
    expect(jaw(act())).toBeLessThan(0.05);
    expect(jaw(act({ anim: 'swipe', k: 0.3 }))).toBeGreaterThan(0.3);
  });
});
