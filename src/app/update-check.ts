/**
 * Automatic updates (owner, 03/12/2026): a tab left open on an old build must not play on old client logic, and online matches are decided by the same fight
 * code on the Worker. The page fetches a cache-busted `version.json` (written by the build) when the tab comes back to the front and before it opens the
 * online lobby, and the Worker closes an outdated socket with `OUTDATED_CLIENT` (see `src/online/version.ts`).
 *
 * What an outdated page does depends on where the player is:
 *  - on a menu, or heading online: say "Updating to latest version..." and reload at once;
 *  - in a fight (practice, tournament, tutorial): never interrupt it; show a "New update available - Refresh" banner, and reload as soon as the player goes
 *    online (`ensureCurrent`).
 * A reload that still finds an older build (a stale cache in front of the page) is not repeated, so it cannot loop: the banner stays instead.
 */
declare const __BUILD_ID__: string;

/** This page's build id: the commit it was built from, or 'dev' for a local dev server (which never checks). */
export const PAGE_BUILD: string = typeof __BUILD_ID__ === 'undefined' ? 'dev' : __BUILD_ID__;

export type UpdateStatus = 'current' | 'outdated' | 'unknown';

export interface UpdateDeps {
  readonly build: string;
  /** Where `version.json` lives (the page's folder, ending in a slash). */
  readonly baseUrl: string;
  readonly fetch: (url: string, init: RequestInit) => Promise<Pick<Response, 'ok' | 'json'>>;
  readonly now: () => number;
  readonly reload: () => void;
  /** True while a fight is on screen (not on a menu). */
  readonly inFight: () => boolean;
  readonly ui: { showUpdating(): void; showBanner(reload: () => void): void };
  readonly storage: Pick<Storage, 'getItem' | 'setItem'> | null;
  readonly wait: (ms: number, fn: () => void) => void;
}

const MIN_GAP_MS = 15_000;
const RELOAD_GUARD_KEY = 'stickman-arena.update-reload';
/** A reload for the same newer build is tried once per this long (so a stale cache cannot loop the page). */
const RELOAD_GUARD_MS = 60_000;
const SHOW_MS = 900;

export class UpdateChecker {
  private lastCheckMs = Number.NEGATIVE_INFINITY;
  private outdated = false;
  private bannerShown = false;

  constructor(private readonly d: UpdateDeps) {}

  get isOutdated(): boolean {
    return this.outdated;
  }

  /** Ask for the newest build. A failed or odd answer is 'unknown' (offline play must never be blocked by this). */
  async check(force = false): Promise<UpdateStatus> {
    if (this.d.build === 'dev') return 'unknown';
    if (this.outdated) return 'outdated';
    const now = this.d.now();
    if (!force && now - this.lastCheckMs < MIN_GAP_MS) return 'unknown';
    this.lastCheckMs = now;
    try {
      const r = await this.d.fetch(`${this.d.baseUrl}version.json?t=${now}`, { cache: 'no-store' });
      if (!r.ok) return 'unknown';
      const body = (await r.json()) as { build?: unknown };
      if (typeof body.build !== 'string' || !body.build) return 'unknown';
      if (body.build === this.d.build) return 'current';
      this.outdated = true;
      return 'outdated';
    } catch {
      return 'unknown';
    }
  }

  /** The tab came back to the front, or another check point: update if needed, by the rules above. */
  async checkAndApply(force = false): Promise<void> {
    if ((await this.check(force)) === 'outdated') this.apply();
  }

  /** The Worker said this page is outdated (a refused socket or room request): treat it as outdated whatever `version.json` says. */
  markOutdated(): void {
    this.outdated = true;
    this.apply(true);
  }

  /** Before the online lobby opens: true when the page is current and can go on; false when it is reloading (or showing the banner) instead. */
  async ensureCurrent(): Promise<boolean> {
    await this.check(true);
    if (!this.outdated) return true;
    this.apply(true);
    return false;
  }

  private apply(goingOnline = false): void {
    if (!this.outdated) return;
    if (this.d.inFight() && !goingOnline) {
      this.showBanner();
      return;
    }
    if (!this.mayReload()) {
      this.showBanner();
      return;
    }
    this.d.ui.showUpdating();
    this.d.wait(SHOW_MS, () => this.d.reload());
  }

  private showBanner(): void {
    if (this.bannerShown) return;
    this.bannerShown = true;
    this.d.ui.showBanner(() => this.d.reload());
  }

  /** One automatic reload per `RELOAD_GUARD_MS`: if it did not bring the new build, ask the player to refresh instead of looping. */
  private mayReload(): boolean {
    const store = this.d.storage;
    if (!store) return true;
    const last = Number(store.getItem(RELOAD_GUARD_KEY) ?? 0);
    const now = this.d.now();
    if (now - last < RELOAD_GUARD_MS) return false;
    store.setItem(RELOAD_GUARD_KEY, String(now));
    return true;
  }

  /** Check whenever the tab returns to the front. */
  watchVisibility(doc: Pick<Document, 'addEventListener' | 'visibilityState'>): void {
    doc.addEventListener('visibilitychange', () => {
      if (doc.visibilityState === 'visible') void this.checkAndApply();
    });
  }
}

/** The two small pieces of screen: a centred "Updating..." note and a bottom banner with a Refresh button. */
export function createUpdateUi(doc: Document): UpdateDeps['ui'] {
  const make = (id: string, html: string): HTMLElement => {
    let el = doc.getElementById(id);
    if (!el) {
      el = doc.createElement('div');
      el.id = id;
      doc.body.append(el);
    }
    el.innerHTML = html;
    return el;
  };
  return {
    showUpdating() {
      make('update-toast', '<span>Updating to latest version...</span>').dataset.show = '1';
    },
    showBanner(reload) {
      const el = make(
        'update-banner',
        '<span>New update available</span><button type="button" class="update-refresh">Refresh</button>',
      );
      el.dataset.show = '1';
      el.querySelector('button')?.addEventListener('click', reload);
    },
  };
}
