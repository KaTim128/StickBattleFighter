import type { CharacterLibrary } from '../characters/schema';
import { type CustomFighter, cleanCustomFighter, MAX_CUSTOM_FIGHTERS } from './custom-fighter';

export const CUSTOM_FIGHTERS_KEY = 'stickman-arena.custom-fighters.v1';

/** Read the saved custom fighters (this device only), dropping anything invalid. A broken store reads as empty. */
export function loadCustomFighters(lib: CharacterLibrary, storage: Storage = localStorage): CustomFighter[] {
  try {
    const raw: unknown = JSON.parse(storage.getItem(CUSTOM_FIGHTERS_KEY) ?? '[]');
    if (!Array.isArray(raw)) return [];
    const out: CustomFighter[] = [];
    for (const item of raw) {
      const f = cleanCustomFighter(item, lib);
      if (f && !out.some((o) => o.id === f.id)) out.push(f);
      if (out.length >= MAX_CUSTOM_FIGHTERS) break;
    }
    return out;
  } catch {
    return [];
  }
}

/** Save the list. Returns false (and keeps the old data) when storage refuses, so the caller can tell the user. */
export function saveCustomFighters(list: readonly CustomFighter[], storage: Storage = localStorage): boolean {
  try {
    storage.setItem(CUSTOM_FIGHTERS_KEY, JSON.stringify(list.slice(0, MAX_CUSTOM_FIGHTERS)));
    return true;
  } catch {
    return false;
  }
}
