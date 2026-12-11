import { describe, expect, it } from 'vitest';
import {
  CONFIG_PAGES,
  categoryMap,
  categorySettings,
  neighbour,
  pagesFor,
  splitItemLabel,
} from '../../../src/admin/config-pages';
import { CATEGORY_HELP, PAGE_HELP, STEP_HELP, settingHelp, WORKSPACE_HELP } from '../../../src/admin/help-text';
import { WORKSPACES } from '../../../src/admin/workspaces';
import { SETTINGS } from '../../../src/config/settings-registry';

// Owner, 13/12/2026: Game Configuration is several small pages, nothing goes missing, and every setting has a plain-language note.
describe('Game Configuration pages', () => {
  const pages = pagesFor(SETTINGS);

  it('puts every setting on exactly one page', () => {
    const ids = pages.flatMap((p) => p.settings.map((s) => s.id));
    expect(ids.length).toBe(SETTINGS.length);
    expect(new Set(ids).size).toBe(SETTINGS.length);
  });

  it('is split into several pages, none of them the whole list', () => {
    expect(pages.length).toBeGreaterThanOrEqual(6);
    for (const p of pages) expect(p.settings.length).toBeLessThan(SETTINGS.length);
    expect(pages.map((p) => p.page.label)).toEqual(
      expect.arrayContaining(['General', 'Combat', 'Match Rules', 'Finishers']),
    );
  });

  it('keeps related settings together', () => {
    const where = (id: string) => pages.find((p) => p.settings.some((s) => s.id === id))?.page.id;
    expect(where('clash.mashS')).toBe('combat');
    expect(where('electric.stunS')).toBe('combat');
    expect(where('tournament.regulationS')).toBe('rules');
    expect(where('throwing.reachM')).toBe('objects');
    expect(where('throw.knockdown.massRatio')).toBe('objects');
    expect(where('finisher.inferno.durationS')).toBe('finishers');
  });

  it('a setting no page claims still appears, on Advanced', () => {
    const extra = { ...SETTINGS[0]!, id: 'zz.unclaimed', group: 'Mystery' };
    const withExtra = pagesFor([...SETTINGS, extra]);
    expect(withExtra.at(-1)?.page.id).toBe('advanced');
    expect(withExtra.at(-1)?.settings.map((s) => s.id)).toEqual(['zz.unclaimed']);
  });

  it('Previous and Next stop at the ends', () => {
    expect(neighbour(0, 5, -1)).toBeNull();
    expect(neighbour(0, 5, 1)).toBe(1);
    expect(neighbour(4, 5, 1)).toBeNull();
    expect(neighbour(4, 5, -1)).toBe(3);
  });

  it('turns a throwable’s three damage rows into one table row', () => {
    expect(splitItemLabel('Chair (6 kg): damage base')).toEqual({ item: 'Chair (6 kg)', field: 'base' });
    expect(splitItemLabel('Pick-up reach (m)')).toBeNull();
  });
});

describe('info notes', () => {
  it('every setting, page, step and workspace has a note in plain words', () => {
    for (const s of SETTINGS) expect(settingHelp(s).length, s.id).toBeGreaterThan(25);
    for (const p of CONFIG_PAGES) expect(PAGE_HELP[p.id].length, p.id).toBeGreaterThan(25);
    for (const t of Object.values(STEP_HELP)) expect(t.length).toBeGreaterThan(25);
    for (const w of WORKSPACES) expect(WORKSPACE_HELP[w.id]?.length ?? 0, w.id).toBeGreaterThan(25);
  });

  it('avoids programmer words', () => {
    const jargon = /\b(json|null|undefined|boolean|enum|payload|hash|api|regex|struct)\b/i;
    for (const s of SETTINGS) expect(jargon.test(settingHelp(s)), `${s.id}: ${settingHelp(s)}`).toBe(false);
  });
});

// Owner, 13/12/2026: ten categories, and every registry setting lives in exactly one of them.
describe('Game Configuration categories', () => {
  it('claims every setting exactly once', () => {
    const map = categoryMap(SETTINGS);
    expect(map.size).toBe(SETTINGS.length);
    const ids = (
      ['roster', 'stats', 'abilities', 'combat', 'behaviour', 'modes', 'arenas', 'economy', 'ai', 'other'] as const
    ).flatMap((c) => categorySettings(c, SETTINGS).map((s) => s.id));
    expect(ids.length).toBe(SETTINGS.length);
    expect(new Set(ids).size).toBe(SETTINGS.length);
  });

  it('puts related settings in the category an admin would look in', () => {
    const map = categoryMap(SETTINGS);
    expect(map.get('clash.mashS')).toBe('combat');
    expect(map.get('throwing.reachM')).toBe('combat');
    expect(map.get('tournament.regulationS')).toBe('modes');
    expect(map.get('finisher.inferno.durationS')).toBe('roster');
    expect([...map.entries()].find(([id]) => id.startsWith('modes.'))?.[1]).toBe('modes');
    expect([...map.entries()].find(([id]) => id.startsWith('motion.'))?.[1]).toBe('other');
  });

  it('a setting no page claims falls into Other gameplay settings', () => {
    const extra = { ...SETTINGS[0]!, id: 'zz.unclaimed', group: 'Mystery' };
    expect(categoryMap([...SETTINGS, extra]).get('zz.unclaimed')).toBe('other');
  });

  it('every category has a purpose line and an explanation', () => {
    for (const c of [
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
    ]) {
      expect(CATEGORY_HELP[c]?.blurb.length ?? 0, c).toBeGreaterThan(20);
      expect(CATEGORY_HELP[c]?.help.length ?? 0, c).toBeGreaterThan(25);
    }
  });
});
