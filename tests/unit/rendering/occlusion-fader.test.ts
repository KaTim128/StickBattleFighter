/** A node with a known box: a Container holding nothing has empty bounds, so give it a measurable child. */
import { Container, Graphics } from 'pixi.js';
import { describe, expect, it } from 'vitest';
import { OCCLUDED_ALPHA, OcclusionFader } from '../../../src/rendering/occlusion-fader';

function box(x: number, y: number, w: number, h: number, z: number): Container {
  const c = new Container();
  c.addChild(new Graphics().rect(0, 0, w, h).fill(0xffffff));
  c.position.set(x, y);
  c.zIndex = z;
  return c;
}

describe('occlusion fader', () => {
  it('fades a thing in front of the viewer that overlaps it, and brings it back', () => {
    const fader = new OcclusionFader();
    const wall = box(0, 0, 4, 4, 10);
    const person = box(1, 1, 1, 2, 5);
    fader.add(wall);
    for (let i = 0; i < 30; i++) fader.update([{ node: person, depth: () => person.zIndex }], 0.05);
    expect(wall.alpha).toBeCloseTo(OCCLUDED_ALPHA, 2);
    person.position.set(50, 50);
    for (let i = 0; i < 30; i++) fader.update([{ node: person, depth: () => person.zIndex }], 0.05);
    expect(wall.alpha).toBe(1);
  });

  it('never fades something behind the viewer', () => {
    const fader = new OcclusionFader();
    const wall = box(0, 0, 4, 4, 1);
    const person = box(1, 1, 1, 2, 5);
    fader.add(wall);
    for (let i = 0; i < 30; i++) fader.update([{ node: person, depth: () => person.zIndex }], 0.05);
    expect(wall.alpha).toBe(1);
  });

  /** Owner, 20/11/2026: the back walls (north and west) never turn transparent; only walls in front of the viewer do. */
  it('a wall behind the viewer in the world never fades, even if its depth key and its box say it covers him', () => {
    const viewer = { x: 10, y: 10 };
    const north = { x0: 4, y0: 9, x1: 16, y1: 9.3 }; // an east-west wall north of him
    const west = { x0: 9, y0: 4, x1: 9.3, y1: 16 }; // a north-south wall west of him
    const south = { x0: 4, y0: 11, x1: 16, y1: 11.3 }; // an east-west wall south of him
    const east = { x0: 11, y0: 4, x1: 11.3, y1: 16 }; // a north-south wall east of him
    const fader = new OcclusionFader();
    const walls = [north, west, south, east].map((rect) => {
      const node = box(0, 0, 4, 4, 10); // every one overlaps and sorts in front on screen
      fader.add(node, undefined, rect);
      return node;
    });
    const person = box(1, 1, 1, 2, 5);
    for (let i = 0; i < 30; i++) fader.update([{ node: person, depth: () => person.zIndex, at: viewer }], 0.05);
    expect(walls[0]!.alpha).toBe(1);
    expect(walls[1]!.alpha).toBe(1);
    expect(walls[2]!.alpha).toBeCloseTo(OCCLUDED_ALPHA, 2);
    expect(walls[3]!.alpha).toBeCloseTo(OCCLUDED_ALPHA, 2);
  });

  it('the house setting fades further, and just before the person is covered', () => {
    const fader = new OcclusionFader({ occludedAlpha: 0.14, grow: 0.5 });
    const wall = box(2, 0, 4, 4, 10);
    const person = box(1, 1, 0.8, 2, 5); // ends 0.2 m short of the wall on screen
    fader.add(wall);
    for (let i = 0; i < 30; i++) fader.update([{ node: person, depth: () => person.zIndex }], 0.05);
    expect(wall.alpha).toBeCloseTo(0.14, 2);
    const plain = new OcclusionFader();
    const wall2 = box(2, 0, 4, 4, 10);
    plain.add(wall2);
    for (let i = 0; i < 30; i++) plain.update([{ node: person, depth: () => person.zIndex }], 0.05);
    expect(wall2.alpha).toBe(1);
  });
});

describe('forced fading', () => {
  it('makes the chosen nodes see-through even with nothing behind them, and restores them', () => {
    const fader = new OcclusionFader({ occludedAlpha: 0.14 });
    const wall = box(0, 0, 4, 4, 10);
    const person = box(50, 50, 1, 2, 5);
    fader.add(wall);
    fader.setForced(new Set([wall]));
    for (let i = 0; i < 30; i++) fader.update([{ node: person, depth: () => person.zIndex }], 0.05);
    expect(wall.alpha).toBeCloseTo(0.14, 2);
    fader.setForced(new Set());
    for (let i = 0; i < 30; i++) fader.update([{ node: person, depth: () => person.zIndex }], 0.05);
    expect(wall.alpha).toBe(1);
  });
});

describe('furniture occlusion (master spec 7.1)', () => {
  const shelf = { rect: { x0: 10, y0: 10, x1: 12, y1: 10.5 }, topM: 2 };
  it('fades only when the shelf stands in front of the fighter along the camera line', async () => {
    const { furnitureHides } = await import('../../../src/rendering/occlusion-fader');
    expect(furnitureHides(shelf, { x: 9.5, y: 9 }, 0)).toBe(true); // north-west of it: the shelf is between him and the camera
    expect(furnitureHides(shelf, { x: 11, y: 12 }, 0)).toBe(false); // in front of the shelf, south of it: it is behind him
    expect(furnitureHides(shelf, { x: 14, y: 10.2 }, 0)).toBe(false); // beside it, to the east
    expect(furnitureHides(shelf, { x: 6, y: 10.2 }, 0)).toBe(false); // beside it, to the west
  });
  it('never fades when the fighter stands on top of it', async () => {
    const { furnitureHides } = await import('../../../src/rendering/occlusion-fader');
    expect(furnitureHides(shelf, { x: 11, y: 10.2 }, 2)).toBe(false);
    expect(furnitureHides(shelf, { x: 10.5, y: 9.6 }, 0)).toBe(true);
  });
});

import { WALL_REACH_M, wallHides, wallReachM } from '../../../src/rendering/occlusion-fader';

describe('wallHides (a wall only fades for someone it really stands in front of)', () => {
  const at = { x: 10, y: 10 };
  it('a wall on the camera line south-east of the person can hide them', () => {
    expect(wallHides({ x0: 11, y0: 11, x1: 14, y1: 11.2 }, at)).toBe(true); // an east-west wall crossing the diagonal
    expect(wallHides({ x0: 12, y0: 9, x1: 12.2, y1: 13 }, at)).toBe(true); // a north-south wall crossing it
  });
  it('a long wall whose box covers them but whose line does not cross theirs never fades', () => {
    // A long east-west wall far to the south-west of the person's diagonal, and one far to the north-east.
    expect(wallHides({ x0: -20, y0: 12, x1: 9, y1: 12.2 }, at)).toBe(false);
    expect(wallHides({ x0: 14, y0: 9, x1: 40, y1: 9.2 }, at)).toBe(false);
  });
  it('a wall too far back along the diagonal is too low to hide them', () => {
    expect(wallHides({ x0: 10 + WALL_REACH_M + 3, y0: 10 + WALL_REACH_M + 3, x1: 20, y1: 20.2 }, at)).toBe(false);
  });
  it('a lower wall hides people over a shorter reach: a 2.2 m wall cannot cover someone 4 m behind it', () => {
    const wall = { x0: 14, y0: 14, x1: 17, y1: 14.2 }; // its nearest point is 4 m along the camera line (3.55 m after the body's half width)
    expect(wallHides(wall, at, wallReachM(2.6))).toBe(true);
    expect(wallHides(wall, at, wallReachM(2.2))).toBe(false);
    expect(wallReachM(2.2)).toBeCloseTo(3.11, 2);
  });

  /** Owner, 17/12/2026: walls faded for people who were not behind them, because flames, glows and beams drawn on a figure widened its box. */
  it('with the body given, an effect drawn round the figure does not make a wall fade; the body itself still does', () => {
    const at = { x: 10, y: 10 };
    const wallRect = { x0: 10.5, y0: 10.5, x1: 11, y1: 11 }; // south-east of him, in reach
    const person = new Container();
    person.addChild(new Graphics().rect(-0.4, -1.8, 0.8, 1.8).fill(0xffffff)); // the body
    person.addChild(new Graphics().rect(-300, -300, 600, 300).fill(0xff8800)); // a huge glow
    person.zIndex = 5;
    const body = { halfW: 0.5, heightM: 1.9, liftM: 0 };
    const clear = (): { wall: Container; fader: OcclusionFader } => {
      const fader = new OcclusionFader();
      const wall = box(100, -100, 60, 100, 10); // beside him on screen: only the glow reaches it
      fader.add(wall, undefined, wallRect);
      return { wall, fader };
    };
    const drawn = clear();
    for (let i = 0; i < 20; i++) drawn.fader.update([{ node: person, depth: () => 5, at }], 0.05);
    expect(drawn.wall.alpha).toBeCloseTo(OCCLUDED_ALPHA, 2); // the old behaviour: the glow counted as body
    const tight = clear();
    for (let i = 0; i < 20; i++) tight.fader.update([{ node: person, depth: () => 5, at, body }], 0.05);
    expect(tight.wall.alpha).toBe(1);
    // The same body really behind a wall still fades it.
    const fader = new OcclusionFader();
    const cover = box(-30, -120, 60, 130, 10);
    fader.add(cover, undefined, wallRect);
    for (let i = 0; i < 20; i++) fader.update([{ node: person, depth: () => 5, at, body }], 0.05);
    expect(cover.alpha).toBeCloseTo(OCCLUDED_ALPHA, 2);
  });
});
