import { describe, expect, it } from 'vitest';
import {
  type AdminTab,
  dashboardRows,
  defaultTab,
  guardMessage,
  WORKSPACES,
  workspaceOf,
} from '../../../src/admin/workspaces';

const ALL_TABS: AdminTab[] = [
  'clash',
  'builder',
  'studio',
  'generator',
  'abilityhub',
  'stathub',
  'aihub',
  'modes',
  'buttons',
  'tournament',
  'fighters',
  'config',
  'lore',
  'images',
  'audio',
  'assetsave',
  'presets',
  'permanent',
  'history',
];

describe('admin workspaces (plan Phase 2)', () => {
  it('holds every existing pane exactly once', () => {
    const held = WORKSPACES.flatMap((w) => w.tabs.map(([t]) => t));
    expect([...held].sort()).toEqual([...ALL_TABS].sort());
  });
  it('maps a pane to its workspace and a workspace to its first pane', () => {
    expect(workspaceOf('presets')).toBe('fighters');
    expect(workspaceOf('history')).toBe('tools');
    expect(workspaceOf('studio')).toBe('abilities');
    expect(workspaceOf('config')).toBe('config');
    expect(defaultTab('tools')).toBe('permanent');
    expect(defaultTab('dashboard')).toBeNull();
  });
  it('keeps the labels the e2e tests and the owner already know', () => {
    const labels = WORKSPACES.flatMap((w) => w.tabs.map(([, l]) => l));
    for (const l of ['Fighter Configuration', 'Game Config', 'Lore Management', 'Publish Lore', 'Version History'])
      expect(labels).toContain(l);
  });
});

describe('dashboard rows', () => {
  const base = { label: 'Lore', workspace: 'lore' } as const;
  it('invalid beats unpublished beats in sync', () => {
    const rows = dashboardRows([
      { ...base, doc: 'lore', unpublished: 3, problems: ['Too many lore entries.'] },
      { ...base, doc: 'config', unpublished: 2, problems: [] },
      { ...base, doc: 'lore', unpublished: 0, problems: [] },
    ]);
    expect(rows.map((r) => r.status)).toEqual(['invalid', 'unpublished', 'in-sync']);
    expect(rows[0]?.summary).toContain('1 problem');
    expect(rows[1]?.summary).toBe('2 unpublished changes on this device');
  });
  it('says "1 unpublished change" in the singular', () => {
    const [row] = dashboardRows([{ ...base, doc: 'lore', unpublished: 1, problems: [] }]);
    expect(row?.summary).toBe('1 unpublished change on this device');
  });
});

describe('unsaved-text guard', () => {
  it('is silent when nothing is at risk and names what would be lost otherwise', () => {
    expect(guardMessage([{ what: 'lore text', dirty: false }])).toBeNull();
    expect(guardMessage([])).toBeNull();
    expect(guardMessage([{ what: 'lore text', dirty: true }])).toBe('Discard unsaved lore text?');
  });
});
