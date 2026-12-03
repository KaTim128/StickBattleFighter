/**
 * Lore text the administrator can edit without touching source code (owner request 30/11/2026).
 *
 * Three layers, strongest first: the temporary edits made in the Admin Console (this browser only, until published), the published lore
 * (`src/data/lore/published.json`, committed to the repository), and the built-in text in the game data. Temporary edits follow the same rule as
 * the fighter-statistics overrides: they stay temporary until the administrator explicitly publishes. Keys name the entry:
 * `fighter:<id>:bio`, `ability:<abilityId>:desc`, `mode:<id>:desc`, `arena:<id>:desc`.
 *
 * Local presets and the version history live in this browser. Publishing to GitHub needs a server holding the token (security rules):
 * until that service exists, `publishPayload` is the exact file content to commit.
 */
export type LoreEntries = Readonly<Record<string, string>>;

export const LORE_MAX_CHARS = 2000;
export const LORE_KEY_PATTERN = /^(fighter|ability|mode|arena):[A-Za-z0-9_.-]{1,60}:(bio|desc)$/;

type LoreStorage = Pick<Storage, 'getItem' | 'setItem'>;

export interface LorePreset {
  readonly id: string;
  readonly name: string;
  readonly savedAt: string;
  readonly lore: LoreEntries;
  /** The raw fighter-statistics overrides saved with it (stats, abilities, damage, cooldowns), or null. */
  readonly fighterOverrides: string | null;
}

export interface LoreVersion {
  readonly id: string;
  readonly label: string;
  readonly publishedAt: string;
  readonly entries: LoreEntries;
}

export interface LoreChange {
  readonly key: string;
  readonly from: string;
  readonly to: string;
}

const TEMP_KEY = 'stickman-arena.lore-temp.v1';
const PRESETS_KEY = 'stickman-arena.lore-presets.v1';
const VERSIONS_KEY = 'stickman-arena.lore-versions.v1';
export const FIGHTER_OVERRIDES_KEY = 'stickman-arena.fighter-overrides.v1';
const MAX_VERSIONS = 30;

/** Only well-formed entries survive: a bad key or a non-string is dropped, text is trimmed and bounded. */
export function cleanEntries(raw: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!LORE_KEY_PATTERN.test(k) || typeof v !== 'string') continue;
    const t = v.trim().slice(0, LORE_MAX_CHARS);
    if (t) out[k] = t;
  }
  return out;
}

export class LoreStore {
  private temp: Record<string, string>;

  constructor(
    private readonly published: LoreEntries,
    private readonly storage: LoreStorage | null,
  ) {
    this.temp = cleanEntries(this.read(TEMP_KEY, {}));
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

  /** Set a temporary edit; text equal to the base text removes the edit. Returns false for a bad key or empty text. */
  setTemp(key: string, text: string, fallback: string): boolean {
    if (!LORE_KEY_PATTERN.test(key)) return false;
    const t = text.trim().slice(0, LORE_MAX_CHARS);
    if (!t) return false;
    if (t === this.baseText(key, fallback)) delete this.temp[key];
    else this.temp[key] = t;
    this.write(TEMP_KEY, this.temp);
    return true;
  }

  resetKey(key: string): void {
    delete this.temp[key];
    this.write(TEMP_KEY, this.temp);
  }

  /** Reset every temporary lore edit. */
  resetTemp(): void {
    this.temp = {};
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
    this.temp = cleanEntries(entries);
    this.write(TEMP_KEY, this.temp);
  }

  /** Every temporary edit against what it replaces (for review before publishing). */
  changes(defaults: LoreEntries): LoreChange[] {
    return Object.keys(this.temp)
      .sort()
      .map((key) => ({ key, from: this.baseText(key, defaults[key] ?? ''), to: this.temp[key]! }));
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

  // ---- publishing and versions

  /** The file content to commit: the published lore with the temporary edits applied. */
  publishPayload(): { version: 1; entries: Record<string, string> } {
    return { version: 1, entries: { ...cleanEntries(this.published), ...this.temp } };
  }

  versions(): LoreVersion[] {
    const raw = this.read(VERSIONS_KEY, []);
    return Array.isArray(raw)
      ? raw.filter((v): v is LoreVersion => !!v && typeof v === 'object' && typeof (v as LoreVersion).id === 'string')
      : [];
  }

  /** Record what was just published (the payload) in this browser's history, newest last. */
  recordVersion(label: string, now: Date = new Date()): LoreVersion {
    const v: LoreVersion = {
      id: `v${now.getTime()}`,
      label: label.trim().slice(0, 60) || 'Published lore',
      publishedAt: now.toISOString(),
      entries: this.publishPayload().entries,
    };
    this.write(VERSIONS_KEY, [...this.versions(), v].slice(-MAX_VERSIONS));
    return v;
  }

  /** Restore an earlier version as the temporary edits, so it can be reviewed and published again. Nothing changes permanently. */
  restoreVersion(id: string): boolean {
    const v = this.versions().find((x) => x.id === id);
    if (!v) return false;
    const base = cleanEntries(this.published);
    const diff: Record<string, string> = {};
    for (const [k, t] of Object.entries(v.entries)) if (base[k] !== t) diff[k] = t;
    this.replaceTemp(diff);
    return true;
  }
}
