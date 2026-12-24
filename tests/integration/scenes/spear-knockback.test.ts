import { describe, expect, it } from 'vitest';
import { fighterSettingsHost } from '../../../src/app/fighter-settings';

/** The admin finds the warriors' knockback in one place, and every page about them points to the other (owner, 24/12/2026). */
const groups = (id: string) =>
  fighterSettingsHost(() => {})
    .tabs(id)
    .flatMap((t) => t.groups);

describe('Kahrok spear warriors in the admin', () => {
  const ability = groups('kahrok').find((g) => g.fields.some((f) => f.key.includes('delivery.spear')))!;

  it('names the knockback plainly on the ability and hides the boxes that do nothing', () => {
    const field = (path: string) => ability.fields.find((f) => f.key.endsWith(path));
    expect(field('delivery.spear.shoveChance')?.label).toContain('knocks the opponent back');
    expect(field('delivery.spear.shoveMps')?.label).toContain('Knockback');
    expect(field('payload.knockbackMps')).toBeUndefined();
    expect(field('payload.damage')).toBeUndefined();
  });

  it('links the ability and both warriors to each other', () => {
    expect(ability.links?.map((l) => l.fighter)).toEqual(['tribal-warrior', 'tribal-warrior-ochre']);
    const stats = groups('tribal-warrior').find((g) => g.title === 'Stats')!;
    expect(stats.links?.[0]).toMatchObject({ fighter: 'kahrok', field: expect.stringContaining('shoveChance') });
    const poke = groups('tribal-warrior').find((g) => g.title.startsWith('Move:'))!;
    expect(poke.note).toContain('set on the summoner’s ability');
  });
});
