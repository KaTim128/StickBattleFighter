import { describe, expect, it } from 'vitest';
import type { AbilityPayload } from '../../../src/abilities/ability-def';
import { type AbilityHost, AbilityWorld } from '../../../src/abilities/ability-world';
import { INKMASTER_KIT } from '../../../src/data/abilities/inkmaster';
import { KAHROK_KIT } from '../../../src/data/abilities/kahrok';
import { isFragile, isHurdle } from '../../../src/data/objects/props';

/** Kahrok's Ancient Bison (owner brief 21/12/2026): three times the Ink Bull, 400 HP, 12 s, and it never stops at a hit. */
function arena(foes: { x: number; y: number }[]) {
  const me = { id: 'me', x: 0, y: 0, radiusM: 0.3, hittable: true, team: 'a' };
  const them = foes.map((f, i) => ({ id: `foe${i}`, ...f, radiusM: 0.3, hittable: true, team: 'b' }));
  const hits: { target: string; at: number }[] = [];
  const clock = { t: 0 };
  const host: AbilityHost = {
    fighters: () => [me, ...them],
    hitFighter: (_c, target, _p: AbilityPayload) => {
      hits.push({ target, at: clock.t });
      return true;
    },
    hitEnvironment: () => {},
    blocked: () => null,
    position: () => ({ x: me.x, y: me.y }),
    drive: () => {},
    burnFighter: () => {},
    buff: () => {},
    emit: () => {},
    nudge: () => {},
    bind: () => {},
    summon: () => {},
  };
  return { me, them, hits, clock, host, world: new AbilityWorld() };
}
const run = (a: ReturnType<typeof arena>, seconds: number) => {
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    a.clock.t += 1 / 60;
    a.world.update(1 / 60, a.host);
  }
};

describe('Ancient Bison', () => {
  const d = KAHROK_KIT.ult.delivery;
  it('is a tanky summon: exactly 400 HP, 12 seconds, drawn at its own size (owner revised the size, 21/12/2026)', () => {
    if (d.type !== 'bull') throw new Error('expected a bull');
    const inkBull = [INKMASTER_KIT.a1, INKMASTER_KIT.a2, INKMASTER_KIT.a3, INKMASTER_KIT.a4, INKMASTER_KIT.ult]
      .map((x) => x.delivery)
      .find((x) => x.type === 'bull');
    expect(inkBull?.type === 'bull' ? (inkBull.scale ?? 1) : 0).toBe(1); // the reference bull is drawn at its own size
    expect(d.scale ?? 1).toBeLessThanOrEqual(1.25); // no longer boss-sized
    expect(d.radiusM).toBeLessThanOrEqual(1.6);
    expect(d.hp).toBe(400);
    expect(d.durationS).toBe(12);
  });
  it('keeps going after a hit, through both opponents in its way, and only goes when its 12 seconds are up', () => {
    const a = arena([
      { x: 8, y: 0 },
      { x: 8.7, y: 0.2 },
    ]);
    a.world.release('me', KAHROK_KIT.ult, { x: 8, y: 0 }, a.host);
    const working = () => expect(['paw', 'charge', 'slow', 'turn']).toContain(a.world.ink.bulls[0]?.phase); // not 'ram', not 'fade'
    run(a, 3.5);
    expect(new Set(a.hits.map((h) => h.target)).size).toBe(2);
    working();
    run(a, 8); // 11.5 s in: it has had about 9.5 s of its 12
    working();
    run(a, 3.5); // past 12 s
    expect(a.world.ink.bulls.length === 0 || a.world.ink.bulls[0]?.phase === 'fade').toBe(true);
  });
  it('hits the same opponent again only after the re-hit gap', () => {
    const a = arena([{ x: 8, y: 0 }]);
    a.world.release('me', KAHROK_KIT.ult, { x: 8, y: 0 }, a.host);
    run(a, 8);
    const times = a.hits.map((h) => h.at);
    for (let i = 1; i < times.length; i++) expect(times[i]! - times[i - 1]!).toBeGreaterThanOrEqual(1.1 - 1e-6);
  });
});

/** Owner (22/12/2026): the bison jumps over small objects and keeps after its target; large ones and walls still turn it. */
describe('Ancient Bison leaps', () => {
  /** Something 0.7 m deep across its path at x = 6, which a leap either clears or does not. */
  const obstacle = (small: boolean) => {
    const a = arena([{ x: 14, y: 0 }]);
    const ray = (from: { x: number }, to: { x: number }): number | null => {
      if (from.x >= 6 && from.x <= 6.7) return 0;
      return from.x < 6 && to.x >= 6 ? (6 - from.x) / (to.x - from.x) : null;
    };
    a.host.blocked = ray;
    a.host.blockedLeaping = small ? () => null : ray;
    a.world.release('me', KAHROK_KIT.ult, { x: 3, y: 0 }, a.host);
    let leapt = false;
    let turned = 0;
    let farthest = 0;
    for (let i = 0; i < 300; i++) {
      run(a, 1 / 60);
      const b = a.world.ink.bulls[0]!;
      leapt ||= b.leapM > 0;
      if (b.x < 8) turned = Math.max(turned, Math.abs(b.heading));
      farthest = Math.max(farthest, b.x);
    }
    return { a, leapt, turned, farthest };
  };
  it('clears something small on its way, and reaches what it is hunting', () => {
    const r = obstacle(true);
    expect(r.leapt).toBe(true);
    expect(r.turned).toBeLessThan(0.8); // only its own arc: it does not turn aside for the thing
    expect(r.a.hits.length).toBeGreaterThan(0);
    expect(r.a.world.ink.bulls[0]?.leapM).toBeGreaterThanOrEqual(0);
  });
  it('does not leap something large: it shoulders off it and stays on its own side', () => {
    const r = obstacle(false);
    expect(r.leapt).toBe(false);
    expect(r.farthest).toBeLessThan(6);
  });
  // Owner, 23/12/2026: fragile things are charged through, other low things leapt (cars too); furniture and tall things are not.
  it('smashes the fragile, leaps the low, and treats furniture and tall things as obstacles', () => {
    for (const k of ['barrel', 'crate', 'house-chair', 'amphora', 'tyre'] as const) {
      expect(isFragile(k), k).toBe(true);
      expect(isHurdle(k), k).toBe(false);
    }
    for (const k of ['parked-car', 'wrecked-car', 'road-barrier', 'fallen-lamp', 'rubble-pile', 'tyre-stack'] as const)
      expect(isHurdle(k), k).toBe(true);
    for (const k of ['desk', 'sofa', 'cabinet', 'pillar', 'collapsed-building', 'wrecked-truck', 'tree'] as const) {
      expect(isHurdle(k), k).toBe(false);
      expect(isFragile(k), k).toBe(false);
    }
  });
});
