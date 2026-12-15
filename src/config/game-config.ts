import { ABILITY_TEXT_FIELDS } from '../characters/ability-text-fields';
import type { FighterOverride, FighterOverrides } from '../characters/overrides';
import { SETTINGS_BY_ID } from './settings-registry';

/**
 * The game's tunable configuration as one document (owner request 03/12/2026: Admin Configuration Manager; REQ-BE-5, REQ-BE-6).
 *
 * Three layers, strongest last: the built-in data in the code, the PUBLIC config (`src/data/config/published.json`, committed to GitHub, the same for every
 * player) and the LOCAL config (this browser only, for testing before publishing). A config holds fighter overrides (stats, abilities, damage, cooldowns, moves,
 * AI, appearance: the same shape the fighter settings screen already saved) and a few game settings (`settings-registry.ts`). Both layers store only what differs
 * from the layer below, so an empty config changes nothing.
 *
 * Everything here is pure and works in the browser and in the Worker. A config from anywhere (a file, storage, a request) goes through `cleanConfig` first:
 * only known shapes, finite numbers within limits and short strings survive.
 */
export const CONFIG_PATH = 'src/data/config/published.json';

export interface GameConfig {
  readonly version: 1;
  readonly fighters: FighterOverrides;
  /** Game settings by id (`settings-registry.ts`), only those that differ from the built-in value. */
  readonly settings: Readonly<Record<string, number>>;
}

export const emptyConfig = (): GameConfig => ({ version: 1, fighters: {}, settings: {} });

export const FIGHTER_ID_PATTERN = /^[a-z][a-z0-9-]{0,30}$/;
const PATH_PATTERN = /^[A-Za-z0-9_.]{1,80}$/;
const SLOT_IDS = ['a1', 'a2', 'a3', 'a4', 'a5', 'ult'] as const;
/** Numbers outside this are never meant (the per-field limits on the settings screen are tighter). */
const MAX_NUMBER = 100_000;
/** Safety cap on any stored text value: longer text is cut here, never refused (owner, 15/12/2026). */
const MAX_TEXT = 2000;

type Scalar = string | number | boolean;

function cleanScalar(v: unknown, allowText: boolean): Scalar | undefined {
  if (typeof v === 'boolean') return v;
  if (typeof v === 'number') return Number.isFinite(v) && Math.abs(v) <= MAX_NUMBER ? v : undefined;
  if (allowText && typeof v === 'string') {
    const t = v.trim();
    return t.length > 0 ? t.slice(0, MAX_TEXT) : undefined;
  }
  return undefined;
}

function cleanFields(raw: unknown, allowText: boolean): Record<string, Scalar> | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const out: Record<string, Scalar> = {};
  for (const [path, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!PATH_PATTERN.test(path)) continue;
    const c = cleanScalar(v, allowText);
    if (c !== undefined) out[path] = c;
  }
  return Object.keys(out).length ? out : null;
}

function cleanNumbers(raw: unknown): Record<string, number> | null {
  const f = cleanFields(raw, false);
  if (!f) return null;
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(f)) if (typeof v === 'number') out[k] = v;
  return Object.keys(out).length ? out : null;
}

function cleanNested(
  raw: unknown,
  ids: readonly string[] | null,
  textFields: Readonly<Record<string, number>> = {},
): Record<string, Record<string, Scalar>> | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const out: Record<string, Record<string, Scalar>> = {};
  for (const [id, fields] of Object.entries(raw as Record<string, unknown>)) {
    if (ids ? !ids.includes(id) : !PATH_PATTERN.test(id)) continue;
    const f = cleanFields(fields, false) ?? {};
    // Only the named fields may hold text (an ability's name and label), each cut at its safety cap.
    if (fields && typeof fields === 'object' && !Array.isArray(fields))
      for (const [path, max] of Object.entries(textFields)) {
        const v = (fields as Record<string, unknown>)[path];
        const t = typeof v === 'string' ? v.trim().replace(/\s+/g, ' ') : '';
        if (t.length > 0) f[path] = t.slice(0, max);
      }
    if (Object.keys(f).length) out[id] = f;
  }
  return Object.keys(out).length ? out : null;
}

export function cleanOverride(raw: unknown): FighterOverride | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const definition = cleanFields(r.definition, true);
  const stats = cleanNumbers(r.stats);
  const ai = cleanNumbers(r.ai);
  const brain = cleanNumbers(r.brain);
  const moves = cleanNested(r.moves, null);
  const abilities = cleanNested(r.abilities, SLOT_IDS, ABILITY_TEXT_FIELDS);
  const out: FighterOverride = {
    ...(definition ? { definition } : {}),
    ...(stats ? { stats } : {}),
    ...(ai ? { ai } : {}),
    ...(brain ? { brain } : {}),
    ...(moves ? { moves: moves as FighterOverride['moves'] } : {}),
    ...(abilities ? { abilities: abilities as FighterOverride['abilities'] } : {}),
  };
  return Object.keys(out).length ? out : null;
}

export function cleanFighters(raw: unknown): FighterOverrides {
  const out: Record<string, FighterOverride> = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [id, o] of Object.entries(raw as Record<string, unknown>)) {
    if (!FIGHTER_ID_PATTERN.test(id)) continue;
    const c = cleanOverride(o);
    if (c) out[id] = c;
  }
  return out;
}

/** Only settings the game knows, as finite numbers inside their limits. */
export function cleanSettings(raw: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [id, v] of Object.entries(raw as Record<string, unknown>)) {
    const def = SETTINGS_BY_ID.get(id);
    if (def && typeof v === 'number' && Number.isFinite(v) && v >= def.min && v <= def.max) out[id] = v;
  }
  return out;
}

/** Anything in, a well-formed config out (an unreadable document gives the empty config). */
export function cleanConfig(raw: unknown): GameConfig {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return emptyConfig();
  const r = raw as Record<string, unknown>;
  return { version: 1, fighters: cleanFighters(r.fighters), settings: cleanSettings(r.settings) };
}

const mergeRecord = <T>(
  a: Record<string, T> | undefined,
  b: Record<string, T> | undefined,
): Record<string, T> | undefined => (a || b ? { ...a, ...b } : undefined);

const mergeNested = <T>(
  a: Record<string, Record<string, T>> | undefined,
  b: Record<string, Record<string, T>> | undefined,
): Record<string, Record<string, T>> | undefined => {
  if (!a && !b) return undefined;
  const out: Record<string, Record<string, T>> = {};
  for (const id of new Set([...Object.keys(a ?? {}), ...Object.keys(b ?? {})])) out[id] = { ...a?.[id], ...b?.[id] };
  return out;
};

/** `top` laid over `base`, field by field (a field in `top` wins; a field only in `base` stays). */
export function mergeOverrides(base: FighterOverrides, top: FighterOverrides): FighterOverrides {
  const out: Record<string, FighterOverride> = {};
  for (const id of new Set([...Object.keys(base), ...Object.keys(top)])) {
    const a = base[id] as Record<string, never> | undefined;
    const b = top[id] as Record<string, never> | undefined;
    const merged: Record<string, unknown> = {};
    for (const k of ['definition', 'stats', 'ai', 'brain'] as const) {
      const v = mergeRecord(a?.[k], b?.[k]);
      if (v) merged[k] = v;
    }
    for (const k of ['moves', 'abilities'] as const) {
      const v = mergeNested(a?.[k], b?.[k]);
      if (v) merged[k] = v;
    }
    if (Object.keys(merged).length) out[id] = merged as FighterOverride;
  }
  return out;
}

export function mergeConfig(base: GameConfig, top: GameConfig): GameConfig {
  return {
    version: 1,
    fighters: mergeOverrides(base.fighters, top.fighters),
    settings: { ...base.settings, ...top.settings },
  };
}

/** Every changed value in a config, flattened: `[fighter or "", category, sub id, path, value]`. */
export type FlatEntry = readonly [
  string,
  'definition' | 'stats' | 'ai' | 'brain' | 'moves' | 'abilities' | 'setting',
  string,
  string,
  Scalar,
];

export function flattenConfig(c: GameConfig): FlatEntry[] {
  const out: FlatEntry[] = [];
  for (const [id, o] of Object.entries(c.fighters)) {
    for (const k of ['definition', 'stats', 'ai', 'brain'] as const)
      for (const [p, v] of Object.entries(o[k] ?? {})) out.push([id, k, '', p, v]);
    for (const k of ['moves', 'abilities'] as const)
      for (const [sub, fields] of Object.entries(o[k] ?? {}))
        for (const [p, v] of Object.entries(fields ?? {})) out.push([id, k, sub, p, v as Scalar]);
  }
  for (const [id, v] of Object.entries(c.settings)) out.push(['', 'setting', '', id, v]);
  return out;
}

export const countChanges = (c: GameConfig): number => flattenConfig(c).length;

const sortKeys = (v: unknown): unknown => {
  if (Array.isArray(v)) return v.map(sortKeys);
  if (v && typeof v === 'object')
    return Object.fromEntries(
      Object.entries(v as Record<string, unknown>)
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        .map(([k, x]) => [k, sortKeys(x)]),
    );
  return v;
};

/** The exact file content: keys sorted, so the same config always gives the same text (and a diff in git shows only real changes). */
export function serializeConfig(c: GameConfig): string {
  return `${JSON.stringify(sortKeys(cleanConfig(c)), null, 2)}\n`;
}

/** Parse a stored or fetched file (anything unreadable is the empty config). */
export function parseConfig(text: string): GameConfig {
  try {
    return cleanConfig(JSON.parse(text));
  } catch {
    return emptyConfig();
  }
}

/** The inverse of `flattenConfig`. */
export function configFromEntries(entries: readonly FlatEntry[]): GameConfig {
  const fighters: Record<string, Record<string, unknown>> = {};
  const settings: Record<string, number> = {};
  for (const [fighter, category, sub, path, value] of entries) {
    if (category === 'setting') {
      if (typeof value === 'number') settings[path] = value;
      continue;
    }
    fighters[fighter] ??= {};
    const o = fighters[fighter] as Record<string, unknown>;
    if (category === 'moves' || category === 'abilities') {
      o[category] ??= {};
      const group = o[category] as Record<string, Record<string, Scalar>>;
      group[sub] ??= {};
      (group[sub] as Record<string, Scalar>)[path] = value;
    } else {
      o[category] ??= {};
      (o[category] as Record<string, Scalar>)[path] = value;
    }
  }
  return cleanConfig({ fighters, settings });
}
