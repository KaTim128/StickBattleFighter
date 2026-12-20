import { describe, expect, it } from 'vitest';
import { PREMIUM_SKINS } from '../../../src/rendering/premium-model';

/** Green channel well above red and blue reads as green. */
const greenish = (c: number): boolean => {
  const r = (c >> 16) & 0xff;
  const g = (c >> 8) & 0xff;
  const b = c & 0xff;
  return g > r + 30 && g > b + 30;
};

describe('Necro look (owner reference, 20/12/2026)', () => {
  const skin = PREMIUM_SKINS.robe!;

  it('wears a purple death cloak with a glowing edge and a torn, violet-trimmed robe hem', () => {
    expect(skin.deathCloak).toBeDefined();
    expect(skin.garment?.hem).toBe('tattered');
    expect(skin.head).toBe('cowl');
  });

  it('has no soul core, veins or glowing fists, and no green anywhere in his colours', () => {
    expect(skin.fire).toEqual({ core: false, veins: false, fists: false });
    const colours = [
      ...Object.values(skin.palette).filter((v): v is number => typeof v === 'number'),
      ...Object.values(skin.deathCloak!),
      skin.garment!.trim!,
      ...(skin.garment!.cloth ?? []),
    ];
    expect(colours.filter(greenish)).toEqual([]);
  });

  it('is the only skin with the death cloak', () => {
    const owners = Object.entries(PREMIUM_SKINS)
      .filter(([, s]) => s.deathCloak)
      .map(([id]) => id);
    expect(owners).toEqual(['robe']);
  });
});
