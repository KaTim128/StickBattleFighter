import { describe, expect, it } from 'vitest';
import { isLiteTier, STRIP_FULL, STRIP_LITE } from '../../../src/rendering/device-tier';

describe('device tier (select-screen strips)', () => {
  it('phones and tablets get the lite strips', () => {
    expect(isLiteTier({ coarsePointer: true, shortSidePx: 800 })).toBe(true); // a tablet in landscape
    expect(isLiteTier({ coarsePointer: true, shortSidePx: 390 })).toBe(true); // a phone
    expect(isLiteTier({ coarsePointer: false, shortSidePx: 768 })).toBe(true); // a small screen
  });
  it('modest hardware gets them too; a desktop does not', () => {
    expect(isLiteTier({ coarsePointer: false, shortSidePx: 1080, cores: 4 })).toBe(true);
    expect(isLiteTier({ coarsePointer: false, shortSidePx: 1080, memoryGb: 4 })).toBe(true);
    expect(isLiteTier({ coarsePointer: false, shortSidePx: 1080, cores: 12, memoryGb: 16 })).toBe(false);
  });
  it('can be forced either way', () => {
    expect(isLiteTier({ coarsePointer: true, shortSidePx: 390, forced: false })).toBe(false);
    expect(isLiteTier({ coarsePointer: false, shortSidePx: 1440, cores: 16, forced: true })).toBe(true);
  });
  it('lite strips are much cheaper to draw and hold', () => {
    const px = (s: { frames: number; cellH: number }) => s.frames * s.cellH * s.cellH;
    expect(px(STRIP_LITE)).toBeLessThan(px(STRIP_FULL) * 0.35);
  });
});
