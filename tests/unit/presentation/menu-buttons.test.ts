import { describe, expect, it } from 'vitest';
import { IMAGE_SLOTS } from '../../../src/assets/image-store';
import { SETTINGS } from '../../../src/config/settings-registry';
import {
  anchorPercent,
  BUTTON_LAYOUT,
  buttonStatus,
  layoutOf,
  MENU_BUTTONS,
  stateOf,
  UNPLACED,
} from '../../../src/data/presentation/menu-buttons';
import { LORE_KEY_PATTERN } from '../../../src/lore/lore-store';
import { MODES } from '../../../src/modes/registry';

describe('menu buttons (owner, 13/12/2026: every button editable, none excluded)', () => {
  it('lists every game mode of the registry plus the cards that are not modes', () => {
    const ids = new Set(MENU_BUTTONS.map((b) => b.id));
    for (const m of MODES) expect(ids.has(m.id), `mode ${m.id} has no editable button`).toBe(true);
    for (const extra of ['more', 'tutorial', 'open-zone']) expect(ids.has(extra)).toBe(true);
  });

  it('gives every button a picture slot, lore keys for title and description, and six placement settings', () => {
    const slots = new Set(IMAGE_SLOTS.map((s) => s.id));
    const settings = new Set(SETTINGS.map((s) => s.id));
    for (const b of MENU_BUTTONS) {
      expect(slots.has(b.imageSlot), `${b.id} picture slot`).toBe(true);
      expect(LORE_KEY_PATTERN.test(`mode:${b.id}:title`)).toBe(true);
      expect(LORE_KEY_PATTERN.test(`mode:${b.id}:desc`)).toBe(true);
      for (const part of ['title', 'desc'])
        for (const f of ['X', 'Y', 'Size']) expect(settings.has(`buttons.${b.id}.${part}${f}`)).toBe(true);
    }
  });

  it('starts unplaced and at normal size, so an untouched button looks as it always did', () => {
    for (const b of MENU_BUTTONS)
      for (const part of ['title', 'desc'] as const) {
        const l = layoutOf(b.id, part);
        expect(l).toEqual({ x: null, y: null, size: 1 });
      }
    expect(BUTTON_LAYOUT['tournament.titleX']).toBe(UNPLACED);
  });

  it('places a part only when both coordinates are set', () => {
    expect(layoutOf('tournament', 'title', { 'tournament.titleX': 20, 'tournament.titleY': -1 })).toMatchObject({
      x: null,
      y: null,
    });
    expect(
      layoutOf('tournament', 'title', {
        'tournament.titleX': 20,
        'tournament.titleY': 30,
        'tournament.titleSize': 1.5,
      }),
    ).toEqual({
      x: 20,
      y: 30,
      size: 1.5,
    });
  });

  it('keeps a dragged box inside its card whatever the pointer does', () => {
    expect(anchorPercent(-50, 100, 400)).toBe(0);
    expect(anchorPercent(9999, 100, 400)).toBe(100);
    expect(anchorPercent(150, 100, 400)).toBe(50);
    expect(anchorPercent(10, 400, 400)).toBe(0); // a box as wide as the card has no room to move
  });

  it('tells saved-here from published from original, per part', () => {
    expect(stateOf(true, true)).toBe('saved');
    expect(stateOf(false, true)).toBe('published');
    expect(stateOf(false, false)).toBe('default');
    const b = MENU_BUTTONS[0]!;
    const s = buttonStatus(b, {
      layoutSaved: () => true,
      layoutPublished: () => false,
      loreSaved: () => false,
      lorePublished: (k) => k.endsWith(':desc'),
      imageSaved: () => false,
      imagePublished: () => false,
    });
    expect(s).toEqual({ words: 'published', layout: 'saved', picture: 'default' });
  });
});
