import { describe, expect, it } from 'vitest';
import { clashScore } from '../../../src/interface/clash-hud';

describe('Clash HUD numbers (owner, 01/12/2026: a score showed 15.965025708726968)', () => {
  it('shows each side as a whole number', () => {
    expect(clashScore(15.965025708726968)).toBe('16');
    expect(clashScore(14)).toBe('14');
    expect(clashScore(0.4)).toBe('0');
    expect(clashScore(-3)).toBe('0');
  });
});
