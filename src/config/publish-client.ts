import { cleanLore, type LoreDoc } from '../lore/lore-doc';
import { type GameConfig, parseConfig } from './game-config';

/**
 * PUBLIC SAVE, the browser half: talks to the config service on the multiplayer Worker (`publish-service.ts`). The admin token is typed by the admin each
 * time, held in memory for the one request and never stored (REQ-BE-8). Nothing here runs unless the admin presses a Public Save button; a Local Save
 * (`config-store.ts`) has no way to reach this class.
 */
export type Reply<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: string; readonly problems?: string[] };

export interface PublicVersion {
  readonly ref: string;
  readonly date: string;
  readonly label: string;
}

export interface PublishDone {
  readonly commit: string;
  readonly url: string;
  readonly hash: string;
}

type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

/** One call to the admin service, with the token typed for it. */
class AdminApi {
  constructor(
    protected readonly baseUrl: string | undefined,
    protected readonly doc: 'config' | 'lore' | 'assets' | 'site',
    private readonly fetchImpl: FetchLike = (u, i) => fetch(u, i),
  ) {}

  /** A server address is configured for this build. */
  get available(): boolean {
    return !!this.baseUrl;
  }

  protected async call(
    path: string,
    token: string | null,
    init?: RequestInit,
  ): Promise<Reply<Record<string, unknown>>> {
    if (!this.baseUrl) return { ok: false, error: 'Public Save is not set up on this build.' };
    try {
      const res = await this.fetchImpl(`${this.baseUrl}/api/admin/${this.doc}/${path}`, {
        ...init,
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(init?.body ? { 'content-type': 'application/json' } : {}),
        },
      });
      const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok || body.ok === false)
        return {
          ok: false,
          error: typeof body.error === 'string' ? body.error : `The server answered ${res.status}.`,
          ...(Array.isArray(body.problems)
            ? { problems: body.problems.filter((p): p is string => typeof p === 'string') }
            : {}),
        };
      return { ok: true, value: body };
    } catch {
      return { ok: false, error: 'Could not reach the server.' };
    }
  }
}

export interface SiteState {
  /** The GitHub project is public. */
  readonly public: boolean;
  /** It has a page, so the game can be opened. */
  readonly online: boolean;
  /** A deployment is on its way. */
  readonly deploying: boolean;
}

/** The switch that takes the whole game offline (project private) or puts it back online (owner, 26/12/2026). */
export class SiteSwitch extends AdminApi {
  constructor(baseUrl: string | undefined, fetchImpl?: FetchLike) {
    super(baseUrl, 'site', fetchImpl);
  }

  /** The page on the server that still works while the game is offline. */
  get page(): string {
    return `${this.baseUrl}/admin/site`;
  }

  private read(r: Reply<Record<string, unknown>>): Reply<SiteState> {
    if (!r.ok) return r;
    const v = r.value;
    return {
      ok: true,
      value: { public: v.public === true, online: v.online === true, deploying: v.deploying === true },
    };
  }

  async status(token: string): Promise<Reply<SiteState>> {
    return this.read(await this.call('status', token));
  }

  async set(token: string, isPublic: boolean): Promise<Reply<SiteState>> {
    return this.read(
      await this.call('visibility', token, { method: 'POST', body: JSON.stringify({ public: isPublic }) }),
    );
  }
}

/**
 * The browser half for one published document ('config' or 'lore'): the same routes, token and safeguards for both (owner request 03/12/2026: lore goes to
 * GitHub through the same service). `parse` turns what the server sent into the document's type.
 */
export class DocPublisher<T> extends AdminApi {
  constructor(
    baseUrl: string | undefined,
    doc: 'config' | 'lore' | 'assets',
    private readonly parseDoc: (raw: unknown) => T,
    fetchImpl?: FetchLike,
  ) {
    super(baseUrl, doc, fetchImpl);
  }

  /** Is the server set up to publish (both secrets present)? */
  async configured(): Promise<boolean> {
    const r = await this.call('status', null);
    return r.ok && r.value.configured === true;
  }

  /** The public config as it is on GitHub right now, with the hash a publish must quote. */
  async current(token: string): Promise<Reply<{ doc: T; hash: string }>> {
    const r = await this.call('current', token);
    if (!r.ok) return r;
    return { ok: true, value: { doc: this.parseDoc(r.value[this.doc]), hash: String(r.value.hash ?? '') } };
  }

  async history(token: string): Promise<Reply<PublicVersion[]>> {
    const r = await this.call('history', token);
    if (!r.ok) return r;
    const list = Array.isArray(r.value.versions) ? (r.value.versions as PublicVersion[]) : [];
    return {
      ok: true,
      value: list
        .filter((v) => typeof v.ref === 'string')
        .map((v) => ({ ref: v.ref, date: String(v.date ?? ''), label: String(v.label ?? '') })),
    };
  }

  async version(token: string, ref: string): Promise<Reply<T>> {
    const r = await this.call(`version?ref=${encodeURIComponent(ref)}`, token);
    if (!r.ok) return r;
    return { ok: true, value: this.parseDoc(r.value[this.doc]) };
  }

  async publish(token: string, doc: T, expectedHash: string, label: string): Promise<Reply<PublishDone>> {
    const r = await this.call('publish', token, {
      method: 'POST',
      body: JSON.stringify({ [this.doc]: doc, expectedHash, label }),
    });
    if (!r.ok) return r;
    return {
      ok: true,
      value: { commit: String(r.value.commit ?? ''), url: String(r.value.url ?? ''), hash: String(r.value.hash ?? '') },
    };
  }
}

/** The game config (fighter stats, abilities, damage, cooldowns, game settings). */
export class ConfigPublisher extends DocPublisher<GameConfig> {
  constructor(baseUrl: string | undefined, fetchImpl?: FetchLike) {
    super(baseUrl, 'config', (raw) => parseConfig(JSON.stringify(raw)), fetchImpl);
  }
}

/** The lore text (fighter biographies, ability and mode descriptions). */
export class LorePublisher extends DocPublisher<LoreDoc> {
  constructor(baseUrl: string | undefined, fetchImpl?: FetchLike) {
    super(baseUrl, 'lore', cleanLore, fetchImpl);
  }
}
