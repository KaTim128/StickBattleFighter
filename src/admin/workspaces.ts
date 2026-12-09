/**
 * The Admin Control Centre's structure (plan Phase 2, 06/12/2026): five workspaces over the console's existing panes, plus the pure rules for the Dashboard rows and the
 * "unsaved text" guard. No DOM here, so the rules are unit-tested.
 */
export type AdminTab =
  | 'fighters'
  | 'clash'
  | 'builder'
  | 'config'
  | 'lore'
  | 'images'
  | 'audio'
  | 'assetsave'
  | 'presets'
  | 'permanent'
  | 'history';
export type WorkspaceId = 'dashboard' | 'fighters' | 'config' | 'lore' | 'assets' | 'publishing';

export interface Workspace {
  readonly id: WorkspaceId;
  readonly label: string;
  /** The panes the workspace holds, in order (empty for the Dashboard). A strip of sub-tabs shows only when there is more than one. */
  readonly tabs: readonly (readonly [AdminTab, string])[];
}

export const WORKSPACES: readonly Workspace[] = [
  { id: 'dashboard', label: 'Dashboard', tabs: [] },
  {
    id: 'fighters',
    label: 'Fighters',
    tabs: [
      ['fighters', 'Fighter Configuration'],
      ['clash', 'Clash Ranking'],
      ['builder', 'Stickman Builder'],
      ['presets', 'Preset Management'],
    ],
  },
  { id: 'config', label: 'Game Config', tabs: [['config', 'Game Config']] },
  {
    id: 'lore',
    label: 'Lore & Content',
    tabs: [['lore', 'Lore Management']],
  },
  {
    id: 'assets',
    label: 'Assets',
    tabs: [
      ['images', 'Images'],
      ['audio', 'Audio'],
      ['assetsave', 'Public Save'],
    ],
  },
  {
    id: 'publishing',
    label: 'Publishing',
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
