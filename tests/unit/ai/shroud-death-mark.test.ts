import { describe, expect, it } from 'vitest';
import { type BrainView, FighterBrain } from '../../../src/ai/fighter-brain';
import { BRAIN_DESIGNS } from '../../../src/data/ai/brains';
import { DIFFICULTIES } from '../../../src/data/ai/difficulty';

/** Owner, 16/12/2026: Shroud keeps away while Death Mark charges, then picks the blow that triples best for the moment. */
type Slot = 'a1' | 'a2' | 'a3' | 'a4' | 'ult';
interface Over {
  mark?: 'stalk' | 'ready' | null;
  foe?: { x: number; y: number; vx?: number; vy?: number };
  attacking?: boolean;
  helpless?: boolean;
  recovering?: boolean;
  down?: boolean;
  timeS?: number;
  ready?: Partial<Record<Slot, boolean>>;
}
const STRIKES: Partial<Record<Slot, { damage: number; reachM: number; windupS: number; setup?: boolean }>> = {
  a1: { damage: 70, reachM: 5.5, windupS: 0.1 }, // Bloodfade: the big lunge
  a3: { damage: 0, reachM: 7, windupS: 0.25, setup: true }, // Behind You: a teleport
  a4: { damage: 30, reachM: 2.2, windupS: 0.16 }, // Rending Flurry
};
function view(o: Over): BrainView {
  let seed = 11;
  const foe = o.foe ?? { x: 3, y: 0 };
  return {
    timeS: o.timeS ?? 30,
    self: {
      x: 0,
      y: 0,
      floorM: 0,
      airborne: false,
      canAct: true,
      busy: false,
      hpFrac: 1,
      mark: o.mark ?? null,
      basicDamage: { light: 16, heavy: 40 },
    },
    target: {
      x: foe.x,
      y: foe.y,
      vx: foe.vx ?? 0,
      vy: foe.vy ?? 0,
      floorM: 0,
      hpFrac: 1,
      down: o.down ?? false,
      helpless: o.helpless ?? false,
      attacking: o.attacking ?? false,
      recovering: o.recovering ?? false,
      cursed: false,
      toxicity: 0,
    },
    meleeReachM: 1.3,
    canClimb: false,
    abilities: (['a1', 'a2', 'a3', 'a4', 'ult'] as const).map((slot) => ({
      slot,
      ready: o.ready?.[slot] ?? false,
      ...(STRIKES[slot] ? { strike: STRIKES[slot] } : {}),
    })),
    profile: { aggression: 0.55, attackEveryS: 1.2, reactionS: 0.18 },
    design: BRAIN_DESIGNS['shroud-ai']!,
    difficulty: DIFFICULTIES.hard,
    route: null,
    random: () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    },
  };
}

describe('Shroud while Death Mark charges', () => {
  it('never attacks (any attack of his own breaks the stalk), even with the foe in reach and abilities ready', () => {
    const b = new FighterBrain();
    for (let i = 0; i < 40; i++) {
      const out = b.think(
        view({ mark: 'stalk', timeS: 30 + i * 0.1, foe: { x: 1.1, y: 0 }, ready: { a1: true, a4: true } }),
      );
      expect(out.melee).toBe(false);
      expect(out.heavy).toBe(false);
      expect(out.ability).toBeNull();
    }
  });

  it('backs away from a foe that is close, and keeps circling rather than standing still at a safe distance', () => {
    const near = new FighterBrain().think(view({ mark: 'stalk', foe: { x: 2, y: 0 } }));
    expect(near.move.x).toBeLessThan(-0.4); // away from a foe on his right
    const safe = new FighterBrain().think(view({ mark: 'stalk', foe: { x: 6.5, y: 0 } }));
    expect(Math.hypot(safe.move.x, safe.move.y)).toBeGreaterThan(0.5);
    expect(Math.abs(safe.move.y)).toBeGreaterThan(Math.abs(safe.move.x)); // sideways round him
  });

  it('closes slowly from far off instead of letting the foe go, and dodges a blow about to land', () => {
    const far = new FighterBrain().think(view({ mark: 'stalk', foe: { x: 12, y: 0 } }));
    expect(far.move.x).toBeGreaterThan(0);
    let dodged = false;
    const b = new FighterBrain();
    for (let i = 0; i < 20; i++)
      if (b.think(view({ mark: 'stalk', timeS: 30 + i, foe: { x: 2.5, y: 0 }, attacking: true })).dodge) dodged = true;
    expect(dodged).toBe(true);
  });

  it('turns the way he circles when a wall behind him stops him getting anywhere', () => {
    const b = new FighterBrain();
    const first = b.think(view({ mark: 'stalk', timeS: 30, foe: { x: 6.5, y: 0 } }));
    const later = b.think(view({ mark: 'stalk', timeS: 30.7, foe: { x: 6.5, y: 0 } })); // not one metre moved
    expect(Math.sign(later.move.y)).toBe(-Math.sign(first.move.y));
  });
});

describe('Shroud with Death Mark ready', () => {
  it('lunges with the hardest blow that reaches (Bloodfade) when it should land', () => {
    const out = new FighterBrain().think(
      view({ mark: 'ready', foe: { x: 4, y: 0 }, helpless: true, ready: { a1: true, a4: true } }),
    );
    expect(out.ability?.slot).toBe('a1');
  });

  it('chooses differently by the situation: Bloodfade on cooldown, he takes the next best blow in reach instead', () => {
    const close = new FighterBrain().think(
      view({ mark: 'ready', foe: { x: 1.8, y: 0 }, helpless: true, ready: { a1: false, a4: true } }),
    );
    expect(close.ability?.slot).toBe('a4');
    const hand = new FighterBrain().think(
      view({ mark: 'ready', foe: { x: 1.0, y: 0 }, helpless: true, ready: { a1: false, a4: false } }),
    );
    expect(hand.ability).toBeNull();
    expect(hand.heavy || hand.melee).toBe(true);
  });

  it('does not throw it away on a foe that is down, and holds back while the foe is swinging at him', () => {
    const down = new FighterBrain().think(
      view({ mark: 'ready', foe: { x: 3, y: 0 }, down: true, ready: { a1: true } }),
    );
    expect(down.ability).toBeNull();
    expect(down.melee || down.heavy).toBe(false);
    const swinging = new FighterBrain().think(
      view({ mark: 'ready', foe: { x: 4.5, y: 0 }, attacking: true, ready: { a1: true } }),
    );
    expect(swinging.ability).toBeNull();
  });

  it('waits at a distance for a good moment, then takes the best blow it has once it has waited long enough', () => {
    const b = new FighterBrain();
    // A fast, moving foe in reach: a poor bet, so he keeps the ring.
    const early = b.think(
      view({ mark: 'ready', timeS: 30, foe: { x: 5, y: 0, vx: 0, vy: 9 }, attacking: true, ready: { a1: true } }),
    );
    expect(early.ability).toBeNull();
    // The same foe, no longer swinging: now it is a fair bet.
    let went = false;
    for (let i = 0; i < 12; i++)
      if (
        b.think(view({ mark: 'ready', timeS: 30.2 + i * 0.5, foe: { x: 5, y: 0, vx: 0, vy: 6 }, ready: { a1: true } }))
          .ability?.slot === 'a1'
      )
        went = true;
    expect(went).toBe(true);
  });

  it('sets a heavy blow up with Behind You when the foe is open at a distance and no lunge is ready', () => {
    const out = new FighterBrain().think(
      view({ mark: 'ready', foe: { x: 5, y: 0 }, helpless: true, ready: { a3: true } }),
    );
    expect(out.ability?.slot).toBe('a3');
  });

  it('behaves as before with no Death Mark at all', () => {
    const out = new FighterBrain().think(view({ mark: null, foe: { x: 1.1, y: 0 } }));
    expect(out.melee || out.heavy || out.ability !== null || Math.hypot(out.move.x, out.move.y) > 0).toBe(true);
  });
});
