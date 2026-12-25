import { describe, expect, it } from 'vitest';
import type { Matter } from '../../../src/abilities/ability-def';
import { drawBurst, drawCore, drawFleck, drawJet, drawWall } from '../../../src/vfx/element-fx';
import type { VolumeLayer } from '../../../src/vfx/volume-layer';
import { VolumeLayer as Layer } from '../../../src/vfx/volume-layer';

const MATTERS: readonly Matter[] = [
  'fire',
  'stone',
  'water',
  'crystal',
  'gas',
  'lightning',
  'wind',
  'steel',
  'spirit',
  'energy',
];
const of = (matter: Matter) => ({ deep: 0x401000, hot: 0xc04000, bright: 0xf0a040, core: 0xfff0c0, matter });

/** A layer that writes down every body put in it: its kind and where its middle is. */
function recorder(): { layer: VolumeLayer; seen: { kind: number; x: number; y: number; hw: number; hh: number }[] } {
  const layer: VolumeLayer = Object.create(Layer.prototype); // its shapes only: no graphics card here
  const seen: { kind: number; x: number; y: number; hw: number; hh: number }[] = [];
  layer.add = (kind, x, y, hw, hh) => {
    seen.push({ kind, x, y, hw, hh });
  };
  return { layer, seen };
}

describe('ability effects by what they are made of (owner, 25/12/2026)', () => {
  it('draws every element its own way, in flight and where it strikes', () => {
    const looks = MATTERS.map((m) => {
      const { layer, seen } = recorder();
      drawCore(layer, 0, 0, 0.3, of(m), 1, 1, 0);
      drawBurst(layer, 0, 0, 1, of(m), 0.4, 3);
      drawFleck(layer, 0, 0, 0.1, of(m), 0.4, 3);
      expect(seen.length, m).toBeGreaterThan(8);
      expect(
        seen.every((b) => Number.isFinite(b.x + b.y + b.hw + b.hh)),
        m,
      ).toBe(true);
      return JSON.stringify([...new Set(seen.map((b) => b.kind))].sort());
    });
    expect(new Set(looks).size).toBeGreaterThanOrEqual(8);
  });

  it('a shot streams backwards, away from where it flies', () => {
    const { layer, seen } = recorder();
    drawCore(layer, 0, 0, 0.3, of('fire'), 1, 1, 0);
    expect(seen.reduce((sum, b) => sum + b.x, 0) / seen.length).toBeLessThan(-0.15);
  });

  it('a wall of flames never stands outside the blast it shows, and its far half is behind the fighters', () => {
    for (const k of [0.1, 0.4, 0.8]) {
      const [front, back] = [recorder(), recorder()];
      drawWall(front.layer, back.layer, { x: 0, y: 0, r1: 3, ageS: k, lifeS: 1, pal: of('fire') }, 2, (x, y) => ({
        x,
        y,
      }));
      expect(front.seen.length).toBeGreaterThan(10);
      expect(back.seen.length).toBeGreaterThan(10);
      for (const b of [...front.seen, ...back.seen]) {
        const foot = b.y + b.hh * 0.9;
        expect(Math.min(Math.hypot(b.x, foot), Math.hypot(b.x, b.y))).toBeLessThan(3.1);
      }
    }
  });

  it('stays light: a beam and a great blast together are a few hundred pieces', () => {
    const { layer, seen } = recorder();
    drawJet(layer, 0, 0, 8, 0, 0.36, of('fire'), 1, 1);
    drawWall(layer, layer, { x: 0, y: 0, r1: 7, ageS: 0.4, lifeS: 1, pal: of('fire') }, 1, (x, y) => ({ x, y }));
    expect(seen.length).toBeLessThan(500);
  });
});
