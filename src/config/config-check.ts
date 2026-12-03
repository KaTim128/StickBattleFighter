import { ABILITY_KITS } from '../abilities/kits';
import { BUILT_IN_LIBRARY } from '../characters/library';
import { kitWithOverrides, type OverrideSlot, withOverrides } from '../characters/overrides';
import { flattenConfig, type GameConfig } from './game-config';
import { SETTINGS_BY_ID } from './settings-registry';

/** The limit `kitWithOverrides` puts on an edited ability number (anything outside it is silently ignored there, so it is refused here). */
const ABILITY_NUMBER_LIMIT = 10_000;
const SLOTS: readonly OverrideSlot[] = ['a1', 'a2', 'a3', 'a4', 'a5', 'ult'];

/**
 * Whether a config may be saved or published: every fighter it names exists and still passes the same validation the game applies to the built-in fighters,
 * every ability number is inside its limit, an effect keeps both its numbers (burn needs damage per second and a duration), and every setting is a known one
 * inside its limits. Returns the problems in plain words (empty: fine). Used before a Local Save and again, on the server, before a Public Save.
 */
export function checkConfig(c: GameConfig): string[] {
  const errors: string[] = [];
  for (const id of Object.keys(c.fighters)) {
    if (!BUILT_IN_LIBRARY.characters[id]) errors.push(`Unknown fighter "${id}".`);
  }
  const known = Object.fromEntries(Object.entries(c.fighters).filter(([id]) => BUILT_IN_LIBRARY.characters[id]));
  const { rejected } = withOverrides(BUILT_IN_LIBRARY, known);
  for (const [id, list] of Object.entries(rejected)) for (const e of list) errors.push(`${id}: ${e}`);
  for (const [id, o] of Object.entries(known)) {
    for (const [slot, fields] of Object.entries(o.abilities ?? {})) {
      for (const [path, v] of Object.entries(fields ?? {}))
        if (typeof v === 'number' && (v < 0 || v > ABILITY_NUMBER_LIMIT))
          errors.push(`${id}: ${slot} ${path} must be between 0 and ${ABILITY_NUMBER_LIMIT}.`);
    }
    const kitId = BUILT_IN_LIBRARY.characters[id]?.abilityKit;
    const kit = kitId ? ABILITY_KITS[kitId] : undefined;
    if (!kit) continue;
    const tried = kitWithOverrides(id, kit, { [id]: o });
    for (const slot of SLOTS) {
      const burn = tried[slot]?.payload.burn;
      if (burn && (!(burn.dps > 0) || !(burn.durationS > 0)) && (burn.dps > 0 || burn.durationS > 0))
        errors.push(`${id}: ${slot} burn needs both damage per second and a duration.`);
    }
  }
  for (const [, cat, , id, v] of flattenConfig(c)) {
    if (cat !== 'setting') continue;
    const s = SETTINGS_BY_ID.get(id);
    if (!s) errors.push(`Unknown setting "${id}".`);
    else if (typeof v !== 'number' || v < s.min || v > s.max)
      errors.push(`${s.label} must be between ${s.min} and ${s.max}.`);
  }
  return errors;
}
