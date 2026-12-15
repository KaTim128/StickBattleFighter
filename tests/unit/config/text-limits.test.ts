import { describe, expect, it } from 'vitest';
import { ABILITY_KITS } from '../../../src/abilities/kits';
import { kitWithOverrides } from '../../../src/characters/overrides';
import { checkConfig } from '../../../src/config/config-check';
import { cleanConfig, emptyConfig } from '../../../src/config/game-config';

/** Owner, 15/12/2026: a long description or name never blocks a save or is silently dropped. */
describe('text length never blocks a save', () => {
  const long = 'A long description sentence. '.repeat(120); // about 3,500 characters
  const config = cleanConfig({
    ...emptyConfig(),
    fighters: { shroud: { abilities: { a1: { description: long, name: 'N'.repeat(120), label: 'L'.repeat(30) } } } },
  });

  it('keeps long ability text through cleaning and reports no problem', () => {
    const a1 = config.fighters.shroud?.abilities?.a1 as Record<string, string>;
    expect(a1.description?.length).toBeGreaterThan(3000);
    expect(a1.name).toHaveLength(120);
    expect(a1.label).toHaveLength(30);
    expect(checkConfig(config)).toEqual([]);
  });

  it('reaches the resolved ability whole', () => {
    const kit = kitWithOverrides('shroud', ABILITY_KITS['shroud-kit']!, config.fighters);
    expect(kit.a1.description?.length).toBeGreaterThan(3000);
    expect(kit.a1.name).toHaveLength(120);
  });
});
