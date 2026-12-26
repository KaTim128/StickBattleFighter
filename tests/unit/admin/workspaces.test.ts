import { describe, expect, it } from 'vitest';
import {
  type AdminTab,
  CATEGORY_VIEWS,
  dashboardRows,
  defaultTab,
  guardMessage,
  WORKSPACES,
  workspaceOf,
} from '../../../src/admin/workspaces';

const ALL_TABS: AdminTab[] = [
  'roster',
  'stats',
  'abilities',
  'combat',
  'behaviour',
  'modes',
  'arenas',
  'economy',
  'ai',
  'other',
  'lore',
  'images',
  'audio',
  'gallery',
  'pubconfig',
  'publore',
  'pubassets',
  'pubsite',
];

describe('admin structure (owner, 13/12/2026)', () => {
  it('has a small number of sections, each page reachable from exactly one place', () => {
    expect(WORKSPACES.map((w) => w.id)).toEqual(['dashboard', 'config', 'lore', 'assets', 'publish']);
    const held = WORKSPACES.flatMap((w) => w.tabs.map(([t]) => t));
    expect([...held].sort()).toEqual([...ALL_TABS].sort());
  });
  it('lists the ten Game Configuration categories in the owner’s order', () => {
    const cfg = WORKSPACES.find((w) => w.id === 'config')!;
    expect(cfg.tabs.map(([t]) => t)).toEqual([
      'roster',
      'stats',
      'abilities',
      'combat',
      'behaviour',
      'modes',
      'arenas',
      'economy',
      'ai',
      'other',
    ]);
  });
  it('gives publishing one home with a separate area for each document', () => {
    const pub = WORKSPACES.find((w) => w.id === 'publish')!;
    expect(pub.tabs.map(([t]) => t)).toEqual(['pubconfig', 'publore', 'pubassets', 'pubsite']);
  });
  it('maps a page to its section and a section to its first page', () => {
    expect(workspaceOf('abilities')).toBe('config');
    expect(workspaceOf('publore')).toBe('publish');
    expect(workspaceOf('lore')).toBe('lore');
    expect(defaultTab('publish')).toBe('pubconfig');
    expect(defaultTab('config')).toBe('roster');
    expect(defaultTab('dashboard')).toBeNull();
  });
  it('only categories with several kinds of page have views, and each view id is unique', () => {
    for (const views of Object.values(CATEGORY_VIEWS)) {
      const ids = views!.map(([v]) => v);
      expect(new Set(ids).size).toBe(ids.length);
      expect(ids.length).toBeGreaterThan(1);
    }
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
