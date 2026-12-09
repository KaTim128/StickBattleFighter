import type { CharacterDefinition, CharacterLibrary } from '../characters/schema';
import { cleanParts, PART_LIBRARY, type SkinParts } from '../data/skins/part-library';
import { PREMIUM_SKINS } from '../rendering/premium-model';

/**
 * Copy the accessories of an existing stickman (owner request 09/12/2026: the Builder can take a previous stickman's accessories to make a new one). The accessories a
 * fighter wears are the optional parts of its body style's skin (cape, hair, wings, helmet, ring, backpack, glasses, holsters) plus any a custom fighter wears on top.
 * Returns the library parts it has, with that fighter's own colours; empty when it wears none. Nothing about the source fighter is changed.
 */
export function accessoriesOf(def: CharacterDefinition, lib: CharacterLibrary): SkinParts {
  const style = lib.effects[def.profiles.effects]?.body;
  const skin = (style ? PREMIUM_SKINS[style] : undefined) as unknown as
    | Record<string, Record<string, unknown> | undefined>
    | undefined;
  const out: Record<string, Record<string, number>> = {};
  if (skin)
    for (const part of PART_LIBRARY) {
      const worn = skin[part.id];
      if (!worn) continue;
      out[part.id] = Object.fromEntries(
        part.fields.map((f) => {
          const v = worn[f.key];
          return [f.key, typeof v === 'boolean' ? (v ? 1 : 0) : typeof v === 'number' ? v : f.default];
        }),
      );
    }
  // A custom fighter's own parts sit on top of its body style's.
  return cleanParts({ ...out, ...(def.rig.parts ?? {}) });
}

/** Put copied accessories on top of the parts already worn (a copied part replaces the same part). */
export function mergeAccessories(worn: SkinParts, copied: SkinParts): SkinParts {
  return cleanParts({ ...worn, ...copied });
}
