import { describe, expect, it } from 'vitest';
import { BUILT_IN_LIBRARY } from '../../../src/characters/library';
import { loadCharacter } from '../../../src/characters/load';
import { BOSS_RULES } from '../../../src/data/modes/boss-rules';
import { bossDef } from '../../../src/modes/boss/boss';

describe('boss definition', () => {
  const base = loadCharacter('rampage', BUILT_IN_LIBRARY).def;
  const boss = bossDef(base);

  it('is larger by one uniform scale, slower, tougher, with longer cooldowns, and keeps every ability', () => {
    expect(boss.sizeScale).toBeCloseTo((base.sizeScale ?? 1) * BOSS_RULES.sizeMultiplier, 10);
    expect(boss.body.footRadiusM).toBeCloseTo(base.body.footRadiusM * BOSS_RULES.sizeMultiplier, 10);
    expect(boss.movement.maxSpeedMps).toBeCloseTo(base.movement.maxSpeedMps * BOSS_RULES.speedMultiplier, 10);
    expect(boss.stats.maxHp).toBe(Math.round(base.stats.maxHp * BOSS_RULES.healthMultiplier));
    for (const slot of ['a1', 'a2', 'a3', 'a4', 'ult'] as const)
      expect(boss.abilities![slot].cooldownS).toBeCloseTo(
        base.abilities![slot].cooldownS * BOSS_RULES.cooldownMultiplier,
        10,
      );
    expect(Object.keys(boss.abilities!)).toEqual(Object.keys(base.abilities!));
    expect(boss.bones).toEqual(base.bones); // proportions untouched: one uniform scale, no stretching
  });

  it('never changes the fighter it was made from', () => {
    const again = loadCharacter('rampage', BUILT_IN_LIBRARY).def;
    expect(base.stats.maxHp).toBe(again.stats.maxHp);
    expect(base.sizeScale).toBe(again.sizeScale);
    expect(base.abilities!.a1.cooldownS).toBe(again.abilities!.a1.cooldownS);
  });

  it('works for every playable fighter', () => {
    for (const c of Object.values(BUILT_IN_LIBRARY.characters)) {
      if (c.characterType !== 'fighter' || c.template === undefined) continue;
      const d = loadCharacter(c.id, BUILT_IN_LIBRARY).def;
      const b = bossDef(d);
      expect(b.stats.maxHp).toBeGreaterThan(d.stats.maxHp);
      expect(b.movement.maxSpeedMps).toBeLessThan(d.movement.maxSpeedMps);
    }
  });
});
