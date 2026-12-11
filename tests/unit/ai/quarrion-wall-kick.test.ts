import { describe, expect, it } from 'vitest';
import { type BrainView, FighterBrain } from '../../../src/ai/fighter-brain';
import { BRAIN_DESIGNS } from '../../../src/data/ai/brains';
import { DIFFICULTIES } from '../../../src/data/ai/difficulty';

/** Owner, 13/12/2026: Quarrion's AI knows it can strike its own Ground Wall to send it sliding at the foe, but only when that helps. */
function view(over: {
  target?: { x: number; y: number };
  wall?: { x: number; y: number } | null;
  down?: boolean;
}): BrainView {
  let seed = 3;
  return {
    timeS: 20,
    self: { x: 0, y: 0, floorM: 0, airborne: false, canAct: true, busy: false, hpFrac: 1 },
    target: {
      x: over.target?.x ?? 6,
      y: over.target?.y ?? 0,
      vx: 0,
      vy: 0,
      floorM: 0,
      hpFrac: 1,
      down: over.down ?? false,
      helpless: false,
      attacking: false,
      cursed: false,
      toxicity: 0,
    },
    meleeReachM: 1.3,
    ownWall: over.wall === null ? null : { ...(over.wall ?? { x: 1.5, y: 0 }), pushM: 9 },
    canClimb: false,
    abilities: (['a1', 'a2', 'a3', 'a4', 'ult'] as const).map((slot) => ({ slot, ready: false })),
    profile: { aggression: 0.5, attackEveryS: 0.8, reactionS: 0.25 },
    design: BRAIN_DESIGNS['quarrion-ai']!,
    difficulty: DIFFICULTIES.hard,
    route: null,
    random: () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    },
  };
}

describe("Quarrion's AI shoves its own wall", () => {
  it('strikes the wall when it stands in reach with the foe lined up beyond it', () => {
    expect(new FighterBrain().think(view({})).melee).toBe(true);
  });

  it('does not when the foe is not behind the wall (off to the side, or already closer than it)', () => {
    expect(new FighterBrain().think(view({ target: { x: 1, y: 5 } })).melee).toBe(false);
    expect(new FighterBrain().think(view({ target: { x: 1.8, y: 0 } })).melee).toBe(false);
  });

  it('does not when there is no wall, the foe is down, or the foe is further than the wall can slide', () => {
    expect(new FighterBrain().think(view({ wall: null })).melee).toBe(false);
    expect(new FighterBrain().think(view({ down: true })).melee).toBe(false);
    expect(new FighterBrain().think(view({ target: { x: 20, y: 0 } })).melee).toBe(false);
  });

  it('steps up to a wall that is just out of reach, and kicks at most once every moment', () => {
    const out = new FighterBrain().think(view({ wall: { x: 3, y: 0 }, target: { x: 8, y: 0 } }));
    expect(out.melee).toBe(false);
    expect(out.move.x).toBeGreaterThan(0.5);
    const b = new FighterBrain();
    expect(b.think(view({})).melee).toBe(true);
    expect(b.think({ ...view({}), timeS: 20.1 }).melee).toBe(false);
  });
});
