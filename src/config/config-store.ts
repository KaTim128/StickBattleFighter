import { LOCAL_OVERRIDES_KEY } from '../characters/overrides';
import { builtInValue, type ChangeRow, describeChanges, localToReach, type Scalar } from './config-diff';
import {
  cleanConfig,
  cleanFighters,
  cleanSettings,
  configFromEntries,
  emptyConfig,
  flattenConfig,
  type GameConfig,
  mergeConfig,
  serializeConfig,
} from './game-config';
import { PendingPublish } from './pending-public';
import { applySettings } from './settings-registry';

/**
 * LOCAL SAVE (owner request 03/12/2026): this browser's private copy of the configuration, laid over the public config for testing and review.
 *
 * Nothing in this file can reach the network: it has no `fetch`, no URL and no token, only a storage object. A Local Save therefore never changes the live
 * game or GitHub; publishing is a separate act (`publish-client.ts`) that the console starts only after a review. The local layer is kept in the same
 * place the fighter settings screen has always used (so nothing already saved is lost), plus the local game settings and a history of checkpoints.
 */
export interface Checkpoint {
  readonly id: string;
  readonly label: string;
  readonly savedAt: string;
  readonly config: GameConfig;
}

export type ConfigStorage = Pick<Storage, 'getItem' | 'setItem'>;

export const LOCAL_SETTINGS_KEY = 'stickman-arena.settings-local.v1';
export const CHECKPOINTS_KEY = 'stickman-arena.config-checkpoints.v1';
export const MAX_CHECKPOINTS = 30;
export const PENDING_CONFIG_KEY = 'stickman-arena.pending-public-config.v1';

export class ConfigStore {
  private readonly pending: PendingPublish<GameConfig>;

  constructor(
    private readonly published: GameConfig,
    private readonly storage: ConfigStorage | null,
    now: () => number = Date.now,
  ) {
    this.pending = new PendingPublish(PENDING_CONFIG_KEY, storage, cleanConfig, now);
  }

  private read(key: string): unknown {
    try {
      const raw = this.storage?.getItem(key);
      return raw ? JSON.parse(raw) : undefined;
    } catch {
      return undefined; // unreadable: as if nothing was saved
    }
  }

  private write(key: string, value: unknown): void {
    try {
      this.storage?.setItem(key, JSON.stringify(value));
    } catch {
      /* storage full or unavailable: the change lasts for this page only */
    }
  }

  /** The public config as this page loaded it. */
  publicConfig(): GameConfig {
    return this.published;
  }

  /**
   * The newest public config this browser knows: what it just published when the rebuilt site does not have it yet, else the baked one. Local changes are
   * counted against this, so a successful Public Save leaves 0 unpublished changes at once.
   */
  latestPublic(): GameConfig {
    const pending = this.pending.get();
    if (!pending) return this.published;
    if (serializeConfig(pending) === serializeConfig(this.published)) {
      this.pending.clear(); // the rebuilt site has it
      return this.published;
    }
    return pending;
  }

  /** Remember a document that was just published (the Public Save succeeded), until the rebuilt site contains it. */
  markPublished(doc: GameConfig): void {
    this.pending.set(cleanConfig(doc));
  }

  /** This browser's private changes. */
  local(): GameConfig {
    return {
      version: 1,
      fighters: cleanFighters(this.read(LOCAL_OVERRIDES_KEY)),
      settings: cleanSettings(this.read(LOCAL_SETTINGS_KEY)),
    };
  }

  /** What this browser's game uses: public plus local. */
  effective(): GameConfig {
    return mergeConfig(this.published, this.local());
  }

  /** Every value the local layer changes against the public config (the review list). */
  localChanges(): ChangeRow[] {
    return describeChanges(this.latestPublic(), this.effective());
  }

  hasLocalChanges(): boolean {
    return this.localChanges().length > 0;
  }

  /** Make the running game use the effective settings (fighter changes are read when the next fight or menu is built). */
  applyToGame(): void {
    applySettings(this.effective().settings);
  }

  // ---- Local Save and checkpoints

  checkpoints(): Checkpoint[] {
    const raw = this.read(CHECKPOINTS_KEY);
    if (!Array.isArray(raw)) return [];
    return raw
      .filter((c): c is Checkpoint => !!c && typeof c === 'object' && typeof (c as Checkpoint).id === 'string')
      .map((c) => ({ ...c, config: cleanConfig(c.config) }));
  }

  /** Record the current local layer in the history (skipped when it is the same as the newest checkpoint). */
  checkpoint(label: string, now: Date = new Date()): Checkpoint | null {
    const config = this.local();
    const list = this.checkpoints();
    const last = list.at(-1);
    if (last && serializeConfig(last.config) === serializeConfig(config)) return null;
    const cp: Checkpoint = {
      id: `c${now.getTime()}${list.length}`,
      label: label.trim().slice(0, 80) || 'Local Save',
      savedAt: now.toISOString(),
      config,
    };
    this.write(CHECKPOINTS_KEY, [...list, cp].slice(-MAX_CHECKPOINTS));
    return cp;
  }

  private setLocal(config: GameConfig): void {
    const c = cleanConfig(config);
    this.write(LOCAL_OVERRIDES_KEY, c.fighters);
    this.write(LOCAL_SETTINGS_KEY, c.settings);
    this.applyToGame();
  }

  /**
   * Local Save of the game settings: `values` is the whole set of settings the admin wants (what the form shows); only those that differ from the public
   * value are kept. Fighters are saved by the fighter settings screen into the same local layer (call `checkpoint` after it).
   */
  saveLocalSettings(values: Readonly<Record<string, number>>, label = 'Game settings'): void {
    const wanted = cleanSettings(values);
    const settings: Record<string, number> = {};
    for (const [id, v] of Object.entries(wanted)) {
      const pub = this.published.settings[id] ?? builtInValue('', 'setting', '', id);
      if (v !== pub) settings[id] = v;
    }
    this.write(LOCAL_SETTINGS_KEY, settings);
    this.applyToGame();
    this.checkpoint(`Local Save: ${label}`);
  }

  /** Put an earlier local state back. The state it replaces is kept as a checkpoint first, so a restore can itself be undone. */
  restoreCheckpoint(id: string): boolean {
    const cp = this.checkpoints().find((c) => c.id === id);
    if (!cp) return false;
    this.checkpoint('Before restoring a checkpoint');
    this.setLocal(cp.config);
    return true;
  }

  /** Load an earlier PUBLIC version as the local layer, so it can be tested and reviewed before it is published again. Nothing is published. */
  loadPublicVersion(version: GameConfig, label: string): void {
    this.checkpoint('Before loading a public version');
    this.setLocal(localToReach(this.published, version));
    this.checkpoint(`Loaded public version: ${label}`);
  }

  /** Throw away every local change (the game goes back to the public config). The discarded state is kept as a checkpoint. */
  discardLocal(): void {
    this.checkpoint('Before discarding local changes');
    this.setLocal(emptyConfig());
  }

  /**
   * Drop local values that now equal the public ones (after a Public Save has been deployed, the local copy of it is redundant). Returns how many went.
   */
  pruneLocal(): number {
    const local = this.local();
    const pub = new Map<string, Scalar>(
      flattenConfig(this.published).map((e): [string, Scalar] => [`${e[0]}|${e[1]}|${e[2]}|${e[3]}`, e[4]]),
    );
    const kept = flattenConfig(local).filter((e) => {
      const key = `${e[0]}|${e[1]}|${e[2]}|${e[3]}`;
      const below = pub.has(key) ? pub.get(key) : builtInValue(e[0], e[1], e[2], e[3]);
      return e[4] !== below;
    });
    const dropped = flattenConfig(local).length - kept.length;
    if (dropped > 0) this.setLocal(configFromEntries(kept));
    return dropped;
  }
}
