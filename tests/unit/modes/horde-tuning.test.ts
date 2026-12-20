import { describe, expect, it } from 'vitest';
import { tuneZombie } from '../../../src/app/scenes/scene-horde';
import { loadCharacter } from '../../../src/characters/load';
import { HORDE_TUNING } from '../../../src/modes/survival/waves';

/** Owner 20/12/2026: Zombie Survival was too easy on Hard and Expert. */
describe('zombie survival difficulty tuning', () => {
  it('Easy and Normal are unchanged; Hard and Expert get tougher zombies and less healing, each step harder', () => {
    const t = HORDE_TUNING;
    for (const k of ['easy', 'normal']) expect(t[k]).toEqual({ hp: 1, power: 1, secondWind: 0.3 });
    expect(t.hard!.hp).toBeGreaterThan(1);
    expect(t.expert!.hp).toBeGreaterThan(t.hard!.hp);
    expect(t.expert!.power).toBeGreaterThan(t.hard!.power);
    expect(t.expert!.secondWind).toBeLessThan(t.hard!.secondWind);
    expect(t.hard!.secondWind).toBeLessThan(0.3);
  });
  it('tuneZombie scales health and power only, and returns the same definition when nothing changes', () => {
    const def = loadCharacter('zombie-walker').def;
    expect(tuneZombie(def, HORDE_TUNING.normal!)).toBe(def);
    const tough = tuneZombie(def, HORDE_TUNING.expert!);
    expect(tough.stats.maxHp).toBe(Math.round(def.stats.maxHp * 1.8));
    expect(tough.stats.power).toBeCloseTo(def.stats.power * 1.45);
    expect(tough.stats.defence).toBe(def.stats.defence);
    expect(tough.abilities).toBe(def.abilities);
  });
});
