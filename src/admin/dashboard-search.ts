import type { AbilityKit } from '../abilities/ability-def';
import type { CategoryId } from './config-pages';
import type { AdminTab, WorkspaceId } from './workspaces';

/**
 * The Admin Dashboard's search (owner, 13/12/2026): one list of everything the admin can configure, searched by name, category or keyword, so nothing
 * needs hunting for through the sidebar. Pure: no DOM, the console feeds it data and shows the hits.
 */
export type SearchKind = 'character' | 'ability' | 'ultimate' | 'mode' | 'arena' | 'combat' | 'stats' | 'system';

export const SEARCH_KINDS: readonly (readonly [SearchKind, string])[] = [
  ['character', 'Characters'],
  ['ability', 'Abilities'],
  ['ultimate', 'Ultimates'],
  ['mode', 'Game modes'],
  ['arena', 'Arenas'],
  ['combat', 'Combat settings'],
  ['stats', 'Character stats'],
  ['system', 'Other systems'],
];

export interface SearchEntry {
  readonly kind: SearchKind;
  readonly title: string;
  /** A line under the title: which fighter, which slot, what group. */
  readonly subtitle: string;
  /** Extra words that find the entry (description, ids, categories). */
  readonly keywords: string;
  /** Where "Open" leads. */
  readonly workspace: WorkspaceId;
  readonly tab?: AdminTab;
  /** The view of the category that holds it (for example the Match rules of Game modes). */
  readonly view?: string;
  /** The ability slot to open, for an ability or ultimate. */
  readonly slot?: string;
  /** Fighter whose settings the entry belongs to, when it opens the per-fighter screen. */
  readonly fighter?: string;
  /** The tab of the per-fighter screen that holds it (named for the admin, who picks it there). */
  readonly fighterTab?: string;
}

export interface SearchInputs {
  readonly fighters: readonly {
    id: string;
    name: string;
    role?: string;
    kit: AbilityKit | null;
    /** What kind of character this is, so playable fighters are kept apart from minions and summoned creatures (owner, 14/12/2026). */
    type?: string;
  }[];
  readonly modes: readonly { id: string; title: string; category: string }[];
  readonly arenas: readonly { id: string; name: string }[];
  readonly settings: readonly { id: string; label: string; group: string; category: CategoryId }[];
}

const COMBAT_GROUPS = new Set(['Matches', 'Bracket size', 'Punch Clash', 'Electric stun']);
const SLOT_NAME: Readonly<Record<string, string>> = {
  a1: 'Ability 1',
  a2: 'Ability 2',
  a3: 'Ability 3',
  a4: 'Ability 4',
  a5: 'Ability 5',
  a6: 'Ability 6',
  a7: 'Ability 7',
  a8: 'Ability 8',
};

export function buildSearchIndex(inputs: SearchInputs): SearchEntry[] {
  const out: SearchEntry[] = [];
  for (const f of inputs.fighters) {
    out.push({
      kind: 'character',
      title: f.name,
      subtitle: f.role ?? 'Fighter',
      keywords: f.id,
      workspace: 'config',
      tab: 'roster',
      view: 'fighters',
      fighter: f.id,
    });
    out.push({
      kind: 'stats',
      title: `${f.name} stats`,
      subtitle: 'Health, speed, power and clash strength',
      keywords: `${f.id} health speed power stamina clash`,
      workspace: 'config',
      tab: 'stats',
      view: 'fighters',
      fighter: f.id,
      fighterTab: 'Stats',
    });
    for (const [slot, def] of Object.entries(f.kit ?? {})) {
      if (!def || typeof def !== 'object' || !('slot' in def)) continue;
      const ult = slot === 'ult';
      out.push({
        kind: ult ? 'ultimate' : 'ability',
        title: def.name,
        subtitle: `${f.name} · ${ult ? 'Ultimate' : (SLOT_NAME[slot] ?? slot)}`,
        keywords: `${def.id} ${def.delivery.type} ${def.description ?? ''} ${f.id} knocked down knockdown`,
        workspace: 'config',
        tab: 'abilities',
        view: 'directory',
        slot,
        fighter: f.id,
        fighterTab: 'Move Config',
      });
    }
  }
  for (const m of inputs.modes)
    out.push({
      kind: 'mode',
      title: m.title,
      subtitle: m.category === 'fun' ? 'Fun mode' : 'Competitive mode',
      keywords: `${m.id} ${m.category} switch button menu`,
      workspace: 'config',
      tab: 'modes',
      view: 'switches',
    });
  for (const a of inputs.arenas)
    out.push({
      kind: 'arena',
      title: a.name,
      subtitle: 'Arena',
      keywords: `${a.id} map stage`,
      workspace: 'config',
      tab: 'arenas',
    });
  for (const s of inputs.settings)
    out.push({
      kind: COMBAT_GROUPS.has(s.group) ? 'combat' : 'system',
      title: s.label,
      subtitle: s.group,
      keywords: s.id,
      workspace: 'config',
      tab: s.category,
      ...(s.category === 'modes'
        ? { view: s.id.startsWith('modes.') ? 'switches' : s.id.startsWith('buttons.') ? 'text' : 'rules' }
        : {}),
    });
  return out;
}

const norm = (s: string): string => s.toLowerCase().replace(/\s+/g, ' ').trim();

/**
 * Entries matching every word of the query (in the title, subtitle or keywords), best first: a title match beats a subtitle match beats a keyword match.
 * An empty query lists everything of the chosen kind.
 */
export function searchEntries(
  entries: readonly SearchEntry[],
  query: string,
  kind: SearchKind | 'all' = 'all',
): SearchEntry[] {
  const words = norm(query).split(' ').filter(Boolean);
  const scored: { e: SearchEntry; score: number }[] = [];
  for (const e of entries) {
    if (kind !== 'all' && e.kind !== kind) continue;
    const title = norm(e.title);
    const sub = norm(e.subtitle);
    const key = norm(e.keywords);
    let score = 0;
    let ok = true;
    for (const w of words) {
      if (title.includes(w)) score += title.startsWith(w) ? 4 : 3;
      else if (sub.includes(w)) score += 2;
      else if (key.includes(w)) score += 1;
      else {
        ok = false;
        break;
      }
    }
    if (ok) scored.push({ e, score });
  }
  return scored.sort((a, b) => b.score - a.score || a.e.title.localeCompare(b.e.title)).map((x) => x.e);
}
