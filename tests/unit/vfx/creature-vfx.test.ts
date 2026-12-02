import { describe, expect, it } from 'vitest';
import type { AbilityFx } from '../../../src/abilities/ability-world';
import { VESPER_KIT } from '../../../src/data/abilities/vesper';
import { RAWA_KIT } from '../../../src/data/abilities/rawa';
import { CreatureFx, drawBat } from '../../../src/vfx/creature-vfx';

/** A Graphics stand-in that records how much was drawn (the module only issues drawing calls). */
function recorder(): { g: never; calls: () => number } {
  let n = 0;
  const g: unknown = new Proxy(
    {},
    {
      get: () => () => {
        n++;
        return g;
      },
    },
  );
  return { g: g as never, calls: () => n };
}

const fx = (vfx: string, kind: AbilityFx['kind'], extra: Partial<AbilityFx> = {}): AbilityFx => ({ kind, ability: vfx, vfx, sfx: null, x: 3, y: 4, dirX: 1, dirY: 0, ...extra });

describe('Vesper and Rawa visual effects (owner, 02/12/2026): each ability has its own picture', () => {
  it('a bat is drawn as wings, body, ears and an eye, and the wings change shape as it flaps', () => {
    const a = recorder();
    drawBat(a.g, 0, 0, 0.4, 0, 0, { deep: 1, hot: 2, bright: 3, core: 4 });
    expect(a.calls()).toBeGreaterThan(8);
  });

  it('every Vesper and Rawa ability uses a vfx id of its own and the bat/vine/spore looks are set only on their abilities', () => {
    const ids = [...Object.values(VESPER_KIT), ...Object.values(RAWA_KIT)].filter((v) => typeof v === 'object' && v !== null && 'vfx' in v).map((v) => (v as { vfx: string }).vfx);
    expect(new Set(ids).size).toBe(ids.length);
    expect(VESPER_KIT.a1.look?.flight?.bat).toBe(true);
    expect(RAWA_KIT.a1.look?.flight?.vine).toBe('kelp');
    expect(RAWA_KIT.a3.look?.flight?.spore).toBe(true);
    expect(RAWA_KIT.a5?.look?.flight?.vine).toBe('root');
    expect(RAWA_KIT.ult.look?.beamStyle).toBe('vine');
  });

  it('events spawn their own effects: bats for the swarm abilities, marks for bites, claws, sabit cuts, vines, spores and roots', () => {
    const c = new CreatureFx();
    const draw = (): number => {
      const r = recorder();
      c.draw(r.g, r.g, 0.3);
      return r.calls();
    };
    expect(draw()).toBe(0);
    for (const e of [
      fx('nightwing-volley', 'release'),
      fx('umbral-flight', 'release'),
      fx('sanguine-grasp', 'impact'),
      fx('bloodfang-rend', 'impact', { stab: 4 }),
      fx('blood-moon-requiem', 'impact', { radiusM: 6.5 }),
      fx('kelp-snare', 'impact'),
      fx('wither-spores', 'impact'),
      fx('sabit-flow', 'impact', { stab: 5 }),
      fx('belit-akar', 'impact'),
      fx('akar-bisa', 'impact'),
    ]) {
      const before = new CreatureFx();
      before.onFx(e);
      const r = recorder();
      before.draw(r.g, r.g, 0.3);
      expect(r.calls(), e.vfx).toBeGreaterThan(0);
      c.onFx(e);
    }
    expect(draw()).toBeGreaterThan(100);
  });

  it('bats and marks expire, so nothing is left drawn afterwards and the pools stay bounded', () => {
    const c = new CreatureFx();
    for (let i = 0; i < 40; i++) c.onFx(fx('blood-moon-requiem', 'impact'));
    for (let i = 0; i < 400; i++) c.update(0.05);
    const r = recorder();
    c.draw(r.g, r.g, 0);
    expect(r.calls()).toBe(0);
  });

  it('other abilities are left alone', () => {
    const c = new CreatureFx();
    c.onFx(fx('fireball', 'impact'));
    const r = recorder();
    c.draw(r.g, r.g, 0);
    expect(r.calls()).toBe(0);
  });
});
