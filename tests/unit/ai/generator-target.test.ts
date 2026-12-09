import { describe, expect, it } from 'vitest';
import { type GeneratorChoice, shouldTargetGenerator } from '../../../src/ai/generator-target';

const base: GeneratorChoice = {
  selfX: 0,
  selfY: 0,
  foeX: 8,
  foeY: 0,
  engineX: 4,
  engineY: 1,
  engineFrac: 1,
  foeHpFrac: 0.6,
  selfHpFrac: 0.9,
  smartness: 0.8,
  alreadyTargeting: false,
};

describe('AI and the generator', () => {
  it('goes for a nearby engine that is mending a hurt foe', () => {
    expect(shouldTargetGenerator(base)).toBe(true);
  });
  it('ignores it on easy, when it is gone, far away, or the foe is in its face', () => {
    expect(shouldTargetGenerator({ ...base, smartness: 0.2 })).toBe(false);
    expect(shouldTargetGenerator({ ...base, engineFrac: 0 })).toBe(false);
    expect(shouldTargetGenerator({ ...base, engineX: 30 })).toBe(false);
    expect(shouldTargetGenerator({ ...base, foeX: 1.5, engineX: 1, engineY: 0 })).toBe(false);
  });
  it('is not worth it when the foe is unhurt and the engine strong, or the engine is behind the foe', () => {
    expect(shouldTargetGenerator({ ...base, foeHpFrac: 1 })).toBe(false);
    expect(shouldTargetGenerator({ ...base, engineX: 14, engineY: 0, foeX: 4 })).toBe(false);
  });
  it('keeps going once started even when the foe steps close', () => {
    expect(shouldTargetGenerator({ ...base, foeX: 1.5, alreadyTargeting: true, engineX: 3, engineY: 0 })).toBe(true);
  });
});
