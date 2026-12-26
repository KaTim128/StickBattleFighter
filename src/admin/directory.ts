import { type AbilityKit, SPARE_SLOTS } from '../abilities/ability-def';

/**
 * The directories of Game Configuration (owner, 13/12/2026): one searchable list of every fighter and every ability, so finding one takes a word and a click instead of opening
 * fighters one by one. Pure: the console feeds it the (already tuned) kits and draws the rows.
 */
export interface DirectoryFighter {
  readonly id: string;
  readonly name: string;
  readonly role?: string;
  readonly kit: AbilityKit | null;
}

/** The sections of one ability's settings, in the order the editor lists them: related properties sit together instead of in one long list. */
export const ABILITY_SECTIONS = {
  words: 'Words and look',
  timing: 'Cost and timing',
  effects: 'Damage and effects',
  mechanics: 'This ability’s own mechanics',
} as const;

export type AbilityKind = 'ability' | 'alternate' | 'ultimate';

export const ABILITY_KINDS: readonly (readonly [AbilityKind, string])[] = [
  ['ability', 'Abilities'],
  ['alternate', 'Alternates'],
  ['ultimate', 'Ultimates'],
];

export interface AbilityRow {
  readonly fighterId: string;
  readonly fighterName: string;
  readonly slot: string;
  readonly slotLabel: string;
  readonly kind: AbilityKind;
  readonly name: string;
  readonly description: string;
  readonly cooldownS: number;
  readonly damage: number;
  /** An ability already running carries on when its user is knocked down (the per-ability switch). */
  readonly carriesOn: boolean;
  /** Its hit knocks the target down. */
  readonly knocksDown: boolean;
}

const SLOT_LABEL: Readonly<Record<string, string>> = {
  a1: 'A1',
  a2: 'A2',
  a3: 'A3',
  a4: 'A4',
  a5: 'A5',
  a6: 'A6',
  a7: 'A7',
  a8: 'A8',
  ult: 'ULT',
};

export function abilityRows(fighters: readonly DirectoryFighter[]): AbilityRow[] {
  const out: AbilityRow[] = [];
  for (const f of fighters)
    for (const [slot, def] of Object.entries(f.kit ?? {})) {
      if (!def || typeof def !== 'object' || !('slot' in def) || !(slot in SLOT_LABEL)) continue;
      out.push({
        fighterId: f.id,
        fighterName: f.name,
        slot,
        slotLabel: SLOT_LABEL[slot]!,
        kind: slot === 'ult' ? 'ultimate' : (SPARE_SLOTS as readonly string[]).includes(slot) ? 'alternate' : 'ability',
        name: def.name,
        description: def.description ?? '',
        cooldownS: def.cooldownS,
        damage: def.payload.damage,
        carriesOn: def.survivesKnockdown === true,
        knocksDown: def.payload.heavy === true,
      });
    }
  return out;
}

const norm = (s: string): string => s.toLowerCase().replace(/\s+/g, ' ').trim();

export interface AbilityFilter {
  readonly query: string;
  /** A fighter id, or '' for everyone. */
  readonly fighter: string;
  readonly kind: AbilityKind | 'all';
}

/** Rows matching every word of the query (name, fighter, slot, description), then the chosen fighter and kind. Fighters keep their order, slots keep theirs. */
export function filterAbilities(rows: readonly AbilityRow[], f: AbilityFilter): AbilityRow[] {
  const words = norm(f.query).split(' ').filter(Boolean);
  return rows.filter((r) => {
    if (f.fighter && r.fighterId !== f.fighter) return false;
    if (f.kind !== 'all' && r.kind !== f.kind) return false;
    const hay = norm(`${r.name} ${r.fighterName} ${r.slotLabel} ${r.description}`);
    return words.every((w) => hay.includes(w));
  });
}

/** Fighters whose name, id or role contains every word of the query. */
export function filterFighters<T extends { id: string; name: string; role?: string }>(
  fighters: readonly T[],
  query: string,
): T[] {
  const words = norm(query).split(' ').filter(Boolean);
  return fighters.filter((f) => {
    const hay = norm(`${f.name} ${f.id} ${f.role ?? ''}`);
    return words.every((w) => hay.includes(w));
  });
}

/** The admin roster's categories, in the order shown (owner, 14/12/2026: playable fighters apart from minions and summoned creatures). */
export const ROSTER_GROUPS = [
  { id: 'fighter', title: 'Playable fighters' },
  { id: 'summon', title: 'Minions and summoned creatures' },
  { id: 'other', title: 'Training and other characters' },
] as const;

/** Which roster category a character type belongs to. */
export function rosterGroupOf(type: string | undefined): (typeof ROSTER_GROUPS)[number]['id'] {
  return type === 'fighter' ? 'fighter' : type === 'summon' ? 'summon' : 'other';
}
