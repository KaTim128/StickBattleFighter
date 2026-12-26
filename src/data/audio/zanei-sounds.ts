import type { Layer } from '../../audio/sound-board';

/**
 * Zanei (owner brief 23/12/2026): cloth, breath and air being taken away. Nothing of his rings. What marks a sound as his is the suck of air that comes
 * just before it, and a low note that slides down under it as if the floor had gone.
 */
const tone = (
  wave: OscillatorType,
  f0: number,
  f1: number,
  dur: number,
  gain: number,
  delay = 0,
  attack = 0,
): Layer => ({ tone: { wave, f0, f1, dur, gain, delay, ...(attack ? { attack } : {}) } });
const noise = (
  type: BiquadFilterType,
  freq: number,
  freqEnd: number,
  dur: number,
  gain: number,
  q = 1,
  delay = 0,
  attack = 0,
): Layer => ({ noise: { type, freq, freqEnd, dur, gain, q, delay, ...(attack ? { attack } : {}) } });
const crackle = (dur: number, gain: number, count: number): Layer => ({ crackle: { dur, gain, count } });

/** Air drawn in: a hiss that climbs and stops dead. */
const suck = (dur: number, gain: number, delay = 0, to = 2600): Layer =>
  noise('bandpass', 320, to, dur, gain, 1.6, delay, dur * 0.85);
/** The floor going away: a low note sliding down. */
const drop = (f: number, dur: number, gain: number, delay = 0): Layer => tone('sine', f, f * 0.36, dur, gain, delay);
/** Two voices a quarter tone apart that never settle: a whisper with a body. */
const murmur = (f: number, dur: number, gain: number, delay = 0): Layer[] => [
  tone('triangle', f, f * 0.93, dur, gain, delay, dur * 0.35),
  tone('triangle', f * 1.029, f * 0.95, dur, gain * 0.8, delay, dur * 0.4),
];
/** Cloth snapping tight. */
const snap = (f: number, gain: number, delay = 0): Layer => noise('highpass', f, f * 0.55, 0.045, gain, 0.8, delay);

export const ZANEI_RECIPES: Readonly<Record<string, readonly Layer[]>> = {
  // His blows: dry and quick, the wraps snapping a moment before the knuckle.
  'hit-shade-jab': [snap(3400, 0.34), tone('sine', 240, 120, 0.05, 0.5, 0.006)],
  'hit-shade-palm': [noise('bandpass', 1300, 620, 0.06, 0.5, 1), tone('sine', 190, 88, 0.08, 0.6, 0.004)],
  'hit-shade-elbow': [snap(2200, 0.24), tone('triangle', 330, 105, 0.06, 0.5), tone('sine', 150, 64, 0.11, 0.7, 0.008)],
  'hit-shade-crescent': [
    noise('bandpass', 700, 2300, 0.12, 0.3, 1.2, 0, 0.08),
    drop(170, 0.24, 0.85, 0.05),
    noise('lowpass', 1500, 260, 0.13, 0.55, 1, 0.05),
  ],
  'hit-shade-cutter': [noise('bandpass', 2600, 900, 0.08, 0.4, 1.4), tone('sine', 175, 92, 0.06, 0.5, 0.02)],
  'hit-shade-backfist': [
    snap(2900, 0.4),
    tone('triangle', 420, 150, 0.05, 0.42),
    tone('sine', 205, 96, 0.07, 0.4, 0.01),
  ],
  'hit-shade-knee': [tone('sine', 158, 58, 0.13, 0.85), noise('lowpass', 900, 220, 0.09, 0.45)],
  'hit-shade-moonwheel': [
    suck(0.09, 0.22),
    drop(135, 0.32, 1, 0.08),
    noise('lowpass', 2100, 200, 0.2, 0.6, 1, 0.08),
    snap(1800, 0.3, 0.08),
  ],
  'hit-shade-fall': [drop(150, 0.27, 0.95), noise('lowpass', 1300, 190, 0.17, 0.6), snap(2500, 0.2, 0.01)],

  // Shadow Veil: he is breathed in, streams past, and a sense goes out behind him.
  'shade-indraw': [suck(0.17, 0.36), tone('sine', 88, 150, 0.17, 0.3, 0, 0.1)],
  'shade-stream': [
    noise('bandpass', 1900, 380, 0.42, 0.42, 1.1, 0, 0.04),
    noise('lowpass', 420, 120, 0.42, 0.45, 1, 0, 0.05),
    ...murmur(196, 0.36, 0.09, 0.03),
  ],
  'shade-swallow': [drop(210, 0.5, 0.6), noise('lowpass', 2600, 140, 0.55, 0.42, 1.2)],

  // Shadow Jutsu: three seals clapped into each other, then one body becomes three.
  'shade-seals': [
    noise('bandpass', 1500, 1200, 0.03, 0.55, 2),
    noise('bandpass', 1750, 1300, 0.03, 0.5, 2, 0.13),
    noise('bandpass', 2050, 1450, 0.035, 0.6, 2, 0.27),
    ...murmur(147, 0.4, 0.13),
  ],
  'shade-split': [
    noise('bandpass', 500, 1700, 0.18, 0.34, 1.3, 0, 0.03),
    noise('bandpass', 640, 2200, 0.18, 0.3, 1.3, 0.07, 0.03),
    drop(118, 0.3, 0.6),
  ],
  'shade-clone-blow': [
    snap(2500, 0.28),
    tone('sine', 182, 80, 0.09, 0.62, 0.004),
    noise('lowpass', 1500, 380, 0.08, 0.32),
  ],

  // Shadow Substitution: a gasp, something hollow left standing, and what is inside it when it breaks.
  'shade-slip': [suck(0.08, 0.4, 0, 3300), snap(3100, 0.24, 0.07)],
  'shade-husk': [
    noise('lowpass', 700, 260, 0.2, 0.36),
    tone('triangle', 128, 122, 0.24, 0.24, 0.02),
    crackle(0.16, 0.12, 6),
  ],
  'shade-husk-burst': [
    crackle(0.28, 0.42, 20),
    drop(160, 0.45, 0.9),
    noise('lowpass', 3000, 150, 0.5, 0.6, 1),
    ...murmur(233, 0.5, 0.08, 0.05),
  ],

  // Shadow Orb: everything near it pulled in and pressed, let go, and the pressure back all at once.
  'shade-compress': [
    suck(0.52, 0.34, 0, 1500),
    tone('sawtooth', 62, 174, 0.54, 0.13, 0, 0.3),
    tone('sine', 72, 205, 0.54, 0.32, 0, 0.3),
  ],
  'shade-orb-thrust': [drop(260, 0.2, 0.6), noise('bandpass', 1000, 320, 0.24, 0.42, 1.2)],
  'shade-orb-burst': [
    drop(98, 0.8, 1),
    noise('lowpass', 1900, 90, 0.7, 0.8, 1),
    noise('bandpass', 420, 2400, 0.22, 0.22, 2, 0.12, 0.2),
    crackle(0.3, 0.2, 10),
  ],

  // Shadow Zone: a well filled to the brim, tipped over, and a lid put on the world.
  'shade-well': [tone('sine', 66, 98, 0.4, 0.42, 0, 0.2), noise('lowpass', 260, 620, 0.4, 0.3, 2, 0, 0.25)],
  'shade-spill': [noise('lowpass', 900, 200, 0.6, 0.5, 1.4, 0, 0.08), drop(104, 0.6, 0.5)],
  'shade-dome': [...murmur(110, 1.3, 0.17), noise('lowpass', 340, 210, 1.3, 0.3, 1, 0, 0.3)],

  // Shadow Storm: a wind that turns, two of them out of step, and being inside one.
  'shade-winds': [noise('bandpass', 260, 900, 0.55, 0.42, 2.4, 0, 0.3), tone('sine', 52, 104, 0.55, 0.4, 0, 0.35)],
  'shade-twisters': [
    noise('bandpass', 380, 820, 0.9, 0.42, 3, 0, 0.2),
    noise('bandpass', 560, 300, 0.95, 0.38, 3, 0.18, 0.2),
    drop(88, 0.9, 0.55),
  ],
  'shade-caught': [noise('bandpass', 720, 260, 0.6, 0.5, 2.6, 0, 0.06), ...murmur(174, 0.55, 0.1)],

  // Shadow Step Feint: here, not here, and a bomb where he was.
  'shade-flicker': [snap(2700, 0.26), snap(3500, 0.22, 0.05), suck(0.12, 0.2)],
  'shade-double': [noise('bandpass', 1400, 700, 0.2, 0.32, 1.2, 0, 0.02), tone('triangle', 311, 155, 0.18, 0.18)],
  'shade-smoke-bomb': [
    noise('highpass', 1900, 500, 0.07, 0.6, 0.8),
    noise('lowpass', 1100, 130, 0.75, 0.72, 0.9, 0.02),
    drop(140, 0.4, 0.8),
  ],

  // Shadow Impale: a finger laid on the floor, the floor giving, stone let through by something sharper.
  'shade-mark': [tone('sine', 116, 58, 0.5, 0.52, 0, 0.12), ...murmur(92, 0.6, 0.13)],
  'shade-sink': [noise('lowpass', 300, 90, 0.7, 0.55, 2.2, 0, 0.3), crackle(0.6, 0.2, 14)],
  'shade-spire': [
    noise('bandpass', 1500, 4200, 0.1, 0.42, 2.2),
    drop(112, 0.55, 1, 0.02),
    crackle(0.35, 0.44, 22),
    noise('lowpass', 1500, 160, 0.35, 0.55, 1, 0.02),
  ],

  // Shadow Realm: his hand on the ground, the light going out of the whole place, and the hush under it.
  'shade-realm-call': [tone('sine', 41, 82, 0.9, 0.55, 0, 0.6), suck(0.88, 0.3, 0, 1100), ...murmur(73, 0.9, 0.15)],
  'shade-realm-open': [
    drop(82, 1.6, 1),
    noise('lowpass', 2400, 70, 1.5, 0.7, 1),
    ...murmur(98, 1.8, 0.2, 0.15),
    noise('bandpass', 900, 240, 1.4, 0.22, 3, 0.2, 0.4),
  ],
  'shade-realm-hush': [...murmur(65, 1.1, 0.16), noise('lowpass', 180, 120, 1.1, 0.26, 1, 0, 0.4)],

  // His finisher.
  'fin-umbra': [
    suck(0.7, 0.34, 0, 900),
    ...murmur(82, 1.1, 0.2),
    drop(92, 1, 1, 0.85),
    noise('lowpass', 1500, 80, 0.9, 0.6, 1, 0.85),
  ],
};
