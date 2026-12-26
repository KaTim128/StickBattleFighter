import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Bull } from '../../../src/abilities/ink-world';
import { BUILT_IN_LIBRARY } from '../../../src/characters/library';
import { resolveCharacter } from '../../../src/characters/resolve';
import { KAHROK_KIT } from '../../../src/data/abilities/kahrok';
import { BISON_BONES, BisonRig } from '../../../src/rendering/figure3d/bison-rig';
import { calledModels } from '../../../src/rendering/figure3d/cast-models';

const kitOf = (id: string) => resolveCharacter(id, BUILT_IN_LIBRARY).abilities;

describe('solid animals (TD-419)', () => {
  it('every fighter can be asked which animals it brings, whatever else its kit holds', () => {
    // A kit with sets of moves for a form (Vesper, Mimic) once stopped every fight from loading.
    for (const c of Object.values(BUILT_IN_LIBRARY.characters)) {
      if (c.template === undefined) continue;
      for (const m of calledModels(kitOf(c.id))) expect(existsSync(`assets/models/${m}.bin`), m).toBe(true);
    }
    expect(calledModels(kitOf('mimic')).sort()).toEqual([
      'beast-bear',
      'beast-crocodile',
      'beast-eagle',
      'beast-gorilla',
      'beast-panther',
    ]);
    expect(calledModels(kitOf('kahrok'))).toEqual(['bison']);
    expect([...calledModels(kitOf('inkmaster'))].sort()).toEqual(['ink-bull', 'ink-snake']);
    expect(calledModels(null)).toEqual([]);
  });

  it("the bison's joints stay sound from standing to a full gallop, at every heading", () => {
    const rig = new BisonRig();
    for (const speed of [0, 6, 14])
      for (let heading = 0; heading < Math.PI * 2; heading += Math.PI / 4)
        for (let t = 0; t < 2; t += 0.13) {
          const b = {
            spec: KAHROK_KIT.ult.delivery,
            heading,
            phase: speed > 0 ? 'charge' : 'paw',
            phaseS: t,
            ageS: 5 + t,
            shown: 1,
            speed,
            gait: t * 4,
            lean: 0.2,
            leapM: 0,
            leapSpanM: 1,
          } as unknown as Bull;
          rig.pose(b, t);
          for (const name of BISON_BONES) {
            const m = rig.bones[name]!;
            for (const v of m) expect(Number.isFinite(v), name).toBe(true);
            // A joint may turn and lean; it may not fold flat or swell.
            const size = Math.hypot(m[0]!, m[4]!, m[8]!);
            expect(size, name).toBeGreaterThan(0.6);
            expect(size, name).toBeLessThan(1.8);
          }
        }
  });
});
