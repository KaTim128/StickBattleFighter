import { describe, expect, it } from 'vitest';
import type { AbilitySlot, Delivery } from '../../../src/abilities/ability-def';
import type { BrainOutput, BrainView, Hazard } from '../../../src/ai/fighter-brain';
import { PortalBrain } from '../../../src/ai/portal-brain';
import { BRAIN_DESIGNS } from '../../../src/data/ai/brains';
import { DIFFICULTIES, type DifficultyId } from '../../../src/data/ai/difficulty';

/** Riftwalker's own controller (TD-394): what it chooses in the situations of the owner's brief. */
const DESIGN = BRAIN_DESIGNS['riftwalker-ai']!;
const KIT: readonly [AbilitySlot, Delivery['type']][] = [
  ['a1', 'riftEmerge'],
  ['a2', 'riftHome'],
  ['a3', 'riftReverse'],
  ['a4', 'riftKick'],
  ['ult', 'riftDrop'],
];

interface Scene {
  dist?: number;
  target?: Partial<NonNullable<BrainView['target']>>;
  hp?: number;
  ready?: readonly Delivery['type'][];
  kit?: readonly [AbilitySlot, Delivery['type']][];
  home?: { x: number; y: number } | null;
  others?: { x: number; y: number }[];
  hazards?: Hazard[];
  driving?: boolean;
  busy?: boolean;
  canAct?: boolean;
  rooted?: boolean;
}

function seeded(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a * 16807) % 2147483647;
    return a / 2147483647;
  };
}

function view(o: Scene, timeS: number, level: DifficultyId, random: () => number): BrainView {
  const dist = o.dist ?? 4;
  const kit = o.kit ?? KIT;
  return {
    timeS,
    self: {
      x: 10,
      y: 10,
      floorM: 0,
      airborne: false,
      canAct: o.canAct ?? true,
      busy: o.busy ?? false,
      hpFrac: o.hp ?? 1,
    },
    target: {
      x: 10 + dist,
      y: 10,
      vx: 0,
      vy: 0,
      floorM: 0,
      hpFrac: 1,
      down: false,
      helpless: false,
      attacking: false,
      recovering: false,
      cursed: false,
      toxicity: 0,
      ...o.target,
    },
    ...(o.hazards ? { hazards: o.hazards } : {}),
    portal: { home: o.home ?? null, driving: o.driving ?? false, foeRooted: o.rooted ?? false, others: o.others ?? [] },
    meleeReachM: 1,
    canClimb: true,
    abilities: kit.map(([slot, delivery]) => ({
      slot,
      delivery,
      ready: (o.ready ?? kit.map((k) => k[1])).includes(delivery),
    })),
    profile: { aggression: 0.55, attackEveryS: 1, reactionS: 0.2 },
    design: DESIGN,
    difficulty: DIFFICULTIES[level],
    route: null,
    random,
  };
}

/** Run a situation for a few seconds and say what it cast, first to last, and what it did last. */
function run(o: Scene, { seconds = 6, level = 'expert' as DifficultyId, seed = 7, brain = new PortalBrain() } = {}) {
  const random = seeded(seed);
  const casts: Delivery['type'][] = [];
  let first: number | null = null;
  let last!: BrainOutput;
  for (let t = 0; t < seconds; t += 1 / 30) {
    last = brain.think(view(o, t, level, random));
    if (last.ability) {
      casts.push((o.kit ?? KIT).find(([s]) => s === last.ability!.slot)![1]);
      first ??= t;
    }
  }
  return { casts, first, last, brain };
}

const tally = (o: Scene, opts: Parameters<typeof run>[1] = {}) => {
  const all: Delivery['type'][] = [];
  for (let seed = 1; seed <= 20; seed++) all.push(...run(o, { ...opts, seed }).casts);
  return (type: Delivery['type']) => all.filter((c) => c === type).length / Math.max(1, all.length);
};

describe('the portal controller (TD-394)', () => {
  it('meets a rush with the kick', () => {
    const share = tally({ dist: 1.6, ready: ['riftKick', 'riftReverse'], target: { vx: -3 } }, { seconds: 2 });
    expect(share('riftKick')).toBeGreaterThan(0.9);
  });

  it('never kicks someone on the floor', () => {
    expect(run({ dist: 1.2, target: { down: true }, ready: ['riftKick'] }).casts).toEqual([]);
  });

  it('punishes a committed, recovering foe from behind', () => {
    const share = tally(
      { dist: 5, ready: ['riftReverse', 'riftEmerge'], target: { recovering: true } },
      { seconds: 2 },
    );
    expect(share('riftReverse')).toBeGreaterThan(0.8);
  });

  it('answers a shot with the mirror when it carries it, and only a shot', () => {
    const kit: readonly [AbilitySlot, Delivery['type']][] = [['a2', 'riftMirror']];
    const shot: Hazard = { kind: 'shot', x: 16, y: 10, radiusM: 0.3, leftS: 0, toX: 9, toY: 10 };
    expect(run({ kit, dist: 7, hazards: [shot] }).casts[0]).toBe('riftMirror');
    const mine: Hazard = { kind: 'mine', x: 10, y: 10, radiusM: 1, leftS: Number.POSITIVE_INFINITY };
    expect(run({ kit, dist: 7, hazards: [mine] }).casts).toEqual([]);
  });

  it('closes on a foe that stays far off by diving, not by kicking', () => {
    const { casts } = run({ dist: 8 }, { seconds: 12 });
    expect(casts).toContain('riftEmerge');
    expect(casts).not.toContain('riftKick');
  });

  it('steps back to its portal when pressed, never into a foe or a danger', () => {
    const pressed: Scene = { dist: 1.2, hp: 0.25, target: { attacking: true }, ready: [], home: { x: 3, y: 10 } };
    expect(run(pressed).casts[0]).toBe('riftHome');
    expect(run({ ...pressed, home: { x: 11.5, y: 10 } }).casts).toEqual([]);
    const fire: Hazard = { kind: 'zone', x: 3, y: 10, radiusM: 1, leftS: Number.POSITIVE_INFINITY };
    expect(run({ ...pressed, hazards: [fire] }).casts).toEqual([]);
    expect(run(pressed).brain.state).toBe('defence');
  });

  it('opens Infinite Drop under a foe that cannot walk away, and not under a moving one', () => {
    const helpless = run({ dist: 4, target: { helpless: true } });
    expect(helpless.casts[0]).toBe('riftDrop');
    expect(helpless.brain.state).toBe('domination');
    expect(run({ dist: 4, ready: ['riftDrop'], target: { vx: 0, vy: 4 } }).casts).toEqual([]);
  });

  it('never starts anything while busy, unable to act or still inside a portal move', () => {
    for (const o of [{ busy: true }, { canAct: false }, { driving: true }] as Scene[])
      expect(run({ ...o, dist: 3, target: { recovering: true } }).casts).toEqual([]);
  });

  it('gets out of a crowd through the floor', () => {
    const share = tally(
      {
        dist: 2,
        others: [
          { x: 8.5, y: 10 },
          { x: 10, y: 12 },
        ],
        ready: ['riftEmerge', 'riftReverse'],
      },
      { seconds: 2 },
    );
    expect(share('riftEmerge')).toBeGreaterThan(0.8);
  });

  it('does not lean on one ability when several would do', () => {
    const { casts } = run({ dist: 1.8, target: { recovering: true } }, { seconds: 40 });
    expect(new Set(casts).size).toBeGreaterThanOrEqual(3);
    let longest = 1;
    let streak = 1;
    for (let i = 1; i < casts.length; i++) {
      streak = casts[i] === casts[i - 1] ? streak + 1 : 1;
      longest = Math.max(longest, streak);
    }
    expect(longest).toBeLessThanOrEqual(3);
  });

  it('remembers a dive that was slipped sideways, uses it less and aims past the slip', () => {
    const slipped: Scene = { dist: 6, ready: ['riftEmerge'], target: { vy: 3 } };
    const { casts, brain } = run(slipped, { seconds: 40 });
    const forgetful = run(slipped, { seconds: 40, level: 'normal' });
    expect(brain.memory.record.dive?.misses).toBeGreaterThan(0);
    expect(casts.length).toBeLessThan(forgetful.casts.length + 1);
    const foe = { x: 0, y: 0, vx: 0, vy: 0, aim: { x: 1, y: 0 } };
    expect(brain.memory.slip).not.toBe(0);
    expect(Math.sign(brain.exitPoint(foe).y)).toBe(Math.sign(brain.memory.slip));
  });

  it('learns that a foe rushes and shoots', () => {
    const brain = new PortalBrain();
    run({ dist: 3, ready: [], target: { vx: -4 } }, { seconds: 8, brain });
    expect(brain.memory.rushes).toBeGreaterThan(0.5);
  });

  it('is slower and simpler on easy than on expert', () => {
    const o: Scene = { dist: 5, ready: ['riftReverse'], target: { recovering: true } };
    const mean = (level: DifficultyId) => {
      let sum = 0;
      for (let seed = 1; seed <= 20; seed++) sum += run(o, { level, seed, seconds: 10 }).first ?? 10;
      return sum / 20;
    };
    expect(mean('easy')).toBeGreaterThan(mean('expert'));
  });
});
