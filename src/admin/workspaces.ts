/**
 * The Admin Control Centre's structure (plan Phase 2, 06/12/2026): five workspaces over the console's existing panes, plus the pure rules for the Dashboard rows and the
 * "unsaved text" guard. No DOM here, so the rules are unit-tested.
 */
import type { CategoryId } from './config-pages';

export type AdminTab =
  | CategoryId
  | 'lore'
  | 'images'
  | 'audio'
  | 'gallery'
  | 'pubconfig'
  | 'publore'
  | 'pubassets'
  | 'pubsite';
export type WorkspaceId = 'dashboard' | 'config' | 'lore' | 'assets' | 'publish';

export interface Workspace {
  readonly id: WorkspaceId;
  readonly label: string;
  /** A one-character icon for the sidebar. */
  readonly icon: string;
  /** The sidebar groups the workspaces under these headings. */
  readonly section: 'Overview' | 'Manage' | 'Release';
  /** One line under the title, so a new admin knows what the section is for. */
  readonly blurb: string;
  /** The pages of the section, in order (empty for the Dashboard): the secondary navigation. */
  readonly tabs: readonly (readonly [AdminTab, string])[];
}

/**
 * The sidebar (owner, 13/12/2026, information architecture): four obvious homes and one more for pictures and sounds. Game Configuration holds everything that changes how
 * the game plays, in ten categories; Lore Management holds the words; the Publishing Centre is the only place that publishes. Each page has exactly one entry point.
 */
export const WORKSPACES: readonly Workspace[] = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    icon: '▦',
    section: 'Overview',
    blurb: 'Where everything stands, and the way into each section.',
    tabs: [],
  },
  {
    id: 'config',
    label: 'Game Configuration',
    icon: '⚙',
    section: 'Manage',
    blurb: 'Everything that changes how the game plays, in ten categories.',
    tabs: [
      ['roster', 'Characters and roster'],
      ['stats', 'Character statistics'],
      ['abilities', 'Abilities and ultimates'],
      ['combat', 'Combat and fighting'],
      ['behaviour', 'Ability behaviour'],
      ['modes', 'Game modes'],
      ['arenas', 'Arenas and environments'],
      ['economy', 'Economy and rewards'],
      ['ai', 'AI and difficulty'],
      ['other', 'Other gameplay settings'],
    ],
  },
  {
    id: 'lore',
    label: 'Lore Management',
    icon: '✎',
    section: 'Manage',
    blurb: 'Descriptions, biographies and story text for fighters, abilities, modes and arenas.',
    tabs: [['lore', 'Lore and descriptions']],
  },
  {
    id: 'assets',
    label: 'Pictures and Sounds',
    icon: '▨',
    section: 'Manage',
    blurb: 'Menu pictures and the sounds of abilities and effects.',
    tabs: [
      ['images', 'Pictures'],
      ['audio', 'Sounds'],
      ['gallery', 'Gallery'],
    ],
  },
  {
    id: 'publish',
    label: 'Publishing Centre',
    icon: '⇪',
    section: 'Release',
    blurb: 'Review what changed, save it here or publish it to GitHub. This is the only place that publishes.',
    tabs: [
      ['pubconfig', 'Game configuration'],
      ['publore', 'Lore'],
      ['pubassets', 'Pictures and sounds'],
      ['pubsite', 'Online or offline'],
    ],
  },
];

/** The views inside a category that holds more than one kind of page (a second row of chips; none when a category is one page). */
export const CATEGORY_VIEWS: Partial<Record<CategoryId, readonly (readonly [string, string])[]>> = {
  roster: [
    ['fighters', 'Fighters'],
    ['finishers', 'Finishers'],
    ['builder', 'Stickman Builder'],
    ['generator', 'Generator'],
    ['presets', 'Presets'],
  ],
  stats: [
    ['fighters', 'Fighter stats'],
    ['clash', 'Clash ranking'],
  ],
  abilities: [
    ['directory', 'Ability directory'],
    ['studio', 'Ability Studio'],
  ],
  combat: [
    ['settings', 'Game-wide rules'],
    ['melee', 'Melee moves'],
  ],
  modes: [
    ['switches', 'Mode switches'],
    ['rules', 'Match rules'],
    ['menu', 'Menu buttons'],
    ['text', 'Button text'],
  ],
};

export function workspaceOf(tab: AdminTab): WorkspaceId {
  return WORKSPACES.find((w) => w.tabs.some(([t]) => t === tab))?.id ?? 'dashboard';
}

/** The pane a workspace opens on, or null for the Dashboard. */
export function defaultTab(ws: WorkspaceId): AdminTab | null {
  return WORKSPACES.find((w) => w.id === ws)?.tabs[0]?.[0] ?? null;
}

export type DocKey = 'config' | 'lore';

export interface DocFacts {
  readonly doc: DocKey;
  readonly label: string;
  /** Changes kept on this device that are not published. */
  readonly unpublished: number;
  /** What the document's own check reports against the text that would be published. */
  readonly problems: readonly string[];
  /** Where the Dashboard's button for this document leads. */
  readonly workspace: WorkspaceId;
}

export type DocStatus = 'in-sync' | 'unpublished' | 'invalid';

export interface DashboardRow extends DocFacts {
  readonly status: DocStatus;
  readonly summary: string;
}

const plural = (n: number, noun: string): string => `${n} ${noun}${n === 1 ? '' : 's'}`;

/** One row per document: invalid wins over unpublished, which wins over in-sync. */
export function dashboardRows(facts: readonly DocFacts[]): DashboardRow[] {
  return facts.map((f) => {
    if (f.problems.length > 0)
      return { ...f, status: 'invalid', summary: `${plural(f.problems.length, 'problem')}: ${f.problems[0]}` };
    if (f.unpublished > 0)
      return { ...f, status: 'unpublished', summary: `${plural(f.unpublished, 'unpublished change')} on this device` };
    return { ...f, status: 'in-sync', summary: 'No local changes' };
  });
}

export interface DirtyReport {
  readonly what: string;
  readonly dirty: boolean;
}

/** The confirm text when leaving would throw text away, or null when nothing is at risk. */
export function guardMessage(reports: readonly DirtyReport[]): string | null {
  const lost = reports.filter((r) => r.dirty).map((r) => r.what);
  return lost.length === 0 ? null : `Discard unsaved ${lost.join(' and ')}?`;
}
