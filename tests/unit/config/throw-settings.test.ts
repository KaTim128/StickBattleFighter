import { afterEach, describe, expect, it } from 'vitest';
import { checkConfig } from '../../../src/config/config-check';
import { emptyConfig } from '../../../src/config/game-config';
import { applySettings, SETTINGS } from '../../../src/config/settings-registry';
import { PROP_KINDS } from '../../../src/data/objects/props';
import { throwDamage } from '../../../src/data/objects/throw-damage';

/** Owner, 08/12/2026: the Admin can change every throw range, factor and item, and a nonsense combination is refused. */
const chair = { kind: 'office-chair', massKg: 12, w: 0.55, d: 0.55, h: 1 };
const cfg = (settings: Record<string, number>) => ({ ...emptyConfig(), settings });

afterEach(() => applySettings({}));

describe('throwable settings', () => {
  it('every prop has base, min and max settings and ids are unique', () => {
    const ids = SETTINGS.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const kind of Object.keys(PROP_KINDS))
      for (const f of ['base', 'min', 'max']) expect(ids).toContain(`throw.item.${kind}.${f}`);
  });

  it('a changed item range is what the game then deals', () => {
    const before = throwDamage(chair, { speedMps: 10, power: 1 });
    applySettings({
      'throw.item.office-chair.base': 140,
      'throw.item.office-chair.max': 150,
      'throw.item.office-chair.min': 120,
    });
    const after = throwDamage(chair, { speedMps: 10, power: 1 });
    expect(after).toBeGreaterThan(before);
    expect(after).toBeLessThanOrEqual(150);
  });

  it('switching every factor off deals exactly the item base', () => {
    const off: Record<string, number> = {};
    for (const f of ['weight', 'power', 'velocity', 'size', 'impactForce']) off[`throw.factor.${f}.enabled`] = 0;
    applySettings(off);
    expect(throwDamage(chair, { speedMps: 14, power: 3 })).toBe(104);
  });

  it('refuses min above max, an item outside its category and overlapping categories', () => {
    expect(checkConfig(cfg({}))).toEqual([]);
    expect(checkConfig(cfg({ 'throw.item.desk.min': 140, 'throw.item.desk.max': 110 })).join(' ')).toMatch(/Desk/);
    expect(
      checkConfig(cfg({ 'throw.item.desk.base': 20, 'throw.item.desk.min': 10, 'throw.item.desk.max': 30 })).join(' '),
    ).toMatch(/medium range/);
    expect(checkConfig(cfg({ 'throw.cat.small.max': 120 })).join(' ')).toMatch(/must not overlap/);
  });
});
