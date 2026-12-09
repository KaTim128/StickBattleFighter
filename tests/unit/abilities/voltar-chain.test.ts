import { describe, expect, it } from 'vitest';
import { type AbilityHost, AbilityWorld } from '../../../src/abilities/ability-world';
import { VOLTAR_KIT } from '../../../src/data/abilities/voltar';

/** Voltage Rush chains between enemies (plan B5.1): after each blow he streaks on to another enemy within the chain radius, and zigzags round a lone one. */
function arena(foes: { id: string; x: number; y: number }[]) {
  const me = { id: 'me', x: 0, y: 0, radiusM: 0.3, hittable: true };
  const all = foes.map((f) => ({ ...f, radiusM: 0.3, hittable: true }));
  const hits: string[] = [];
  const host: AbilityHost = {
    fighters: () => [me, ...all],
    hitFighter: (_c, t) => {
      hits.push(t);
      return true;
    },
    hitEnvironment: () => {},
    blocked: () => null,
    position: () => ({ x: me.x, y: me.y }),
    drive: (_id, v) => {
      me.x += (v?.x ?? 0) / 60;
      me.y += (v?.y ?? 0) / 60;
    },
    teleport: (_id, p) => {
      me.x = p.x;
      me.y = p.y;
      return p;
    },
    face: () => {},
    burnFighter: () => {},
    buff: () => {},
    emit: () => {},
  };
  const world = new AbilityWorld();
  const run = (s: number) => {
    for (let i = 0; i < Math.round(s * 60); i++) world.update(1 / 60, host);
  };
  return { me, hits, host, world, run };
}
const rush = VOLTAR_KIT.a3;

describe('Voltar Voltage Rush chain', () => {
  it('with one enemy it keeps zigzagging round that enemy for every blow', () => {
    const a = arena([{ id: 'A', x: 1.2, y: 0 }]);
    a.world.release('me', rush, { x: 1.2, y: 0 }, a.host);
    a.run(1.5);
    expect(a.hits.length).toBe(5);
    expect(new Set(a.hits)).toEqual(new Set(['A']));
  });

  it('with three enemies close together the blows are spread over all of them', () => {
    const a = arena([
      { id: 'A', x: 1.2, y: 0 },
      { id: 'B', x: 2.4, y: 1 },
      { id: 'C', x: 2.4, y: -1 },
    ]);
    a.world.release('me', rush, { x: 1.2, y: 0 }, a.host);
    a.run(1.5);
    expect(a.hits.length).toBeGreaterThanOrEqual(5);
    expect(new Set(a.hits)).toEqual(new Set(['A', 'B', 'C']));
    // A blow can also catch a bystander standing in line with it, but the work is shared: nobody takes most of them.
    for (const id of ['A', 'B', 'C']) expect(a.hits.filter((h) => h === id).length, id).toBeLessThanOrEqual(3);
  });

  it('an enemy beyond the chain radius is never chained to', () => {
    const d = rush.delivery;
    if (d.type !== 'assault' || d.zigzag?.chainRadiusM === undefined) throw new Error('assault with a chain');
    const a = arena([
      { id: 'A', x: 1.2, y: 0 },
      { id: 'FAR', x: 1.2 + d.zigzag.chainRadiusM + 2, y: 0 },
    ]);
    a.world.release('me', rush, { x: 1.2, y: 0 }, a.host);
    a.run(1.5);
    expect(a.hits).not.toContain('FAR');
    expect(a.hits.length).toBe(5);
  });
});
