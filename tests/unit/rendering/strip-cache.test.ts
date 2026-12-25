import { describe, expect, it } from 'vitest';
import { fromStored, hashText, STRIP_RENDERER_VERSION, stripKey, toStored } from '../../../src/rendering/strip-cache';

describe('select strip cache key (S1)', () => {
  it('is stable for the same data and changes when the fighter or its stance changes', () => {
    const a = stripKey('inferno', { def: { hp: 1 }, stance: { scale: 1 } });
    expect(a).toBe(stripKey('inferno', { def: { hp: 1 }, stance: { scale: 1 } }));
    expect(a).not.toBe(stripKey('inferno', { def: { hp: 2 }, stance: { scale: 1 } }));
    expect(a).not.toBe(stripKey('inferno', { def: { hp: 1 }, stance: { scale: 2 } }));
    expect(a).not.toBe(stripKey('titan', { def: { hp: 1 }, stance: { scale: 1 } }));
    expect(a).toContain(`r${STRIP_RENDERER_VERSION}`);
  });
  it('is null (never cached) when the data cannot be hashed', () => {
    const loop: Record<string, unknown> = {};
    loop.self = loop;
    expect(stripKey('x', loop)).toBeNull();
    expect(hashText('a')).not.toBe(hashText('b'));
  });
});

describe('stored strip shape (1C)', () => {
  it('keeps the blob, not the page-bound object URL, and rebuilds a URL on read', () => {
    const blob = new Blob(['png'], { type: 'image/png' });
    const stored = toStored({ url: 'blob:x', blob, frames: 30, cols: 6, cellW: 10, cellH: 20, spanS: 2 });
    expect(stored).toEqual({ blob, frames: 30, cols: 6, cellW: 10, cellH: 20, spanS: 2 });
    const back = fromStored(stored);
    expect(back?.blob).toBe(blob);
    expect(back?.url.startsWith('blob:')).toBe(true);
    expect(back?.frames).toBe(30);
  });
  it('falls back to the data URL and rejects malformed entries', () => {
    const s = toStored({ url: 'data:image/png;base64,AA', frames: 2, cols: 2, cellW: 1, cellH: 1, spanS: 1 });
    expect(fromStored(s)?.url).toBe('data:image/png;base64,AA');
    expect(fromStored(undefined)).toBeNull();
    expect(fromStored({ frames: 2 })).toBeNull();
  });
});
