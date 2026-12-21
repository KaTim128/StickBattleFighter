import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, loadSettings, SETTINGS_STORAGE_KEY } from '../../../src/input/settings-store';
import {
  parseDetail,
  parseGraphicsChoice,
  presetDetail,
  resolveDetail,
  resolveGraphics,
} from '../../../src/rendering/graphics-quality';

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

  it("per-category detail: presets fill all six, custom uses the player's own, Performance Mode forces Low", () => {
    const custom = { ...presetDetail('high'), particles: 'low' as const, shadow: 'standard' as const };
    expect(resolveDetail('standard', custom, false, false)).toEqual(presetDetail('standard'));
    expect(resolveDetail('auto', custom, true, false)).toEqual(presetDetail('standard'));
    expect(resolveDetail('custom', custom, false, false)).toEqual(custom);
    expect(resolveDetail('custom', custom, false, true)).toEqual(presetDetail('low'));
    expect(resolveDetail('high', custom, false, true)).toEqual(presetDetail('low'));
  });

  it('bad saved levels fall back per key; the custom set and Performance Mode are saved and read back', () => {
    expect(parseDetail({ shadow: 'ultra', particles: 'low' })).toEqual({
      ...presetDetail('standard'),
      particles: 'low',
    });
    const text = JSON.stringify({
      ...DEFAULT_SETTINGS,
      graphics: 'custom',
      graphicsCustom: { ...presetDetail('low'), texture: 'high' },
      performanceMode: true,
    });
    const loaded = loadSettings({ getItem: (k) => (k === SETTINGS_STORAGE_KEY ? text : null), setItem: () => {} });
    expect(loaded.graphics).toBe('custom');
    expect(loaded.graphicsCustom.texture).toBe('high');
    expect(loaded.graphicsCustom.shadow).toBe('low');
    expect(loaded.performanceMode).toBe(true);
    expect(DEFAULT_SETTINGS.performanceMode).toBe(false);
  });
});
