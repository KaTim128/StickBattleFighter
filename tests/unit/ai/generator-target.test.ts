import { describe, expect, it } from 'vitest';
import { type GeneratorChoice, shouldTargetGenerator, shouldTargetPylon } from '../../../src/ai/generator-target';

const generator: GeneratorChoice = {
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
    expect(shouldTargetGenerator(generator)).toBe(true);
  });
  it('ignores it on easy, when it is gone, far away, or the foe is in its face', () => {
    expect(shouldTargetGenerator({ ...generator, smartness: 0.2 })).toBe(false);
    expect(shouldTargetGenerator({ ...generator, engineFrac: 0 })).toBe(false);
    expect(shouldTargetGenerator({ ...generator, engineX: 30 })).toBe(false);
    expect(shouldTargetGenerator({ ...generator, foeX: 1.5, engineX: 1, engineY: 0 })).toBe(false);
  });
  it('is not worth it when the foe is unhurt and the engine strong, or the engine is behind the foe', () => {
    expect(shouldTargetGenerator({ ...generator, foeHpFrac: 1 })).toBe(false);
    expect(shouldTargetGenerator({ ...generator, engineX: 14, engineY: 0, foeX: 4 })).toBe(false);
  });
  it('keeps going once started even when the foe steps close', () => {
    expect(shouldTargetGenerator({ ...generator, foeX: 1.5, alreadyTargeting: true, engineX: 3, engineY: 0 })).toBe(
      true,
    );
  });
});

describe('shouldTargetPylon (owner, 13/12/2026: the AI knows a Laser Pylon can be broken)', () => {
  const base = {
    selfX: 0,
    selfY: 0,
    foeX: 9,
    foeY: 0,
    pylonX: 3,
    pylonY: 2,
    pylonFrac: 1,
    pylonLeftS: 8,
    smartness: 0.35,
    alreadyTargeting: false,
  };
  it('goes for a pylon that is nearer than the foe', () => {
    expect(shouldTargetPylon(base)).toBe(true);
  });
  it('leaves it when it is about to fold away, already down, or out of reach', () => {
    expect(shouldTargetPylon({ ...base, pylonLeftS: 1 })).toBe(false);
    expect(shouldTargetPylon({ ...base, pylonFrac: 0 })).toBe(false);
    expect(shouldTargetPylon({ ...base, pylonX: 30 })).toBe(false);
  });
  it('does not turn away from a foe that is already in its face, unless it is already after the pylon', () => {
    expect(shouldTargetPylon({ ...base, foeX: 1.5 })).toBe(false);
    expect(shouldTargetPylon({ ...base, foeX: 1.5, alreadyTargeting: true })).toBe(true);
  });
  it('cuts down a pylon within a few steps even with the foe in its face, and heads for a far one when the foe is not', () => {
    expect(shouldTargetPylon({ ...base, foeX: 1.5, pylonX: 2, pylonY: 1 })).toBe(true);
    expect(shouldTargetPylon({ ...base, foeX: 4, pylonX: 12 })).toBe(true);
  });
  it('a pylon much farther than the foe is left for later', () => {
    expect(shouldTargetPylon({ ...base, foeX: 2, foeY: 0, pylonX: 9, pylonY: 5 })).toBe(false);
  });
  it('the slowest thinkers never think of it', () => {
    expect(shouldTargetPylon({ ...base, smartness: 0.1 })).toBe(false);
  });
});
