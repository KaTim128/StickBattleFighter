/**
 * Local Saves Only (owner, 24/12/2026): the pure part of the Review Changes list and the held list. What a change is filed under and how it is searched.
 * No DOM and no storage: the held keys live with their documents (`ConfigStore`, `LoreStore`).
 */
import type { ChangeRow } from '../config/config-diff';

export const SAVE_CATEGORIES = ['Stats', 'Abilities', 'Appearance', 'Lore', 'Animations', 'Effects', 'Other'] as const;
export type SaveCategory = (typeof SAVE_CATEGORIES)[number];

export interface SaveItem {
  /** `config:<change key>` or `lore:<lore key>`. */
  readonly id: string;
  /** Who and what the change belongs to (the heading it is listed under). */
  readonly scope: string;
  readonly field: string;
  readonly from: string;
  readonly to: string;
  readonly category: SaveCategory;
}

const EFFECT_PATHS = /^(payload\.(stunS|blindS|burn|lifesteal)|delivery\..*(stun|burn|blind|slow|poison|bleed))/i;
const TIMING_PATHS = /^(startupS|activeS|recoveryS|cancelAt)$/;

/** Which category a config change is filed under, from its key `<fighter>|<category>|<sub>|<path>`. */
export function categoryOfKey(key: string): SaveCategory {
  const [, category, , path = ''] = key.split('|');
  if (category === 'stats') return 'Stats';
  if (category === 'moves') return TIMING_PATHS.test(path) ? 'Animations' : 'Stats';
  if (category === 'abilities') {
    if (/^(name|label|description)$/.test(path)) return 'Lore';
    return EFFECT_PATHS.test(path) ? 'Effects' : 'Abilities';
  }
  if (category === 'definition') {
    if (path.startsWith('rig.')) return 'Appearance';
    return /^(displayName|description)$/.test(path) ? 'Lore' : 'Other';
  }
  if (category === 'setting' && /finisher/i.test(path)) return 'Animations';
  return 'Other';
}

export const configItem = (r: ChangeRow): SaveItem => ({
  id: `config:${r.key}`,
  scope: r.scope,
  field: r.field,
  from: r.from,
  to: r.to,
  category: categoryOfKey(r.key),
});

/** Items of the chosen category whose heading, setting, values or category contain every word of the query. */
export function filterItems(items: readonly SaveItem[], query: string, category: SaveCategory | 'All'): SaveItem[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return items.filter((i) => {
    if (category !== 'All' && i.category !== category) return false;
    const hay = `${i.scope} ${i.field} ${i.from} ${i.to} ${i.category}`.toLowerCase();
    return words.every((w) => hay.includes(w));
  });
}
