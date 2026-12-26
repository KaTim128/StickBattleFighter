import { describe, expect, it } from 'vitest';
import { HOUSE_FIGHT } from '../../../src/arenas/house-fight';
import { buildNavGrid, isWalkable, walkableRegions } from '../../../src/arenas/navigation';
import { ARENA_LABELS, ARENA_SHOWN } from '../../../src/data/arenas/arena-flags';
import { CHAIN_CAGE } from '../../../src/data/arenas/chain-cage';
import { COLOSSEUM } from '../../../src/data/arenas/colosseum';
import { MENU_ARENAS } from '../../../src/data/arenas/menu-arenas';
import { OFFICE } from '../../../src/data/arenas/office';
import { RUINED_CITY } from '../../../src/data/arenas/ruined-city';
import { BRIDGE, COURTYARD, SHAOLIN_GARDEN as G, POND } from '../../../src/data/arenas/shaolin-garden';
import { TOKYO_STREETS } from '../../../src/data/arenas/tokyo-streets';
import { TUTORIAL_ZONE } from '../../../src/data/arenas/tutorial-zone';
import { AMBIENCES } from '../../../src/data/audio/ambiences';
import { GREYBOX_STICKMAN } from '../../../src/data/fighters/greybox-stickman';
import { footprint, kindOf } from '../../../src/data/objects/props';
import { ONLINE_ARENAS } from '../../../src/online/protocol';

const R = GREYBOX_STICKMAN.body.footRadiusM;
const boxes = G.props.map((p) => {
  const { w, d } = footprint(p);
  return { p, x0: p.x - w / 2, x1: p.x + w / 2, y0: p.y - d / 2, y1: p.y + d / 2 };
});

describe('Shaolin Training Garden (owner, 26/12/2026)', () => {
  it('can be picked alone and online, with its own garden sounds', () => {
    expect(MENU_ARENAS.some((a) => a.id === G.id && a.name === 'Shaolin Training Garden')).toBe(true);
    expect(ONLINE_ARENAS as readonly string[]).toContain(G.id);
    expect(ARENA_SHOWN[G.id]).toBe(1);
    expect(ARENA_LABELS[G.id]).toBe(G.name);
    expect(AMBIENCES[G.ambience!]).toBeDefined();
  });

  it('is the second biggest arena, after the Ruined City of Zombie Survival', () => {
    const area = (a: { widthM: number; heightM: number }) => a.widthM * a.heightM;
    expect(area(G)).toBeLessThan(area(RUINED_CITY));
    for (const a of [OFFICE, COLOSSEUM, TOKYO_STREETS, CHAIN_CAGE, HOUSE_FIGHT, TUTORIAL_ZONE])
      expect(area(G), a.name).toBeGreaterThan(area(a));
  });

  it('keeps the stone courtyard empty and flat, and everything inside the walls', () => {
    for (const b of boxes) {
      expect(b.x0 >= -1e-9 && b.y0 >= -1e-9 && b.x1 <= G.widthM && b.y1 <= G.heightM, b.p.kind).toBe(true);
      const inside = b.x1 > COURTYARD.x0 && b.x0 < COURTYARD.x1 && b.y1 > COURTYARD.y0 && b.y0 < COURTYARD.y1;
      expect(inside, `${b.p.kind} at ${b.p.x},${b.p.y}`).toBe(false);
    }
  });

  it('lets a fighter walk everywhere but the water, over the bridge too, with no pocket cut off', () => {
    const grid = buildNavGrid(G, R);
    const pockets = walkableRegions(grid).sizes.filter((n) => n * grid.cellM ** 2 >= 0.25);
    expect(pockets).toHaveLength(1);
    for (let x = BRIDGE.x0; x <= BRIDGE.x1; x += 0.5) expect(isWalkable(grid, x, 22.5), `bridge ${x}`).toBe(true);
    for (const s of [G.playerStart, G.dummyStart]) expect(isWalkable(grid, s.x, s.y)).toBe(true);
    // Nobody can stand in the drawn water: every walkable spot is outside its outline, give or take the stones round it.
    const wet = (x: number, y: number): boolean => {
      let inside = false;
      for (let i = 0, j = POND.length - 2; i < POND.length; j = i, i += 2) {
        const [xi, yi, xj, yj] = [POND[i]!, POND[i + 1]!, POND[j]!, POND[j + 1]!];
        if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
      }
      return inside;
    };
    for (let x = 0.5; x < 11; x += 0.5)
      for (let y = 11; y < 33; y += 0.5) {
        if (y > BRIDGE.y0 - 0.6 && y < BRIDGE.y1 + 0.6) continue;
        const deep = [-0.9, 0.9].every((d) => wet(x + d, y) && wet(x, y + d));
        if (deep) expect(isWalkable(grid, x, y), `${x},${y} is in the water`).toBe(false);
      }
  });

  it('stands its dummies, racks, posts and bags as solid things, and its water stops feet but not shots', () => {
    const count = (k: string) => G.props.filter((p) => p.kind === k).length;
    expect(count('wing-chun-dummy')).toBeGreaterThanOrEqual(1);
    expect(count('weapon-rack')).toBeGreaterThanOrEqual(2);
    expect(count('training-post')).toBeGreaterThanOrEqual(6);
    expect(count('hanging-bag')).toBeGreaterThanOrEqual(1);
    for (const p of G.props) expect(kindOf(p.kind).solid, p.kind).toBe(true);
  });
});
