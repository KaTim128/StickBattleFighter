import { kitAbilities } from '../abilities/ability-def';
import { ABILITY_KITS } from '../abilities/kits';
import { FINISHER_SOUNDS, FINISHERS } from '../data/finishers/finishers';
import { soundIds } from './sound-board';

/** One sound id and where the game uses it (ability name and moment), for the Admin Console's Audio pane. */
export interface SoundRow {
  readonly id: string;
  readonly uses: readonly string[];
}

export interface SoundGroup {
  readonly title: string;
  readonly rows: readonly SoundRow[];
}

const MOMENT = { cast: 'activation', release: 'execute', impact: 'hit' } as const;
const titleCase = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/** Where the game-wide event sounds are used (the rest are named by their id alone). */
const GENERAL_USES: Readonly<Record<string, readonly string[]>> = {
  'clash-start': ['Punch Clash starts'],
  'whiff-miss': ['Melee swing that misses'],
  'ability-charge': ['Ability wind-up (0.3 s or longer)'],
  // Finisher sounds (owner, 10/12/2026): each is named for the fighter whose finisher uses it by default.
  ...Object.fromEntries(
    Object.entries(FINISHERS).map(([id, f]) => [
      FINISHER_SOUNDS[f.sound - 1] ?? '',
      [`${titleCase(id)} finisher (plays when he knocks a fighter out)`],
    ]),
  ),
};

/**
 * The sounds an administrator can replace: per fighter, the ids of its abilities' three moments (activation, execute, hit), then every other sound
 * the game plays (melee impacts, parry, KO...). A sound id shared by several abilities is one slot: replacing it changes all its uses.
 */
export function soundCatalogue(): SoundGroup[] {
  const known = new Set(soundIds());
  const used = new Set<string>();
  const groups: SoundGroup[] = [];
  for (const [kitId, kit] of Object.entries(ABILITY_KITS)) {
    const rows = new Map<string, string[]>();
    const defs = [
      ...kitAbilities(kit),
      kit.finisher,
      kit.batKit?.a1,
      kit.batKit?.a2,
      kit.formEnd,
      ...Object.values(kit.forms ?? {}).flatMap((m) => [m.a1, m.a2, m.a3]),
    ];
    for (const def of defs) {
      if (!def) continue;
      for (const key of ['cast', 'release', 'impact'] as const) {
        const id = def.sfx[key];
        if (!id || !known.has(id)) continue;
        used.add(id);
        const list = rows.get(id) ?? [];
        list.push(`${def.name} (${MOMENT[key]})`);
        rows.set(id, list);
      }
    }
    groups.push({
      title: titleCase(kitId.replace(/-kit$/, '')),
      rows: [...rows].map(([id, uses]) => ({ id, uses })),
    });
  }
  const rest = [...known].filter((id) => !used.has(id)).sort();
  groups.push({ title: 'Combat and general sounds', rows: rest.map((id) => ({ id, uses: GENERAL_USES[id] ?? [] })) });
  return groups;
}
