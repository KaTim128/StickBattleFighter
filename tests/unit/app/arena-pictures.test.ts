import { describe, expect, it } from 'vitest';
import { ArenaPictures } from '../../../src/app/arena-pictures';
import type { ArenaLayout } from '../../../src/data/arenas/arena-layout';
import { COLOSSEUM } from '../../../src/data/arenas/colosseum';
import { OFFICE } from '../../../src/data/arenas/office';
import { arenaThumbKey, THUMB_RENDERER_VERSION } from '../../../src/rendering/arena-thumbnails';

/** A fake page: records every step, so the order and the pauses between drawings can be checked. */
function harness(ids: string[], cache: Record<string, string> = {}) {
  const log: string[] = [];
  const shown = new Map<string, string>();
  const kept = new Map<string, string>();
  let fail = '';
  const pictures = new ArenaPictures<string>(ids, {
    idOf: (a) => a,
    keyOf: (a) => `k-${a}`,
    cached: async (key) => cache[key ?? ''] ?? null,
    draw: async (a) => {
      log.push(`draw ${a}`);
      if (a === fail) throw new Error('lost context');
      return `pic-${a}`;
    },
    keep: async (key, p) => {
      kept.set(key ?? '', String(p));
    },
    toUrl: (p) => `url-${String(p)}`,
    show: (id, url) => {
      log.push(`show ${id}`);
      shown.set(id, url);
    },
    rest: async () => {
      log.push('rest');
    },
  });
  return { pictures, log, shown, kept, failOn: (a: string) => (fail = a) };
}

describe('arena card pictures, one at a time (owner, 20/12/2026: faster selection screens)', () => {
  it('draws each arena once, with a pause before every drawing, and keeps each picture for the next visit', async () => {
    const h = harness(['a', 'b', 'c']);
    await h.pictures.prepare();
    expect(h.log).toEqual(['rest', 'draw a', 'show a', 'rest', 'draw b', 'show b', 'rest', 'draw c', 'show c']);
    expect(h.shown.get('b')).toBe('url-pic-b');
    expect(h.kept.get('k-c')).toBe('pic-c');
    await h.pictures.showNow('b');
    expect(h.log.filter((l) => l.startsWith('draw'))).toHaveLength(3); // nothing is drawn twice
  });

  it('shows cached pictures at once and draws only the missing ones', async () => {
    const h = harness(['a', 'b', 'c'], { 'k-a': 'blob:a', 'k-c': 'blob:c' });
    await h.pictures.prepare();
    expect(h.log).toEqual(['show a', 'show c', 'rest', 'draw b', 'show b']);
    expect(h.shown.get('a')).toBe('blob:a');
    expect(h.pictures.ready).toBe(3);
  });

  it('draws the arena already picked first when the Arena screen opens', async () => {
    const h = harness(['a', 'b', 'c']);
    await h.pictures.showNow('c');
    expect(h.log.filter((l) => l.startsWith('draw'))).toEqual(['draw c', 'draw a', 'draw b']);
  });

  it('a request made while drawing joins the same run instead of starting a second one', async () => {
    const h = harness(['a', 'b', 'c']);
    const first = h.pictures.prepare();
    const second = h.pictures.showNow('c');
    expect(second).toBe(first);
    await first;
    expect(h.log.filter((l) => l.startsWith('draw')).sort()).toEqual(['draw a', 'draw b', 'draw c']);
  });

  it('a failed arena keeps its plain card and is tried again on the next request', async () => {
    const h = harness(['a', 'b']);
    h.failOn('a');
    await h.pictures.prepare();
    expect(h.shown.has('a')).toBe(false);
    expect(h.shown.has('b')).toBe(true);
    h.failOn('');
    await h.pictures.showNow('a');
    expect(h.shown.has('a')).toBe(true);
  });
});

describe('arena picture cache key', () => {
  it('is stable for a layout and changes with the layout, the arena and the renderer version', () => {
    const key = arenaThumbKey(COLOSSEUM);
    expect(key).toBe(arenaThumbKey(COLOSSEUM));
    expect(key).not.toBe(arenaThumbKey(OFFICE));
    const edited: ArenaLayout = { ...COLOSSEUM, widthM: COLOSSEUM.widthM + 1 };
    expect(arenaThumbKey(edited)).not.toBe(key);
    expect(key).toContain(`t${THUMB_RENDERER_VERSION}`);
    expect(key?.startsWith('arena|colosseum|')).toBe(true);
  });
});
