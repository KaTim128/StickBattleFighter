import { checkConfig } from './config-check';
import { CONFIG_PATH, cleanConfig, emptyConfig, type GameConfig, parseConfig, serializeConfig } from './game-config';

/**
 * PUBLIC SAVE, the server half (owner request 03/12/2026; REQ-BE-4, REQ-BE-5, REQ-BE-8). A request handler with no Cloudflare types: the secrets and the
 * `fetch` that reaches GitHub are passed in, so the whole of it is tested without a network.
 *
 *  - The GitHub token and the admin token are Worker SECRETS (never in the repository, never in browser code). Without both, every route except `status` answers 503.
 *  - The admin token is the only proof of the admin role; a player name proves nothing (TD-065). It is compared in constant time, and repeated wrong
 *    tokens from one address are refused for a while.
 *  - The service can touch exactly ONE file, `CONFIG_PATH`, on ONE branch. It takes no path from the request.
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
    res = await gh(`${apiBase(env)}/repos/${env.GITHUB_REPO}/${path}`, {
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
  if (res.status === 401 || res.status === 403) throw new UpstreamError(502, 'GitHub refused the service token.');
  return res;
}

async function readFile(env: PublishEnv, gh: typeof fetch, ref: string): Promise<GitHubFile> {
  const res = await github(env, gh, `contents/${CONFIG_PATH}?ref=${encodeURIComponent(ref)}`);
  if (res.status === 404) return { sha: null, text: '' };
  if (!res.ok) throw new UpstreamError(502, 'GitHub could not return the config file.');
  const body = (await res.json()) as { sha?: string; content?: string };
  if (typeof body.sha !== 'string' || typeof body.content !== 'string')
    throw new UpstreamError(502, 'GitHub sent an unexpected answer.');
  return { sha: body.sha, text: base64ToText(body.content) };
}

const configOf = (text: string): GameConfig => (text ? parseConfig(text) : emptyConfig());

/** The hash a publish must quote: of the file text exactly as it is on the branch. */
const fileHash = (text: string): Promise<string> => sha256Hex(text);

const cleanLabel = (v: unknown): string => {
  const t =
    typeof v === 'string'
      ? v
          .replace(/\p{Cc}/gu, ' ')
          .replace(/\s+/g, ' ')
          .trim()
      : '';
  return t.slice(0, 80) || 'Config update';
};

export interface RequestInfo {
  /** Who is asking (an address), for the wrong-token limit. */
  readonly client?: string;
  readonly now?: number;
}

export async function handleConfigRequest(
  request: Request,
  env: PublishEnv,
  gh: typeof fetch = fetch,
  info: RequestInfo = {},
): Promise<Response> {
  const url = new URL(request.url);
  const route = url.pathname.replace(/^\/api\/admin\/config\//, '');
  const method = request.method;

  if (route === 'status' && method === 'GET') return json(200, { ok: true, configured: isConfigured(env) });
  if (!['current', 'history', 'version', 'publish'].includes(route)) return fail(404, 'Not found.');
  if (route === 'publish' ? method !== 'POST' : method !== 'GET') return fail(405, 'Wrong method.');
  if (!isConfigured(env)) return fail(503, 'Public Save is not set up on this server yet.');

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
  const branch = env.CONFIG_BRANCH!;

  try {
    if (route === 'current') {
      const f = await readFile(env, gh, branch);
      return json(200, { ok: true, config: configOf(f.text), hash: await fileHash(f.text), branch });
    }
    if (route === 'version') {
      const ref = url.searchParams.get('ref') ?? '';
      if (!/^[0-9a-f]{7,40}$/.test(ref)) return fail(400, 'Not a version.');
      const f = await readFile(env, gh, ref);
      if (f.sha === null) return fail(404, 'That version has no config file.');
      return json(200, { ok: true, config: configOf(f.text) });
    }
    if (route === 'history') {
      const res = await github(
        env,
        gh,
        `commits?path=${encodeURIComponent(CONFIG_PATH)}&sha=${encodeURIComponent(branch)}&per_page=20`,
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
    if (raw.length > MAX_BODY_BYTES) return fail(413, 'That is too large to be a config.');
    let body: { config?: unknown; expectedHash?: unknown; label?: unknown };
    try {
      body = JSON.parse(raw) as typeof body;
    } catch {
      return fail(400, 'Not valid JSON.');
    }
    if (typeof body.expectedHash !== 'string') return fail(400, 'Say which public version this was reviewed against.');
    const config = cleanConfig(body.config);
    const errors = checkConfig(config);
    if (errors.length > 0)
      return json(422, { ok: false, error: 'The config is not valid.', problems: errors.slice(0, 20) });
    const current = await readFile(env, gh, branch);
    if ((await fileHash(current.text)) !== body.expectedHash)
      return fail(
        409,
        'The public config has changed since you reviewed it. Reload the review and check the differences again.',
      );
    const text = serializeConfig(config);
    if (current.text === text) return fail(400, 'Nothing to publish: the public config already has these values.');
    const label = cleanLabel(body.label);
    const put = await github(env, gh, `contents/${CONFIG_PATH}`, {
      method: 'PUT',
      body: JSON.stringify({
        message: `Config: ${label} (Public Save ${new Date(now).toISOString()})`,
        content: bytesToBase64(text),
        branch,
        ...(current.sha ? { sha: current.sha } : {}),
      }),
    });
    if (put.status === 409 || put.status === 422)
      return fail(409, 'The public config changed while publishing. Reload the review and try again.');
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
