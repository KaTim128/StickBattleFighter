import type { Container, Sprite } from 'pixi.js';
import { describe, expect, it } from 'vitest';
import { HOUSE_FIGHT } from '../../../src/arenas/house-fight';
import { CHAIN_CAGE } from '../../../src/data/arenas/chain-cage';
import { COLOSSEUM } from '../../../src/data/arenas/colosseum';
import { OFFICE } from '../../../src/data/arenas/office';
import { RUINED_CITY } from '../../../src/data/arenas/ruined-city';
import { SHAOLIN_GARDEN } from '../../../src/data/arenas/shaolin-garden';
import { TOKYO_ROAD_NORTH_M, TOKYO_STREETS } from '../../../src/data/arenas/tokyo-streets';
import { TUTORIAL_ZONE } from '../../../src/data/arenas/tutorial-zone';
import { buildArenaView } from '../../../src/rendering/arena-view';
import { LOOKS } from '../../../src/rendering/cage-crowd-art';
import { buildCage } from '../../../src/rendering/cage-view';
import { buildFloorLight } from '../../../src/rendering/floor-light';
import { iso } from '../../../src/rendering/projection';
import { BackWallDepth } from '../../../src/rendering/wall-occlusion';

const ARENAS = {
  OFFICE,
  COLOSSEUM,
  HOUSE_FIGHT,
  RUINED_CITY,
  TOKYO_STREETS,
  CHAIN_CAGE,
  TUTORIAL_ZONE,
  SHAOLIN_GARDEN,
};
const bright = (c: number): number => ((c >> 16) & 255) * 0.3 + ((c >> 8) & 255) * 0.59 + (c & 255) * 0.11;

/** Owner, 25/12/2026 (TD-418): every arena has its own light, glow and texture, and Tokyo is not too dark. */
describe('arena light', () => {
  it.each(Object.entries(ARENAS))('%s has light of its own, inside its walls', (_, arena) => {
    const light = arena.look.light!;
    expect(light.pools.length).toBeGreaterThan(0);
    for (const p of light.pools) for (const at of p.at) expect(at > 0 && at < 1).toBe(true);
    // The middle of the view is never darker than it is painted; the far corners keep most of their light.
    expect(Math.min(...light.key)).toBeGreaterThan(0.9);
    expect(Math.min(...light.edge)).toBeGreaterThan(0.6);
    const { minX, minY, maxX, maxY } = buildFloorLight(arena).getLocalBounds();
    expect(Math.min(minX, minY)).toBeGreaterThan(-0.01);
    expect(maxX).toBeLessThan(arena.widthM + 0.01);
    expect(maxY).toBeLessThan(arena.heightM + 0.01);
  });

  it('no two arenas share a light', () => {
    const looks = Object.values(ARENAS).map((a) => JSON.stringify([a.look.light!.glow, a.look.light!.key]));
    expect(new Set(looks).size).toBe(looks.length);
  });

  it("Tokyo's road is light enough to see a dark fighter on", () => {
    const road = TOKYO_STREETS.floorZones!.find((z) => z.y0 === TOKYO_ROAD_NORTH_M)!;
    expect(bright(road.floor)).toBeGreaterThan(50);
  });
});

describe("the Chain Cage's crowd", () => {
  it('wears nothing but greys, darker than the fighters (owner, 25/12/2026)', () => {
    for (const look of LOOKS)
      for (const c of [look.skin, look.top, look.legs]) {
        const parts = [16, 8, 0].map((s) => (c >> s) & 255);
        expect(Math.max(...parts) - Math.min(...parts)).toBeLessThan(10);
        expect(Math.max(...parts)).toBeLessThan(0x80);
      }
  });

  it('is made of sprites that share one sheet, each an arm behind the body and an arm in front', () => {
    const cage = buildCage(CHAIN_CAGE);
    const people: Container[] = [];
    const walk = (c: Container): void => {
      if (c.label?.startsWith('spectator-')) people.push(c);
      else for (const k of c.children) walk(k as Container);
    };
    walk(cage.back);
    walk(cage.front);
    expect(people.length).toBeGreaterThan(150);
    expect(people.every((p) => p.children.length === 3 && p.children.every((k) => 'texture' in (k as Sprite)))).toBe(
      true,
    );
    const before = people.map((p) => p.children[2]!.rotation);
    cage.update(0.4, 1);
    expect(people.some((p, i) => p.children[2]!.rotation !== before[i])).toBe(true);
    cage.destroy();
  });
});

describe('wall corners (owner, 25/12/2026)', () => {
  it('a corner whose wall runs on toward the camera stays joined wherever people stand before it', () => {
    // The corner the owner reported. The House has had another plan since 26/12/2026, so its two walls are set up here as they stood.
    const wall = { heightM: 2.5, colour: 0xf8f3ea };
    const view = buildArenaView({
      ...HOUSE_FIGHT,
      props: [],
      doors: [],
      wallArt: [],
      interiorWalls: [
        { x0: 0, y0: 15.4, x1: 7, y1: 15.6, ...wall },
        { x0: 8.2, y0: 15.4, x1: 9.7, y1: 15.6, ...wall },
        { x0: 9.5, y0: 15.4, x1: 9.7, y1: 22, ...wall },
      ],
    });
    const pieces = view.occluders.flatMap((node, i) => {
      const rect = view.occluderRects[i];
      return rect ? [{ node, rect }] : [];
    });
    const has = (r: (typeof pieces)[number]['rect'], x: number, y: number) =>
      x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1;
    // The tip of the wall along the room, and the first piece of the one that runs on from it toward the camera.
    const corner = pieces.filter((p) => has(p.rect, 9.65, 15.55));
    const along = corner.find((p) => p.rect.x1 - p.rect.x0 > p.rect.y1 - p.rect.y0)!;
    const toward = corner.find((p) => p.rect.x1 - p.rect.x0 < p.rect.y1 - p.rect.y0)!;
    const depth = new BackWallDepth();
    for (const [x, y] of [
      [12, 13.5],
      [10.2, 14.9],
      [10.3, 15.5],
      [11, 18],
      [16, 9],
    ] as const) {
      const z = iso(x, y).y;
      depth.apply(view.actors, pieces, [{ x, y, z }]);
      view.actors.update();
      expect(toward.node.zIndex, `${x}, ${y}`).toBeGreaterThan(along.node.zIndex);
    }
  });
});
