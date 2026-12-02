import { describe, expect, it } from 'vitest';
import { frontIntoWall, hasFront, orientAgainstWalls, wallRects } from '../../../src/arenas/furniture-rules';
import { HOUSE_FIGHT } from '../../../src/arenas/house-fight';
import { OFFICE } from '../../../src/data/arenas/office';

describe('furniture orientation rule', () => {
  it('the House has no fronted piece facing a wall', () => {
    expect(frontIntoWall(HOUSE_FIGHT.props, wallRects(HOUSE_FIGHT))).toEqual([]);
  });
  it('the Office has no fronted piece facing a wall', () => {
    expect(frontIntoWall(OFFICE.props, wallRects(OFFICE))).toEqual([]);
  });
  it('turns a nightstand against the south wall to face north, whatever it was given', () => {
    const walls = wallRects({ widthM: 10, heightM: 10, interiorWalls: [] });
    const p = {
      kind: 'cabinet',
      x: 5,
      y: 9.7,
      house: { kind: 'nightstand', colour: 1, id: 'a' },
      facing: 's',
    } as never;
    expect(frontIntoWall([p], walls).length).toBe(1);
    const [fixed] = orientAgainstWalls([p], walls);
    expect(fixed!.facing).toBe('n');
    expect(frontIntoWall([fixed!], walls)).toEqual([]);
    expect(hasFront(fixed!)).toBe(true);
  });
});
