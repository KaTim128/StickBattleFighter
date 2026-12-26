import {
  ASSET_DIR,
  ASSET_LIMITS,
  ASSET_MANIFEST_PATH,
  type AssetManifest,
  base64ToBytes,
  checkManifest,
  cleanManifest,
  emptyManifest,
  fileNameFor,
  isImageType,
  parseManifest,
  serializeManifest,
  sha256HexOfBytes,
  sniffType,
} from '../assets/asset-manifest';
import { checkLore, cleanLore, emptyLore, LORE_PATH, parseLore, serializeLore } from '../lore/lore-doc';

export { SITE_PAGE_PATH, sitePage } from './site-page';

import { checkConfig } from './config-check';
import { CONFIG_PATH, cleanConfig, emptyConfig, parseConfig, serializeConfig } from './game-config';

/**
 * PUBLIC SAVE, the server half (owner request 03/12/2026; REQ-BE-4, REQ-BE-5, REQ-BE-8). A request handler with no Cloudflare types: the secrets and the
 * `fetch` that reaches GitHub are passed in, so the whole of it is tested without a network.
 *
 *  - The GitHub token and the admin token are Worker SECRETS (never in the repository, never in browser code). Without both, every route except `status` answers 503.
 *  - The admin token is the only proof of the admin role; a player name proves nothing (TD-065). It is compared in constant time, and repeated wrong
 *    tokens from one address are refused for a while.
 *  - The service can touch exactly the files in the `DOCS` table (today the game config and the lore), on ONE branch. It takes no path from the request: the route names the document.
 *  - Whatever the browser sends is cleaned and validated again here with the same rules the game uses; the server writes its own serialisation of it.
 *  - A publish names the hash of the file the admin reviewed against; if the file has changed since, the publish is refused (409), so nobody overwrites a
 *    newer public config unseen.
 *  - GitHub's own commit history is the audit log and the version history: every Public Save is one commit with its label and time, and any commit can be
 *    loaded back (`version`).
 */
export interface PublishEnv {
  readonly ADMIN_TOKEN?: string;
  readonly GITHUB_TOKEN?: string;
  /** `owner/name`. */
  readonly GITHUB_REPO?: string;
  readonly CONFIG_BRANCH?: string;
  /** Only for local testing against a fake GitHub (set by whoever runs the Worker; production leaves it unset and gets https://api.github.com). */
  readonly GITHUB_API?: string;
}

export const MIN_ADMIN_TOKEN_LENGTH = 24;
const MAX_BODY_BYTES = 200_000;
const MAX_FAILS = 5;
const FAIL_WINDOW_MS = 10 * 60_000;
const failures = new Map<string, number[]>();

const json = (status: number, body: unknown): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  });

const fail = (status: number, error: string): Response => json(status, { ok: false, error });

export function isConfigured(env: PublishEnv): boolean {
  return (
    !!env.ADMIN_TOKEN &&
    env.ADMIN_TOKEN.length >= MIN_ADMIN_TOKEN_LENGTH &&
    !!env.GITHUB_TOKEN &&
    /^[\w.-]+\/[\w.-]+$/.test(env.GITHUB_REPO ?? '') &&
    !!env.CONFIG_BRANCH
  );
}

/** A document the service can publish: where it lives and how it is cleaned, checked and written. The route names it; the request never carries a path. */
interface DocSpec {
  /** The name in the route (`/api/admin/<route>/...`) and the field that holds the document in requests and answers. */
  readonly key: string;
  readonly noun: string;
  readonly path: string;
  empty(): unknown;
  parse(text: string): unknown;
  clean(raw: unknown): unknown;
  check(doc: never): string[];
  serialize(doc: never): string;
}

/** The documents this service publishes. A new kind is one more entry here: the routes, the origin check in the Worker and the write whitelist all follow the table. */
export const DOCS: Readonly<Record<string, DocSpec>> = {
  config: {
    key: 'config',
    noun: 'Config',
    path: CONFIG_PATH,
    empty: emptyConfig,
    parse: parseConfig,
    clean: cleanConfig,
    check: checkConfig,
    serialize: serializeConfig,
  },
  lore: {
    key: 'lore',
    noun: 'Lore',
    path: LORE_PATH,
    empty: emptyLore,
    parse: parseLore,
    clean: cleanLore,
    check: checkLore,
    serialize: serializeLore,
  },
};

const enc = new TextEncoder();

async function sha256Hex(text: string): Promise<string> {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(text)));
  return [...d].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Constant-time: both sides are hashed to the same length first, so neither the length nor the content of the secret leaks through timing. */
async function sameSecret(given: string, secret: string): Promise<boolean> {
  const a = new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(given)));
  const b = new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(secret)));
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i]! ^ b[i]!;
  return diff === 0;
}

function bytesToBase64(text: string): string {
  let bin = '';
  for (const b of enc.encode(text)) bin += String.fromCharCode(b);
  return btoa(bin);
}

function base64ToText(b64: string): string {
  const bin = atob(b64.replace(/\s/g, ''));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}

interface GitHubFile {
  readonly sha: string | null;
  readonly text: string;
}

class UpstreamError extends Error {
  constructor(
    readonly status: number,
    message: string,
    /** GitHub turned the token itself down, rather than the request. */
    readonly refused = false,
  ) {
    super(message);
  }
}

/** One authenticated call to the GitHub API. Its answer is never passed on to the browser, only a short fixed message. */
const LOCAL_API = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;
const apiBase = (env: PublishEnv): string =>
  env.GITHUB_API && (env.GITHUB_API.startsWith('https://') || LOCAL_API.test(env.GITHUB_API))
    ? env.GITHUB_API.replace(/\/$/, '')
    : 'https://api.github.com';

async function github(env: PublishEnv, gh: typeof fetch, path: string, init?: RequestInit): Promise<Response> {
  let res: Response;
  try {
    res = await gh(`${apiBase(env)}/repos/${env.GITHUB_REPO}${path && `/${path}`}`, {
      ...init,
      headers: {
        Authorization: `Bearer ${env.GITHUB_TOKEN}`,
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        'User-Agent': 'stickman-arena-config-service',
        ...(init?.body ? { 'content-type': 'application/json' } : {}),
      },
    });
  } catch {
    throw new UpstreamError(502, 'Could not reach GitHub.');
  }
  if (res.status === 401 || res.status === 403) throw new UpstreamError(502, 'GitHub refused the service token.', true);
  return res;
}

async function readFile(env: PublishEnv, gh: typeof fetch, path: string, ref: string): Promise<GitHubFile> {
  const res = await github(env, gh, `contents/${path}?ref=${encodeURIComponent(ref)}`);
  if (res.status === 404) return { sha: null, text: '' };
  if (!res.ok) throw new UpstreamError(502, 'GitHub could not return the file.');
  const body = (await res.json()) as { sha?: string; content?: string };
  if (typeof body.sha !== 'string' || typeof body.content !== 'string')
    throw new UpstreamError(502, 'GitHub sent an unexpected answer.');
  return { sha: body.sha, text: base64ToText(body.content) };
}

/** The hash a publish must quote: of the file text exactly as it is on the branch. */
const fileHash = (text: string): Promise<string> => sha256Hex(text);

const cleanLabel = (v: unknown, noun: string): string => {
  const t =
    typeof v === 'string'
      ? v
          .replace(/\p{Cc}/gu, ' ')
          .replace(/\s+/g, ' ')
          .trim()
      : '';
  return t.slice(0, 80) || `${noun} update`;
};

/** Whether a path belongs to the publish service, by the same table that serves it (the Worker forwards exactly these). */
export function isPublishPath(pathname: string, docs: Readonly<Record<string, DocSpec>> = DOCS): boolean {
  return (
    pathname.startsWith('/api/admin/assets/') ||
    pathname.startsWith('/api/admin/site/') ||
    Object.keys(docs).some((k) => pathname.startsWith(`/api/admin/${k}/`))
  );
}

export interface RequestInfo {
  /** Tests give their own document table; the Worker never does. */
  readonly docs?: Readonly<Record<string, DocSpec>>;
  /** Who is asking (an address), for the wrong-token limit. */
  readonly client?: string;
  readonly now?: number;
}

/** The admin-token check shared by every publish route: a wrong-token limit per address, then a constant-time compare. Null means allowed. */
async function authorise(request: Request, env: PublishEnv, info: RequestInfo): Promise<Response | null> {
  const client = info.client ?? 'unknown';
  const now = info.now ?? Date.now();
  const recent = (failures.get(client) ?? []).filter((t) => now - t < FAIL_WINDOW_MS);
  if (recent.length >= MAX_FAILS) return fail(429, 'Too many wrong tokens. Wait ten minutes.');
  const given = /^Bearer (.{1,200})$/.exec(request.headers.get('Authorization') ?? '')?.[1] ?? '';
  if (!given || !(await sameSecret(given, env.ADMIN_TOKEN!))) {
    failures.set(client, [...recent, now]);
    return fail(401, 'The admin token is not right.');
  }
  failures.delete(client);
  return null;
}

const MAX_ASSET_BODY_BYTES = 12 * 1_048_576;

/**
 * Public Save for the administrator's pictures and sounds (B7). Routes under `/api/admin/assets/`: `status`, `current` (the manifest and its hash) and
 * `publish`. A publish carries the new manifest and the bytes of every file it does not already have; the server checks each file against its type, size
 * cap and the SHA-256 in its name, writes the files that are new (content-addressed, so a file is never overwritten), and only then writes the manifest,
 * which is the one file players read. The manifest write carries the same stale-review check as the other documents.
 */
async function handleAssets(
  request: Request,
  url: URL,
  env: PublishEnv,
  gh: typeof fetch,
  info: RequestInfo,
): Promise<Response> {
  const route = /^\/api\/admin\/assets\/([a-z]+)$/.exec(url.pathname)?.[1] ?? '';
  const method = request.method;
  if (route === 'status' && method === 'GET') return json(200, { ok: true, configured: isConfigured(env) });
  if (route !== 'current' && route !== 'publish') return fail(404, 'Not found.');
  if (route === 'publish' ? method !== 'POST' : method !== 'GET') return fail(405, 'Wrong method.');
  if (!isConfigured(env)) return fail(503, 'Public Save is not set up on this server yet.');
  const denied = await authorise(request, env, info);
  if (denied) return denied;
  const now = info.now ?? Date.now();
  const branch = env.CONFIG_BRANCH!;

  try {
    const current = await readFile(env, gh, ASSET_MANIFEST_PATH, branch);
    if (route === 'current')
      return json(200, {
        ok: true,
        manifest: current.text ? parseManifest(current.text) : emptyManifest(),
        hash: await fileHash(current.text),
        branch,
      });

    const raw = await request.text();
    if (raw.length > MAX_ASSET_BODY_BYTES)
      return fail(413, 'That is too much to publish at once. Publish fewer files.');
    let body: Record<string, unknown>;
    try {
      body = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      return fail(400, 'Not valid JSON.');
    }
    if (typeof body.expectedHash !== 'string') return fail(400, 'Say which public version this was reviewed against.');
    const problems = checkManifest(body.manifest);
    if (problems.length > 0) return json(422, { ok: false, error: 'The asset list is not valid.', problems });
    const next: AssetManifest = cleanManifest(body.manifest);

    // Every file the new manifest names is either already in the public manifest or arrives with this request.
    const known = new Set(
      current.text
        ? [
            ...Object.values(parseManifest(current.text).images),
            ...Object.values(parseManifest(current.text).sounds),
          ].map((r) => r.file)
        : [],
    );
    const refs = [...Object.values(next.images), ...Object.values(next.sounds)];
    const sent = typeof body.files === 'object' && body.files !== null ? (body.files as Record<string, unknown>) : {};
    const fresh = [...new Set(refs.map((r) => r.file))].filter((f) => !known.has(f));
    if (fresh.length > ASSET_LIMITS.filesPerPublish)
      return fail(400, `At most ${ASSET_LIMITS.filesPerPublish} new files per Public Save. Publish in two steps.`);
    const bytesOf = new Map<string, Uint8Array>();
    for (const file of fresh) {
      const ref = refs.find((r) => r.file === file)!;
      const b64 = sent[file];
      if (typeof b64 !== 'string') return fail(400, 'A file is missing from the request.');
      let bytes: Uint8Array;
      try {
        bytes = base64ToBytes(b64);
      } catch {
        return fail(400, 'A file is not valid.');
      }
      const cap = isImageType(ref.type) ? ASSET_LIMITS.imageBytes : ASSET_LIMITS.soundBytes;
      if (bytes.length === 0 || bytes.length > cap || bytes.length !== ref.bytes)
        return fail(422, 'A file is empty, too large, or not the size it was listed with.');
      if (!sniffType(bytes, ref.type)) return fail(422, 'A file is not the kind of file it says it is.');
      if (fileNameFor(await sha256HexOfBytes(bytes), ref.type) !== file)
        return fail(422, 'A file does not match its name.');
      bytesOf.set(file, bytes);
    }

    if ((await fileHash(current.text)) !== body.expectedHash)
      return fail(409, 'The public assets have changed since you reviewed them. Reload the review and check again.');
    const text = serializeManifest(next);
    if (current.text === text) return fail(400, 'Nothing to publish: the public assets already have these values.');

    for (const [file, bytes] of bytesOf) {
      const path = `${ASSET_DIR}/${file}`;
      if ((await readFile(env, gh, path, branch)).sha !== null) continue; // already there (content-addressed)
      let bin = '';
      for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      const put = await github(env, gh, `contents/${path}`, {
        method: 'PUT',
        body: JSON.stringify({ message: `Assets: add ${file.slice(0, 12)} (Public Save)`, content: btoa(bin), branch }),
      });
      if (!put.ok) return fail(502, 'GitHub did not accept a file. Nothing was published.');
    }
    const label = cleanLabel(body.label, 'Assets');
    const put = await github(env, gh, `contents/${ASSET_MANIFEST_PATH}`, {
      method: 'PUT',
      body: JSON.stringify({
        message: `Assets: ${label} (Public Save ${new Date(now).toISOString()})`,
        content: bytesToBase64(text),
        branch,
        ...(current.sha ? { sha: current.sha } : {}),
      }),
    });
    if (put.status === 409 || put.status === 422)
      return fail(409, 'The public assets changed while publishing. Reload the review and try again.');
    if (!put.ok) return fail(502, 'GitHub did not accept the save. The asset list was not changed.');
    const done = (await put.json()) as { commit?: { sha?: string; html_url?: string } };
    return json(200, {
      ok: true,
      commit: done.commit?.sha ?? '',
      url: done.commit?.html_url ?? '',
      hash: await fileHash(text),
    });
  } catch (e) {
    if (e instanceof UpstreamError) return fail(e.status, e.message);
    return fail(500, 'The asset service failed.');
  }
}

/** The workflow that puts the game online (`.github/workflows/`). */
const DEPLOY_WORKFLOW = 'deploy-pages.yml';

/** A step of the site switch GitHub refused: which permission of the service token it takes. */
const NEEDS = {
  visibility: 'Administration: read and write',
  pages: 'Pages: read and write',
  deploy: 'Actions: read and write',
} as const;

/**
 * The site switch (owner, 26/12/2026): the project public with the game online, or private with it offline. Routes under `/api/admin/site/`: `status` and
 * `visibility` (`{ public: boolean }`), both behind the admin token. On GitHub's free plan a private project has no page, so going private takes the whole
 * game down (it is only allowed to once the server's token has shown that it can bring it back); coming back makes it public, turns the page on again and starts a fresh deployment. Every step is safe to repeat, so a switch that stopped
 * half way is finished by pressing it again. No key, secret or Cloudflare setting is touched. GitHub's own security log and Actions list are the record.
 */
async function handleSite(
  request: Request,
  url: URL,
  env: PublishEnv,
  gh: typeof fetch,
  info: RequestInfo,
): Promise<Response> {
  const route = /^\/api\/admin\/site\/([a-z]+)$/.exec(url.pathname)?.[1] ?? '';
  if (route !== 'status' && route !== 'visibility') return fail(404, 'Not found.');
  if (request.method !== (route === 'status' ? 'GET' : 'POST')) return fail(405, 'Wrong method.');
  if (!isConfigured(env)) return fail(503, 'The admin service is not set up on this server yet.');
  const denied = await authorise(request, env, info);
  if (denied) return denied;

  const step = async (need: keyof typeof NEEDS, path: string, init?: RequestInit): Promise<Response> => {
    try {
      return await github(env, gh, path, init);
    } catch (e) {
      if (e instanceof UpstreamError && e.refused)
        throw new UpstreamError(
          502,
          `GitHub refused. The server's GitHub token needs the permission "${NEEDS[need]}".`,
        );
      throw e;
    }
  };
  const state = async (): Promise<Response> => {
    const repo = await step('visibility', '');
    if (!repo.ok) return fail(502, 'GitHub could not say whether the project is public.');
    const r = (await repo.json()) as { private?: boolean; has_pages?: boolean };
    // Reading the deployments is a help, not a need: without it the switch still works.
    const runs = await github(env, gh, `actions/workflows/${DEPLOY_WORKFLOW}/runs?per_page=1`).catch(() => null);
    const last = runs?.ok
      ? ((await runs.json()) as { workflow_runs?: { status?: string }[] }).workflow_runs?.[0]
      : null;
    const deploying = !!last && last.status !== 'completed';
    return json(200, {
      ok: true,
      public: r.private === false,
      online: r.private === false && !!r.has_pages,
      deploying,
    });
  };

  try {
    if (route === 'status') return await state();
    const body = (await request.json().catch(() => null)) as { public?: unknown } | null;
    if (typeof body?.public !== 'boolean') return fail(400, 'Say whether the project should be public.');
    if (!body.public) {
      // Never off without a way back: the two powers that turn it on again are tried first, by setting what is already set.
      const page = await step('pages', 'pages', { method: 'PUT', body: JSON.stringify({ build_type: 'workflow' }) });
      const run = await step('deploy', `actions/workflows/${DEPLOY_WORKFLOW}/enable`, { method: 'PUT' });
      if (!(page.ok || page.status === 404) || !run.ok)
        return fail(502, 'GitHub did not confirm that the game can be put back online, so it was left as it is.');
    }
    const changed = await step('visibility', '', { method: 'PATCH', body: JSON.stringify({ private: !body.public }) });
    if (!changed.ok) return fail(502, 'GitHub did not change the project. Nothing else was done.');
    if (body.public) {
      const page = await step('pages', 'pages');
      if (page.status === 404) {
        const on = await step('pages', 'pages', { method: 'POST', body: JSON.stringify({ build_type: 'workflow' }) });
        if (!on.ok && on.status !== 409)
          return fail(502, 'The project is public, but GitHub did not turn its page on. Press the button again.');
      }
      const run = await step('deploy', `actions/workflows/${DEPLOY_WORKFLOW}/dispatches`, {
        method: 'POST',
        body: JSON.stringify({ ref: env.CONFIG_BRANCH, inputs: { republish: 'true' } }),
      });
      if (!run.ok) return fail(502, 'The project is public, but the game was not sent out. Press the button again.');
      return json(200, { ok: true, public: true, online: false, deploying: true });
    }
    return json(200, { ok: true, public: false, online: false, deploying: false });
  } catch (e) {
    if (e instanceof UpstreamError) return fail(e.status, e.message);
    return fail(500, 'The switch failed.');
  }
}

export async function handleConfigRequest(
  request: Request,
  env: PublishEnv,
  gh: typeof fetch = fetch,
  info: RequestInfo = {},
): Promise<Response> {
  const url = new URL(request.url);
  if (url.pathname.startsWith('/api/admin/assets/')) return handleAssets(request, url, env, gh, info);
  if (url.pathname.startsWith('/api/admin/site/')) return handleSite(request, url, env, gh, info);
  const docs = info.docs ?? DOCS;
  const m = /^\/api\/admin\/([a-z][a-z-]*)\/([a-z]+)$/.exec(url.pathname);
  const doc = m && Object.hasOwn(docs, m[1]!) ? docs[m[1]!] : undefined;
  const route = m?.[2] ?? '';
  const method = request.method;

  if (!doc) return fail(404, 'Not found.');
  const docOf = (text: string): unknown => (text ? doc.parse(text) : doc.empty());
  if (route === 'status' && method === 'GET') return json(200, { ok: true, configured: isConfigured(env) });
  if (!['current', 'history', 'version', 'publish'].includes(route)) return fail(404, 'Not found.');
  if (route === 'publish' ? method !== 'POST' : method !== 'GET') return fail(405, 'Wrong method.');
  if (!isConfigured(env)) return fail(503, 'Public Save is not set up on this server yet.');

  const denied = await authorise(request, env, info);
  if (denied) return denied;
  const now = info.now ?? Date.now();
  const branch = env.CONFIG_BRANCH!;

  try {
    if (route === 'current') {
      const f = await readFile(env, gh, doc.path, branch);
      return json(200, { ok: true, [doc.key]: docOf(f.text), hash: await fileHash(f.text), branch });
    }
    if (route === 'version') {
      const ref = url.searchParams.get('ref') ?? '';
      if (!/^[0-9a-f]{7,40}$/.test(ref)) return fail(400, 'Not a version.');
      const f = await readFile(env, gh, doc.path, ref);
      if (f.sha === null) return fail(404, 'That version has no file.');
      return json(200, { ok: true, [doc.key]: docOf(f.text) });
    }
    if (route === 'history') {
      const res = await github(
        env,
        gh,
        `commits?path=${encodeURIComponent(doc.path)}&sha=${encodeURIComponent(branch)}&per_page=20`,
      );
      if (!res.ok) return fail(502, 'GitHub could not return the history.');
      const list = (await res.json()) as { sha: string; commit: { message: string; committer?: { date?: string } } }[];
      return json(200, {
        ok: true,
        versions: list.map((c) => ({
          ref: c.sha,
          date: c.commit.committer?.date ?? '',
          label: c.commit.message.split('\n')[0]!.slice(0, 100),
        })),
      });
    }

    // publish
    const raw = await request.text();
    if (raw.length > MAX_BODY_BYTES)
      return fail(
        413,
        `That is too large to be ${/^[aeiou]/i.test(doc.noun) ? 'an' : 'a'} ${doc.noun.toLowerCase()} file.`,
      );
    let body: Record<string, unknown>;
    try {
      body = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      return fail(400, 'Not valid JSON.');
    }
    if (typeof body.expectedHash !== 'string') return fail(400, 'Say which public version this was reviewed against.');
    const clean = doc.clean(body[doc.key]);
    const errors = doc.check(clean as never);
    if (errors.length > 0)
      return json(422, { ok: false, error: `The ${doc.key} is not valid.`, problems: errors.slice(0, 20) });
    const current = await readFile(env, gh, doc.path, branch);
    if ((await fileHash(current.text)) !== body.expectedHash)
      return fail(
        409,
        `The public ${doc.key} has changed since you reviewed it. Reload the review and check the differences again.`,
      );
    const text = doc.serialize(clean as never);
    if (current.text === text) return fail(400, `Nothing to publish: the public ${doc.key} already has these values.`);
    const label = cleanLabel(body.label, doc.noun);
    const put = await github(env, gh, `contents/${doc.path}`, {
      method: 'PUT',
      body: JSON.stringify({
        message: `${doc.noun}: ${label} (Public Save ${new Date(now).toISOString()})`,
        content: bytesToBase64(text),
        branch,
        ...(current.sha ? { sha: current.sha } : {}),
      }),
    });
    if (put.status === 409 || put.status === 422)
      return fail(409, `The public ${doc.key} changed while publishing. Reload the review and try again.`);
    if (!put.ok) return fail(502, 'GitHub did not accept the save. Nothing was published.');
    const done = (await put.json()) as { commit?: { sha?: string; html_url?: string } };
    return json(200, {
      ok: true,
      commit: done.commit?.sha ?? '',
      url: done.commit?.html_url ?? '',
      hash: await fileHash(text),
    });
  } catch (e) {
    if (e instanceof UpstreamError) return fail(e.status, e.message);
    return fail(500, 'The config service failed.');
  }
}
