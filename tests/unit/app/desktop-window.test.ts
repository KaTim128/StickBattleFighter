import { describe, expect, it } from 'vitest';
import { fitWindow } from '../../../src/app/desktop-window';
import { applySettings, SETTINGS } from '../../../src/config/settings-registry';
import { DISPLAY } from '../../../src/data/presentation/display';

/** Owner, 23/12/2026: desktop fullscreen is an admin choice; windowed play is the fullscreen picture, proportionally smaller. */
describe('windowed desktop play', () => {
  it('scales the whole screen-sized picture into the window and centres it, without distorting it', () => {
    const fit = fitWindow(1920, 1080, 1280, 600);
    expect(fit.scale).toBeCloseTo(600 / 1080, 6);
    expect(1080 * fit.scale + 2 * fit.top).toBeCloseTo(600, 6);
    expect(1920 * fit.scale + 2 * fit.left).toBeCloseTo(1280, 6);
    expect(fit.left).toBeGreaterThan(0);
    expect(fit.top).toBeCloseTo(0, 6);
  });
  it('is off unless an admin turns fullscreen off, as a two-way choice', () => {
    expect(DISPLAY.desktopFullscreen).toBe(1);
    const setting = SETTINGS.find((s) => s.id === 'display.desktopFullscreen');
    expect(setting?.options?.map((o) => o.value)).toEqual([1, 0]);
    applySettings({ 'display.desktopFullscreen': 0 });
    expect(DISPLAY.desktopFullscreen).toBe(0);
    applySettings({});
    expect(DISPLAY.desktopFullscreen).toBe(1);
  });
});
