import type { Container } from 'pixi.js';
import { describe, expect, it } from 'vitest';
import { HOUSE_FIGHT } from '../../../src/arenas/house-fight';
import { COLOSSEUM } from '../../../src/data/arenas/colosseum';
import { RUINED_CITY } from '../../../src/data/arenas/ruined-city';
import { SHAOLIN_GARDEN } from '../../../src/data/arenas/shaolin-garden';
import { TOKYO_STREETS } from '../../../src/data/arenas/tokyo-streets';
import { buildArenaView } from '../../../src/rendering/arena-view';

const ARENAS = { COLOSSEUM, HOUSE_FIGHT, RUINED_CITY, TOKYO_STREETS, SHAOLIN_GARDEN };
const under = (n: Container): Container[] => [n, ...n.children.flatMap((c) => under(c as Container))];

describe('scenery painted once (TD-423)', () => {
  it.each(Object.entries(ARENAS))(
    '%s: the floor and what stands behind the fight are painted, the fight is not',
    (_, arena) => {
      const view = buildArenaView(arena);
      const painted = new Set(view.still.flatMap((r) => r.nodes.flatMap(under)));
      expect(painted.size).toBeGreaterThan(0);
      // Marks and shadows are put on the floor all through a fight, and everything that fights or breaks is among the actors.
      for (const live of [view.floor, view.actors.container, ...under(view.actors.container)])
        expect(painted.has(live)).toBe(false);
      for (const { parent, nodes } of view.still) {
        const from = parent.getChildIndex(nodes[0]!);
        expect(parent.children.slice(from, from + nodes.length)).toEqual(nodes);
      }
      view.destroy();
    },
  );

  it('the Tokyo Streets signs and puddles keep moving', () => {
    const view = buildArenaView(TOKYO_STREETS);
    const painted = view.still.flatMap((r) => r.nodes.flatMap(under));
    const before = painted.map((n) => n.alpha);
    for (let i = 0; i < 300; i++) view.update?.(1 / 30);
    expect(painted.map((n) => n.alpha)).toEqual(before);
    view.destroy();
  });
});
