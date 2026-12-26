import type { Layer } from '../../audio/sound-board';

/**
 * The Spiritual Monk (owner, 26/12/2026): struck bronze bowls, low chanting and breath for the man; ringing wood and heavy plate for the spirits he calls.
 * A struck bowl rings at uneven multiples of its lowest note, which is what tells it apart from an ordinary chime.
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

const bowl = (f: number, dur: number, gain: number, delay = 0): Layer[] => [
  tone('sine', f, f * 0.998, dur, gain, delay),
  tone('sine', f * 2.74, f * 2.73, dur * 0.7, gain * 0.45, delay),
  tone('sine', f * 5.18, f * 5.15, dur * 0.4, gain * 0.22, delay),
];
/** Voices a fifth apart on one held breath. */
const chant = (f: number, dur: number, gain: number, delay = 0): Layer[] => [
  tone('sawtooth', f, f * 0.99, dur, gain * 0.22, delay, dur * 0.3),
  tone('sine', f, f, dur, gain, delay, dur * 0.3),
  tone('triangle', f * 1.5, f * 1.5, dur, gain * 0.4, delay, dur * 0.35),
];
/** Something of great weight coming down. */
const weight = (f: number, dur: number, gain: number, delay = 0): Layer => tone('sine', f, f * 0.42, dur, gain, delay);

export const JADE_RECIPES: Readonly<Record<string, readonly Layer[]>> = {
  // His own blows: an open hand, with the barrier's ring behind it.
  'jade-palm': [
    tone('sine', 210, 95, 0.09, 0.5),
    noise('bandpass', 1500, 700, 0.07, 0.42, 1.2),
    ...bowl(523, 0.22, 0.07, 0.01),
  ],
  'jade-palm-heavy': [weight(130, 0.24, 0.8), noise('lowpass', 1700, 300, 0.16, 0.5), ...bowl(262, 0.7, 0.17, 0.01)],
  'jade-hover': [noise('bandpass', 420, 760, 0.16, 0.1, 1.4, 0, 0.05)],

  // Jade Monkey King.
  'jade-chant': [...chant(123, 0.8, 0.26), noise('bandpass', 600, 1500, 0.7, 0.1, 2, 0.1, 0.3)],
  'king-rise': [
    weight(92, 0.55, 0.75),
    ...bowl(196, 1.3, 0.24, 0.04),
    crackle(0.5, 0.26, 18),
    noise('bandpass', 2300, 3900, 0.35, 0.16, 5, 0.22),
  ],
  // The staff: hard, ringing wood shod with metal, and a deep hum when it is swung at full length.
  'staff-swing': [
    noise('bandpass', 520, 1500, 0.16, 0.42, 1.3, 0, 0.03),
    tone('triangle', 190, 330, 0.16, 0.14, 0, 0.04),
    weight(150, 0.12, 0.45, 0.04),
  ],
  'staff-knock': [
    tone('triangle', 610, 520, 0.07, 0.5),
    tone('sine', 1240, 1180, 0.06, 0.26),
    noise('bandpass', 760, 1700, 0.11, 0.3, 1.5),
  ],
  'jade-thrust': [
    noise('bandpass', 2400, 800, 0.09, 0.4, 2),
    tone('triangle', 470, 390, 0.09, 0.34, 0.02),
    weight(125, 0.16, 0.62, 0.01),
  ],
  'staff-smash': [
    noise('bandpass', 300, 1100, 0.2, 0.42, 1.1, 0, 0.05),
    weight(84, 0.36, 0.95, 0.03),
    tone('triangle', 360, 250, 0.16, 0.4, 0.03),
    ...bowl(233, 0.5, 0.12, 0.04),
  ],
  'staff-ready': [
    tone('triangle', 560, 510, 0.05, 0.3),
    tone('triangle', 640, 590, 0.05, 0.3, 0.09),
    noise('bandpass', 700, 1300, 0.26, 0.2, 2, 0.05, 0.1),
  ],
  'reaching-staff': [
    noise('bandpass', 500, 3400, 0.18, 0.55, 1.3),
    tone('sawtooth', 130, 520, 0.18, 0.12),
    ...bowl(415, 0.5, 0.16, 0.12),
  ],
  'cloud-step': [noise('lowpass', 900, 2600, 0.24, 0.3, 0.8, 0, 0.1), tone('sine', 520, 880, 0.24, 0.1, 0.02, 0.1)],
  'cloud-somersault': [
    noise('bandpass', 900, 2600, 0.2, 0.44, 0.9, 0, 0.05),
    noise('bandpass', 1100, 3000, 0.2, 0.4, 0.9, 0.2, 0.05),
    tone('sine', 420, 980, 0.36, 0.12, 0, 0.08),
  ],
  'staff-cyclone': [
    noise('bandpass', 420, 2100, 0.3, 0.5, 1.1, 0, 0.06),
    noise('bandpass', 500, 2500, 0.28, 0.46, 1.1, 0.2, 0.05),
    tone('triangle', 150, 260, 0.44, 0.2, 0, 0.08),
    weight(96, 0.34, 0.55, 0.04),
  ],
  'pillar-vault': [
    tone('triangle', 430, 360, 0.08, 0.45),
    noise('lowpass', 480, 1900, 0.4, 0.44, 1, 0, 0.05),
    weight(98, 0.2, 0.6),
  ],
  'pillar-slam': [
    weight(58, 0.8, 1),
    noise('lowpass', 2400, 180, 0.42, 0.66),
    crackle(0.5, 0.42, 22),
    ...bowl(131, 0.9, 0.2, 0.02),
  ],
  'king-order': [tone('triangle', 523, 784, 0.14, 0.2, 0, 0.02), tone('triangle', 784, 1175, 0.2, 0.16, 0.09, 0.02)],

  // What each of their weapons sounds like as it lands.
  'reaching-staff-hit': [weight(118, 0.26, 0.8), tone('triangle', 540, 430, 0.09, 0.42), ...bowl(392, 0.4, 0.12)],
  'cloud-somersault-hit': [
    tone('triangle', 720, 600, 0.07, 0.45),
    noise('bandpass', 2600, 1100, 0.1, 0.4),
    ...bowl(988, 0.32, 0.1, 0.01),
  ],
  'staff-cyclone-hit': [noise('bandpass', 2600, 640, 0.18, 0.55, 1.1), weight(104, 0.24, 0.6), ...bowl(330, 0.36, 0.1)],
  'celestial-sweep-hit': [weight(80, 0.4, 0.9), noise('bandpass', 1500, 320, 0.26, 0.55), ...bowl(220, 0.6, 0.14)],
  'celestial-cleave-hit': [weight(58, 0.6, 1), crackle(0.36, 0.34, 14), ...bowl(175, 0.8, 0.14, 0.02)],
  'celestial-thrust-hit': [
    weight(96, 0.3, 0.85),
    noise('bandpass', 3400, 700, 0.16, 0.5, 1.6),
    ...bowl(294, 0.5, 0.12),
  ],
  'celestial-slam-hit': [weight(44, 0.9, 1), noise('lowpass', 1900, 110, 0.5, 0.6), crackle(0.6, 0.4, 24)],
  'guardian-land': [weight(70, 0.4, 0.7), ...bowl(196, 0.6, 0.14)],
  'sanctuary-mend': [...bowl(523, 0.7, 0.12), tone('sine', 784, 1046, 0.5, 0.08, 0.08, 0.1)],
  'command-mark': [tone('triangle', 392, 784, 0.18, 0.2, 0, 0.02), noise('bandpass', 1400, 2800, 0.2, 0.16, 2, 0.04)],
  'celestial-land': [weight(48, 1, 1), noise('lowpass', 1400, 120, 0.6, 0.5), ...bowl(131, 1.1, 0.18, 0.02)],

  // Jade Palm: a breath drawn in, a great hand pushing the air ahead of it, and the flat of it landing.
  'jade-gather': [noise('bandpass', 2600, 480, 0.24, 0.24, 2, 0, 0.16), tone('sine', 660, 330, 0.24, 0.14, 0, 0.12)],
  'great-palm': [
    weight(118, 0.42, 0.85),
    noise('bandpass', 340, 1700, 0.5, 0.5, 0.9, 0, 0.04),
    ...bowl(330, 0.7, 0.18),
  ],
  'great-palm-hit': [weight(92, 0.32, 0.95), noise('lowpass', 2300, 380, 0.16, 0.55), ...bowl(440, 0.4, 0.12, 0.01)],

  // Guardian Intercept.
  'jade-ward-call': [...chant(98, 0.46, 0.28), ...bowl(294, 0.4, 0.1, 0.05)],
  'guardian-rise': [
    weight(74, 0.5, 0.9, 0.05),
    noise('bandpass', 1500, 900, 0.18, 0.4, 3, 0.05),
    noise('bandpass', 1300, 800, 0.2, 0.44, 3, 0.2),
    weight(66, 0.42, 0.8, 0.2),
    ...bowl(147, 0.95, 0.2, 0.06),
  ],
  'shield-heave': [noise('lowpass', 520, 980, 0.22, 0.28, 1, 0, 0.12), tone('triangle', 240, 330, 0.2, 0.08, 0, 0.1)],
  'shield-bash': [noise('bandpass', 620, 1900, 0.17, 0.42, 1.2), weight(108, 0.18, 0.5)],
  'shield-bash-hit': [
    weight(104, 0.26, 0.9),
    noise('bandpass', 1750, 1200, 0.12, 0.5, 3.4),
    tone('triangle', 560, 520, 0.4, 0.2),
    tone('triangle', 1310, 1260, 0.24, 0.1),
  ],

  // Spiritual Sanctuary: a long breath in, then one great bell with its layers ringing after it.
  'jade-breath': [noise('bandpass', 380, 1050, 0.36, 0.26, 1.4, 0, 0.26)],
  'sanctuary-bell': [
    ...bowl(131, 2.1, 0.4),
    ...bowl(196, 1.5, 0.16, 0.14),
    ...bowl(262, 1.2, 0.13, 0.28),
    ...bowl(393, 1, 0.1, 0.42),
  ],

  // Spirit Command.
  'command-word': [...chant(147, 0.26, 0.36), noise('bandpass', 900, 1900, 0.16, 0.16, 2, 0.04)],
  'command-surge': [
    tone('triangle', 294, 880, 0.42, 0.24, 0, 0.05),
    tone('sine', 440, 1320, 0.42, 0.13, 0.07, 0.05),
    weight(110, 0.3, 0.55),
    crackle(0.36, 0.22, 14),
  ],

  // Celestial Guardian.
  'celestial-chant': [
    ...chant(73, 1.6, 0.36),
    ...chant(110, 1.3, 0.24, 0.3),
    ...chant(147, 1, 0.18, 0.6),
    noise('lowpass', 160, 620, 1.4, 0.3, 1, 0.1, 0.9),
  ],
  'celestial-rise': [
    weight(62, 1.2, 1),
    ...bowl(98, 2.4, 0.34),
    noise('lowpass', 420, 2600, 0.95, 0.42, 1, 0, 0.35),
    crackle(1, 0.42, 40),
    tone('sawtooth', 146, 220, 0.9, 0.12, 0.25, 0.3),
  ],
  'celestial-draw': [
    noise('bandpass', 260, 900, 0.45, 0.36, 1.2, 0, 0.3),
    tone('triangle', 330, 520, 0.42, 0.1, 0, 0.25),
  ],
  'celestial-sweep': [noise('bandpass', 340, 1900, 0.36, 0.66, 0.9, 0, 0.09), weight(84, 0.42, 0.6, 0.05)],
  'celestial-cleave': [
    noise('bandpass', 2300, 260, 0.26, 0.6, 0.9),
    weight(68, 0.62, 1, 0.09),
    crackle(0.36, 0.36, 16),
  ],
  'celestial-thrust': [noise('bandpass', 620, 4200, 0.2, 0.62, 1.7), tone('sawtooth', 196, 92, 0.32, 0.2, 0.02)],
  'celestial-roar': [
    tone('sawtooth', 88, 132, 0.72, 0.3, 0, 0.2),
    tone('sawtooth', 131, 196, 0.7, 0.16, 0.05, 0.2),
    noise('lowpass', 380, 1500, 0.7, 0.4, 1, 0, 0.35),
  ],
  'celestial-slam': [
    weight(56, 1.4, 1.1),
    noise('lowpass', 3200, 130, 0.95, 0.8),
    crackle(1.1, 0.55, 46),
    ...bowl(82, 2.2, 0.32, 0.03),
    weight(44, 0.8, 0.7, 0.16),
  ],

  // The barrier: thick glass and a bowl cracking in the same instant.
  'jade-shatter': [
    noise('highpass', 2600, 5200, 0.32, 0.5),
    crackle(0.7, 0.55, 34),
    tone('triangle', 1760, 520, 0.36, 0.22),
    weight(120, 0.36, 0.75),
    ...bowl(277, 0.6, 0.16),
  ],
  'fin-jade': [
    ...chant(98, 1, 0.34),
    noise('bandpass', 420, 1300, 0.9, 0.18, 1.6, 0.05, 0.4),
    weight(70, 1, 1, 0.95),
    ...bowl(131, 2, 0.36, 0.95),
  ],
};
