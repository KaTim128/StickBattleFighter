/** A node with a known box: a Container holding nothing has empty bounds, so give it a measurable child. */
import { Container, Graphics } from 'pixi.js';
import { describe, expect, it } from 'vitest';
import { OCCLUDED_ALPHA, OcclusionFader } from '../../../src/rendering/occlusion-fader';
import { iso } from '../../../src/rendering/projection';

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
    const person = box(0, 0, 0.8, 1.8, 5);
    person.position.set(iso(10, 10).x, iso(10, 10).y); // the node stands where the viewer does, as in the game
    const body = { halfW: 0.5, heightM: 1.9, liftM: 0 };
    for (let i = 0; i < 30; i++) fader.update([{ node: person, depth: () => person.zIndex, at: viewer, body }], 0.05);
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

import {
  BODY_COVER,
  boxPoints,
  OcclusionFader as Fader,
  wallCoverage,
  wallHides,
  wallOutline,
} from '../../../src/rendering/occlusion-fader';

describe('wall fading from the real screen shape', () => {
  /** A 1.9 m stickman standing at (x, y) as drawn: a column of points from the feet up to the head (arms by the sides). */
  const figure = (x: number, y: number) => {
    const f = iso(x, y);
    const pts: { x: number; y: number }[] = [];
    for (let k = 0; k <= 30; k++) pts.push({ x: f.x, y: f.y - (1.9 * k) / 30 });
    for (let k = 0; k <= 8; k++) pts.push({ x: f.x - 0.12, y: f.y - 0.8 - (0.6 * k) / 8 }); // back arm
    for (let k = 0; k <= 8; k++) pts.push({ x: f.x + 0.12, y: f.y - 0.8 - (0.6 * k) / 8 }); // front arm
    return pts;
  };
  const hides = (r: { x0: number; y0: number; x1: number; y1: number }, h: number, x: number, y: number) =>
    wallHides(wallOutline(r, h), figure(x, y));
  const wall = { x0: 11, y0: 11, x1: 14, y1: 11.2 }; // an east-west wall, 2.6 m tall
  it('covers a person standing just behind it (north-west along the camera line)', () => {
    expect(hides(wall, 2.6, 12, 10)).toBe(true);
  });
  it('never covers a person in front of it, beside its end, or far behind it', () => {
    expect(hides(wall, 2.6, 12, 13)).toBe(false); // in front (south)
    expect(hides(wall, 2.6, 18, 10)).toBe(false); // beside the end of the wall on screen
    expect(hides(wall, 2.6, 6, 6)).toBe(false); // far behind: above its top edge on screen
  });
  it('a lower wall covers over a shorter reach', () => {
    const w = { x0: 14, y0: 14, x1: 17, y1: 14.2 };
    expect(hides(w, 2.6, 12, 12)).toBe(true);
    expect(hides(w, 1, 12, 12)).toBe(false);
  });
  it('turns off the moment the person steps out from behind it', () => {
    const steps: boolean[] = [];
    for (let x = 11; x <= 22; x += 1) steps.push(hides(wall, 2.6, x, 10));
    expect(steps[0]).toBe(true);
    expect(steps[steps.length - 1]).toBe(false);
    // Covered, then clear: once off it never comes back as they keep walking away.
    const firstClear = steps.indexOf(false);
    expect(steps.slice(firstClear).every((c) => !c)).toBe(true);
  });

  /**
   * Owner, 18/12/2026: a stickman on the far (north or west) side of a wall, in plain view, still made the wall fade. The fader tested the wall against a
   * box round the figure: a wall covering only the box's empty corner beside the figure counted as hiding it.
   */
  it('stays solid when the wall covers only empty space beside the drawn figure, and fades once it covers the body', () => {
    const outline = wallOutline(wall, 2.6);
    // Walk west, behind the wall, from past its east end: find a spot where the wall covers a real share of the old body box but none of the figure.
    let found = false;
    for (let x = 16; x >= 12 && !found; x -= 0.02) {
      const f = iso(x, 10.4);
      const box = { minX: f.x - 0.425, maxX: f.x + 0.425, minY: f.y - 1.9 * 0.95, maxY: f.y };
      if (wallCoverage(outline, boxPoints(box)) >= 0.05 && wallCoverage(outline, figure(x, 10.4)) === 0) found = true;
    }
    expect(found, 'such a spot exists: the box test would have faded the wall there').toBe(true);
    // In the fader itself: the figure in plain view keeps the wall solid; once the wall covers its body the wall fades.
    const run = (x: number): number => {
      const fader = new Fader();
      const node = new Container();
      node.zIndex = 50; // drawn in front of the person
      fader.add(node, undefined, wall, undefined, 2.6);
      const person = new Container();
      const f = iso(x, 10.4);
      person.position.set(f.x, f.y);
      for (let i = 0; i < 30; i++)
        fader.update([{ node: person, depth: () => 1, at: { x, y: 10.4 }, points: figure(x, 10.4) }], 1 / 60);
      return node.alpha;
    };
    let clearX = 16;
    for (let x = 16; x >= 12; x -= 0.02) {
      const f = iso(x, 10.4);
      const box = { minX: f.x - 0.425, maxX: f.x + 0.425, minY: f.y - 1.9 * 0.95, maxY: f.y };
      if (wallCoverage(outline, boxPoints(box)) >= 0.05 && wallCoverage(outline, figure(x, 10.4)) === 0) {
        clearX = x;
        break;
      }
    }
    expect(run(clearX)).toBe(1);
    expect(run(12.5)).toBeLessThan(0.99);
  });

  it('only the tips of the feet under the top edge of the wall are not enough; the legs and more are', () => {
    const outline = wallOutline(wall, 2.6);
    // Back away from the wall along the camera line: the wall covers less and less of the figure, from the whole body down to just the feet.
    const shares: number[] = [];
    for (let d = 0; d <= 6; d += 0.05) shares.push(wallCoverage(outline, figure(12.5 - d, 10.6 - d)));
    const feetOnly = shares.find((c) => c > 0 && c < BODY_COVER);
    expect(feetOnly, 'a spot where the wall covers only the feet').toBeDefined();
    expect(shares[0]).toBeGreaterThan(0.5);
    // The rule is the share: feet alone stay solid, the body fades.
    expect((feetOnly ?? 0) >= BODY_COVER).toBe(false);
    expect(wallHides(outline, figure(12.5, 10.6))).toBe(true);
  });

  /** Owner, 17/12/2026: walls faded for people who were not behind them, because flames, glows and beams drawn on a figure widened its box. */
  it('a wall is judged by its real shape: effects drawn round the figure and big drawn boxes never make it fade, the body behind it does', () => {
    const at = { x: 10, y: 10 };
    const person = new Container();
    person.addChild(new Graphics().rect(-0.4, -1.8, 0.8, 1.8).fill(0xffffff)); // the body
    person.addChild(new Graphics().rect(-300, -300, 600, 300).fill(0xff8800)); // a huge glow
    person.position.set(iso(10, 10).x, iso(10, 10).y);
    person.zIndex = 5;
    const body = { halfW: 0.5, heightM: 1.9, liftM: 0 };
    const run = (rect: { x0: number; y0: number; x1: number; y1: number }): number => {
      const fader = new OcclusionFader();
      const wall = box(-300, -300, 600, 300, 10); // its drawn box covers everything
      fader.add(wall, undefined, rect);
      for (let i = 0; i < 20; i++) fader.update([{ node: person, depth: () => 5, at, body }], 0.05);
      return wall.alpha;
    };
    expect(run({ x0: 4, y0: 14, x1: 5, y1: 15 })).toBe(1); // nowhere near the camera line to him
    expect(run({ x0: 10.5, y0: 10.5, x1: 11, y1: 11 })).toBeCloseTo(OCCLUDED_ALPHA, 2); // really in front of him
  });
});

/** 4 vs 4 performance (18/12/2026): sampling a drawn figure walks every bone, so the fader asks for it only when a wall section in front needs it. */
describe('drawn body points on demand', () => {
  it('never samples the figure when no wall is in front of it, and samples it when one is', () => {
    const at = { x: 10, y: 10 };
    const person = new Container();
    person.addChild(new Graphics().rect(-0.4, -1.8, 0.8, 1.8).fill(0xffffff));
    person.position.set(iso(10, 10).x, iso(10, 10).y);
    const body = { halfW: 0.5, heightM: 1.9, liftM: 0 };
    const run = (rect: { x0: number; y0: number; x1: number; y1: number }): number => {
      let asked = 0;
      const pointsOf = () => {
        asked++;
        const f = iso(10, 10);
        return Array.from({ length: 20 }, (_, k) => ({ x: f.x, y: f.y - (1.9 * k) / 19 }));
      };
      const fader = new OcclusionFader();
      fader.add(box(-300, -300, 600, 300, 10), undefined, rect);
      for (let i = 0; i < 10; i++) fader.update([{ node: person, depth: () => 5, at, body, pointsOf }], 0.05);
      return asked;
    };
    expect(run({ x0: 4, y0: 9, x1: 16, y1: 9.3 })).toBe(0); // a wall north of him: behind
    expect(run({ x0: 10.5, y0: 10.5, x1: 11, y1: 11 })).toBeGreaterThan(0); // in front of him
  });
});

describe('platforms and furniture fade only on real visual obstruction (owner, 20/12/2026)', () => {
  const rect = { x0: 10, y0: 10, x1: 14, y1: 12 };
  const settle = (
    fader: OcclusionFader,
    v: Container,
    at: { x: number; y: number },
    floorM: number,
    pts: { x: number; y: number }[],
  ) => {
    for (let i = 0; i < 30; i++) fader.update([{ node: v, depth: () => v.zIndex, at, floorM, points: pts }], 0.05);
  };

  it('a fighter standing on a platform never makes it transparent', () => {
    const fader = new OcclusionFader();
    const slab = box(0, 0, 10, 10, 20);
    fader.add(slab, undefined, undefined, { rect, topM: 0.7 });
    const fighter = box(0, 0, 1, 2, 5);
    // On top of it: inside its footprint, floor at its top, drawn over its top face.
    settle(fader, fighter, { x: 12, y: 11 }, 0.7, [{ x: 5, y: 3 }]);
    expect(slab.alpha).toBe(1);
    // Beside it with the body clear of its outline: still solid.
    settle(fader, fighter, { x: 9, y: 11 }, 0, [{ x: 500, y: 500 }]);
    expect(slab.alpha).toBe(1);
  });

  it('fades when its drawn outline covers the fighter standing behind it, and returns when they walk clear', () => {
    const fader = new OcclusionFader();
    const slab = box(0, 0, 10, 10, 20);
    fader.add(slab, undefined, undefined, { rect: { x0: 10, y0: 10, x1: 14, y1: 12 }, topM: 2 });
    const fighter = box(0, 0, 1, 2, 5);
    // A fighter one metre north-west of the slab, drawn straight under its raised face.
    const behind = { x: 9.5, y: 9.5 };
    settle(fader, fighter, behind, 0, [iso(12, 11, 1)]);
    expect(slab.alpha).toBeCloseTo(OCCLUDED_ALPHA, 2);
    settle(fader, fighter, behind, 0, [{ x: 500, y: 500 }]);
    expect(slab.alpha).toBe(1);
  });

  /** Owner, 21/12/2026: a car held overhead hid every fighter beside the carrier. It stays solid for its carrier only. */
  it('a carried prop fades for another fighter it covers, but never for its own carrier', () => {
    const fader = new OcclusionFader();
    const car = box(0, 0, 6, 4, 10);
    const carrier = box(2, 1, 1, 2, 5);
    const bystander = box(3, 1, 1, 2, 5);
    fader.add(car);
    fader.setCarried(car, carrier);
    const views = [
      { node: carrier, depth: () => carrier.zIndex },
      { node: bystander, depth: () => bystander.zIndex },
    ];
    for (let i = 0; i < 30; i++) fader.update(views, 0.05);
    expect(car.alpha).toBeCloseTo(OCCLUDED_ALPHA, 2);
    fader.update([views[0]!], 0.05);
    for (let i = 0; i < 30; i++) fader.update([views[0]!], 0.05);
    expect(car.alpha).toBe(1);
  });
});
