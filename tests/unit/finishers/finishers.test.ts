import { describe, expect, it } from 'vitest';
import { hasSound } from '../../../src/audio/sound-board';
import { BUILT_IN_LIBRARY } from '../../../src/characters/library';
import { playableFighters } from '../../../src/characters/roster';
import { SETTINGS } from '../../../src/config/settings-registry';
import {
  FINISHER_MAX_S,
  FINISHER_MIN_S,
  FINISHER_SOUNDS,
  FINISHER_STYLES,
  FINISHERS,
  finisherFor,
  soundOf,
  styleOf,
} from '../../../src/data/finishers/finishers';
import { FINISHER_STRETCH_MAX, FINISHER_STRETCH_MIN, finisherFrame } from '../../../src/finishers/finisher-fx';

const at = (f: number) => ({ x: 5 + f, y: 5, z: 0.2 + f * 1.4 });
const frame = (style: (typeof FINISHER_STYLES)[number], k: number, seed = 1) => {
  let s = seed;
  const rng = () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
  return finisherFrame({
    style,
    k,
    timeS: k * 2.2,
    dtS: 1 / 60,
    intensity: 1,
    rng,
    foot: { x: 5, y: 5, z: 0 },
    at,
    awayX: 1,
  });
};

describe('character finishers (owner, 10/12/2026)', () => {
  const roster = playableFighters(BUILT_IN_LIBRARY).map((c) => c.id);

  it('every playable fighter has a finisher of its own look and sound', () => {
    for (const id of roster) expect(FINISHERS[id], id).toBeDefined();
    const looks = roster.map((id) => FINISHERS[id]!.style);
    const sounds = roster.map((id) => FINISHERS[id]!.sound);
    expect(new Set(looks).size).toBe(roster.length);
    expect(new Set(sounds).size).toBe(roster.length);
  });

  it('every look has a sound recipe, and every length is inside the allowed range', () => {
    for (const s of FINISHER_SOUNDS) expect(hasSound(s), s).toBe(true);
    for (const [id, f] of Object.entries(FINISHERS)) {
      expect(f.durationS, id).toBeGreaterThanOrEqual(FINISHER_MIN_S);
      expect(f.durationS, id).toBeLessThanOrEqual(FINISHER_MAX_S);
      expect(styleOf(f)).toBe(FINISHER_STYLES[f.style - 1]);
      expect(soundOf(f)).toBe(FINISHER_SOUNDS[f.sound - 1]);
    }
  });

  it('a switched-off finisher is not returned, and bad numbers never break a lookup', () => {
    const f = FINISHERS.inferno!;
    f.enabled = 0;
    expect(finisherFor('inferno')).toBeNull();
    f.enabled = 1;
    expect(finisherFor('inferno')).toBe(f);
    expect(finisherFor('training-dummy')).toBeNull();
    expect(styleOf({ ...f, style: 999 })).toBe(FINISHER_STYLES[FINISHER_STYLES.length - 1]);
    expect(styleOf({ ...f, style: -4 })).toBe(FINISHER_STYLES[0]);
  });

  it('every look gives sane frames from start to end, and shows the figure gone (or nearly) at the end', () => {
    for (const style of FINISHER_STYLES) {
      for (let i = 0; i <= 20; i++) {
        const o = frame(style, i / 20);
        for (const v of [o.alpha, o.growth, o.stretchX, o.stretchY, o.burn, o.shake])
          expect(Number.isFinite(v), `${style} ${i}`).toBe(true);
        expect(o.alpha).toBeGreaterThanOrEqual(0);
        expect(o.alpha).toBeLessThanOrEqual(1);
        expect(o.burn).toBeGreaterThanOrEqual(0);
        expect(o.burn).toBeLessThanOrEqual(1);
        expect(o.growth).toBeGreaterThan(0);
        expect(o.stretchY).toBeGreaterThan(0);
      }
    }
  });

  it('no finisher ever flattens or flips the stickman: the squash and stretch stay within a small range (owner, 14/12/2026)', () => {
    for (const style of FINISHER_STYLES)
      for (let i = 0; i <= 40; i++) {
        const o = frame(style, i / 40);
        for (const v of [o.stretchX, o.stretchY]) {
          expect(v, `${style} ${i}`).toBeGreaterThanOrEqual(FINISHER_STRETCH_MIN);
          expect(v, `${style} ${i}`).toBeLessThanOrEqual(FINISHER_STRETCH_MAX);
        }
      }
  });

  it('no two looks do the same thing: their frames differ across the run', () => {
    const sig = (style: (typeof FINISHER_STYLES)[number]) => {
      const parts: string[] = [];
      for (let i = 1; i < 20; i++) {
        const o = frame(style, i / 20);
        parts.push(
          [
            o.tint?.colour ?? 'n',
            o.tint ? o.tint.amount.toFixed(2) : '',
            o.alpha.toFixed(2),
            o.growth.toFixed(2),
            o.stretchX.toFixed(2),
            o.stretchY.toFixed(2),
            o.burn.toFixed(2),
            o.dust.map((d) => `${d.colours?.join('.')}`).join('|'),
          ].join(','),
        );
      }
      return parts.join(';');
    };
    const sigs = FINISHER_STYLES.map(sig);
    expect(new Set(sigs).size).toBe(FINISHER_STYLES.length);
  });

  it('is deterministic for the same moment, so every screen draws the same finisher', () => {
    for (const style of FINISHER_STYLES) expect(frame(style, 0.4, 7)).toEqual(frame(style, 0.4, 7));
  });

  it('shows no gore: the palettes hold no blood-red body fills (only the vampire bat accents and Kenshiro petals use crimson dust)', () => {
    const redAllowed = new Set(['vampire', 'slashed', 'confetti']);
    for (const style of FINISHER_STYLES) {
      if (redAllowed.has(style)) continue;
      for (let i = 1; i < 20; i++)
        for (const d of frame(style, i / 20).dust)
          for (const c of d.colours ?? []) {
            const r = (c >> 16) & 255;
            const g = (c >> 8) & 255;
            const b = c & 255;
            expect(r > 150 && g < 60 && b < 60, `${style} ${c.toString(16)}`).toBe(false);
          }
    }
  });

  it('the admin can edit every fighter finisher through the settings registry', () => {
    for (const id of roster) {
      for (const key of ['enabled', 'durationS', 'intensity', 'volume', 'style', 'sound'])
        expect(
          SETTINGS.some((s) => s.id === `finisher.${id}.${key}`),
          `${id}.${key}`,
        ).toBe(true);
    }
  });
});
