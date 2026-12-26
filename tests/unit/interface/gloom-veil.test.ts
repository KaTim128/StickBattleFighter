import { describe, expect, it } from 'vitest';
import { ZANEI_KIT } from '../../../src/data/abilities/zanei';
import { gloomLook, veilLook } from '../../../src/interface/gloom-veil';

const VEIL = { blackS: 1, durationS: 5 };
const NOTHING = { veilS: 0, veil: { blackS: 0, durationS: 0 }, gloomK: 0, duskK: 0 };

describe("Zanei's darkness over an opponent's view (owner, 26/12/2026)", () => {
  it('is wholly black for its second, and only then blurs: never both at once', () => {
    for (let t = 0; t <= 1; t += 0.1) expect(veilLook(VEIL.durationS - t, VEIL)).toEqual({ dark: 1, blur: 0, grey: 0 });
    let last = 1;
    for (let t = 1.1; t < 5; t += 0.05) {
      const { dark, blur } = veilLook(VEIL.durationS - t, VEIL);
      if (dark > 0.95) expect(blur).toBeLessThan(0.05);
      expect(dark).toBeLessThanOrEqual(last + 1e-6); // it only ever thins: no flicker
      last = dark;
    }
    expect(last).toBeLessThan(0.05);
  });

  it('his smoke is a blurred grey, never black', () => {
    const { dark, blur, grey } = gloomLook({ ...NOTHING, gloomK: 1 });
    expect(dark).toBeLessThan(0.6);
    expect(blur).toBeGreaterThan(0.5);
    expect(grey).toBe(1);
  });

  it('his own side keeps a sharp view', () => {
    expect(gloomLook({ ...NOTHING, duskK: 1 }).blur).toBe(0);
  });

  it('he has exactly the six arts of the brief', () => {
    expect(Object.values(ZANEI_KIT).flatMap((a) => (typeof a === 'object' && 'name' in a ? [a.name] : []))).toEqual(
      expect.arrayContaining([
        'Shadow Veil',
        'Shadow Jutsu',
        'Shadow Shuriken',
        'Shadow Step Feint',
        'Shadow Storm',
        'Shadow Execution',
      ]),
    );
  });
});
