import { beforeEach, describe, expect, it } from 'vitest';
import { SiteSwitch } from '../../../src/config/publish-client';
import { handleConfigRequest, isPublishPath, type PublishEnv } from '../../../src/config/publish-service';
import { sitePage } from '../../../src/config/site-page';

/** The switch that takes the game offline with the project private, and brings it back (owner, 26/12/2026, TD-469). */
const TOKEN = 'a'.repeat(32);
const ENV: PublishEnv = {
  ADMIN_TOKEN: TOKEN,
  GITHUB_TOKEN: 'ghp_fake',
  GITHUB_REPO: 'owner/repo',
  CONFIG_BRANCH: 'deploy',
};

/** GitHub as far as the switch goes: a private project loses its page, and a public one has to have it turned on again. */
class FakeRepo {
  isPrivate = false;
  pages = true;
  running = false;
  refuse = '';
  calls: string[] = [];
  bodies: unknown[] = [];
  fetch = async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const path = String(input).replace('https://api.github.com/repos/owner/repo', '');
    const method = init?.method ?? 'GET';
    this.calls.push(`${method} ${path}`);
    if (init?.body) this.bodies.push(JSON.parse(String(init.body)));
    if (this.refuse && `${method} ${path}`.startsWith(this.refuse)) return new Response('{}', { status: 403 });
    if (path === '') {
      if (method === 'PATCH') {
        this.isPrivate = (JSON.parse(String(init!.body)) as { private: boolean }).private;
        if (this.isPrivate) this.pages = false;
      }
      return Response.json({ private: this.isPrivate, has_pages: this.pages });
    }
    if (path.endsWith('/enable')) return new Response(null, { status: 204 });
    if (path === '/pages') {
      if (method === 'POST') this.pages = true;
      return new Response('{}', { status: this.pages ? (method === 'POST' ? 201 : 200) : 404 });
    }
    if (path.endsWith('/dispatches')) {
      this.running = true;
      return new Response(null, { status: 204 });
    }
    return Response.json({ workflow_runs: [{ status: this.running ? 'in_progress' : 'completed' }] });
  };
}

let repo: FakeRepo;
let client = 0;
beforeEach(() => {
  repo = new FakeRepo();
  client++;
});
const through = (env = ENV) =>
  new SiteSwitch('https://worker.example', (u, i) =>
    handleConfigRequest(new Request(u, i), env, repo.fetch as typeof fetch, { client: `site-${client}` }),
  );

describe('the online or offline switch', () => {
  it('needs the admin token, and reaches GitHub for nobody else', async () => {
    for (const t of ['', 'wrong', 'admin128']) {
      const r = await through().set(t, false);
      expect(r.ok).toBe(false);
    }
    expect(repo.calls).toEqual([]);
    expect((await through({ ...ENV, ADMIN_TOKEN: '' }).set(TOKEN, false)).ok).toBe(false);
    expect(repo.calls).toEqual([]);
  });

  it('never goes off without a way back: a token that could not put it online again leaves it on', async () => {
    for (const [power, needs] of [
      ['PUT /pages', 'Pages: read and write'],
      ['PUT /actions', 'Actions: read and write'],
    ] as const) {
      repo.refuse = power;
      const no = await through().set(TOKEN, false);
      expect(!no.ok && no.error).toContain(needs);
      expect(repo.isPrivate).toBe(false);
      expect(repo.pages).toBe(true);
    }
  });

  it('off makes the project private and does nothing else', async () => {
    expect(await through().set(TOKEN, false)).toEqual({
      ok: true,
      value: { public: false, online: false, deploying: false },
    });
    expect(repo.calls).toEqual(['PUT /pages', 'PUT /actions/workflows/deploy-pages.yml/enable', 'PATCH ']);
    expect(repo.isPrivate).toBe(true);
  });

  it('on makes it public, turns the page back on and sends the game out again', async () => {
    const site = through();
    await site.set(TOKEN, false);
    repo.calls = [];
    repo.bodies = [];
    expect(await site.set(TOKEN, true)).toEqual({ ok: true, value: { public: true, online: false, deploying: true } });
    expect(repo.calls).toEqual([
      'PATCH ',
      'GET /pages',
      'POST /pages',
      'POST /actions/workflows/deploy-pages.yml/dispatches',
    ]);
    expect(repo.bodies).toEqual([
      { private: false },
      { build_type: 'workflow' },
      { ref: 'deploy', inputs: { republish: 'true' } },
    ]);
    expect(await site.status(TOKEN)).toEqual({ ok: true, value: { public: true, online: true, deploying: true } });
  });

  it('names the permission the server is missing, and pressing again finishes the job', async () => {
    const site = through();
    repo.refuse = 'PATCH';
    const no = await site.set(TOKEN, false);
    expect(!no.ok && no.error).toContain('Administration: read and write');
    expect(repo.isPrivate).toBe(false);
    repo.refuse = '';
    await site.set(TOKEN, false);
    repo.refuse = 'POST /pages';
    const half = await site.set(TOKEN, true);
    expect(!half.ok && half.error).toContain('Pages: read and write');
    repo.refuse = '';
    expect((await site.set(TOKEN, true)).ok).toBe(true);
    expect(repo.pages && repo.running).toBe(true);
  });

  it('takes only a plain yes or no, on its own two routes', async () => {
    const ask = (path: string, init?: RequestInit) =>
      handleConfigRequest(
        new Request(`https://worker.example/api/admin/site/${path}`, {
          ...init,
          headers: { Authorization: `Bearer ${TOKEN}` },
        }),
        ENV,
        repo.fetch as typeof fetch,
        { client: `site-${client}` },
      );
    expect((await ask('visibility', { method: 'POST', body: '{"public":"yes"}' })).status).toBe(400);
    expect((await ask('visibility', { method: 'POST', body: 'x' })).status).toBe(400);
    expect((await ask('visibility')).status).toBe(405);
    expect((await ask('delete')).status).toBe(404);
    expect(repo.calls).toEqual([]);
    expect(isPublishPath('/api/admin/site/status')).toBe(true);
  });

  it('has a page of its own that runs nothing but its own script and holds no secret', async () => {
    const r = sitePage('n0nce');
    const csp = r.headers.get('content-security-policy')!;
    expect(csp).toContain("script-src 'nonce-n0nce'");
    expect(csp).toContain("frame-ancestors 'none'");
    const html = await r.text();
    expect(html).toContain('type="password"');
    expect(html).not.toMatch(/localStorage|ghp_/);
  });
});
