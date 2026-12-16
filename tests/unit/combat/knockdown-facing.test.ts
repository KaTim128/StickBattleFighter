import { describe, expect, it } from 'vitest';
import { idlePose, idleStyleFor } from '../../../src/animation/greybox-motion';
import { getUpFrame, knockdownFrame } from '../../../src/animation/reaction-poses';
import { loadCharacter } from '../../../src/characters/load';
import { Combatant, type CombatStats } from '../../../src/combat/combatant';
import { StickmanView } from '../../../src/rendering/stickman-view';

const STATS: CombatStats = {
  maxHp: 1000,
  maxStamina: 100,
  staminaRegenPerS: 30,
  staminaRegenDelayS: 0.7,
  power: 1,
  defence: 1,
  critChance: 0,
  critMultiplier: 1,
  knockbackResistance: 0,
};
const HEAVY = { baseDamage: 100, attackerPower: 1, heavy: true, fromFront: true, critRoll: 0.99 };

describe('knockdown has two variations (owner, 16/12/2026): on the back and face down', () => {
  it('a blow from the front puts him on his back, one from behind on his face, and a blow can force either', () => {
    const front = new Combatant(STATS);
    front.receive(HEAVY);
    expect(front.state).toBe('knockdown');
    expect(front.downFacing).toBe('up');

    const behind = new Combatant(STATS);
    behind.receive({ ...HEAVY, fromFront: false });
    expect(behind.downFacing).toBe('down');

    const forced = new Combatant(STATS);
    forced.receive({ ...HEAVY, fallFacing: 'down' });
    expect(forced.downFacing).toBe('down');
    const forcedUp = new Combatant(STATS);
    forcedUp.receive({ ...HEAVY, fromFront: false, fallFacing: 'up' });
    expect(forcedUp.downFacing).toBe('up');
  });

  it('a hit while already down keeps the way he is lying', () => {
    const c = new Combatant(STATS);
    c.receive({ ...HEAVY, fallFacing: 'down' });
    c.receive({ ...HEAVY, fallFacing: 'up' });
    expect(c.downFacing).toBe('down');
  });

  it('the fall tilts the opposite way face down, lies flat, and the get-up starts from exactly where the fall ended', () => {
    const def = loadCharacter('rawa').def;
    const base = idlePose(0, def.bones, idleStyleFor(undefined));
    for (const t of [0.1, 0.2, 0.3]) {
      expect(knockdownFrame(base, t, 'up').tiltRad).toBeGreaterThan(0);
      expect(knockdownFrame(base, t, 'down').tiltRad).toBeLessThan(0);
    }
    for (const face of ['up', 'down'] as const) {
      const lying = knockdownFrame(base, 1, face);
      const start = getUpFrame(base, 0, face);
      expect(start.tiltRad).toBeCloseTo(lying.tiltRad, 2);
      expect(start.pose.lean).toBeCloseTo(lying.pose.lean, 2);
      expect(getUpFrame(base, 1, face).tiltRad).toBe(0);
    }
  });
});

describe("Showstopper's cartwheel turns clockwise", () => {
  const def = loadCharacter('crazella').def;
  const pose = idlePose(0, def.bones, idleStyleFor(undefined));
  const rotationOf = (facing: 1 | -1, clockwise: boolean): number => {
    const v = new StickmanView(def.bones, def.look, def.effects.head ?? 'round', def.effects.body ?? 'solid', 1, null);
    v.draw(pose, facing, 0, 0, 0, 0xffffff, { roll: 0.25, clockwise });
    return (v as unknown as { figure: { rotation: number } }).figure.rotation;
  };

  it('a positive turn is clockwise on screen, facing right or left', () => {
    expect(rotationOf(1, true)).toBeGreaterThan(0);
    expect(rotationOf(-1, true)).toBeGreaterThan(0);
  });

  it('the ordinary dodge roll is unchanged: backwards, so anticlockwise when facing right', () => {
    expect(rotationOf(1, false)).toBeLessThan(0);
    expect(rotationOf(-1, false)).toBeGreaterThan(0);
  });
});
