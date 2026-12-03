import { beforeEach, describe, expect, it } from 'vitest';
import {
  CONFIG_PATH,
  emptyConfig,
  type GameConfig,
  parseConfig,
  serializeConfig,
} from '../../../src/config/game-config';
import { ConfigPublisher } from '../../../src/config/publish-client';
import { handleConfigRequest, type PublishEnv } from '../../../src/config/publish-service';

const TOKEN = 'a'.repeat(32);
const ENV: PublishEnv = {
  ADMIN_TOKEN: TOKEN,
  GITHUB_TOKEN: 'ghp_fake',
  GITHUB_REPO: 'owner/repo',
  CONFIG_BRANCH: 'deploy',
};

/** A tiny GitHub: one file on one branch, with a commit list. Records every call. */
class FakeGitHub {
  text: string | null = null;
  sha = 'blob0';
  commits: { sha: string; text: string; message: string; date: string }[] = [];
  calls: { method: string; url: string; body?: Record<string, unknown> }[] = [];
  failWith: number | null = null;
  fetch = async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : undefined;
    this.calls.push({ method, url, ...(body ? { body } : {}) });
    expect(((init?.headers ?? {}) as Record<string, string>).Authorization).toBe('Bearer ghp_fake');
    if (this.failWith) return new Response('{}', { status: this.failWith });
    if (url.includes('/commits?')) {
      return Response.json(
        this.commits.map((c) => ({ sha: c.sha, commit: { message: c.message, committer: { date: c.date } } })),
      );
    }
    if (method === 'GET') {
      const ref = new URL(url).searchParams.get('ref');
      const at = this.commits.find((c) => c.sha === ref);
      const text = at ? at.text : this.text;
      if (text === null) return new Response('{}', { status: 404 });
      return Response.json({ sha: this.sha, content: btoa(unescape(encodeURIComponent(text))) });
    }
    if (body?.sha !== undefined && body.sha !== this.sha && this.text !== null)
      return new Response('{}', { status: 409 });
    this.text = decodeURIComponent(escape(atob(String(body?.content))));
    this.sha = `blob${this.commits.length + 1}`;
    const sha = `deadbeef${this.commits.length + 1}`;
    this.commits.unshift({ sha, text: this.text, message: String(body?.message), date: '2026-12-03T10:00:00Z' });
    return Response.json({ commit: { sha, html_url: `https://github.com/owner/repo/commit/${sha}` } });
  };
}

let gh: FakeGitHub;
const req = (path: string, init: RequestInit = {}, token: string | null = TOKEN): Request =>
  new Request(`https://worker.example/api/admin/config/${path}`, {
    ...init,
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(init.headers as object) },
  });
const call = (path: string, init?: RequestInit, token: string | null = TOKEN, env = ENV, client = 'c1') =>
  handleConfigRequest(req(path, init, token), env, gh.fetch as typeof fetch, { client });
const hp = (n: number): GameConfig => ({ ...emptyConfig(), fighters: { inferno: { stats: { maxHp: n } } } });

beforeEach(() => {
  gh = new FakeGitHub();
});

describe('config service: who may do what', () => {
  it('status is open and says whether publishing is set up; everything else is 503 until both secrets exist', async () => {
    expect(await (await call('status', undefined, null)).json()).toEqual({ ok: true, configured: true });
    const bare: PublishEnv = { CONFIG_BRANCH: 'deploy', GITHUB_REPO: 'owner/repo' };
    expect(await (await call('status', undefined, null, bare)).json()).toEqual({ ok: true, configured: false });
    expect((await call('current', undefined, TOKEN, bare)).status).toBe(503);
    expect((await call('current', undefined, TOKEN, { ...ENV, ADMIN_TOKEN: 'short' })).status).toBe(503); // a weak token is refused outright
    expect(gh.calls).toHaveLength(0);
  });

  it('refuses a missing or wrong admin token and never reaches GitHub', async () => {
    for (const t of [null, 'wrong', `${TOKEN}x`, 'admin128', 'addmen1280']) {
      const r = await call('publish', { method: 'POST', body: '{}' }, t, ENV, `ip-${t}`);
      expect(r.status).toBe(401);
    }
    expect(gh.calls).toHaveLength(0);
  });

  it('locks out an address after five wrong tokens, and a right token cannot get round the lock', async () => {
    for (let i = 0; i < 5; i++) expect((await call('current', undefined, 'nope', ENV, 'locked')).status).toBe(401);
    expect((await call('current', undefined, 'nope', ENV, 'locked')).status).toBe(429);
    expect((await call('current', undefined, TOKEN, ENV, 'locked')).status).toBe(429);
    expect((await call('current', undefined, TOKEN, ENV, 'someone-else')).status).toBe(200);
  });

  it('only known routes and methods exist', async () => {
    expect((await call('delete', { method: 'POST' })).status).toBe(404);
    expect((await call('publish', { method: 'GET' })).status).toBe(405);
    expect((await call('current', { method: 'POST' })).status).toBe(405);
  });
});

describe('config service: reading', () => {
  it('current: the config on the branch with its hash; a missing file is the empty config', async () => {
    const empty = (await (await call('current')).json()) as { config: GameConfig; hash: string };
    expect(empty.config).toEqual(emptyConfig());
    gh.text = serializeConfig(hp(1100));
    const now = (await (await call('current')).json()) as { config: GameConfig; hash: string };
    expect(now.config.fighters.inferno?.stats?.maxHp).toBe(1100);
    expect(now.hash).not.toBe(empty.hash);
    expect(gh.calls.every((c) => c.url.includes(CONFIG_PATH) && c.url.includes('ref=deploy'))).toBe(true);
  });

  it('history lists commits of that one file; a version is loaded by commit id only', async () => {
    gh.commits = [
      {
        sha: 'abc1234',
        text: serializeConfig(hp(1200)),
        message: 'Config: Tougher Inferno (Public Save x)\n\nbody',
        date: '2026-12-03T09:00:00Z',
      },
    ];
    const h = (await (await call('history')).json()) as { versions: { ref: string; label: string }[] };
    expect(h.versions[0]).toMatchObject({ ref: 'abc1234', label: 'Config: Tougher Inferno (Public Save x)' });
    expect(gh.calls[0]!.url).toContain(`path=${encodeURIComponent(CONFIG_PATH)}`);
    const v = (await (await call('version?ref=abc1234')).json()) as { config: GameConfig };
    expect(v.config.fighters.inferno?.stats?.maxHp).toBe(1200);
    for (const bad of ['', 'main', '../../etc/passwd', 'abc1234;rm', 'ABCDEFG'])
      expect((await call(`version?ref=${bad}`)).status).toBe(400);
  });
});

describe('config service: Public Save', () => {
  const publish = async (config: unknown, expectedHash: string, label = 'Tougher Inferno') =>
    call('publish', { method: 'POST', body: JSON.stringify({ config, expectedHash, label }) });
  const hashNow = async (): Promise<string> => ((await (await call('current')).json()) as { hash: string }).hash;

  it('commits the cleaned config, in sorted form, to the one file on the one branch, with the label in the message', async () => {
    const r = await publish(hp(1300), await hashNow(), 'Tougher\nInferno\u0007');
    expect(r.status).toBe(200);
    const put = gh.calls.find((c) => c.method === 'PUT')!;
    expect(put.url).toBe(`https://api.github.com/repos/owner/repo/contents/${CONFIG_PATH}`);
    expect(put.body!.branch).toBe('deploy');
    expect(String(put.body!.message)).toMatch(/^Config: Tougher Inferno \(Public Save \d{4}-\d\d-\d\dT/);
    expect(parseConfig(gh.text!)).toEqual(hp(1300));
    expect(gh.text).toBe(serializeConfig(hp(1300)));
    const body = (await r.json()) as { commit: string; url: string };
    expect(body.commit).toMatch(/^deadbeef/);
  });

  it('writes its own serialisation: junk in the request body never reaches the file', async () => {
    await publish(
      { version: 7, fighters: { inferno: { stats: { maxHp: 1300, evil: 'x' } } }, settings: {}, extra: '<script>' },
      await hashNow(),
    );
    expect(gh.text).toBe(serializeConfig(hp(1300)));
    expect(gh.text).not.toContain('script');
  });

  it('refuses a config the game would reject, naming the problems, and writes nothing', async () => {
    const r = await publish({ fighters: { inferno: { stats: { maxHp: -5 } } } }, await hashNow());
    expect(r.status).toBe(422);
    expect(((await r.json()) as { problems: string[] }).problems.length).toBeGreaterThan(0);
    expect(gh.calls.some((c) => c.method === 'PUT')).toBe(false);
  });

  it('refuses when the public config changed since the review (409), so a newer public config is never overwritten unseen', async () => {
    const reviewed = await hashNow();
    gh.text = serializeConfig(hp(2000)); // someone else published meanwhile
    const r = await publish(hp(1300), reviewed);
    expect(r.status).toBe(409);
    expect(parseConfig(gh.text)).toEqual(hp(2000));
    expect(gh.calls.some((c) => c.method === 'PUT')).toBe(false);
  });

  it('refuses a publish with nothing new, a missing review hash, a bad body, and an oversized body', async () => {
    gh.text = serializeConfig(hp(1300));
    expect((await publish(hp(1300), await hashNow())).status).toBe(400);
    expect((await call('publish', { method: 'POST', body: JSON.stringify({ config: hp(1) }) })).status).toBe(400);
    expect((await call('publish', { method: 'POST', body: '{ nope' })).status).toBe(400);
    expect((await call('publish', { method: 'POST', body: 'x'.repeat(250_000) })).status).toBe(413);
    expect(gh.calls.filter((c) => c.method === 'PUT')).toHaveLength(0);
  });

  it('reports GitHub trouble in fixed words and never leaks GitHub or token details', async () => {
    gh.failWith = 403;
    const r = await call('current');
    expect(r.status).toBe(502);
    const text = await r.text();
    expect(text).toContain('GitHub refused the service token');
    expect(text).not.toContain('ghp_fake');
    expect(text).not.toContain(TOKEN);
  });
});

describe('config client: the browser half', () => {
  it('a full Public Save through the client and the service; the token travels only as a header', async () => {
    const sent: { url: string; auth: string | null; body: string }[] = [];
    const pub = new ConfigPublisher('https://worker.example', async (url, init) => {
      const h = new Headers(init?.headers);
      sent.push({ url, auth: h.get('Authorization'), body: String(init?.body ?? '') });
      return handleConfigRequest(new Request(url, init), ENV, gh.fetch as typeof fetch, { client: 'cli' });
    });
    expect(await pub.configured()).toBe(true);
    const cur = await pub.current(TOKEN);
    if (!cur.ok) throw new Error(cur.error);
    const done = await pub.publish(TOKEN, hp(1400), cur.value.hash, 'From the client');
    expect(done.ok).toBe(true);
    expect(parseConfig(gh.text!)).toEqual(hp(1400));
    expect(sent.every((s) => !s.url.includes(TOKEN) && !s.body.includes(TOKEN))).toBe(true);
    const bad = await pub.publish('wrong-token', hp(1500), cur.value.hash, 'x');
    expect(bad).toMatchObject({ ok: false, error: 'The admin token is not right.' });
    const versions = await pub.history(TOKEN);
    expect(versions.ok && versions.value[0]!.label).toMatch(/^Config: From the client/);
    const old = await pub.version(TOKEN, gh.commits[0]!.sha);
    expect(old.ok && old.value).toEqual(hp(1400));
  });

  it('with no server address it says so and sends nothing', async () => {
    let called = false;
    const pub = new ConfigPublisher(undefined, async () => {
      called = true;
      return new Response('{}');
    });
    expect(pub.available).toBe(false);
    expect(await pub.configured()).toBe(false);
    expect(await pub.publish('t', emptyConfig(), 'h', 'x')).toMatchObject({ ok: false });
    expect(called).toBe(false);
  });
});
