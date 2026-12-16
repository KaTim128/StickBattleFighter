import { describe, expect, it } from 'vitest';
import type { AbilityDef, AbilityPayload } from '../../../src/abilities/ability-def';
import type { AbilityHost, AbilityTarget } from '../../../src/abilities/ability-world';
import { WaterWorld } from '../../../src/abilities/water-world';
import { AQUARIS_KIT } from '../../../src/data/abilities/aquaris';

const cannon = AQUARIS_KIT.a2 as AbilityDef;
const spec = cannon.delivery.type === 'beam' ? cannon.delivery.wetFloor! : (undefined as never);

function setup(rolls: number[]) {
  const slips: string[] = [];
  const hits: { payload: AbilityPayload; id: string }[] = [];
  let at = { x: 4, y: 0 };
  const fighters = (): AbilityTarget[] => [
    { id: 'aq', x: 0, y: 0, radiusM: 0.4, hittable: true, team: 'a' },
    { id: 'foe', x: at.x, y: at.y, radiusM: 0.4, hittable: true, team: 'b' },
  ];
  const host = { fighters, emit: () => undefined } as unknown as AbilityHost;
  let i = 0;
  const world = new WaterWorld(
    () => null,
    (f, casterId) => f.id === casterId || f.team === 'a',
    (_h, _c, id, payload) => {
      hits.push({ payload, id });
      slips.push(id);
      return true;
    },
    () => false,
    () => rolls[i++ % rolls.length]!,
  );
  return {
    world,
    host,
    slips,
    hits,
    moveTo: (x: number, y: number) => {
      at = { x, y };
    },
  };
}

const DT = 1 / 30;

describe('Water Cannon wet floor (owner, 16/12/2026)', () => {
  it('soaks patches along the stream, which dry out 6 seconds after the last soaking', () => {
    const { world, host } = setup([0.5]);
    world.soak('aq', cannon, { x: 0, y: 0 }, { x: 7, y: 0 }, spec);
    expect(world.wets.length).toBeGreaterThan(4);
    const first = world.wets.length;
    world.soak('aq', cannon, { x: 0, y: 0 }, { x: 7, y: 0 }, spec); // the next tick refreshes the same patches
    expect(world.wets.length).toBe(first);
    for (let i = 0; i < 5.9 / DT; i++) world.update(DT, host);
    expect(world.wets.length).toBe(first);
    for (let i = 0; i < 0.3 / DT; i++) world.update(DT, host);
    expect(world.wets.length).toBe(0);
  });

  it('knocks a runner down only when the 10% roll lands, and the fall is a plain knockdown (no damage, no push)', () => {
    const lucky = setup([0.05]); // under the 0.1 chance
    lucky.world.soak('aq', cannon, { x: 0, y: 0 }, { x: 7, y: 0 }, spec);
    let x = 1;
    for (let i = 0; i < 30; i++) {
      x += 6 * DT; // 6 m/s: running
      lucky.moveTo(x, 0);
      lucky.world.update(DT, lucky.host);
    }
    expect(lucky.slips).toContain('foe');
    const p = lucky.hits[0]!.payload;
    expect(p.heavy).toBe(true);
    expect(p.damage).toBe(0);
    expect(p.knockbackMps).toBe(0);
    expect(p.sure).toBe(true);

    const unlucky = setup([0.5]);
    unlucky.world.soak('aq', cannon, { x: 0, y: 0 }, { x: 7, y: 0 }, spec);
    x = 1;
    for (let i = 0; i < 30; i++) {
      x += 6 * DT;
      unlucky.moveTo(x, 0);
      unlucky.world.update(DT, unlucky.host);
    }
    expect(unlucky.slips).toEqual([]);
  });

  it('never trips a fighter who walks or stands on it, or one who runs on dry floor', () => {
    const w = setup([0.0]); // every roll would slip
    w.world.soak('aq', cannon, { x: 0, y: 0 }, { x: 7, y: 0 }, spec);
    let x = 1;
    for (let i = 0; i < 60; i++) {
      x += 2 * DT; // 2 m/s: walking
      w.moveTo(x, 0);
      w.world.update(DT, w.host);
    }
    expect(w.slips).toEqual([]);
    const dry = setup([0.0]);
    dry.world.soak('aq', cannon, { x: 0, y: 0 }, { x: 3, y: 0 }, spec);
    x = 5;
    for (let i = 0; i < 30; i++) {
      x += 6 * DT; // running, but past the wet part
      dry.moveTo(x, 0);
      dry.world.update(DT, dry.host);
    }
    expect(dry.slips).toEqual([]);
  });
});
