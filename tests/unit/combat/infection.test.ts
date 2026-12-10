import { describe, expect, it } from 'vitest';
import { Combatant, type CombatStats } from '../../../src/combat/combatant';
import { INFECTION_MAX_STACKS } from '../../../src/combat/status-effects';

const STATS: CombatStats = {
  maxHp: 1000,
  maxStamina: 100,
  staminaRegenPerS: 30,
  staminaRegenDelayS: 0.7,
  power: 1,
  defence: 1,
  critChance: 0.05,
  critMultiplier: 1.5,
  knockbackResistance: 0,
};
const tick = (c: Combatant, s: number) => {
  for (let i = 0; i < Math.round(s * 60); i++) c.update(1 / 60);
};

/** Infection (Gutrot's bites and zombie claws, owner 11/12/2026): stacking weakened power, nothing else. */
describe('infection', () => {
  it('each hit adds a stack and each stack multiplies the damage the victim deals', () => {
    const c = new Combatant(STATS);
    expect(c.status.attackFactor).toBe(1);
    c.infect(8, 0.9);
    expect(c.infectionStacks).toBe(1);
    expect(c.status.attackFactor).toBeCloseTo(0.9, 6);
    c.infect(8, 0.9);
    c.infect(8, 0.9);
    expect(c.infectionStacks).toBe(3);
    expect(c.status.attackFactor).toBeCloseTo(0.9 ** 3, 6);
  });

  it('stops at six stacks, and a new hit renews the time without raising the cap', () => {
    const c = new Combatant(STATS);
    for (let i = 0; i < 12; i++) c.infect(8, 0.9);
    expect(c.infectionStacks).toBe(INFECTION_MAX_STACKS);
    expect(c.status.attackFactor).toBeCloseTo(0.9 ** INFECTION_MAX_STACKS, 6);
    tick(c, 7);
    c.infect(8, 0.9);
    tick(c, 7);
    expect(c.infectionStacks).toBe(INFECTION_MAX_STACKS);
  });

  it('wears off completely when the time runs out', () => {
    const c = new Combatant(STATS);
    c.infect(6, 0.94);
    c.infect(6, 0.94);
    tick(c, 6.2);
    expect(c.infectionStacks).toBe(0);
    expect(c.status.attackFactor).toBe(1);
  });

  it('is not poison: it deals no damage of its own, slows nothing and adds no toxicity', () => {
    const c = new Combatant(STATS);
    for (let i = 0; i < 6; i++) c.infect(8, 0.9);
    tick(c, 5);
    expect(c.hp).toBe(STATS.maxHp);
    expect(c.status.speedFactor).toBe(1);
    expect(c.toxicityStacks).toBe(0);
    expect(c.status.damageTakenFactor).toBe(1);
  });

  it('is cleared with every other effect', () => {
    const c = new Combatant(STATS);
    c.infect(8, 0.9);
    c.status.clearAll();
    expect(c.infectionStacks).toBe(0);
  });
});
