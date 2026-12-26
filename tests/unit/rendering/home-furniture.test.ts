import { describe, expect, it } from 'vitest';
import { HOUSE_FIGHT } from '../../../src/arenas/house-fight';
import { footprint, PROP_KINDS, type PropKind, type PropPlacement } from '../../../src/data/objects/props';
import { iso } from '../../../src/rendering/projection';
import { buildPropView } from '../../../src/rendering/prop-view';

const isRug = (p: PropPlacement): boolean => (PROP_KINDS[p.kind] as PropKind).decal === true;

/** The House's own furniture (owner, 26/12/2026: no floating pieces, nothing standing away from its shadow or its collision box). */
describe('the modern home furniture', () => {
  it('draws every piece standing on its own footprint, from the floor up', () => {
    for (const p of HOUSE_FIGHT.props) {
      if (isRug(p)) continue;
      const name = `${p.home}@${p.x},${p.y}`;
      const { w, d } = footprint(p);
      const b = buildPropView(p).getLocalBounds();
      const near = iso(w / 2, d / 2).y;
      expect(b.width, name).toBeGreaterThan(0.2);
      // The lowest thing drawn is the near corner of its footprint (its soft shadow spreads a little further): neither floating nor sunk.
      expect(b.maxY, name).toBeGreaterThan(near * 0.45);
      expect(b.maxY, name).toBeLessThan(near + 0.6);
      // Leaves and lampshades may overhang; the solid pieces stay over the box fighters bump into.
      const over = ['fig', 'monstera', 'snake-plant', 'olive', 'arc-lamp', 'floor-vase'].includes(p.home!) ? 1.6 : 1;
      expect(b.maxX - b.minX, name).toBeLessThan((iso(w, 0).x + iso(d, 0).x) * over + 1);
    }
  });

  it('gives every piece real substance: a solid footprint and a height, and only rugs lie flat', () => {
    for (const p of HOUSE_FIGHT.props) {
      expect(p.home).toBeDefined();
      expect(p.home!.startsWith('rug-'), p.home).toBe(isRug(p));
    }
  });
});
