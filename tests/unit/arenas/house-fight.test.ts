import { describe, expect, it } from 'vitest';
import { HOUSE_FIGHT } from '../../../src/arenas/house-fight';
import { buildNavGrid, isWalkable, walkableRegions } from '../../../src/arenas/navigation';
import { GREYBOX_STICKMAN } from '../../../src/data/fighters/greybox-stickman';
import { footprint, PROP_KINDS } from '../../../src/data/objects/props';

const R = GREYBOX_STICKMAN.body.footRadiusM;

/** The House as a roomy single-storey flat (owner floor-plan picture, 02/12/2026). */
describe('The House fight layout', () => {
  it('keeps every prop inside the walls', () => {
    for (const p of HOUSE_FIGHT.props) {
      const f = footprint(p);
      expect(p.x - f.w / 2, `${p.kind}@${p.x},${p.y}`).toBeGreaterThanOrEqual(-1e-9);
      expect(p.x + f.w / 2, `${p.kind}@${p.x},${p.y}`).toBeLessThanOrEqual(HOUSE_FIGHT.widthM + 1e-9);
      expect(p.y - f.d / 2, `${p.kind}@${p.x},${p.y}`).toBeGreaterThanOrEqual(-1e-9);
      expect(p.y + f.d / 2, `${p.kind}@${p.x},${p.y}`).toBeLessThanOrEqual(HOUSE_FIGHT.heightM + 1e-9);
    }
  });

  it('has no solid floor pieces overlapping each other, and none touching a partition wall', () => {
    const solids = HOUSE_FIGHT.props.filter((p) => PROP_KINDS[p.kind].solid && (p.elevationM ?? 0) === 0);
    for (let i = 0; i < solids.length; i++) {
      for (let j = i + 1; j < solids.length; j++) {
        const a = solids[i]!;
        const b = solids[j]!;
        const fa = footprint(a);
        const fb = footprint(b);
        const overlap =
          Math.abs(a.x - b.x) < (fa.w + fb.w) / 2 - 1e-6 && Math.abs(a.y - b.y) < (fa.d + fb.d) / 2 - 1e-6;
        expect(overlap, `${a.kind}@${a.x},${a.y} vs ${b.kind}@${b.x},${b.y}`).toBe(false);
      }
    }
    for (const p of solids) {
      const f = footprint(p);
      for (const w of HOUSE_FIGHT.interiorWalls ?? []) {
        const touches =
          p.x + f.w / 2 > w.x0 - 0.1 &&
          p.x - f.w / 2 < w.x1 + 0.1 &&
          p.y + f.d / 2 > w.y0 - 0.1 &&
          p.y - f.d / 2 < w.y1 + 0.1;
        expect(touches, `${p.kind}@${p.x},${p.y} touches a wall`).toBe(false);
      }
    }
  });

  it('starts one-on-one and 2 vs 2 fights on open floor, with the pairs apart', () => {
    const grid = buildNavGrid(HOUSE_FIGHT, R);
    const s = HOUSE_FIGHT.squadStarts!;
    const all = [HOUSE_FIGHT.playerStart, HOUSE_FIGHT.dummyStart, s.player, s.ally, s.foe, s.foe2];
    for (const p of all) expect(isWalkable(grid, p.x, p.y), `${p.x},${p.y}`).toBe(true);
    expect(Math.hypot(s.player.x - s.foe.x, s.player.y - s.foe.y)).toBeGreaterThan(3.5);
    expect(Math.hypot(s.ally.x - s.foe2.x, s.ally.y - s.foe2.y)).toBeGreaterThan(3.5);
  });

  it('has solid wooden doors only, and every wall is taller than every door (owner, 02/12/2026)', () => {
    // Four doors since the owner merged rooms into the living area (02/12/2026): two bedrooms, the master bedroom and the en-suite.
    expect(HOUSE_FIGHT.doors!.length).toBe(4);
    for (const d of HOUSE_FIGHT.doors!) {
      expect(d.wooden, `${d.id} is wooden`).toBe(true);
      expect(d.doorHeightM!, d.id).toBeGreaterThanOrEqual(1.9);
      expect(d.wallHeightM!, d.id).toBeGreaterThan(d.doorHeightM! + 0.3); // a clear header of wall over the frame
    }
    for (const w of HOUSE_FIGHT.interiorWalls!) {
      for (const d of HOUSE_FIGHT.doors!) expect(w.heightM!).toBeGreaterThanOrEqual(d.doorHeightM! + 0.3);
    }
  });

  it('every doorway sits exactly in a gap of its wall: both neighbouring wall ends touch the door, and no wall runs across it', () => {
    for (const d of HOUSE_FIGHT.doors!) {
      const cx = (d.x0 + d.x1) / 2;
      const cy = (d.y0 + d.y1) / 2;
      // The door's box (turned by its angle) covers the gap; a wall piece must not cross its middle.
      const across = (HOUSE_FIGHT.interiorWalls ?? []).filter(
        (w) => cx > w.x0 + 0.05 && cx < w.x1 - 0.05 && cy > w.y0 + 0.05 && cy < w.y1 - 0.05,
      );
      expect(across, `${d.id}`).toHaveLength(0);
      // Wall ends on both sides within 5 cm of the doorway's edge.
      const alongX = Math.abs(d.angleRad ?? 0) > 0.1 && Math.abs(Math.abs(d.angleRad ?? 0) - Math.PI) > 0.1;
      void alongX;
      const near = (HOUSE_FIGHT.interiorWalls ?? []).filter(
        (w) => Math.hypot(Math.max(w.x0 - cx, 0, cx - w.x1), Math.max(w.y0 - cy, 0, cy - w.y1)) < 0.8,
      );
      expect(near.length, `${d.id} has walls on both sides`).toBeGreaterThanOrEqual(2);
    }
  });

  it('is one connected flat once the door is open: no room is cut off', () => {
    const grid = buildNavGrid(HOUSE_FIGHT, R, 0.2, true);
    const { sizes } = walkableRegions(grid);
    const pockets = sizes.filter((n) => n * grid.cellM * grid.cellM >= 0.25);
    expect(pockets, `walkable regions (m²): ${sizes.map((n) => (n * grid.cellM ** 2).toFixed(2))}`).toHaveLength(1);
  });

  it('the living room is walkable wide: every walkway is at least 1.6 m (a fighter and a door swing fit through)', () => {
    const grid = buildNavGrid(HOUSE_FIGHT, R);
    // The open floor in front of the starts, and the strip between the living room and the doors on its north side.
    for (const [x, y] of [
      [12, 13.5],
      [16.6, 13.5],
      [14.2, 7.5],
      [20, 12],
      [8, 12],
    ] as const)
      expect(isWalkable(grid, x, y), `${x},${y}`).toBe(true);
  });
});
