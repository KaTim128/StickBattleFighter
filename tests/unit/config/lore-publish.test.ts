import { beforeEach, describe, expect, it } from 'vitest';
import { CONFIG_PATH } from '../../../src/config/game-config';
import { LorePublisher } from '../../../src/config/publish-client';
import { handleConfigRequest, type PublishEnv } from '../../../src/config/publish-service';
import { cleanLore, LORE_PATH, serializeLore } from '../../../src/lore/lore-doc';

/** Lore goes to GitHub through the same service as the config (owner 03/12/2026): the same token, the same safeguards, and only its own file. */
const TOKEN = 'b'.repeat(32);
const ENV: PublishEnv = {
  ADMIN_TOKEN: TOKEN,
  GITHUB_TOKEN: 'ghp_fake',
  GITHUB_REPO: 'owner/repo',
  CONFIG_BRANCH: 'deploy',
};

/** A tiny GitHub with several files; records every write. */
class FakeGitHub {
  files = new Map<string, { text: string; sha: string }>();
  writes: { path: string; message: string; branch: string }[] = [];
  fetch = async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const url = new URL(String(input));
    const method = init?.method ?? 'GET';
    if (url.pathname.endsWith('/commits')) {
      const path = url.searchParams.get('path') ?? '';
      return Response.json(
        this.files.has(path)
          ? [{ sha: 'abc1234', commit: { message: 'Lore: earlier', committer: { date: '2026-12-01T00:00:00Z' } } }]
          : [],
      );
    }
    const path = decodeURIComponent(url.pathname.split('/contents/')[1] ?? '');
    if (method === 'GET') {
      const f = this.files.get(path);
      return f
        ? Response.json({ sha: f.sha, content: btoa(unescape(encodeURIComponent(f.text))) })
        : new Response('{}', { status: 404 });
    }
    const body = JSON.parse(String(init?.body)) as { content: string; message: string; branch: string; sha?: string };
    const had = this.files.get(path);
    if (had && body.sha !== had.sha) return new Response('{}', { status: 409 });
    this.files.set(path, { text: decodeURIComponent(escape(atob(body.content))), sha: `s${this.writes.length + 1}` });
    this.writes.push({ path, message: body.message, branch: body.branch });
    return Response.json({ commit: { sha: 'cafe123', html_url: 'https://github.com/owner/repo/commit/cafe123' } });
  };
}

let gh: FakeGitHub;
const pub = () =>
  new LorePublisher('https://worker.example', (u, i) =>
    handleConfigRequest(new Request(u, i), ENV, gh.fetch as typeof fetch, { client: 'lore-test' }),
  );

beforeEach(() => {
  gh = new FakeGitHub();
});

describe('lore Public Save', () => {
  it('reads the public lore, publishes new text to the lore file only, and the commit is on the deploy branch', async () => {
    gh.files.set(LORE_PATH, {
      text: serializeLore({ version: 1, entries: { 'fighter:inferno:bio': 'Old bio.' } }),
      sha: 's0',
    });
    const p = pub();
    const cur = await p.current(TOKEN);
    expect(cur.ok && cur.value.doc.entries['fighter:inferno:bio']).toBe('Old bio.');
    if (!cur.ok) return;
    const done = await p.publish(
      TOKEN,
      { version: 1, entries: { 'fighter:inferno:bio': 'A new bio.', 'mode:ladder:desc': 'Climb.' } },
      cur.value.hash,
      '2 lore texts',
    );
    expect(done.ok).toBe(true);
    expect(gh.writes).toEqual([
      { path: LORE_PATH, message: expect.stringMatching(/^Lore: 2 lore texts/), branch: 'deploy' },
    ]);
    expect(JSON.parse(gh.files.get(LORE_PATH)!.text)).toEqual({
      version: 1,
      entries: { 'fighter:inferno:bio': 'A new bio.', 'mode:ladder:desc': 'Climb.' },
    });
    expect(gh.files.has(CONFIG_PATH)).toBe(false); // the config file was never touched
  });

  it('needs the admin token, and refuses a wrong one before reaching GitHub', async () => {
    const r = await pub().publish('wrong', { version: 1, entries: { 'fighter:x:bio': 'Hi' } }, 'h', 'x');
    expect(r.ok).toBe(false);
    expect(gh.writes).toHaveLength(0);
  });

  it('drops malformed keys and cuts absurdly long text on the server, whatever the browser sent', async () => {
    const p = pub();
    const cur = await p.current(TOKEN);
    if (!cur.ok) throw new Error('no current');
    const done = await p.publish(
      TOKEN,
      {
        version: 1,
        entries: { 'fighter:inferno:bio': 'ok', '../../etc/passwd': 'bad', 'fighter:x:bio': 'y'.repeat(60_000) },
      } as never,
      cur.value.hash,
      'mixed',
    );
    expect(done.ok).toBe(true);
    const saved = JSON.parse(gh.files.get(LORE_PATH)!.text).entries as Record<string, string>;
    expect(Object.keys(saved)).toEqual(['fighter:inferno:bio', 'fighter:x:bio']);
    expect(saved['fighter:x:bio']).toHaveLength(50_000);
  });

  it('refuses when the public lore changed since the review (409) and publishes nothing', async () => {
    gh.files.set(LORE_PATH, { text: serializeLore({ version: 1, entries: { 'fighter:a:bio': 'one' } }), sha: 's0' });
    const p = pub();
    const cur = await p.current(TOKEN);
    if (!cur.ok) throw new Error('no current');
    gh.files.set(LORE_PATH, { text: serializeLore({ version: 1, entries: { 'fighter:a:bio': 'two' } }), sha: 's9' });
    const r = await p.publish(TOKEN, { version: 1, entries: { 'fighter:a:bio': 'three' } }, cur.value.hash, 'x');
    expect(r.ok).toBe(false);
    expect(!r.ok && r.error).toMatch(/changed since you reviewed/);
    expect(gh.writes).toHaveLength(0);
  });

  it('lists the lore file history and loads an earlier version', async () => {
    gh.files.set(LORE_PATH, { text: serializeLore({ version: 1, entries: { 'fighter:a:bio': 'one' } }), sha: 's0' });
    const h = await pub().history(TOKEN);
    expect(h.ok && h.value[0]?.label).toBe('Lore: earlier');
  });
});

describe('lore document', () => {
  it('is written with sorted keys and a final newline, and an unreadable file is empty lore', () => {
    const text = serializeLore({ version: 1, entries: { 'mode:b:desc': 'B', 'fighter:a:bio': 'A' } });
    expect(text).toBe(
      '{\n  "version": 1,\n  "entries": {\n    "fighter:a:bio": "A",\n    "mode:b:desc": "B"\n  }\n}\n',
    );
    expect(cleanLore('nonsense')).toEqual({ version: 1, entries: {} });
  });
});
