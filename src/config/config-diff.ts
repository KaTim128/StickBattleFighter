import type { AbilityDef } from '../abilities/ability-def';
import { ABILITY_KITS } from '../abilities/kits';
import { BUILT_IN_LIBRARY } from '../characters/library';
import { getPath } from '../characters/overrides';
import { BRAIN_DESIGNS } from '../data/ai/brains';
import { settingLabel } from './ability-settings';
import { ABILITY_FIELDS, AI_FIELDS, BRAIN_FIELDS, MOVE_FIELDS, SLOT_TITLE, STAT_FIELDS, words } from './field-tables';
import { configFromEntries, type FlatEntry, flattenConfig, type GameConfig } from './game-config';
import { SETTING_DEFAULTS, SETTINGS_BY_ID } from './settings-registry';

/**
 * Compare two configs value by value, in words (the review shown before a Public Save, and the base of every restore). A value a config does not
 * mention is the built-in one, so "public" and "local" are always compared as whole games, not as lists of edits.
 */
export type Scalar = string | number | boolean;

export interface ChangeRow {
  /** `fighter:<id>` or `setting`. */
  readonly kind: 'fighter' | 'setting';
  /** The fighter (and ability or move) the value belongs to, or the settings group. */
  readonly scope: string;
  readonly field: string;
  readonly from: string;
  readonly to: string;
  /** The raw key, stable for tests: `<fighter>|<category>|<sub>|<path>`. */
  readonly key: string;
}

type Category = FlatEntry[1];

/** The built-in value of one field (undefined when the built-in data does not have it, for instance an effect an ability lacks). */
export function builtInValue(fighterId: string, category: Category, sub: string, path: string): Scalar | undefined {
  if (category === 'setting') return SETTING_DEFAULTS[path];
  const lib = BUILT_IN_LIBRARY;
  const char = lib.characters[fighterId];
  if (!char) return undefined;
  let v: unknown;
  if (category === 'definition') {
    v = getPath(char, path);
    if (v === undefined && path.startsWith('capabilities.')) v = true;
    else if (v === undefined && path === 'rig.scale') v = 1;
    else if (v === undefined && path === 'rig.glow') v = char.rig.colour;
  } else if (category === 'stats') v = getPath(lib.stats[char.profiles.stats], path);
  else if (category === 'ai') v = getPath(lib.ai[char.profiles.ai], path);
  else if (category === 'brain')
    v = getPath(BRAIN_DESIGNS[lib.ai[char.profiles.ai]?.designId ?? lib.ai[char.profiles.ai]?.id ?? ''], path);
  else if (category === 'moves')
    v = getPath(
      lib.moveset[char.profiles.moveset]?.moves.find((m) => m.id === sub),
      path,
    );
  else {
    const kit = char.abilityKit ? ABILITY_KITS[char.abilityKit] : undefined;
    v = getPath(kit?.[sub as keyof typeof kit], path);
  }
  return typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean' ? v : undefined;
}

const labelOf = (path: string, table: readonly (readonly [string, string, ...unknown[]])[]): string =>
  table.find((r) => r[0] === path)?.[1] ?? words(path.replace(/\./g, ' '));

function fieldLabel(category: Category, path: string, fighter = '', sub = ''): string {
  if (category === 'stats') return labelOf(path, STAT_FIELDS);
  if (category === 'ai') return labelOf(path, AI_FIELDS);
  if (category === 'brain') return labelOf(path, BRAIN_FIELDS);
  if (category === 'moves') return labelOf(path, MOVE_FIELDS);
  if (category === 'abilities') {
    if (path === 'name') return 'Ability name';
    if (path === 'label') return 'Button label';
    if (path === 'description') return 'Description';
    if (path === 'buttonScale') return 'Touch button size';
    if (path === 'survivesKnockdown') return 'Allow Ability Activation While Knocked Down';
    const known = ABILITY_FIELDS.find((r) => r[0] === path);
    if (known) return known[1];
    const char = BUILT_IN_LIBRARY.characters[fighter];
    const kit = char?.abilityKit ? ABILITY_KITS[char.abilityKit] : undefined;
    return settingLabel(kit?.[sub as keyof typeof kit] as AbilityDef | undefined, path);
  }
  return words(path.replace(/\./g, ' '));
}

function scopeOf(fighterId: string, category: Category, sub: string): string {
  const char = BUILT_IN_LIBRARY.characters[fighterId];
  const name = char?.displayName ?? fighterId;
  if (category === 'abilities') {
    const kit = char?.abilityKit ? ABILITY_KITS[char.abilityKit] : undefined;
    const a = kit?.[sub as keyof typeof kit] as { name?: string } | undefined;
    return `${name} · ${SLOT_TITLE[sub as keyof typeof SLOT_TITLE] ?? sub}${a?.name ? `: ${a.name}` : ''}`;
  }
  if (category === 'moves') {
    const m = BUILT_IN_LIBRARY.moveset[char?.profiles.moveset ?? '']?.moves.find((x) => x.id === sub);
    return `${name} · Move: ${m?.displayName ?? sub}`;
  }
  const part = {
    stats: 'Stats',
    ai: 'Opponent behaviour',
    brain: 'Opponent brain',
    definition: 'Appearance and capabilities',
  }[category as string];
  return `${name} · ${part ?? category}`;
}

const show = (v: Scalar | undefined): string =>
  v === undefined ? '(not set)' : typeof v === 'boolean' ? (v ? 'on' : 'off') : String(v);

const keyOf = (e: FlatEntry): string => `${e[0]}|${e[1]}|${e[2]}|${e[3]}`;

/** Every value that differs between `from` and `to`, as a whole game (an unmentioned value is the built-in one). */
export function describeChanges(from: GameConfig, to: GameConfig): ChangeRow[] {
  const a = new Map(flattenConfig(from).map((e) => [keyOf(e), e] as const));
  const b = new Map(flattenConfig(to).map((e) => [keyOf(e), e] as const));
  const rows: ChangeRow[] = [];
  for (const key of new Set([...a.keys(), ...b.keys()])) {
    const e = (a.get(key) ?? b.get(key))!;
    const [fighter, category, sub, path] = e;
    const builtIn = builtInValue(fighter, category, sub, path);
    const was = a.has(key) ? a.get(key)![4] : builtIn;
    const now = b.has(key) ? b.get(key)![4] : builtIn;
    if (was === now) continue;
    if (category === 'setting') {
      const s = SETTINGS_BY_ID.get(path);
      rows.push({
        kind: 'setting',
        scope: s?.group ?? 'Settings',
        field: s?.label ?? path,
        from: show(was),
        to: show(now),
        key,
      });
    } else {
      rows.push({
        kind: 'fighter',
        scope: scopeOf(fighter, category, sub),
        field: fieldLabel(category, path, fighter, sub),
        from: show(was),
        to: show(now),
        key,
      });
    }
  }
  return rows.sort((x, y) => (x.scope + x.field < y.scope + y.field ? -1 : 1));
}

/**
 * The local layer that makes the game equal `target` when laid over `base`: every value where they differ, written out even when it is the built-in
 * value (a local value is how a layer says "back to built-in" over a public change). Used to restore an earlier configuration into the local layer.
 */
export function localToReach(base: GameConfig, target: GameConfig): GameConfig {
  const out: FlatEntry[] = [];
  const a = new Map(flattenConfig(base).map((e) => [keyOf(e), e] as const));
  const b = new Map(flattenConfig(target).map((e) => [keyOf(e), e] as const));
  for (const key of new Set([...a.keys(), ...b.keys()])) {
    const e = (b.get(key) ?? a.get(key))!;
    const [fighter, category, sub, path] = e;
    const builtIn = builtInValue(fighter, category, sub, path);
    const was = a.has(key) ? a.get(key)![4] : builtIn;
    let want = b.has(key) ? b.get(key)![4] : builtIn;
    // A value the target does not have at all (an effect only the public config added) is switched off.
    if (want === undefined && was !== undefined)
      want = typeof was === 'boolean' ? false : typeof was === 'number' ? 0 : undefined;
    if (was === want || want === undefined) continue;
    out.push([fighter, category, sub, path, want]);
  }
  return configFromEntries(out);
}

/** The config without values that equal the built-in ones (a layer stores only what differs from the built-in game, so the file stays small and readable). */
export function normalizeConfig(c: GameConfig): GameConfig {
  return configFromEntries(flattenConfig(c).filter((e) => e[4] !== builtInValue(e[0], e[1], e[2], e[3])));
}
