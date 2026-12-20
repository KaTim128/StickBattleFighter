import { describe, expect, it } from 'vitest';
import { PROP_KINDS } from '../../../src/data/objects/props';
import { THROW_PROPS } from '../../../src/data/objects/throw-damage';

/** Owner 20/12/2026: lamp posts can be carried and are broken by hitting them. */
describe('lamp posts', () => {
  for (const kind of ['ruined-lamp', 'fallen-lamp'] as const) {
    it(`${kind} breaks when hit and can be carried by the strong`, () => {
      const k = PROP_KINDS[kind];
      expect(k.durability).not.toBeNull();
      expect(k.durability as number).toBeGreaterThan(0);
      expect(k.carriable).toBe(true);
      expect(THROW_PROPS[kind]).toBeDefined();
    });
  }
});
