import { describe, expect, it } from 'vitest';
import type { AbilityPayload } from '../../../src/abilities/ability-def';
import { type AbilityHost, AbilityWorld } from '../../../src/abilities/ability-world';
import { INKMASTER_KIT } from '../../../src/data/abilities/inkmaster';
import { KAHROK_KIT } from '../../../src/data/abilities/kahrok';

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
  it('keeps charging after a hit, through several opponents, and only goes when its 12 seconds are up', () => {
    const a = arena([
      { x: 8, y: 0 },
      { x: 14, y: 1 },
    ]);
    a.world.release('me', KAHROK_KIT.ult, { x: 8, y: 0 }, a.host);
    run(a, 3.5);
    expect(a.hits.length).toBeGreaterThan(0);
    expect(a.world.ink.bulls[0]?.phase).toBe('charge'); // not 'ram', not 'fade'
    expect(new Set(a.hits.map((h) => h.target)).size).toBeGreaterThan(1);
    run(a, 8); // 11.5 s in: the charge has had about 9.8 s of its 12
    expect(a.world.ink.bulls[0]?.phase).toBe('charge');
    run(a, 3.5); // past 12 s of charging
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
