import { CLASH_MODEL } from '../data/combat/clash-model';

/** What a fighter's condition is worked out from. Everything that is a factor is 1 when nothing affects it. */
export interface ConditionInput {
  /** Share of its health left, 0..1. */
  readonly health: number;
  /** Damage it deals: weakness below 1, raised power above. */
  readonly power: number;
  readonly speed: number;
  /** How well it stands blows: broken defence below 1, a tougher skin above. */
  readonly guard: number;
  readonly blind: boolean;
  /** Burning, bleeding or poisoned. */
  readonly hurting: boolean;
}

export interface ConditionLine {
  readonly key: 'health' | 'power' | 'speed' | 'guard' | 'blind' | 'pain';
  /** Shown to the player. */
  readonly text: string;
  /** What it adds to (or takes from) every tap: -0.08 = 8% weaker. */
  readonly change: number;
}

export interface ClashCondition {
  readonly lines: readonly ConditionLine[];
  /** Multiplies the fighter's clash strength. */
  readonly factor: number;
}

export const STEADY: ClashCondition = { lines: [], factor: 1 };

const within = (x: number, most: number): number => Math.min(most, Math.max(-most, x));

/** The shape a fighter is in as a clash begins (owner, 26/12/2026): low health and debuffs make it harder, buffs make it easier, within `limit`. */
export function clashCondition(c: ConditionInput): ClashCondition {
  const m = CLASH_MODEL.condition;
  const lines: ConditionLine[] = [];
  const add = (key: ConditionLine['key'], text: string, change: number): void => {
    if (Math.abs(change) >= 0.005) lines.push({ key, text, change });
  };
  const tired = Math.min(1, Math.max(0, 1 - c.health / Math.max(0.01, m.tiredBelow)));
  add('health', 'Low HP', -m.health * tired);
  const power = within((c.power - 1) * m.powerShare, m.power);
  add('power', power < 0 ? 'Weakened' : 'Power up', power);
  const speed = within((c.speed - 1) * m.speedShare, m.speed);
  add('speed', speed < 0 ? 'Slowed' : 'Faster', speed);
  const guard = within((c.guard - 1) * m.guardShare, m.guard);
  add('guard', guard < 0 ? 'Defence down' : 'Defence up', guard);
  if (c.blind) add('blind', 'Blinded', -m.blind);
  if (c.hurting) add('pain', 'In pain', -m.pain);
  const sum = lines.reduce((s, l) => s + l.change, 0);
  return { lines, factor: 1 + within(sum, m.limit) };
}

/** How many more taps `own` needs because of both conditions (0.15 = 15% more, below 0 = fewer). */
export function extraTaps(own: ClashCondition, foe: ClashCondition): number {
  return foe.factor / own.factor - 1;
}
