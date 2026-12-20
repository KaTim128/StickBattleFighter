import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, loadSettings, SETTINGS_STORAGE_KEY } from '../../../src/input/settings-store';
import { parseGraphicsChoice, resolveGraphics } from '../../../src/rendering/graphics-quality';

describe('graphics quality setting (owner, 20/12/2026)', () => {
  it('auto is Standard on modest devices and High elsewhere; a named choice wins', () => {
    expect(resolveGraphics('auto', true)).toBe('standard');
    expect(resolveGraphics('auto', false)).toBe('high');
    expect(resolveGraphics('high', true)).toBe('high');
    expect(resolveGraphics('low', false)).toBe('low');
  });

  it('an unknown or missing saved value falls back to auto', () => {
    expect(parseGraphicsChoice('ultra')).toBe('auto');
    expect(parseGraphicsChoice(undefined)).toBe('auto');
    expect(parseGraphicsChoice('low')).toBe('low');
  });

  it('is saved with the other settings and read back; old saves default to auto', () => {
    const store = (text: string) => ({
      getItem: (k: string) => (k === SETTINGS_STORAGE_KEY ? text : null),
      setItem: () => {},
    });
    expect(loadSettings(store(JSON.stringify({ ...DEFAULT_SETTINGS, graphics: 'high' }))).graphics).toBe('high');
    expect(loadSettings(store(JSON.stringify({ musicVolume: 0.5 }))).graphics).toBe('auto');
  });
});
