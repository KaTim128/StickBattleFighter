import { Container } from 'pixi.js';
import { describe, expect, it } from 'vitest';
import type { Cloud } from '../../../src/abilities/ability-world';
import { VEXORIS_KIT } from '../../../src/data/abilities/vexoris';
import { iso } from '../../../src/rendering/projection';
import { AbilityVfx } from '../../../src/vfx/ability-vfx';

const mine = (x: number, y: number): Cloud =>
  ({
    casterId: 'v',
    def: VEXORIS_KIT.a3,
    x,
    y,
    radiusM: 2,
    lifeS: 5,
    armS: 0.9,
    ageS: 0,
    hit: new Set(),
    dwellS: new Map(),
    outS: new Map(),
    mine: { triggerRadiusM: 0.7, waitS: 40, maxPerCaster: 2, dormantS: 1 },
  }) as unknown as Cloud;

/** B5.7: the raised plate of a landmine sorts among the fighters, so someone standing in front of it is not drawn under it. */
describe('landmine depth', () => {
  it("draws the raised parts in its own layer in the fighters' depth sort, at the mine's depth", () => {
    const vfx = new AbilityVfx();
    const floor = new Container();
    const world = new Container();
    const actors = new Container();
    world.addChild(actors);
    vfx.attach(floor, world, actors);
    const before = actors.children.length;
    vfx.update(1 / 60, {
      impacts: [],
      dust: [],
      projectiles: [],
      zones: [],
      fx: [],
      burning: [],
      telegraphs: [],
      clouds: [mine(10, 8), mine(12, 14)],
    } as never);
    const layers = actors.children.slice(before);
    expect(layers).toHaveLength(2);
    expect(layers.map((l) => l.zIndex)).toEqual([iso(10, 8, 0).y, iso(12, 14, 0).y]);
    // Nothing of the plate is left in the air layer above everyone.
    expect(vfx.air.bounds.width).toBe(0);
    // A fighter standing in front (greater depth) sorts above the mine behind it.
    expect(iso(10, 9, 0).y).toBeGreaterThan(layers[0]!.zIndex);
  });
});
