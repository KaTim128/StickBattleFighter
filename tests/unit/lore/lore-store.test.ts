import { describe, expect, it } from 'vitest';
import { FIGHTER_OVERRIDES_KEY, LORE_MAX_CHARS, LoreStore } from '../../../src/lore/lore-store';

function storage() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m };
}

describe('lore store (admin lore management)', () => {
  it('shows temporary edits over published text over the built-in text, and resets the temporary layer', () => {
    const s = storage();
    const lore = new LoreStore({ 'fighter:inferno:bio': 'published bio' }, s);
    expect(lore.text('fighter:inferno:bio', 'built-in')).toBe('published bio');
    expect(lore.text('fighter:titan:bio', 'built-in')).toBe('built-in');
    expect(lore.setTemp('fighter:inferno:bio', '  my edit  ', 'built-in')).toBe(true);
    expect(lore.text('fighter:inferno:bio', 'built-in')).toBe('my edit');
    expect(lore.isEdited('fighter:inferno:bio')).toBe(true);
    // A new session (same storage) still has the temporary edit: it is temporary, not lost, until reset.
    expect(new LoreStore({ 'fighter:inferno:bio': 'published bio' }, s).text('fighter:inferno:bio', 'x')).toBe(
      'my edit',
    );
    lore.resetTemp();
    expect(lore.text('fighter:inferno:bio', 'built-in')).toBe('published bio');
  });

  it('rejects malformed keys and empty text, bounds length, and removes an edit that equals the base text', () => {
    const lore = new LoreStore({}, storage());
    expect(lore.setTemp('bad key', 'x', 'y')).toBe(false);
    expect(lore.setTemp('mode:tournament:desc', '   ', 'y')).toBe(false);
    lore.setTemp('mode:tournament:desc', 'z'.repeat(LORE_MAX_CHARS + 50), 'y');
    expect(lore.text('mode:tournament:desc', 'y')).toHaveLength(LORE_MAX_CHARS);
    lore.setTemp('mode:tournament:desc', 'y', 'y');
    expect(lore.isEdited('mode:tournament:desc')).toBe(false);
  });

  it('lists changes for review, and the publish payload keeps every published entry (nothing unrelated is overwritten)', () => {
    const lore = new LoreStore({ 'arena:office:desc': 'old office', 'mode:tag:desc': 'old tag' }, storage());
    lore.setTemp('arena:office:desc', 'new office', 'builtin');
    expect(lore.changes({})).toEqual([{ key: 'arena:office:desc', from: 'old office', to: 'new office' }]);
    expect(lore.publishPayload()).toEqual({
      version: 1,
      entries: { 'arena:office:desc': 'new office', 'mode:tag:desc': 'old tag' },
    });
  });

  it('presets save and load statistics, abilities and lore together, and can be deleted', () => {
    const s = storage();
    s.setItem(FIGHTER_OVERRIDES_KEY, '{"inferno":{"stats":{"maxHp":1100}}}');
    const lore = new LoreStore({}, s);
    lore.setTemp('fighter:inferno:bio', 'a bio', 'b');
    const p = lore.savePreset('Test A')!;
    lore.resetTemp();
    s.setItem(FIGHTER_OVERRIDES_KEY, '{}');
    expect(lore.loadPreset(p.id)).toBe(true);
    expect(lore.text('fighter:inferno:bio', 'b')).toBe('a bio');
    expect(s.getItem(FIGHTER_OVERRIDES_KEY)).toBe('{"inferno":{"stats":{"maxHp":1100}}}');
    lore.deletePreset(p.id);
    expect(lore.presets()).toHaveLength(0);
  });

  it('records published versions and restores one as temporary edits (reviewable, reversible)', () => {
    const lore = new LoreStore({}, storage());
    lore.setTemp('fighter:inferno:bio', 'v1 text', 'b');
    const v1 = lore.recordVersion('first');
    lore.setTemp('fighter:inferno:bio', 'v2 text', 'b');
    lore.recordVersion('second');
    expect(lore.versions()).toHaveLength(2);
    lore.resetTemp();
    expect(lore.restoreVersion(v1.id)).toBe(true);
    expect(lore.text('fighter:inferno:bio', 'b')).toBe('v1 text');
    expect(lore.restoreVersion('missing')).toBe(false);
  });

  it('drops temporary edits that the deployed published lore now has, and keeps the rest', () => {
    const s = storage();
    const before = new LoreStore({}, s);
    before.setTemp('fighter:inferno:bio', 'Now public.', 'built-in');
    before.setTemp('fighter:titan:bio', 'Still private.', 'built-in');
    // The deploy brought the first text into the published file.
    const after = new LoreStore({ 'fighter:inferno:bio': 'Now public.' }, s);
    expect(after.pruneTemp()).toBe(1);
    expect(after.tempEntries()).toEqual({ 'fighter:titan:bio': 'Still private.' });
    expect(after.text('fighter:inferno:bio', 'built-in')).toBe('Now public.');
    expect(after.pruneTemp()).toBe(0);
  });
});
