/**
 * Lore text the administrator can edit without touching source code (owner request 30/11/2026).
 *
 * Three layers, strongest first: the temporary edits made in the Admin Console (this browser only, until published), the published lore
 * (`src/data/lore/published.json`, committed to the repository), and the built-in text in the game data. Temporary edits follow the same rule as
 * the fighter-statistics overrides: they stay temporary until the administrator explicitly publishes. Keys name the entry:
 * `fighter:<id>:bio`, `ability:<abilityId>:desc`, `mode:<id>:desc`, `arena:<id>:desc`.
 *
 * Presets live in this browser. Publishing to GitHub goes through the Worker's config service (`src/config/publish-service.ts`), never from here.
 */
export type LoreEntries = Readonly<Record<string, string>>;

/** Safety cap on one lore text (owner, 15/12/2026: length never blocks a save; the editor shows no limit). */
export const LORE_MAX_CHARS = 50_000;
export const LORE_KEY_PATTERN = /^(fighter|ability|mode|arena|world|line):[A-Za-z0-9_.-]{1,60}:(bio|desc|title)$/;

import { PendingPublish } from '../config/pending-public';

type LoreStorage = Pick<Storage, 'getItem' | 'setItem'>;

export interface LorePreset {
  readonly id: string;
  readonly name: string;
  readonly savedAt: string;
  readonly lore: LoreEntries;
  /** The raw fighter-statistics overrides saved with it (stats, abilities, damage, cooldowns), or null. */
  readonly fighterOverrides: string | null;
}

export interface LoreChange {
  readonly key: string;
  readonly from: string;
  readonly to: string;
}

const TEMP_KEY = 'stickman-arena.lore-temp.v1';
const PENDING_KEY = 'stickman-arena.pending-public-lore.v1';
const PRESETS_KEY = 'stickman-arena.lore-presets.v1';
/** Lore edits held in "Local Saves Only": their keys. The text stays among the temporary edits. */
const HELD_KEY = 'stickman-arena.lore-local-only.v1';
export const FIGHTER_OVERRIDES_KEY = 'stickman-arena.fighter-overrides.v1';

/** Only well-formed entries survive: a bad key or a non-string is dropped, text is trimmed and bounded (empty is kept). */
export function cleanEntries(raw: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!LORE_KEY_PATTERN.test(k) || typeof v !== 'string') continue;
    const t = v.trim().slice(0, LORE_MAX_CHARS);
    out[k] = t; // empty text is a valid entry: it shows nothing
  }
  return out;
}

export class LoreStore {
  private temp: Record<string, string>;
  private readonly pending: PendingPublish<Record<string, string>>;

  constructor(
    private readonly published: LoreEntries,
    private readonly storage: LoreStorage | null,
    now: () => number = Date.now,
  ) {
    this.temp = cleanEntries(this.read(TEMP_KEY, {}));
    this.pending = new PendingPublish(PENDING_KEY, storage, cleanEntries, now);
  }

  /** Remember the lore just published (the Public Save succeeded), until the rebuilt site contains it. Edits equal to it stop counting as unpublished. */
  markPublished(entries: LoreEntries): void {
    this.pending.set(cleanEntries(entries));
  }

  private read<T>(key: string, fallback: T): unknown {
    try {
      const raw = this.storage?.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback; // unreadable: as if nothing was saved
    }
  }

  private write(key: string, value: unknown): void {
    try {
      this.storage?.setItem(key, JSON.stringify(value));
    } catch {
      /* storage full or unavailable: the edit lasts for this page only */
    }
  }

  /** The text to show: temporary edit, else published, else the built-in `fallback`. */
  text(key: string, fallback: string): string {
    return this.temp[key] ?? this.published[key] ?? fallback;
  }

  /** The text without the temporary layer (what the game shows once temporary edits are reset). */
  baseText(key: string, fallback: string): string {
    return this.published[key] ?? fallback;
  }

  /** The published lore as this build has it (before any temporary edit). */
  publishedEntries(): LoreEntries {
    return cleanEntries(this.published);
  }

  isEdited(key: string): boolean {
    return key in this.temp;
  }

  tempEntries(): LoreEntries {
    return { ...this.temp };
  }

  /** Set a temporary edit; text equal to the base text removes the edit. Returns false for a bad key. Empty text is valid (it shows nothing). */
  setTemp(key: string, text: string, fallback: string): boolean {
    if (!LORE_KEY_PATTERN.test(key)) return false;
    const t = text.trim().slice(0, LORE_MAX_CHARS);
    if (t === this.baseText(key, fallback)) delete this.temp[key];
    else this.temp[key] = t;
    this.write(TEMP_KEY, this.temp);
    return true;
  }

  resetKey(key: string): void {
    delete this.temp[key];
    this.write(TEMP_KEY, this.temp);
  }

  /** Reset every temporary lore edit, except those in Local Saves Only. */
  resetTemp(): void {
    this.temp = this.heldTemp();
    this.write(TEMP_KEY, this.temp);
  }

  /** Drop temporary edits that now equal the published text (after a Public Save has been deployed, the local copy is redundant). Returns how many went. */
  pruneTemp(): number {
    const base = cleanEntries(this.published);
    const kept = Object.fromEntries(Object.entries(this.temp).filter(([k, t]) => base[k] !== t));
    const dropped = Object.keys(this.temp).length - Object.keys(kept).length;
    if (dropped > 0) {
      this.temp = kept;
      this.write(TEMP_KEY, this.temp);
    }
    return dropped;
  }

  replaceTemp(entries: LoreEntries): void {
    this.temp = { ...cleanEntries(entries), ...this.heldTemp() };
    this.write(TEMP_KEY, this.temp);
  }

  /** Every temporary edit against what it replaces. */
  private allChanges(defaults: LoreEntries): LoreChange[] {
    const published = this.pending.get() ?? {};
    return Object.keys(this.temp)
      .filter((key) => published[key] !== this.temp[key]) // already published, waiting for the site to rebuild
      .sort()
      .map((key) => ({ key, from: this.baseText(key, defaults[key] ?? ''), to: this.temp[key]! }));
  }

  /** The review list: the edits that can be published (not held in Local Saves Only). */
  changes(defaults: LoreEntries): LoreChange[] {
    const held = this.heldKeys();
    return this.allChanges(defaults).filter((c) => !held.has(c.key));
  }

  // ---- Local Saves Only

  private heldKeys(): Set<string> {
    const raw = this.read(HELD_KEY, []);
    if (!Array.isArray(raw)) return new Set();
    const held = new Set(raw.filter((k): k is string => typeof k === 'string' && Object.hasOwn(this.temp, k)));
    if (held.size !== raw.length) this.write(HELD_KEY, [...held]);
    return held;
  }

  private heldTemp(): Record<string, string> {
    return Object.fromEntries([...this.heldKeys()].map((k) => [k, this.temp[k]!]));
  }

  heldChanges(defaults: LoreEntries): LoreChange[] {
    const held = this.heldKeys();
    return this.allChanges(defaults).filter((c) => held.has(c.key));
  }

  hold(keys: readonly string[]): void {
    this.write(HELD_KEY, [...new Set([...this.heldKeys(), ...keys])]);
  }

  release(keys: readonly string[]): void {
    const out = new Set(keys);
    this.write(
      HELD_KEY,
      [...this.heldKeys()].filter((k) => !out.has(k)),
    );
  }

  /** The temporary edits as they may be published: without anything held. */
  publishableEntries(): LoreEntries {
    const held = this.heldKeys();
    return Object.fromEntries(Object.entries(this.temp).filter(([k]) => !held.has(k)));
  }

  // ---- presets (statistics, abilities and lore together)

  presets(): LorePreset[] {
    const raw = this.read(PRESETS_KEY, []);
    return Array.isArray(raw)
      ? raw.filter((p): p is LorePreset => !!p && typeof p === 'object' && typeof (p as LorePreset).id === 'string')
      : [];
  }

  savePreset(name: string, now: Date = new Date()): LorePreset | null {
    const clean = name.trim().slice(0, 40);
    if (!clean) return null;
    let fighterOverrides: string | null = null;
    try {
      fighterOverrides = this.storage?.getItem(FIGHTER_OVERRIDES_KEY) ?? null;
    } catch {
      fighterOverrides = null;
    }
    const preset: LorePreset = {
      id: `p${now.getTime()}`,
      name: clean,
      savedAt: now.toISOString(),
      lore: { ...this.temp },
      fighterOverrides,
    };
    this.write(PRESETS_KEY, [...this.presets().filter((p) => p.name !== clean), preset]);
    return preset;
  }

  /** Load a preset as the current temporary edits (lore and fighter overrides); nothing is published. */
  loadPreset(id: string): boolean {
    const p = this.presets().find((x) => x.id === id);
    if (!p) return false;
    this.replaceTemp(p.lore);
    try {
      if (p.fighterOverrides === null) this.storage?.setItem(FIGHTER_OVERRIDES_KEY, '{}');
      else this.storage?.setItem(FIGHTER_OVERRIDES_KEY, p.fighterOverrides);
    } catch {
      /* ignore */
    }
    return true;
  }

  deletePreset(id: string): void {
    this.write(
      PRESETS_KEY,
      this.presets().filter((p) => p.id !== id),
    );
  }
}
