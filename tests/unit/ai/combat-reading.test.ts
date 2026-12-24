import { describe, expect, it } from 'vitest';
import { type BrainView, FighterBrain } from '../../../src/ai/fighter-brain';
import { FoeReader } from '../../../src/ai/foe-reader';
import { BRAIN_DESIGNS } from '../../../src/data/ai/brains';
import { DIFFICULTIES } from '../../../src/data/ai/difficulty';

/** Owner brief, 24/12/2026: the AI reads what its opponent has done, baits, and does not back into walls or run for ever. */
function rng(seed = 1) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

type Target = NonNullable<BrainView['target']>;

function view(
  over: Partial<Omit<BrainView, 'self' | 'target' | 'difficulty'>> & {
    target?: Partial<Target>;
    difficulty?: keyof typeof DIFFICULTIES;
  } = {},
): BrainView {
  const { target, difficulty, ...rest } = over;
  return {
    timeS: 10,
    self: { x: 0, y: 0, floorM: 0, airborne: false, canAct: true, busy: false, hpFrac: 1 },
    target: {
      x: 3,
      y: 0,
      vx: 0,
      vy: 0,
      floorM: 0,
      hpFrac: 1,
      down: false,
      helpless: false,
      attacking: false,
      cursed: false,
      toxicity: 0,
      ...target,
    },
    meleeReachM: 1.3,
    canClimb: false,
    abilities: [],
    profile: { aggression: 0.5, attackEveryS: 0.8, reactionS: 0.25 },
    design: BRAIN_DESIGNS['inferno-ai']!,
    difficulty: DIFFICULTIES[difficulty ?? 'expert'],
    route: null,
    random: rng(7),
    ...rest,
  };
}

const at = (timeS: number, over: Parameters<typeof view>[0] = {}) => view({ ...over, timeS });
const bolt = { reachM: 9, ult: false, id: 'bolt', cooldownS: 10, area: false };

describe('reading the opponent', () => {
  it('presses for a while after a big move is spent, not after a small one', () => {
    const big = new FoeReader();
    big.observe(at(1, { foeCast: bolt }));
    expect(big.pressing(1)).toBe(false);
    big.observe(at(1.5));
    expect(big.pressing(3)).toBe(true);
    expect(big.pressing(20)).toBe(false);
    const small = new FoeReader();
    small.observe(at(1, { foeCast: { ...bolt, cooldownS: 3 } }));
    small.observe(at(1.5));
    expect(small.pressing(2)).toBe(false);
  });

  it('knows a swing that missed from one that hit', () => {
    const miss = new FoeReader();
    miss.observe(at(1, { target: { x: 1.5, attacking: true } }));
    miss.observe(at(1.3, { target: { x: 1.5 } }));
    expect(miss.whiffed(1.4)).toBe(true);
    const hit = new FoeReader();
    const hurt = at(1.3, { target: { x: 1.5 } });
    hit.observe(at(1, { target: { x: 1.5, attacking: true } }));
    hit.observe({ ...hurt, self: { ...hurt.self, hpFrac: 0.8 } });
    expect(hit.whiffed(1.4)).toBe(false);
  });

  it('spots habits: a move leaned on, jumping in and running away', () => {
    const r = new FoeReader();
    let t = 1;
    for (let i = 0; i < 3; i++) {
      r.observe(at(t, { foeCast: bolt, target: { airborne: true, attacking: true } }));
      t += 0.5;
      r.observe(at(t));
      t += 0.5;
    }
    expect(r.leansOn('bolt')).toBe(true);
    expect(r.favouriteSpent(t)).toBe(true);
    expect(r.favouriteSpent(t + 30)).toBe(false);
    expect(r.jumpsIn).toBe(true);
    expect(r.runsAway).toBe(false);
    for (let i = 0; i < 100; i++) r.observe(at(t + i * 0.1, { target: { vx: 4 } }));
    expect(r.runsAway).toBe(true);
  });

  it('slides along a wall instead of backing into it', () => {
    // Much too close for its range, with a wall behind (every spot with x < 0).
    const backOff = (open?: (x: number) => boolean) => {
      const difficulty = 'expert';
      const b = new FighterBrain();
      const design = { ...BRAIN_DESIGNS['psion-ai']!, meleeBias: 0, movement: 'kite' as const };
      let out = b.think(view({ timeS: 1, difficulty, design, target: { x: 2 }, open }));
      for (let i = 1; i < 10; i++)
        out = b.think(view({ difficulty, design, target: { x: 2 }, timeS: 1 + i * 0.05, open }));
      return out.move;
    };
    const walled = backOff((x) => x >= -0.1);
    expect(walled.x).toBeGreaterThanOrEqual(-0.1);
    expect(Math.abs(walled.y)).toBeGreaterThan(0.3);
    expect(backOff().x).toBeLessThan(-0.5);
  });

  it('does not retreat for ever', () => {
    const b = new FighterBrain();
    const design = { ...BRAIN_DESIGNS['psion-ai']!, meleeBias: 0, movement: 'kite' as const, combos: [] };
    let circled = false;
    for (let i = 0; i < 200; i++) {
      const out = b.think(view({ difficulty: 'hard', design, target: { x: 2 }, timeS: 1 + i * 0.05 }));
      // After a few seconds of backing off it stops giving ground for a while.
      if (i * 0.05 > 3 && Math.abs(out.move.y) > 0.8 && Math.abs(out.move.x) < 0.3) circled = true;
    }
    expect(circled).toBe(true);
  });

  it('expert baits with different tricks; normal never does', () => {
    const tricks = (difficulty: keyof typeof DIFFICULTIES) => {
      const b = new FighterBrain();
      const inner = b as unknown as { bait: { kind: string; startS: number } | null };
      const seen: string[] = [];
      let last = -1;
      for (let i = 0; i < 2400; i++) {
        b.think(view({ difficulty, timeS: 1 + i * 0.05 }));
        if (inner.bait && inner.bait.startS !== last) {
          last = inner.bait.startS;
          seen.push(inner.bait.kind);
        }
      }
      return seen;
    };
    const expert = tricks('expert');
    expect(expert.length).toBeGreaterThan(2);
    expect(new Set(expert).size).toBeGreaterThan(1);
    expect(expert.every((k, i) => i === 0 || k !== expert[i - 1])).toBe(true);
    expect(tricks('normal')).toEqual([]);
  });
});
