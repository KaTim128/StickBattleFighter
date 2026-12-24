import { describe, expect, it } from 'vitest';
import type { AbilitySlot } from '../../../src/abilities/ability-def';
import { type BrainView, FighterBrain } from '../../../src/ai/fighter-brain';
import { castRisk, riskAccepted, soonestBlowS, type Threat, timingOf } from '../../../src/ai/move-timing';
import { KAHROK_KIT } from '../../../src/data/abilities/kahrok';
import { BRAIN_DESIGNS } from '../../../src/data/ai/brains';
import { DIFFICULTIES, type DifficultyId } from '../../../src/data/ai/difficulty';

/** When it is safe to commit to an ability (owner brief 24/12/2026, TD-408). */
const HORN = timingOf(KAHROK_KIT.ult, false);
const foe = (o: Partial<Threat> = {}): Threat => ({ distM: 3, striking: false, incoming: false, busyS: 0, ...o });
const expert = { ult: true, trade: false, waited: false };

describe('move timing', () => {
  it("reads the horn's cost from its data: a long, breakable wind-up that needs no target", () => {
    expect(HORN.exposedS).toBe(KAHROK_KIT.ult.castS);
    expect(HORN.breakable).toBe(true);
    expect(HORN.needsTarget).toBe(false);
    expect(timingOf(KAHROK_KIT.a2, false).needsTarget).toBe(true);
    expect(timingOf(KAHROK_KIT.a2, true).exposedS).toBeGreaterThan(timingOf(KAHROK_KIT.a2, false).exposedS);
  });

  it('judges a free foe close by dangerous, and one far off, on the floor or in its recovery not', () => {
    expect(castRisk(HORN, [foe({ distM: 1.5 })])).toBeGreaterThan(0.9);
    expect(castRisk(HORN, [foe({ distM: 1.5, busyS: 3 })])).toBe(0);
    expect(castRisk(HORN, [foe({ distM: 30 })])).toBe(0);
    expect(soonestBlowS(foe({ busyS: 0.4 }))).toBeGreaterThan(soonestBlowS(foe()));
    expect(soonestBlowS(foe({ incoming: true, distM: 9 }))).toBeLessThan(0.3);
    expect(soonestBlowS(foe({ distM: 6, striking: true }))).toBeGreaterThan(soonestBlowS(foe({ distM: 6 })));
  });

  it('counts the soonest of several foes, and fears nothing with an answer to a blow', () => {
    const far = foe({ distM: 30 });
    expect(castRisk(HORN, [far, foe({ distM: 1.2 })])).toBe(castRisk(HORN, [foe({ distM: 1.2 })]));
    expect(castRisk({ ...HORN, answersThreat: true }, [foe({ incoming: true })])).toBe(0);
    expect(castRisk({ ...HORN, breakable: false }, [foe({ distM: 1.2 })])).toBeLessThan(0.4);
  });

  it('accepts less the better it plays; Easy never thinks about it', () => {
    const at = (level: DifficultyId) => riskAccepted(DIFFICULTIES[level]!.timingSkill, expert);
    expect(at('easy')).toBe(Number.POSITIVE_INFINITY);
    expect(at('normal')).toBeGreaterThan(at('hard'));
    expect(at('hard')).toBeGreaterThan(at('expert'));
    // Even kept back for a long while it is not started under a falling blow.
    expect(riskAccepted(1, { ult: true, trade: true, waited: true })).toBeLessThan(1);
  });
});

/** How often Kahrok starts the horn over many fights' worth of dice, with nothing else to choose. */
function horns(
  level: DifficultyId,
  target: Partial<NonNullable<BrainView['target']>>,
  more: Partial<BrainView> = {},
): number {
  let started = 0;
  for (let seed = 1; seed <= 40; seed++) {
    let s = seed * 7919;
    const random = () => {
      s = (s * 1664525 + 1013904223) % 4294967296;
      return s / 4294967296;
    };
    const brain = new FighterBrain();
    for (let i = 0; i < 24; i++) {
      const out = brain.think({
        timeS: 10 + i * 0.05,
        self: { x: 0, y: 0, floorM: 0, airborne: false, canAct: true, busy: false, hpFrac: 0.8 },
        target: {
          x: 4,
          y: 0,
          vx: 0,
          vy: 0,
          floorM: 0,
          hpFrac: 0.4,
          down: false,
          helpless: false,
          attacking: false,
          cursed: false,
          toxicity: 0,
          ...target,
        },
        meleeReachM: 1.3,
        canClimb: false,
        abilities: [{ slot: 'ult' as AbilitySlot, ready: true, timing: HORN }],
        profile: { aggression: 0.5, attackEveryS: 0.8, reactionS: 0.25 },
        design: BRAIN_DESIGNS['kahrok-ai']!,
        difficulty: DIFFICULTIES[level]!,
        route: null,
        random,
        ...more,
      });
      if (out.ability?.slot === 'ult') {
        started++;
        break;
      }
    }
  }
  return started;
}

describe("Kahrok's horn in the hands of the computer", () => {
  it('Expert keeps it back while a free foe can reach him, and blows it over one on the floor or far away', () => {
    const near = horns('expert', { x: 3.2 });
    expect(near).toBeLessThanOrEqual(4); // the odd mistake every tier makes
    expect(horns('expert', { x: 2, down: true })).toBeGreaterThan(25);
    expect(horns('expert', { x: 14 })).toBeGreaterThan(near + 15);
  });

  it('Easy blows it wherever its range allows, so the tiers really differ', () => {
    expect(horns('easy', { x: 3.2 })).toBeGreaterThan(horns('expert', { x: 3.2 }) + 5);
  });

  it('a second enemy at his shoulder holds it back even with his target on the floor', () => {
    const alone = horns('expert', { x: 2, down: true });
    const crowded = horns('expert', { x: 2, down: true }, { otherFoes: [{ x: -1.5, y: 0, attacking: false }] });
    expect(crowded).toBeLessThan(alone / 4);
  });
});
