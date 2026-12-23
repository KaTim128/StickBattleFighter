import type { SettingDef } from '../config/settings-registry';

/**
 * The pages of Game Configuration (owner, 13/12/2026: not one long page): each setting of the registry sits on exactly one page, grouped by what it changes.
 * Pure data and rules, so the partition is unit-tested; the screen only draws it. A setting no page claims lands on "Advanced", so a new setting can never go missing.
 */
export type ConfigPageId =
  | 'general'
  | 'combat'
  | 'rules'
  | 'objects'
  | 'small'
  | 'medium'
  | 'big'
  | 'finishers'
  | 'buttons'
  | 'advanced';

export interface ConfigPage {
  readonly id: ConfigPageId;
  readonly label: string;
  /** One line under the page title. */
  readonly blurb: string;
  readonly has: (s: SettingDef) => boolean;
}

const idStarts =
  (...p: string[]) =>
  (s: SettingDef): boolean =>
    p.some((x) => s.id.startsWith(x));

export const CONFIG_PAGES: readonly ConfigPage[] = [
  {
    id: 'general',
    label: 'General',
    blurb:
      'Which game modes, arenas and fighters are available, whether desktop play goes fullscreen, and how soft parts such as ponytails move.',
    has: (s) => idStarts('modes.', 'arenas.', 'display.', 'motion.')(s) || /^fighters\.[^.]+\.inPool$/.test(s.id),
  },
  {
    id: 'combat',
    label: 'Combat',
    blurb: 'Punch clashes and electric paralysis: the timings that decide close fights.',
    has: idStarts('clash.', 'electric.'),
  },
  {
    id: 'rules',
    label: 'Match Rules',
    blurb:
      'How long a match lasts, what happens in overtime, and how long zombies live, and the Boss Battle size, health, speed and cooldowns.',
    has: idStarts('tournament.', 'boss.', 'scoreboard.'),
  },
  {
    id: 'objects',
    label: 'Objects and Throwing',
    blurb: 'Picking up and throwing furniture: reach, aim, and how the damage is worked out.',
    has: (s) =>
      s.id.startsWith('throwing.') ||
      s.id === 'throw.knockdown.massRatio' ||
      s.id.startsWith('throw.cat.') ||
      s.id.startsWith('throw.factor.'),
  },
  {
    id: 'small',
    label: 'Small Objects',
    blurb: 'Damage of every small throwable object.',
    has: (s) => s.group === 'Throwables: Small objects',
  },
  {
    id: 'medium',
    label: 'Medium Objects',
    blurb: 'Damage of every medium throwable object.',
    has: (s) => s.group === 'Throwables: Medium objects',
  },
  {
    id: 'big',
    label: 'Big Objects',
    blurb: 'Damage of every big throwable object.',
    has: (s) => s.group === 'Throwables: Big objects' && s.id.startsWith('throw.item.'),
  },
  {
    id: 'finishers',
    label: 'Finishers',
    blurb: 'The victory move each fighter plays when it wins: on or off, length, strength, look and sound.',
    has: idStarts('finisher.'),
  },
  {
    id: 'buttons',
    label: 'Menu Buttons',
    blurb: 'Where each game mode button’s title and description sit, and how big the text is.',
    has: idStarts('buttons.'),
  },
];

export const ADVANCED_PAGE: ConfigPage = {
  id: 'advanced',
  label: 'Advanced',
  blurb: 'Settings that do not belong to another page.',
  has: () => true,
};

/** The pages that hold at least one setting, in order, plus Advanced when something is unclaimed. */
export function pagesFor(settings: readonly SettingDef[]): { page: ConfigPage; settings: SettingDef[] }[] {
  const taken = new Set<string>();
  const out = CONFIG_PAGES.map((page) => {
    const mine = settings.filter((s) => !taken.has(s.id) && page.has(s));
    for (const s of mine) taken.add(s.id);
    return { page, settings: mine };
  });
  const rest = settings.filter((s) => !taken.has(s.id));
  if (rest.length) out.push({ page: ADVANCED_PAGE, settings: rest });
  return out.filter((p) => p.settings.length > 0);
}

/** The neighbour of `index` in a list of `count`, or null at the ends (Previous and Next buttons). */
export function neighbour(index: number, count: number, dir: -1 | 1): number | null {
  const n = index + dir;
  return n >= 0 && n < count ? n : null;
}

/** A damage row of one throwable: "Chair (6 kg): damage base" splits into its item and which of base/min/max it is. */
export function splitItemLabel(label: string): { item: string; field: 'base' | 'min' | 'max' } | null {
  const m = /^(.*): damage (base|min|max)$/.exec(label);
  return m ? { item: m[1]!, field: m[2] as 'base' | 'min' | 'max' } : null;
}

/**
 * The ten categories of Game Configuration (owner, 13/12/2026): every registry setting belongs to exactly one, so a category opens as its own workspace and nothing is
 * listed twice. Characters, statistics, abilities, behaviour and AI are edited per fighter (the fighter settings panel), so they own no registry settings.
 */
export type CategoryId =
  | 'roster'
  | 'stats'
  | 'abilities'
  | 'combat'
  | 'behaviour'
  | 'modes'
  | 'arenas'
  | 'economy'
  | 'ai'
  | 'other';

const PAGE_CATEGORY: Readonly<Record<ConfigPageId, CategoryId | 'split'>> = {
  general: 'split',
  combat: 'combat',
  rules: 'modes',
  objects: 'combat',
  small: 'combat',
  medium: 'combat',
  big: 'combat',
  finishers: 'roster',
  buttons: 'modes',
  advanced: 'other',
};

/** Where a General-page setting belongs: mode switches, arena switches, or the rest. */
const splitCategory = (id: string): CategoryId =>
  id.startsWith('modes.') ? 'modes' : id.startsWith('arenas.') ? 'arenas' : 'other';

/** The category of every registry setting, worked out once. The General page mixes game modes and arenas with soft-part motion, so it is split by the setting's own id. */
export function categoryMap(settings: readonly SettingDef[]): Map<string, CategoryId> {
  const out = new Map<string, CategoryId>();
  for (const { page, settings: mine } of pagesFor(settings))
    for (const s of mine) {
      const cat = PAGE_CATEGORY[page.id];
      out.set(s.id, cat === 'split' ? splitCategory(s.id) : cat);
    }
  return out;
}

/** The registry settings of one category, in registry order. */
export function categorySettings(category: CategoryId, settings: readonly SettingDef[]): SettingDef[] {
  const map = categoryMap(settings);
  return settings.filter((s) => map.get(s.id) === category);
}
