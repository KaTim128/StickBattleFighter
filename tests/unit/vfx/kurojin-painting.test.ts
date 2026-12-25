import { describe, expect, it } from 'vitest';
import { ABILITY_SLOTS } from '../../../src/abilities/ability-def';
import type { Masterpiece, Serpent } from '../../../src/abilities/ink-world';
import { INKMASTER_KIT } from '../../../src/data/abilities/inkmaster';
import { iso } from '../../../src/rendering/projection';
import { brushOnPage } from '../../../src/vfx/ink-vfx';
import { layRings, snakeRings } from '../../../src/vfx/snake-path';

describe('Kurojin paints with the brush itself (owner, 25/12/2026)', () => {
  const page = (ageS: number, more: Partial<Masterpiece> = {}): Masterpiece =>
    ({ drawS: 3, x: 5, y: 5, cx: 4, cy: 4, ageS, awakenS: 0, ruinS: 0, ...more }) as Masterpiece;

  it('the tip is always on the page and never jumps from one stroke to the next', () => {
    const at = iso(5, 5, 0);
    let before = brushOnPage(page(0.8), iso)!;
    for (let t = 0.8; t < 3; t += 1 / 120) {
      const tip = brushOnPage(page(t), iso)!;
      expect(Math.abs(tip.x - at.x)).toBeLessThan(0.7);
      expect(tip.y).toBeLessThan(at.y);
      expect(tip.y).toBeGreaterThan(at.y - 2.4);
      expect(Math.hypot(tip.x - before.x, tip.y - before.y)).toBeLessThan(0.25);
      before = tip;
    }
  });

  it('lets go of the page once it is finished or spoilt', () => {
    expect(brushOnPage(page(3, { awakenS: 0.1 }), iso)).toBeNull();
    expect(brushOnPage(page(1, { ruinS: 0.1 }), iso)).toBeNull();
  });
});

describe('the ink snake is one body on the floor (owner, 25/12/2026)', () => {
  const d = ABILITY_SLOTS.map((k) => INKMASTER_KIT[k]).find((a) => a.delivery.type === 'serpent')!.delivery;
  const snake = (phase: Serpent['phase'], phaseS: number): Serpent =>
    ({
      spec: d,
      phase,
      phaseS,
      x: 8,
      y: 8,
      heading: 0.4,
      home: { x: 6, y: 7 },
      trail: Array.from({ length: 40 }, (_, i) => ({ x: 8 - i * 0.1, y: 8 - i * 0.04 })),
    }) as unknown as Serpent;

  it.each(['form', 'hunt', 'wrap'] as const)('%s: whole, unbroken and never under the floor', (phase) => {
    const rings = snakeRings();
    layRings(snake(phase, 0.5), 1.2, phase === 'wrap' ? { x: 8, y: 8 } : null, rings);
    for (const [i, r] of rings.entries()) {
      expect([...r.at, ...r.up, r.r].every(Number.isFinite)).toBe(true);
      expect(r.at[1]).toBeGreaterThan(-0.01);
      if (i) expect(Math.hypot(...r.at.map((v, k) => v - rings[i - 1]!.at[k]!))).toBeLessThan(0.35);
    }
    if (phase === 'wrap') expect(new Set(rings.map((r) => r.front)).size, 'round both sides of its prey').toBe(2);
  });
});
