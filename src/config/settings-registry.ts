import { CLASH } from '../data/combat/clash';
import { ELECTRIC_STUN } from '../data/combat/electric-stun';
import { THROWING } from '../data/combat/throwing';
import { TOURNAMENT_RULES } from '../data/modes/tournament-rules';

/**
 * The game settings the Admin Configuration Manager can change (owner request 03/12/2026; REQ-BE-6). Each is one number in an existing data object
 * (`src/data/...`), named here with its limits, so a setting can only ever be set to a sensible value and nothing outside this list can be touched.
 * The game reads these objects at the moment it uses them, so `applySettings` at start-up is enough: no system needs to know about the registry.
 *
 * The data objects are `as const` for the compiler only; at run time they are plain objects, which is what lets a setting replace one value.
 */
export interface SettingDef {
  readonly id: string;
  readonly label: string;
  readonly group: string;
  readonly min: number;
  readonly max: number;
  readonly step: number;
  /** The data object and the field in it. */
  readonly target: Record<string, unknown>;
  readonly key: string;
}

const def = (
  id: string,
  group: string,
  label: string,
  target: object,
  key: string,
  min: number,
  max: number,
  step: number,
): SettingDef => ({ id, group, label, target: target as Record<string, unknown>, key, min, max, step });

export const SETTINGS: readonly SettingDef[] = [
  def(
    'tournament.regulationS',
    'Matches',
    'Match time before overtime (s)',
    TOURNAMENT_RULES,
    'regulationS',
    30,
    600,
    5,
  ),
  def('tournament.overtimeS', 'Matches', 'Overtime length (s)', TOURNAMENT_RULES, 'overtimeS', 5, 300, 5),
  def(
    'tournament.overtimeDamageRampPerS',
    'Matches',
    'Overtime: extra damage per second (0.04 = 4 %)',
    TOURNAMENT_RULES,
    'overtimeDamageRampPerS',
    0,
    0.5,
    0.01,
  ),
  def(
    'clash.triggerContacts',
    'Punch Clash',
    'Punch and block contacts that start a clash',
    CLASH,
    'triggerContacts',
    2,
    30,
    1,
  ),
  def('clash.cooldownS', 'Punch Clash', 'Pause between clashes (s)', CLASH, 'cooldownS', 0, 120, 1),
  def('clash.mashS', 'Punch Clash', 'Button-mashing time (s)', CLASH, 'mashS', 2, 10, 0.5),
  def('throwing.reachM', 'Objects', 'Pick-up reach (m)', THROWING, 'reachM', 0.3, 3, 0.05),
  def('throwing.dropHoldS', 'Objects', 'Hold to put an object down (s)', THROWING, 'dropHoldS', 0.2, 3, 0.05),
  def('throwing.aimRangeM', 'Objects', 'Throw aim range (m)', THROWING, 'aimRangeM', 3, 30, 0.5),
  def('electric.stunS', 'Electric stun', 'Paralysis length (s)', ELECTRIC_STUN, 'stunS', 0.1, 5, 0.05),
  def(
    'electric.chainImmunityS',
    'Electric stun',
    'Immunity after a paralysis (s)',
    ELECTRIC_STUN,
    'chainImmunityS',
    0,
    15,
    0.1,
  ),
];

export const SETTINGS_BY_ID: ReadonlyMap<string, SettingDef> = new Map(SETTINGS.map((s) => [s.id, s]));

/** The built-in values, taken when this module loads (before any setting has been applied). */
export const SETTING_DEFAULTS: Readonly<Record<string, number>> = Object.fromEntries(
  SETTINGS.map((s) => [s.id, s.target[s.key] as number]),
);

/**
 * Make the game use `values`; any setting not named goes back to its built-in value (so removing a changed setting really undoes it).
 * A value outside its limits, or not a number, is ignored. Returns how many settings differ from the built-in value afterwards.
 */
export function applySettings(values: Readonly<Record<string, number>>): number {
  let changed = 0;
  for (const s of SETTINGS) {
    const v = values[s.id];
    const use = typeof v === 'number' && Number.isFinite(v) && v >= s.min && v <= s.max ? v : SETTING_DEFAULTS[s.id]!;
    s.target[s.key] = use;
    if (use !== SETTING_DEFAULTS[s.id]) changed++;
  }
  return changed;
}

/** What the game is using now for a setting. */
export const currentSetting = (id: string): number | undefined => {
  const s = SETTINGS_BY_ID.get(id);
  return s ? (s.target[s.key] as number) : undefined;
};
