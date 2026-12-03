import { describe, expect, it } from 'vitest';
import { UpdateChecker, type UpdateDeps } from '../../../src/app/update-check';

function make(
  over: { remote?: string | null; fail?: boolean; fight?: boolean; build?: string; guarded?: boolean } = {},
) {
  const log = { reloads: 0, updating: 0, banners: 0, urls: [] as string[], waits: [] as (() => void)[] };
  let t = 1_000_000;
  const store = new Map<string, string>();
  if (over.guarded) store.set('stickman-arena.update-reload', String(t - 1000));
  const deps: UpdateDeps = {
    build: over.build ?? 'aaa',
    baseUrl: '/game/',
    fetch: async (url) => {
      log.urls.push(url);
      if (over.fail) throw new Error('offline');
      return { ok: true, json: async () => ({ build: over.remote ?? 'aaa' }) } as Response;
    },
    now: () => t,
    reload: () => log.reloads++,
    inFight: () => over.fight ?? false,
    ui: { showUpdating: () => log.updating++, showBanner: () => log.banners++ },
    storage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => void store.set(k, v) },
    wait: (_ms, fn) => log.waits.push(fn),
  };
  return { u: new UpdateChecker(deps), log, advance: (ms: number) => (t += ms) };
}

describe('UpdateChecker', () => {
  it('fetches a cache-busted version.json and is current when the builds match', async () => {
    const { u, log } = make();
    expect(await u.check(true)).toBe('current');
    expect(log.urls[0]).toMatch(/^\/game\/version\.json\?t=\d+$/);
  });

  it('on a menu an outdated page says so and reloads', async () => {
    const { u, log } = make({ remote: 'bbb' });
    await u.checkAndApply(true);
    expect(log.updating).toBe(1);
    expect(log.reloads).toBe(0);
    log.waits[0]!();
    expect(log.reloads).toBe(1);
  });

  it('in a fight it shows a banner once and does not reload', async () => {
    const { u, log } = make({ remote: 'bbb', fight: true });
    await u.checkAndApply(true);
    await u.checkAndApply(true);
    expect(log.banners).toBe(1);
    expect(log.updating).toBe(0);
    expect(log.waits).toHaveLength(0);
  });

  it('going online forces the reload even from a fight, and says not to open the lobby', async () => {
    const { u, log } = make({ remote: 'bbb', fight: true });
    expect(await u.ensureCurrent()).toBe(false);
    expect(log.updating).toBe(1);
    expect(log.waits).toHaveLength(1);
  });

  it('a current page may go online', async () => {
    const { u } = make();
    expect(await u.ensureCurrent()).toBe(true);
  });

  it('a recent automatic reload is not repeated: the banner shows instead (no reload loop)', async () => {
    const { u, log } = make({ remote: 'bbb', guarded: true });
    await u.checkAndApply(true);
    expect(log.updating).toBe(0);
    expect(log.banners).toBe(1);
  });

  it('a dev server and a failed fetch never count as outdated', async () => {
    expect(await make({ build: 'dev', remote: 'bbb' }).u.check(true)).toBe('unknown');
    const f = make({ fail: true });
    expect(await f.u.check(true)).toBe('unknown');
    expect(await f.u.ensureCurrent()).toBe(true);
  });

  it('checks are throttled unless forced', async () => {
    const { u, log, advance } = make();
    await u.check();
    await u.check();
    expect(log.urls).toHaveLength(1);
    advance(20_000);
    await u.check();
    expect(log.urls).toHaveLength(2);
  });

  it('the Worker saying outdated reloads at once whatever version.json says', () => {
    const { u, log } = make({ fight: true });
    u.markOutdated();
    expect(log.updating).toBe(1);
  });
});
