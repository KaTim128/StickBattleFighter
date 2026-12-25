import type { AbilityDef, AbilityKit } from './ability-def';

/**
 * Ability descriptions are templates (owner, 08/12/2026: the select screen said "5 seconds" after the data was changed to 4). A slot is
 * `{path}` or `{path|format}`, where `path` is a dotted number path into the resolved ability (`cooldownS`, `castS`, `delivery.durationS`,
 * `payload.stunS`, ...), so the text always follows the data after the admin's overrides and the published config are applied.
 *
 * Formats: none = the number, trimmed; `secs` = "4 seconds"; `metres` = "3.5 metres"; `pct` = value x 100; `up` = (value - 1) x 100
 * (a factor of 1.2 is "20% stronger"); `down` = (1 - value) x 100 (a factor of 0.7 is "30% less").
 */
const SLOT = /\{([A-Za-z0-9_.]+)(?:\|([a-z]+))?\}/g;

/** A number with at most two decimals and no trailing zeros. */
function trimmed(n: number): string {
  return String(Math.round(n * 100) / 100);
}

function plural(n: number, one: string, many: string): string {
  return `${trimmed(n)} ${trimmed(n) === '1' ? one : many}`;
}

const FORMATS: Readonly<Record<string, (v: number) => string>> = {
  secs: (v) => plural(v, 'second', 'seconds'),
  metres: (v) => plural(v, 'metre', 'metres'),
  pct: (v) => trimmed(v * 100),
  up: (v) => trimmed((v - 1) * 100),
  down: (v) => trimmed((1 - v) * 100),
};

function numberAt(def: unknown, path: string): number | undefined {
  let cur: unknown = def;
  for (const key of path.split('.')) {
    if (typeof cur !== 'object' || cur === null) return undefined;
    cur = (cur as Record<string, unknown>)[key];
  }
  return typeof cur === 'number' && Number.isFinite(cur) ? cur : undefined;
}

/** The slots a template uses that the ability has no number for (an editing mistake the tests and the admin check report). */
export function missingSlots(template: string, def: unknown): string[] {
  const out: string[] = [];
  for (const m of template.matchAll(SLOT)) {
    const key = m[1] ?? '';
    if (numberAt(def, key) === undefined || (m[2] !== undefined && !FORMATS[m[2]])) out.push(m[0]);
  }
  return out;
}

/** The template with every slot replaced by the ability's own number. A slot with no number is dropped, never printed as `undefined`. */
export function abilityText(template: string, def: unknown): string {
  return template.replace(SLOT, (_all, path: string, format: string | undefined) => {
    const v = numberAt(def, path);
    if (v === undefined) return '';
    return (format ? FORMATS[format] : undefined)?.(v) ?? trimmed(v);
  });
}

const FILLED = new WeakMap<AbilityKit, AbilityKit>();

/** A kit whose descriptions are filled from its own (already resolved) numbers. */
export function filledKit(kit: AbilityKit): AbilityKit {
  const known = FILLED.get(kit);
  if (known) return known;
  const out: Record<string, unknown> = { ...kit };
  for (const [slot, def] of Object.entries(out)) {
    const d = def as Partial<AbilityDef> | undefined;
    if (d?.description) out[slot] = { ...d, description: abilityText(d.description, d) };
  }
  const fill = (d: AbilityDef): AbilityDef =>
    d.description ? { ...d, description: abilityText(d.description, d) } : d;
  if (kit.batKit) {
    out.batKit = { a1: fill(kit.batKit.a1), a2: fill(kit.batKit.a2) };
  }
  if (kit.forms)
    out.forms = Object.fromEntries(
      Object.entries(kit.forms).map(([beast, m]) => [beast, { a1: fill(m.a1), a2: fill(m.a2), a3: fill(m.a3) }]),
    );
  if (kit.formEnd) out.formEnd = fill(kit.formEnd);
  const filled = out as unknown as AbilityKit;
  FILLED.set(kit, filled);
  return filled;
}
