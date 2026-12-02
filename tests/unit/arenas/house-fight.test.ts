import { describe, expect, it } from 'vitest';
import { HOUSE_FIGHT } from '../../../src/arenas/house-fight';
import { buildNavGrid, isWalkable, walkableRegions } from '../../../src/arenas/navigation';
import { GREYBOX_STICKMAN } from '../../../src/data/fighters/greybox-stickman';
import { footprint, PROP_KINDS } from '../../../src/data/objects/props';

const R = GREYBOX_STICKMAN.body.footRadiusM;

/** The House of Nightmare as a cut-away flat (owner image, 01/12/2026). */
describe('House of Nightmare fight layout', () => {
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
        const overlap = Math.abs(a.x - b.x) < (fa.w + fb.w) / 2 - 1e-6 && Math.abs(a.y - b.y) < (fa.d + fb.d) / 2 - 1e-6;
        expect(overlap, `${a.kind}@${a.x},${a.y} vs ${b.kind}@${b.x},${b.y}`).toBe(false);
      }
    }
    for (const p of solids) {
      const f = footprint(p);
      for (const w of HOUSE_FIGHT.interiorWalls ?? []) {
        const touches = p.x + f.w / 2 > w.x0 - 0.1 && p.x - f.w / 2 < w.x1 + 0.1 && p.y + f.d / 2 > w.y0 - 0.1 && p.y - f.d / 2 < w.y1 + 0.1;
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

  it('is one connected flat once the door is open: no room is cut off', () => {
    const grid = buildNavGrid(HOUSE_FIGHT, R, 0.2, true);
    const { sizes } = walkableRegions(grid);
    const pockets = sizes.filter((n) => n * grid.cellM * grid.cellM >= 0.25);
    expect(pockets, `walkable regions (m²): ${sizes.map((n) => (n * grid.cellM ** 2).toFixed(2))}`).toHaveLength(1);
  });

  it('the bedroom is reachable through its open archway even with the door shut', () => {
    const grid = buildNavGrid(HOUSE_FIGHT, R);
    const { region } = walkableRegions(grid);
    const at = (x: number, y: number) => region[Math.floor(y / grid.cellM) * grid.cols + Math.floor(x / grid.cellM)];
    expect(isWalkable(grid, 16.3, 4.4)).toBe(true); // in the bedroom
    expect(at(16.3, 4.4)).toBe(at(HOUSE_FIGHT.playerStart.x, HOUSE_FIGHT.playerStart.y));
  });
});
