import { type CustomAbility, cleanCustomAbility, MAX_CUSTOM_ABILITIES } from './custom-ability';

export const CUSTOM_ABILITIES_KEY = 'stickman-arena.custom-abilities.v1';

/** Read the saved custom abilities (this device only), dropping anything invalid. A broken store reads as empty. */
export function loadCustomAbilities(storage: Storage = localStorage): CustomAbility[] {
  try {
    const raw: unknown = JSON.parse(storage.getItem(CUSTOM_ABILITIES_KEY) ?? '[]');
    if (!Array.isArray(raw)) return [];
    const out: CustomAbility[] = [];
    for (const item of raw) {
      const a = cleanCustomAbility(item);
      if (a && !out.some((o) => o.id === a.id)) out.push(a);
      if (out.length >= MAX_CUSTOM_ABILITIES) break;
    }
    return out;
  } catch {
    return [];
  }
}

/** Save the list. Returns false (and keeps the old data) when storage refuses, so the caller can tell the user. */
export function saveCustomAbilities(list: readonly CustomAbility[], storage: Storage = localStorage): boolean {
  try {
    storage.setItem(CUSTOM_ABILITIES_KEY, JSON.stringify(list.slice(0, MAX_CUSTOM_ABILITIES)));
    return true;
  } catch {
    return false;
  }
}
