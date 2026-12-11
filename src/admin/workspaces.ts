/**
 * The Admin Control Centre's structure (plan Phase 2, 06/12/2026): five workspaces over the console's existing panes, plus the pure rules for the Dashboard rows and the
 * "unsaved text" guard. No DOM here, so the rules are unit-tested.
 */
export type AdminTab =
  | 'fighters'
  | 'abilityhub'
  | 'studio'
  | 'generator'
  | 'stathub'
  | 'clash'
  | 'aihub'
  | 'modes'
  | 'buttons'
  | 'tournament'
  | 'builder'
  | 'config'
  | 'lore'
  | 'images'
  | 'audio'
  | 'assetsave'
  | 'presets'
  | 'permanent'
  | 'history';
export type WorkspaceId =
  | 'dashboard'
  | 'fighters'
  | 'abilities'
  | 'balance'
  | 'ai'
  | 'modes'
  | 'tournament'
  | 'config'
  | 'lore'
  | 'assets'
  | 'tools';

export interface Workspace {
  readonly id: WorkspaceId;
  readonly label: string;
  /** A one-character icon for the sidebar. */
  readonly icon: string;
  /** The sidebar groups the workspaces under these headings. */
  readonly section: 'Overview' | 'Fighters' | 'Game' | 'Content' | 'Admin';
  /** The panes the workspace holds, in order (empty for the Dashboard). A strip of sub-tabs shows only when there is more than one. */
  readonly tabs: readonly (readonly [AdminTab, string])[];
}

/**
 * The sidebar (owner, 13/12/2026): every existing pane sits in the workspace it belongs to. Only categories with something real in them exist: there is no Economy,
 * Arena or Multiplayer workspace because the game has no settings of those kinds yet.
 */
export const WORKSPACES: readonly Workspace[] = [
  { id: 'dashboard', label: 'Dashboard', icon: '▦', section: 'Overview', tabs: [] },
  {
    id: 'fighters',
    label: 'Stickman Management',
    icon: '☻',
    section: 'Fighters',
    tabs: [
      ['fighters', 'Fighter Configuration'],
      ['builder', 'Stickman Builder'],
      ['generator', 'Generator'],
      ['presets', 'Preset Management'],
    ],
  },
  {
    id: 'abilities',
    label: 'Ability Management',
    icon: '✦',
    section: 'Fighters',
    tabs: [
      ['abilityhub', 'Fighter Abilities'],
      ['studio', 'Ability Studio'],
    ],
  },
  {
    id: 'balance',
    label: 'Stats and Balancing',
    icon: '⚖',
    section: 'Fighters',
    tabs: [
      ['stathub', 'Fighter Stats'],
      ['clash', 'Clash Ranking'],
    ],
  },
  { id: 'ai', label: 'AI Behaviour', icon: '◈', section: 'Fighters', tabs: [['aihub', 'Computer Play']] },
  {
    id: 'modes',
    label: 'Game Modes',
    icon: '▣',
    section: 'Game',
    tabs: [
      ['modes', 'Mode Switches'],
      ['buttons', 'Menu Buttons'],
    ],
  },
  { id: 'tournament', label: 'Tournament Settings', icon: '♛', section: 'Game', tabs: [['tournament', 'Match Rules']] },
  { id: 'config', label: 'Game Configuration', icon: '⚙', section: 'Game', tabs: [['config', 'Game Config']] },
  { id: 'lore', label: 'Lore & Content', icon: '✎', section: 'Content', tabs: [['lore', 'Lore Management']] },
  {
    id: 'assets',
    label: 'Assets',
    icon: '▨',
    section: 'Content',
    tabs: [
      ['images', 'Images'],
      ['audio', 'Audio'],
      ['assetsave', 'Public Save'],
    ],
  },
  {
    id: 'tools',
    label: 'Admin Tools',
    icon: '⚒',
    section: 'Admin',
    tabs: [
      ['permanent', 'Publish Lore'],
      ['history', 'Version History'],
    ],
  },
];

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
