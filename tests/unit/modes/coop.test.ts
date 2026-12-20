import { describe, expect, it } from 'vitest';
import { COOP_KINDS, COOP_RULES } from '../../../src/data/modes/coop-rules';
import {
  bossForWave,
  bossHpScale,
  chooseTarget,
  countScale,
  kindWeight,
  maxAliveFor,
  newLife,
  nextWaveLives,
  pickKind,
  spectateTarget,
  stepLives,
  zombieHpScale,
} from '../../../src/modes/survival/coop';

describe('co-op scaling (TD-330)', () => {
  it('grows with players and is 1 solo', () => {
    expect(countScale(1)).toBe(1);
    expect(countScale(4)).toBeCloseTo(2.8);
    expect(zombieHpScale(4)).toBeCloseTo(1.75);
    expect(bossHpScale(2)).toBeCloseTo(1.8);
    expect(countScale(9)).toBe(countScale(4)); // never past four
  });
  it('the alive cap is higher for a squad and lower on a lite device', () => {
    expect(maxAliveFor(1, false)).toBe(22);
    expect(maxAliveFor(3, false)).toBe(30);
    expect(maxAliveFor(3, true)).toBeLessThan(30);
  });
});

describe('co-op zombie kinds', () => {
  it('a kind is closed before its first wave and open after', () => {
    expect(kindWeight('tongue', 4)).toBe(0);
    expect(kindWeight('tongue', 5)).toBeGreaterThan(0);
    expect(kindWeight('charger', 3)).toBe(0);
  });
  it('wave 1 only ever sends walkers', () => {
    let n = 0;
    const rnd = () => {
      n = (n * 7 + 3) % 11;
      return n / 11;
    };
    for (let i = 0; i < 50; i++) expect(pickKind(1, {}, rnd)).toBe('walker');
  });
  it('a kind at its cap is skipped (never more than two tongues)', () => {
    for (let i = 0; i < 200; i++)
      expect(pickKind(9, { tongue: COOP_KINDS.tongue.maxAlive }, () => i / 200)).not.toBe('tongue');
  });
  it('late waves draw every kind', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 400; i++) seen.add(pickKind(9, {}, () => (i * 0.618) % 1));
    expect([...seen].sort()).toEqual(['brute', 'charger', 'crawler', 'runner', 'tongue', 'walker']);
  });
  it('every wave has a boss, the last wave the unique one', () => {
    expect(bossForWave(1).id).toBe('boss-walker');
    expect(bossForWave(5).id).toBe('boss-brute');
    expect(bossForWave(8).id).toBe('boss-gutrot');
    expect(bossForWave(10).id).toBe('boss-final');
  });
});

describe('who a zombie hunts', () => {
  const prey = (x: number, standing = true, attackers = 0) => ({ x, y: 0, standing, attackers });
  it('the nearest standing player; nobody standing is null', () => {
    expect(chooseTarget({ x: 0, y: 0, target: null }, [prey(10), prey(4)])).toBe(1);
    expect(chooseTarget({ x: 0, y: 0, target: null }, [prey(4, false), prey(10)])).toBe(1);
    expect(chooseTarget({ x: 0, y: 0, target: null }, [prey(4, false)])).toBeNull();
  });
  it('keeps its target unless another is clearly closer', () => {
    expect(chooseTarget({ x: 0, y: 0, target: 0 }, [prey(5), prey(4)])).toBe(0);
    expect(chooseTarget({ x: 0, y: 0, target: 0 }, [prey(9), prey(4)])).toBe(1);
  });
  it('a swarmed player looks further away, so the pack spreads', () => {
    expect(chooseTarget({ x: 0, y: 0, target: null }, [prey(4, true, 3), prey(6)])).toBe(1);
  });
});

describe('down, revive and out', () => {
  const squad = () => [newLife(), newLife()];
  it('a fallen player is down; a teammate nearby for the revive time brings them back, once per wave', () => {
    const l = squad();
    stepLives(l, [true, false], [false, false], 0.1);
    expect(l[0]!.state).toBe('down');
    let r = stepLives(l, [true, false], [true, false], COOP_RULES.reviveS - 0.1);
    expect(r.revived).toEqual([]);
    r = stepLives(l, [false, false], [true, false], 0.2);
    expect(r.revived).toEqual([0]);
    expect(l[0]!.state).toBe('up');
    stepLives(l, [true, false], [false, false], 0.1); // falls again
    r = stepLives(l, [true, false], [true, false], COOP_RULES.reviveS + 1);
    expect(r.revived).toEqual([]); // allowance spent this wave
  });
  it('leaving the downed player resets the revive progress', () => {
    const l = squad();
    stepLives(l, [true, false], [false, false], 0.1);
    stepLives(l, [true, false], [true, false], 2);
    stepLives(l, [true, false], [false, false], 0.1);
    expect(l[0]!.reviveS).toBe(0);
  });
  it('the run is lost only when nobody is up', () => {
    const l = squad();
    expect(stepLives(l, [true, false], [false, false], 0.1).lost).toBe(false);
    expect(stepLives(l, [true, true], [false, false], 0.1).lost).toBe(true);
  });
  it('the next wave brings the unrevived back and renews revives', () => {
    const l = squad();
    stepLives(l, [true, false], [false, false], 0.1);
    expect(nextWaveLives(l)).toEqual([0]);
    expect(l[0]!.state).toBe('up');
    expect(l[0]!.revives).toBe(0);
  });
  it('spectating moves to the next standing teammate', () => {
    const l = [newLife(), newLife(), newLife()];
    l[1]!.state = 'down';
    expect(spectateTarget(l, 0)).toBe(2);
    l[2]!.state = 'out';
    l[0]!.state = 'out';
    expect(spectateTarget(l, 0)).toBeNull();
  });
});
