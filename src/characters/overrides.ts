import type { AbilityDef, AbilityKit, AbilitySlot } from '../abilities/ability-def';
import { filledKit } from '../abilities/ability-text';
import { images } from '../assets/image-store';
import { ABILITY_TEXT_FIELDS, abilityPictureSlot, BUTTON_SCALE } from './ability-text-fields';

/** The slots a fighter's settings can change: the four equipped abilities, the ultimate and the alternate fifth ability (a5). */
export type OverrideSlot = AbilitySlot | 'a5';

import { mergeOverrides } from '../config/game-config';
import { PUBLISHED_CONFIG } from '../config/published';
import type { CharacterLibrary } from './schema';
import { validateCharacter } from './validate';

/**
 * Admin fighter settings (owner, 13/11/2026): changes to a fighter's appearance, stats, moves,
 * abilities, AI and capabilities made from its page in the menu, kept as overrides on top of the
 * built-in data in this browser. Every change is validated before it is used (an invalid set is
 * ignored and the built-in fighter is used). Local only: publishing changes for every player needs
 * the server-side admin of REQ-BE-4 (security rules).
 */
export interface FighterOverride {
  /** Character definition fields by path (`displayName`, `rig.scale`, `rig.colour`, `rig.glow`, `capabilities.canJump`). */
  readonly definition?: Readonly<Record<string, string | number | boolean>>;
  /** Stats profile fields by path (`maxHp`, `movement.maxSpeedMps`, `power` ...). */
  readonly stats?: Readonly<Record<string, number>>;
  /** AI profile fields (`aggression`, `attackEveryS` ...), for this fighter only. */
  readonly ai?: Readonly<Record<string, number>>;
  /** The AI brain design (preferred range, melee and heavy bias, retreat, hit and run, tactic ranges and weights), fields by dotted path. */
  readonly brain?: Readonly<Record<string, number>>;
  /** Melee moves by id, fields by path (`damage`, `startupS`, `knockbackMps` ...). */
  readonly moves?: Readonly<Record<string, Readonly<Record<string, number | boolean>>>>;
  /**
   * Abilities by slot, fields by path (`cooldownS`, `payload.damage`, `payload.burn.dps`, `delivery.speedMps` ...). The two text fields `name` and `label`
   * rename the ability on every screen (owner, 08/12/2026); its id, and so its loadout, sounds and lore key, never change.
   */
  readonly abilities?: Readonly<Partial<Record<OverrideSlot, Readonly<Record<string, number | boolean | string>>>>>;
}

export type FighterOverrides = Readonly<Record<string, FighterOverride>>;

/** The LOCAL layer: this browser's own changes, kept until published or discarded (Admin Configuration Manager, TD-194). */
export const LOCAL_OVERRIDES_KEY = 'stickman-arena.fighter-overrides.v1';
const KEY = LOCAL_OVERRIDES_KEY;

function store(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

export function loadOverrides(): FighterOverrides {
  try {
    const raw = store()?.getItem(KEY);
    const parsed = raw ? (JSON.parse(raw) as FighterOverrides) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {}; // unreadable: no overrides
  }
}

/** Online fights use the public config only: a local change must never make one player's game differ from the server's (TD-194). */
let localEnabled = true;
export function useLocalConfig(on: boolean): void {
  localEnabled = on;
}
export const localConfigEnabled = (): boolean => localEnabled;

/** The public layer alone (what every player has). */
export function publishedOverrides(): FighterOverrides {
  return PUBLISHED_CONFIG.fighters;
}

/** What the game uses: the public config with this browser's local changes laid over it (the local layer is left out for online fights). */
export function effectiveOverrides(): FighterOverrides {
  return localEnabled ? mergeOverrides(PUBLISHED_CONFIG.fighters, loadOverrides()) : PUBLISHED_CONFIG.fighters;
}

export function saveOverride(characterId: string, override: FighterOverride | null): void {
  const all = { ...loadOverrides() };
  if (override === null) delete all[characterId];
  else all[characterId] = override;
  store()?.setItem(KEY, JSON.stringify(all));
}

const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

/** Read a value by a dotted path. */
export function getPath(obj: unknown, path: string): unknown {
  let at: unknown = obj;
  for (const k of path.split('.')) {
    if (at === null || typeof at !== 'object') return undefined;
    at = (at as Record<string, unknown>)[k];
  }
  return at;
}

/** Set a value by a dotted path, creating objects on the way. */
export function setPath(obj: Record<string, unknown>, path: string, value: unknown): void {
  const keys = path.split('.');
  let at = obj;
  for (const k of keys.slice(0, -1)) {
    if (at[k] === null || typeof at[k] !== 'object') at[k] = {};
    at = at[k] as Record<string, unknown>;
  }
  at[keys[keys.length - 1]!] = value;
}

function applyFields(target: Record<string, unknown>, fields: Readonly<Record<string, unknown>> | undefined): void {
  for (const [path, v] of Object.entries(fields ?? {})) setPath(target, path, v);
}

/** A copy of `lib` with one fighter's override applied (its AI profile is copied, never shared). */
export function applyOverride(lib: CharacterLibrary, characterId: string, o: FighterOverride): CharacterLibrary {
  const char = lib.characters[characterId];
  if (!char) return lib;
  const out = { ...lib } as { -readonly [K in keyof CharacterLibrary]: CharacterLibrary[K] };
  const def = clone(char) as unknown as Record<string, unknown>;
  applyFields(def, o.definition);
  const profiles = def.profiles as Record<string, string>;
  if (o.stats && lib.stats[profiles.stats!]) {
    const stats = clone(lib.stats[profiles.stats!]!) as unknown as Record<string, unknown>;
    applyFields(stats, o.stats);
    out.stats = { ...lib.stats, [profiles.stats!]: stats as never };
  }
  if ((o.ai || o.brain) && lib.ai[profiles.ai!]) {
    const id = `${characterId}-ai-custom`;
    const ai = clone(lib.ai[profiles.ai!]!) as unknown as Record<string, unknown>;
    applyFields(ai, o.ai);
    // The brain design is found by the profile it came from: the custom id would find none and leave the fighter with the generic brain.
    ai.designId = (ai.designId as string | undefined) ?? (ai.id as string);
    if (o.brain) ai.brain = { ...(ai.brain as object | undefined), ...o.brain };
    ai.id = id;
    out.ai = { ...lib.ai, [id]: ai as never };
    profiles.ai = id;
  }
  if (o.moves && lib.moveset[profiles.moveset!]) {
    const set = clone(lib.moveset[profiles.moveset!]!) as unknown as { moves: Record<string, unknown>[] };
    for (const m of set.moves) applyFields(m, o.moves[m.id as string]);
    out.moveset = { ...lib.moveset, [profiles.moveset!]: set as never };
  }
  out.characters = { ...lib.characters, [characterId]: def as never };
  return out;
}

/**
 * The library with every saved override applied, each validated: a fighter whose changed data
 * does not pass validation keeps its built-in data (and the reason is reported).
 */
export function withOverrides(
  lib: CharacterLibrary,
  overrides: FighterOverrides = effectiveOverrides(),
): { library: CharacterLibrary; rejected: Record<string, string[]> } {
  let out = lib;
  const rejected: Record<string, string[]> = {};
  for (const [id, o] of Object.entries(overrides)) {
    const next = applyOverride(out, id, o);
    const report = validateCharacter(id, next);
    if (report.errors.length > 0) rejected[id] = report.errors;
    else out = next;
  }
  return { library: out, rejected };
}

/** Check one fighter's changes before saving them: the validation errors, if any. */
export function checkOverride(lib: CharacterLibrary, characterId: string, o: FighterOverride): string[] {
  return validateCharacter(characterId, applyOverride(lib, characterId, o)).errors;
}

/** Sane limits for edited ability numbers (they are not covered by the character schema). */
const ABILITY_LIMIT = 10_000;

/**
 * A fighter's ability kit with its saved ability changes (Move Config). Numbers are kept finite,
 * not negative and within limits; anything else is ignored.
 */
/**
 * An ability with a picture the administrator uploaded shows it instead of its drawn icon: its `icon` becomes `img:<slot>`, which `abilityIcon` turns into the
 * picture (every screen and button already draws the icon this way). Kits without uploaded pictures are returned as they are.
 */
function withPictures(characterId: string, kit: AbilityKit): AbilityKit {
  let out: Record<string, unknown> | null = null;
  for (const [slot, def] of Object.entries(kit)) {
    if (!def || typeof def !== 'object' || !('slot' in def)) continue;
    const key = abilityPictureSlot(characterId, slot);
    if (!images().url(key)) continue;
    out ??= { ...kit };
    out[slot] = { ...(def as AbilityDef), icon: `img:${key}` };
  }
  return (out ?? kit) as AbilityKit;
}

export function kitWithOverrides(
  characterId: string,
  kit: AbilityKit,
  overrides: FighterOverrides = effectiveOverrides(),
): AbilityKit {
  const changes = overrides[characterId]?.abilities;
  if (!changes) return withPictures(characterId, filledKit(kit));
  const out = { ...kit } as Record<OverrideSlot, AbilityDef>;
  for (const [slot, fields] of Object.entries(changes) as [OverrideSlot, Record<string, number | boolean | string>][]) {
    if (!out[slot] || !fields) continue;
    const def = clone(out[slot]) as unknown as Record<string, unknown>;
    for (const [path, v] of Object.entries(fields)) {
      if (typeof v === 'string') {
        // only the name, the short label and the description are text; a description is plain words (no {slots}, those belong to the built-in text)
        if (path === 'description' && out[slot]!.retiredDescriptions?.includes(v)) continue;
        if (path in ABILITY_TEXT_FIELDS) setPath(def, path, path === 'description' ? v.replace(/[{}]/g, '') : v);
        continue;
      }
      if (typeof v === 'number' && (!Number.isFinite(v) || v < 0 || v > ABILITY_LIMIT)) continue;
      // A value saved for the ability this one replaced is left out rather than giving the new one the old effect.
      if (out[slot]!.retiredFields?.some((r) => path === r || path.startsWith(`${r}.`))) continue;
      if (path === 'buttonScale' && typeof v === 'number' && (v < BUTTON_SCALE.min || v > BUTTON_SCALE.max)) continue;
      setPath(def, path, v);
    }
    out[slot] = def as unknown as AbilityDef;
  }
  return withPictures(characterId, filledKit(out as AbilityKit));
}

export { ABILITY_TEXT_FIELDS };
