import { describe, expect, it } from 'vitest';
import { DOCS, handleConfigRequest, isPublishPath, type PublishEnv } from '../../../src/config/publish-service';

/**
 * Plan Phase 2.5 (06/12/2026): the publish service is driven by one document table. A new kind of document is a new table entry: it gets the five routes, the
 * origin check and the single write path with no other code, and an unknown name is still a 404 that never reaches GitHub.
 */
const TOKEN = 'a'.repeat(32);
const ENV: PublishEnv = {
  ADMIN_TOKEN: TOKEN,
  GITHUB_TOKEN: 'ghp_fake',
  GITHUB_REPO: 'owner/repo',
  CONFIG_BRANCH: 'deploy',
};

const DEMO = {
  key: 'demo',
  noun: 'Demo',
  path: 'src/data/demo/published.json',
  empty: () => ({ items: [] }),
  parse: (t: string) => JSON.parse(t),
  clean: (r: unknown) => r,
  check: () => [] as string[],
  serialize: (d: never) => `${JSON.stringify(d)}\n`,
};
const TABLE = { ...DOCS, demo: DEMO };

const get = (docs: typeof TABLE | undefined, path: string, token: string | null = TOKEN) => {
  const calls: string[] = [];
  const gh = (async (url: string | URL | Request) => {
    calls.push(String(url));
    return new Response('{}', { status: 404 });
  }) as typeof fetch;
  const run = handleConfigRequest(
    new Request(`https://worker.example/api/admin/${path}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    }),
    ENV,
    gh,
    { client: 'c1', ...(docs ? { docs } : {}) },
  );
  return { run, calls };
};

describe('publish service document table', () => {
  it('serves exactly the config and lore documents unless given more', async () => {
    expect(Object.keys(DOCS).sort()).toEqual(['config', 'lore']);
    expect(isPublishPath('/api/admin/config/current')).toBe(true);
    expect(isPublishPath('/api/admin/lore/publish')).toBe(true);
    expect(isPublishPath('/api/admin/demo/current')).toBe(false);
    expect(isPublishPath('/api/admin/demo/current', TABLE)).toBe(true);
    expect(isPublishPath('/api/rooms')).toBe(false);
    const { run, calls } = get(undefined, 'demo/status', null);
    expect((await run).status).toBe(404);
    expect(calls).toHaveLength(0);
  });

  it('a table entry gets its routes: status is open, the rest need the token and the right method', async () => {
    expect(await (await get(TABLE, 'demo/status', null).run).json()).toEqual({ ok: true, configured: true });
    expect((await get(TABLE, 'demo/current', null).run).status).toBe(401);
    expect((await get(TABLE, 'demo/publish').run).status).toBe(405);
    expect((await get(TABLE, 'demo/nothing').run).status).toBe(404);
  });

  it('reads and writes only the path the table names', async () => {
    const { run, calls } = get(TABLE, 'demo/current');
    await run;
    expect(calls.length).toBeGreaterThan(0);
    for (const url of calls) expect(decodeURIComponent(url)).toContain('src/data/demo/published.json');
  });

  it('names the document in its own words', async () => {
    const big = new Request('https://worker.example/api/admin/demo/publish', {
      method: 'POST',
      headers: { Authorization: `Bearer ${TOKEN}` },
      body: 'x'.repeat(250_000),
    });
    const res = await handleConfigRequest(big, ENV, (async () => new Response('{}')) as typeof fetch, {
      client: 'c2',
      docs: TABLE,
    });
    expect(res.status).toBe(413);
    expect(((await res.json()) as { error: string }).error).toBe('That is too large to be a demo file.');
  });
});
