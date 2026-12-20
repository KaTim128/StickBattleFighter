import { describe, expect, it } from 'vitest';
import { loadCharacter } from '../../../src/characters/load';
import { blindPalette } from '../../../src/interface/blind-theme';
import { lightsOutLevel } from '../../../src/interface/vision-veil';

const hue = (hex: string): number => {
  const r = Number.parseInt(hex.slice(1, 3), 16) / 255;
  const g = Number.parseInt(hex.slice(3, 5), 16) / 255;
  const b = Number.parseInt(hex.slice(5, 7), 16) / 255;
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  if (d === 0) return 0;
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return (h * 60 + 360) % 360;
};

describe('fighter-themed blind veils (owner, 20/12/2026)', () => {
  it('Aquaris gets a deep ocean blue, Necro a violet, Inferno a red-orange, none the generic purple', () => {
    const aq = blindPalette(loadCharacter('aquaris').def.look.limb);
    const ne = blindPalette(loadCharacter('necro').def.look.limb);
    const inf = blindPalette(loadCharacter('inferno').def.look.limb);
    expect(hue(aq.mid)).toBeGreaterThan(200);
    expect(hue(aq.mid)).toBeLessThan(235);
    expect(hue(ne.mid)).toBeGreaterThan(255);
    expect(hue(inf.mid)).toBeLessThan(30);
    expect(aq.mid).not.toBe(ne.mid);
  });
  it('every playable fighter gets a dark palette (the view stays mostly covered but the edge is near black)', () => {
    for (const id of ['aquaris', 'necro', 'inferno', 'prismor', 'vexoris', 'shroud', 'inkmaster', 'aerion']) {
      const p = blindPalette(loadCharacter(id).def.look.limb);
      for (const c of [p.mid, p.edge]) expect(c).toMatch(/^#[0-9a-f]{6}$/);
      expect(Number.parseInt(p.edge.slice(1, 3), 16)).toBeLessThan(40);
    }
  });
});

describe("Shroud's Lights Out blackout", () => {
  it('is fully black while it lasts, flickers back like a bulb, and ends clear', () => {
    expect(lightsOutLevel(8)).toBe(1);
    expect(lightsOutLevel(0.6)).toBe(1);
    const flicker = [0.55, 0.45, 0.35, 0.25, 0.15, 0.05].map(lightsOutLevel);
    expect(Math.min(...flicker)).toBeLessThan(0.2);
    expect(Math.max(...flicker)).toBe(1); // it is not a plain fade: it jumps back and forth
    expect(new Set(flicker).size).toBeGreaterThan(3);
    expect(lightsOutLevel(0.05)).toBe(0); // the last moment is clear: the bulb is back on
    expect(lightsOutLevel(0)).toBe(0);
  });
});
