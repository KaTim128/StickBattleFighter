/**
 * Sound effects, synthesised in the browser with the Web Audio API (TD-033).
 * Every sound is ORIGINAL: built at runtime from noise bursts, filtered
 * sweeps and pitch-dropping thumps, in the punchy style the owner wants from
 * the Stickman Kombat 2D reference (spec §2) without using any of its audio.
 * No audio files, nothing to license. A small random pitch and level spread
 * keeps repeated hits from sounding identical.
 *
 * Browsers only allow audio after the first user input, so `unlock()` is
 * called on the first key or pointer press. Without Web Audio (tests, old
 * browsers) everything is a silent no-op.
 */

import { JADE_RECIPES } from '../data/audio/jade-sounds';
import { MOVE_RECIPES } from '../data/audio/move-sounds';
import { ZANEI_RECIPES } from '../data/audio/zanei-sounds';
import { customSounds } from './custom-sounds';

type Ctx = AudioContext;

interface NoiseSpec {
  dur: number;
  gain: number;
  type: BiquadFilterType;
  freq: number;
  freqEnd?: number;
  q?: number;
  attack?: number;
  delay?: number;
  /** Flame turbulence: the level trembles this many times a second (fire roars, owner 11/11/2026). */
  flutter?: number;
  /** Grit: overdrive the layer (0..1) for a rougher, angrier roar. */
  drive?: number;
}

interface ToneSpec {
  wave: OscillatorType;
  f0: number;
  f1: number;
  dur: number;
  gain: number;
  attack?: number;
  delay?: number;
  /** Grit: overdrive the tone (0..1), e.g. a growling roar under a meteor. */
  drive?: number;
}

export type Layer =
  | { noise: NoiseSpec }
  | { tone: ToneSpec }
  | { crackle: { dur: number; gain: number; count: number } };

/** Recipes by sound id (the ids attacks, impact profiles and abilities name). */
const RECIPES: Readonly<Record<string, readonly Layer[]>> = {
  ...MOVE_RECIPES,
  ...JADE_RECIPES,
  ...ZANEI_RECIPES,
  // Bare knuckles, light: a tight slap-crack over a short body thump.
  'punch-light': [
    { tone: { wave: 'sine', f0: 170, f1: 70, dur: 0.07, gain: 0.55 } },
    { noise: { dur: 0.05, gain: 0.55, type: 'bandpass', freq: 2300, q: 1.1 } },
    { noise: { dur: 0.012, gain: 0.3, type: 'highpass', freq: 5000 } },
  ],
  // A second light punch with a drier, higher slap (variety, TD-039 audio profiles).
  'punch-light-b': [
    { tone: { wave: 'sine', f0: 190, f1: 85, dur: 0.06, gain: 0.5 } },
    { noise: { dur: 0.045, gain: 0.5, type: 'bandpass', freq: 2900, q: 1.4 } },
    { noise: { dur: 0.01, gain: 0.25, type: 'highpass', freq: 6000 } },
  ],
  // A light kick: a flat, slapping thump (shin on body).
  'kick-light': [
    { tone: { wave: 'sine', f0: 140, f1: 60, dur: 0.11, gain: 0.6 } },
    { noise: { dur: 0.07, gain: 0.45, type: 'lowpass', freq: 1800, freqEnd: 600 } },
  ],
  // Parry: a bright, ringing deflection.
  parry: [
    { tone: { wave: 'triangle', f0: 1400, f1: 1350, dur: 0.25, gain: 0.18 } },
    { noise: { dur: 0.03, gain: 0.35, type: 'bandpass', freq: 4000, q: 2 } },
  ],
  // Movement: soft footfalls, a jump push-off and a landing thud.
  footstep: [
    { tone: { wave: 'sine', f0: 95, f1: 60, dur: 0.05, gain: 0.12 } },
    { noise: { dur: 0.03, gain: 0.06, type: 'lowpass', freq: 900 } },
  ],
  jump: [{ noise: { dur: 0.14, gain: 0.16, type: 'bandpass', freq: 700, freqEnd: 1600, q: 1, attack: 0.03 } }],
  land: [
    { tone: { wave: 'sine', f0: 110, f1: 55, dur: 0.1, gain: 0.35 } },
    { noise: { dur: 0.06, gain: 0.18, type: 'lowpass', freq: 800 } },
  ],
  // A body slamming into a wall.
  'wall-thud': [
    { tone: { wave: 'sine', f0: 80, f1: 40, dur: 0.22, gain: 0.8 } },
    { noise: { dur: 0.12, gain: 0.45, type: 'lowpass', freq: 700 } },
  ],
  // Bare knuckles, heavy: a deep thud with a crunchy snap on top.
  'punch-heavy': [
    { tone: { wave: 'sine', f0: 125, f1: 38, dur: 0.24, gain: 0.95 } },
    { tone: { wave: 'triangle', f0: 260, f1: 80, dur: 0.1, gain: 0.25 } },
    { noise: { dur: 0.15, gain: 0.7, type: 'lowpass', freq: 1500, freqEnd: 400 } },
    { noise: { dur: 0.035, gain: 0.4, type: 'bandpass', freq: 3200, q: 1.4 } },
  ],
  'kick-heavy': [
    { tone: { wave: 'sine', f0: 105, f1: 36, dur: 0.28, gain: 1 } },
    { noise: { dur: 0.2, gain: 0.6, type: 'lowpass', freq: 1000, freqEnd: 300 } },
    { noise: { dur: 0.05, gain: 0.32, type: 'bandpass', freq: 1900, q: 1.2 } },
  ],
  // Fist on forearms: a dull knock with a hard tick.
  block: [
    { tone: { wave: 'sine', f0: 210, f1: 130, dur: 0.06, gain: 0.35 } },
    { noise: { dur: 0.04, gain: 0.35, type: 'bandpass', freq: 3600, q: 2 } },
  ],
  /*
   * FIRE (owner, 11/11/2026: "firebolt sounds like a wooden plank"; reference whooshes studied
   * for their shape only, no audio used). A fire sound is a ROAR, not a knock: band-limited noise
   * that swells in over 0.1–0.4 s, sits low (150–700 Hz), trembles like a flame (`flutter`), and
   * leaves a crackle and a sizzling tail. Bigger fury = longer swell, deeper boom, more grit.
   */
  'fire-hit': [
    { tone: { wave: 'sine', f0: 130, f1: 50, dur: 0.16, gain: 0.55 } },
    { noise: { dur: 0.4, gain: 0.55, type: 'bandpass', freq: 650, freqEnd: 240, q: 0.7, attack: 0.02, flutter: 24 } },
    { noise: { dur: 0.3, gain: 0.12, type: 'highpass', freq: 3500, attack: 0.05, delay: 0.08 } },
    { crackle: { dur: 0.4, gain: 0.25, count: 9 } },
  ],
  // Inferno's fists and feet: the body hit, wrapped in a quick flame lick.
  'fire-punch-light': [
    { tone: { wave: 'sine', f0: 175, f1: 75, dur: 0.07, gain: 0.5 } },
    { noise: { dur: 0.04, gain: 0.45, type: 'bandpass', freq: 2400, q: 1.1 } },
    { noise: { dur: 0.2, gain: 0.32, type: 'bandpass', freq: 520, freqEnd: 1300, q: 0.8, attack: 0.015, flutter: 26 } },
    { crackle: { dur: 0.18, gain: 0.16, count: 4 } },
  ],
  'fire-punch-light-b': [
    { tone: { wave: 'sine', f0: 195, f1: 85, dur: 0.06, gain: 0.45 } },
    { noise: { dur: 0.04, gain: 0.42, type: 'bandpass', freq: 2900, q: 1.4 } },
    { noise: { dur: 0.22, gain: 0.3, type: 'bandpass', freq: 700, freqEnd: 1600, q: 0.9, attack: 0.02, flutter: 30 } },
    { crackle: { dur: 0.2, gain: 0.16, count: 5 } },
  ],
  'fire-kick-light': [
    { tone: { wave: 'sine', f0: 140, f1: 58, dur: 0.11, gain: 0.55 } },
    { noise: { dur: 0.26, gain: 0.36, type: 'bandpass', freq: 380, freqEnd: 1100, q: 0.7, attack: 0.02, flutter: 22 } },
    { crackle: { dur: 0.22, gain: 0.17, count: 5 } },
  ],
  'fire-punch-heavy': [
    { tone: { wave: 'sine', f0: 120, f1: 36, dur: 0.28, gain: 0.95, drive: 0.3 } },
    { noise: { dur: 0.03, gain: 0.45, type: 'bandpass', freq: 3200, q: 1.4 } },
    {
      noise: {
        dur: 0.55,
        gain: 0.65,
        type: 'bandpass',
        freq: 900,
        freqEnd: 220,
        q: 0.6,
        attack: 0.02,
        flutter: 20,
        drive: 0.4,
      },
    },
    { noise: { dur: 0.45, gain: 0.12, type: 'highpass', freq: 3800, attack: 0.08, delay: 0.1 } },
    { crackle: { dur: 0.5, gain: 0.26, count: 11 } },
  ],
  'fire-kick-heavy': [
    { tone: { wave: 'sine', f0: 100, f1: 32, dur: 0.32, gain: 1, drive: 0.35 } },
    {
      noise: {
        dur: 0.6,
        gain: 0.7,
        type: 'bandpass',
        freq: 800,
        freqEnd: 180,
        q: 0.6,
        attack: 0.025,
        flutter: 18,
        drive: 0.45,
      },
    },
    { noise: { dur: 0.5, gain: 0.12, type: 'highpass', freq: 3600, attack: 0.08, delay: 0.12 } },
    { crackle: { dur: 0.55, gain: 0.28, count: 12 } },
  ],
  // Fireball (owner, 11/11/2026). The charge: air rushing into the palm, a rising magical shimmer
  // over a swelling low hum, crackling as the core heats.
  'fireball-charge': [
    { noise: { dur: 0.42, gain: 0.3, type: 'bandpass', freq: 300, freqEnd: 1900, q: 1.2, attack: 0.3, flutter: 16 } },
    { tone: { wave: 'triangle', f0: 320, f1: 980, dur: 0.42, gain: 0.08, attack: 0.3 } },
    { tone: { wave: 'sine', f0: 55, f1: 95, dur: 0.42, gain: 0.22, attack: 0.25 } },
    { crackle: { dur: 0.4, gain: 0.1, count: 5 } },
  ],
  // The release: a powerful magical whoosh as the ball is hurled, a bright shimmer riding it.
  'fireball-cast': [
    {
      noise: {
        dur: 0.5,
        gain: 0.7,
        type: 'bandpass',
        freq: 900,
        freqEnd: 180,
        q: 0.7,
        attack: 0.02,
        flutter: 22,
        drive: 0.3,
      },
    },
    { noise: { dur: 0.35, gain: 0.18, type: 'highpass', freq: 4200, freqEnd: 2400, attack: 0.01 } },
    { tone: { wave: 'sine', f0: 140, f1: 60, dur: 0.3, gain: 0.35, drive: 0.2 } },
    { tone: { wave: 'triangle', f0: 1200, f1: 600, dur: 0.22, gain: 0.06 } },
    { crackle: { dur: 0.45, gain: 0.18, count: 7 } },
  ],
  // The connection: a deep explosive boom: a sub drop, a blast of roaring air, debris crackle and
  // a sizzling tail.
  'fireball-boom': [
    { tone: { wave: 'sine', f0: 78, f1: 26, dur: 0.6, gain: 1, drive: 0.35 } },
    { tone: { wave: 'triangle', f0: 160, f1: 45, dur: 0.22, gain: 0.45, drive: 0.3 } },
    {
      noise: {
        dur: 0.9,
        gain: 0.85,
        type: 'lowpass',
        freq: 1700,
        freqEnd: 180,
        attack: 0.005,
        flutter: 19,
        drive: 0.45,
      },
    },
    { noise: { dur: 0.08, gain: 0.5, type: 'bandpass', freq: 1800, q: 0.8 } },
    { noise: { dur: 0.7, gain: 0.12, type: 'highpass', freq: 4500, attack: 0.12, delay: 0.18 } },
    { crackle: { dur: 0.9, gain: 0.3, count: 18 } },
  ],
  // Fire Beam (owner, 11/11/2026). The 1 s charge: flames gathering round the body, a long swell
  // of roaring air over a rising hum, crackling hotter as it builds.
  'beam-charge': [
    { noise: { dur: 1, gain: 0.32, type: 'bandpass', freq: 220, freqEnd: 1300, q: 0.9, attack: 0.8, flutter: 14 } },
    { tone: { wave: 'sine', f0: 50, f1: 110, dur: 1, gain: 0.24, attack: 0.7 } },
    { tone: { wave: 'triangle', f0: 260, f1: 760, dur: 1, gain: 0.05, attack: 0.85 } },
    { crackle: { dur: 1, gain: 0.14, count: 12 } },
  ],
  // The beam: a sustained, concentrated roar of flame for its 1.4 s, gritty and fluttering.
  'beam-roar': [
    {
      noise: {
        dur: 1.45,
        gain: 0.7,
        type: 'bandpass',
        freq: 520,
        freqEnd: 420,
        q: 0.6,
        attack: 0.04,
        flutter: 26,
        drive: 0.4,
      },
    },
    { noise: { dur: 1.45, gain: 0.16, type: 'highpass', freq: 3400, attack: 0.05 } },
    { tone: { wave: 'sawtooth', f0: 82, f1: 70, dur: 1.4, gain: 0.12, attack: 0.04, drive: 0.3 } },
    { crackle: { dur: 1.45, gain: 0.22, count: 20 } },
  ],
  // The beam reaching someone: a searing hiss and a punch of heat.
  'beam-sear': [
    { tone: { wave: 'sine', f0: 120, f1: 50, dur: 0.18, gain: 0.55, drive: 0.2 } },
    { noise: { dur: 0.45, gain: 0.35, type: 'highpass', freq: 2600, freqEnd: 5200, attack: 0.01 } },
    { crackle: { dur: 0.5, gain: 0.2, count: 9 } },
  ],
  // ---- Rampage (owner, 12/11/2026): weight, stone and breath; no fire anywhere.
  // A short effortful grunt as he winds up.
  'rampage-grunt': [
    { tone: { wave: 'sawtooth', f0: 120, f1: 85, dur: 0.22, gain: 0.18, attack: 0.03, drive: 0.4 } },
    { noise: { dur: 0.2, gain: 0.22, type: 'bandpass', freq: 500, freqEnd: 320, q: 2, attack: 0.03 } },
  ],
  // The floor cracking under his fists, a split second before the shockwave.
  'ground-crack': [
    { noise: { dur: 0.12, gain: 0.5, type: 'highpass', freq: 1800, attack: 0.002 } },
    { crackle: { dur: 0.25, gain: 0.3, count: 10 } },
  ],
  // ---- Necro (owner, 12/11/2026): wood and bone, and the hollow, whispering hiss of drawn souls.
  // A staff cutting the air: a long, airy whoosh.
  'staff-whoosh': [
    { noise: { dur: 0.22, gain: 0.4, type: 'bandpass', freq: 600, freqEnd: 1600, q: 0.9, attack: 0.05 } },
    { tone: { wave: 'sine', f0: 160, f1: 90, dur: 0.06, gain: 0.3, delay: 0.12 } },
  ],
  // The staff slamming down: a hard wooden crack over a dark, booming pulse.
  'staff-slam': [
    { noise: { dur: 0.05, gain: 0.6, type: 'bandpass', freq: 1800, q: 1.4 } },
    { tone: { wave: 'sine', f0: 90, f1: 30, dur: 0.5, gain: 0.85, drive: 0.3 } },
    { noise: { dur: 0.45, gain: 0.25, type: 'bandpass', freq: 500, freqEnd: 250, q: 2, attack: 0.04, delay: 0.03 } },
  ],
  // Souls being drawn into the staff: a rising, breathy whisper.
  'soul-gather': [
    { noise: { dur: 0.4, gain: 0.32, type: 'bandpass', freq: 500, freqEnd: 1900, q: 3, attack: 0.25, flutter: 9 } },
    { tone: { wave: 'triangle', f0: 220, f1: 330, dur: 0.4, gain: 0.08, attack: 0.2 } },
  ],
  // Soul Drain flying: a hollow wail sliding down.
  'soul-cast': [
    { noise: { dur: 0.35, gain: 0.4, type: 'bandpass', freq: 1400, freqEnd: 600, q: 4, attack: 0.02 } },
    { tone: { wave: 'sine', f0: 520, f1: 260, dur: 0.35, gain: 0.12 } },
  ],
  // Gravity Vortex (Psion): a low swelling hum as the well opens, and a sharp outward crack as it flings everyone away.
  'gravity-open': [
    { tone: { wave: 'sine', f0: 90, f1: 220, dur: 0.7, gain: 0.35 } },
    { noise: { dur: 0.7, gain: 0.18, type: 'bandpass', freq: 500, freqEnd: 1800, q: 2, attack: 0.3 } },
  ],
  'gravity-burst': [
    { tone: { wave: 'sine', f0: 220, f1: 50, dur: 0.5, gain: 0.7 } },
    { noise: { dur: 0.5, gain: 0.5, type: 'bandpass', freq: 2200, freqEnd: 300, q: 1.5, attack: 0.01 } },
  ],
  // Magix (owner, 25/11/2026): the stage-magic set. A puff of smoke with a sparkle, a rabbit's soft hops, confetti poppers, a riffled deck,
  // a card's snick, a wand's flick and its curse, the hat rummaged and popped, a mirror shattering, a bomb.
  'magic-poof': [
    { noise: { dur: 0.35, gain: 0.35, type: 'bandpass', freq: 900, freqEnd: 400, q: 1.2, attack: 0.02 } },
    { tone: { wave: 'sine', f0: 1500, f1: 2600, dur: 0.25, gain: 0.1, delay: 0.05 } },
    { tone: { wave: 'sine', f0: 2200, f1: 3200, dur: 0.2, gain: 0.07, delay: 0.14 } },
  ],
  'magic-reappear': [
    { noise: { dur: 0.3, gain: 0.4, type: 'bandpass', freq: 600, freqEnd: 1800, q: 1.4, attack: 0.01 } },
    { tone: { wave: 'sine', f0: 2800, f1: 1400, dur: 0.22, gain: 0.1 } },
  ],
  'hat-reveal': [
    { tone: { wave: 'triangle', f0: 500, f1: 1100, dur: 0.18, gain: 0.25 } },
    { crackle: { dur: 0.3, gain: 0.2, count: 12 } },
  ],
  'mirror-dust': [
    { noise: { dur: 0.7, gain: 0.35, type: 'lowpass', freq: 1200, freqEnd: 400, attack: 0.15 } },
    { tone: { wave: 'sine', f0: 600, f1: 1500, dur: 0.6, gain: 0.08, attack: 0.3 } },
  ],
  'rabbit-hop': [
    { tone: { wave: 'sine', f0: 320, f1: 520, dur: 0.1, gain: 0.25 } },
    { tone: { wave: 'sine', f0: 380, f1: 600, dur: 0.1, gain: 0.2, delay: 0.14 } },
  ],
  'confetti-pop': [
    { noise: { dur: 0.04, gain: 0.8, type: 'bandpass', freq: 2200, q: 1.2 } },
    { tone: { wave: 'sine', f0: 180, f1: 70, dur: 0.25, gain: 0.6 } },
    { crackle: { dur: 0.5, gain: 0.25, count: 22 } },
  ],
  'confetti-throw': [
    { noise: { dur: 0.25, gain: 0.3, type: 'bandpass', freq: 3000, freqEnd: 1500, q: 1, attack: 0.02 } },
    { crackle: { dur: 0.3, gain: 0.15, count: 14 } },
  ],
  'card-shuffle': [{ crackle: { dur: 0.35, gain: 0.3, count: 24 } }],
  'card-throw': [{ noise: { dur: 0.06, gain: 0.3, type: 'bandpass', freq: 3500, freqEnd: 1800, q: 2, attack: 0.005 } }],
  'card-hit': [
    { noise: { dur: 0.03, gain: 0.35, type: 'bandpass', freq: 2800, q: 2 } },
    { tone: { wave: 'triangle', f0: 700, f1: 420, dur: 0.05, gain: 0.08 } },
  ],
  'wand-flick': [
    { noise: { dur: 0.15, gain: 0.3, type: 'bandpass', freq: 1500, freqEnd: 4000, q: 2, attack: 0.01 } },
    { tone: { wave: 'sine', f0: 1800, f1: 3400, dur: 0.15, gain: 0.08 } },
  ],
  'wand-bolt': [
    { tone: { wave: 'triangle', f0: 900, f1: 500, dur: 0.3, gain: 0.18 } },
    { crackle: { dur: 0.3, gain: 0.15, count: 10 } },
  ],
  'wand-curse': [
    { tone: { wave: 'sawtooth', f0: 330, f1: 110, dur: 0.5, gain: 0.25, drive: 0.3 } },
    { noise: { dur: 0.4, gain: 0.25, type: 'bandpass', freq: 1200, freqEnd: 300, q: 3, attack: 0.02 } },
  ],
  'hat-rummage': [{ noise: { dur: 0.35, gain: 0.25, type: 'lowpass', freq: 900, attack: 0.1, flutter: 14 } }],
  'hat-pop': [
    { tone: { wave: 'sine', f0: 400, f1: 900, dur: 0.12, gain: 0.35 } },
    { noise: { dur: 0.05, gain: 0.5, type: 'bandpass', freq: 2000, q: 1.5 } },
  ],
  'mirror-shatter': [
    { crackle: { dur: 0.5, gain: 0.35, count: 20 } },
    { tone: { wave: 'triangle', f0: 2400, f1: 1200, dur: 0.3, gain: 0.1 } },
  ],
  'bomb-blast': [
    { tone: { wave: 'sine', f0: 140, f1: 40, dur: 0.5, gain: 0.9, drive: 0.35 } },
    { noise: { dur: 0.45, gain: 0.5, type: 'bandpass', freq: 1200, freqEnd: 250, q: 1, attack: 0.01 } },
  ],
  // Soul Drain landing: a dull hit and a sucking, rising whoosh (the life flowing back).
  'soul-drain-hit': [
    { tone: { wave: 'sine', f0: 140, f1: 55, dur: 0.2, gain: 0.7 } },
    { noise: { dur: 0.45, gain: 0.35, type: 'bandpass', freq: 400, freqEnd: 2200, q: 2.5, attack: 0.2, delay: 0.05 } },
  ],
  // Skeletal Brute (owner, 26/11/2026): the ground splitting and bones and armour clattering up out of it.
  'brute-rise': [
    { noise: { dur: 0.3, gain: 0.35, type: 'bandpass', freq: 900, freqEnd: 2400, q: 1.2, attack: 0.02 } },
    { crackle: { dur: 0.35, gain: 0.22, count: 12 } },
    { tone: { wave: 'triangle', f0: 1650, f1: 1500, dur: 0.18, gain: 0.05, delay: 0.04 } },
  ],
  // The skeletons settling into their armour: a clank, a rattle of bone and a scrape.
  'brute-clatter': [
    { tone: { wave: 'triangle', f0: 980, f1: 760, dur: 0.12, gain: 0.18 } },
    { noise: { dur: 0.05, gain: 0.55, type: 'bandpass', freq: 2600, q: 2 } },
    { noise: { dur: 0.45, gain: 0.28, type: 'bandpass', freq: 700, freqEnd: 300, q: 1.5, attack: 0.05, delay: 0.06 } },
    { crackle: { dur: 0.4, gain: 0.18, count: 8 } },
  ],
  // The ground answering a call from below: a deep, rumbling groan.
  'grave-call': [
    { tone: { wave: 'sawtooth', f0: 55, f1: 42, dur: 0.6, gain: 0.25, attack: 0.2, drive: 0.4 } },
    { noise: { dur: 0.6, gain: 0.3, type: 'lowpass', freq: 400, attack: 0.25 } },
  ],
  'grave-rumble': [{ noise: { dur: 0.6, gain: 0.4, type: 'lowpass', freq: 300, freqEnd: 120, attack: 0.1 } }],
  // Bone spikes and hands bursting up: a sharp crunch, rattling bone and a thud.
  'bone-eruption': [
    { tone: { wave: 'sine', f0: 100, f1: 35, dur: 0.4, gain: 0.9, drive: 0.35 } },
    { noise: { dur: 0.06, gain: 0.6, type: 'bandpass', freq: 2600, q: 1.5 } },
    { crackle: { dur: 0.5, gain: 0.3, count: 18 } },
  ],
  // A skeleton clawing out of the ground: gritty earth and a dry rattle of bones.
  'summon-rise': [
    { noise: { dur: 0.5, gain: 0.35, type: 'lowpass', freq: 700, freqEnd: 250, attack: 0.15 } },
    { crackle: { dur: 0.45, gain: 0.22, count: 12 } },
    { tone: { wave: 'triangle', f0: 380, f1: 300, dur: 0.18, gain: 0.08, delay: 0.25 } },
  ],
  // Gutrot (owner, 10/12/2026): a wet, low death-rattle groan.
  'gutrot-groan': [
    { tone: { wave: 'sawtooth', f0: 90, f1: 55, dur: 0.7, gain: 0.3, attack: 0.15, drive: 0.5 } },
    { noise: { dur: 0.7, gain: 0.25, type: 'lowpass', freq: 500, freqEnd: 200, attack: 0.1, flutter: 6 } },
  ],
  // Gutrot's Screech: a long, ragged shriek with a harsh rattle underneath.
  'gutrot-screech': [
    { tone: { wave: 'sawtooth', f0: 620, f1: 1500, dur: 1.0, gain: 0.3, attack: 0.1, drive: 0.7 } },
    { noise: { dur: 1.0, gain: 0.35, type: 'bandpass', freq: 1800, freqEnd: 3200, q: 1.4, attack: 0.1, flutter: 30 } },
    { tone: { wave: 'sine', f0: 60, f1: 45, dur: 0.9, gain: 0.4 } },
  ],
  // The Bloat's acid vomit: a gurgle, a wet spray and a slap of liquid.
  'gutrot-vomit': [
    { noise: { dur: 0.9, gain: 0.5, type: 'bandpass', freq: 500, freqEnd: 1300, q: 1.2, attack: 0.05, flutter: 14 } },
    { tone: { wave: 'sine', f0: 140, f1: 70, dur: 0.6, gain: 0.5, drive: 0.3 } },
    { crackle: { dur: 0.7, gain: 0.3, count: 20 } },
  ],
  // A zombie's bite: wet crunch and a short snarl.
  'gutrot-bite': [
    { noise: { dur: 0.12, gain: 0.6, type: 'bandpass', freq: 1600, q: 1.8, attack: 0.002 } },
    { tone: { wave: 'sawtooth', f0: 220, f1: 110, dur: 0.22, gain: 0.25, drive: 0.5 } },
    { crackle: { dur: 0.2, gain: 0.3, count: 8 } },
  ],
  // Finishers (owner, 10/12/2026): one sound each, named for its look (`fin-<style>`), each with its own character so no two finishers sound alike.
  // Inferno: a roaring whoosh of flame and a deep crackle.
  'fin-charred': [
    { noise: { dur: 1.6, gain: 0.5, type: 'bandpass', freq: 700, freqEnd: 300, q: 0.8, attack: 0.1 } },
    { crackle: { dur: 1.6, gain: 0.45, count: 36 } },
    { tone: { wave: 'sine', f0: 90, f1: 50, dur: 1.2, gain: 0.35 } },
  ],
  // Necro: a falling, hollow drone with a whispering swirl.
  'fin-void': [
    { tone: { wave: 'sawtooth', f0: 220, f1: 40, dur: 1.8, gain: 0.3, attack: 0.2, drive: 0.4 } },
    { noise: { dur: 1.8, gain: 0.3, type: 'bandpass', freq: 900, freqEnd: 200, q: 3, attack: 0.5 } },
  ],
  // Titan: a huge low boom, then a rolling rumble.
  'fin-crush': [
    { tone: { wave: 'sine', f0: 70, f1: 28, dur: 0.9, gain: 0.8, drive: 0.4 } },
    { noise: { dur: 0.35, gain: 0.7, type: 'lowpass', freq: 600, freqEnd: 120, q: 0.7, attack: 0.002 } },
    { noise: { dur: 1.5, gain: 0.3, type: 'lowpass', freq: 220, freqEnd: 80, q: 1, attack: 0.2 } },
  ],
  // Vesper: a swarm of flapping wings and a thin, rising shriek.
  'fin-vampire': [
    { noise: { dur: 1.4, gain: 0.35, type: 'bandpass', freq: 2600, freqEnd: 4200, q: 2, attack: 0.1 } },
    { tone: { wave: 'triangle', f0: 900, f1: 2100, dur: 0.9, gain: 0.18, attack: 0.1 } },
    { tone: { wave: 'sine', f0: 80, f1: 60, dur: 1.0, gain: 0.3 } },
  ],
  // Gutrot: a crowd of groans and wet snarls.
  'fin-swarm': [
    { tone: { wave: 'sawtooth', f0: 130, f1: 80, dur: 1.4, gain: 0.3, attack: 0.1, drive: 0.6 } },
    { noise: { dur: 1.4, gain: 0.35, type: 'bandpass', freq: 500, freqEnd: 900, q: 1.6, attack: 0.1 } },
    { crackle: { dur: 1.2, gain: 0.3, count: 18 } },
  ],
  // Goliath: a metal clang that rings and flakes away.
  'fin-statue': [
    { tone: { wave: 'square', f0: 320, f1: 300, dur: 1.2, gain: 0.25, drive: 0.5 } },
    { tone: { wave: 'sine', f0: 610, f1: 590, dur: 1.0, gain: 0.2 } },
    { crackle: { dur: 1.0, gain: 0.35, count: 26 } },
  ],
  // Aerion: a bright, rising chime-like sweep.
  'fin-light': [
    { tone: { wave: 'sine', f0: 400, f1: 1800, dur: 1.5, gain: 0.3, attack: 0.15 } },
    { tone: { wave: 'sine', f0: 800, f1: 3200, dur: 1.4, gain: 0.15, attack: 0.2 } },
    { noise: { dur: 1.4, gain: 0.12, type: 'highpass', freq: 5000, q: 0.6, attack: 0.3 } },
  ],
  // Voltar: sharp electric zaps and a buzz.
  'fin-shock': [
    { noise: { dur: 1.0, gain: 0.55, type: 'highpass', freq: 3000, q: 0.7, attack: 0.002 } },
    { tone: { wave: 'sawtooth', f0: 120, f1: 110, dur: 1.0, gain: 0.3, drive: 0.9 } },
    { crackle: { dur: 1.0, gain: 0.5, count: 30 } },
  ],
  // Psion: an eerie wobbling hum that collapses.
  'fin-mind': [
    { tone: { wave: 'sine', f0: 520, f1: 130, dur: 1.8, gain: 0.3, attack: 0.3 } },
    { tone: { wave: 'sine', f0: 524, f1: 126, dur: 1.8, gain: 0.3, attack: 0.3 } },
    { noise: { dur: 0.5, gain: 0.3, type: 'bandpass', freq: 200, q: 2, attack: 0.001 } },
  ],
  // Chronos: ticking clock and a falling hiss of sand.
  'fin-sand': [
    { crackle: { dur: 1.2, gain: 0.4, count: 14 } },
    { noise: { dur: 1.8, gain: 0.3, type: 'highpass', freq: 3500, freqEnd: 1500, q: 0.5, attack: 0.3 } },
    { tone: { wave: 'sine', f0: 1500, f1: 600, dur: 0.6, gain: 0.15 } },
  ],
  // Geargrind: a rising whine, clanks and a bang.
  'fin-overload': [
    { tone: { wave: 'sawtooth', f0: 200, f1: 1400, dur: 1.2, gain: 0.25, attack: 0.1, drive: 0.6 } },
    { noise: { dur: 0.4, gain: 0.8, type: 'lowpass', freq: 900, freqEnd: 150, q: 0.8, attack: 0.002 } },
    { crackle: { dur: 1.2, gain: 0.35, count: 24 } },
  ],
  // DX07: a rapid string of shots.
  'fin-riddled': [
    { crackle: { dur: 0.8, gain: 0.7, count: 14 } },
    { noise: { dur: 0.8, gain: 0.45, type: 'bandpass', freq: 1800, q: 1.2, attack: 0.001 } },
    { tone: { wave: 'sine', f0: 110, f1: 70, dur: 0.5, gain: 0.35 } },
  ],
  // Kenshiro: three thin blade swishes.
  'fin-slashed': [
    { noise: { dur: 0.25, gain: 0.55, type: 'bandpass', freq: 3600, freqEnd: 1200, q: 2.2, attack: 0.005 } },
    { noise: { dur: 0.6, gain: 0.5, type: 'bandpass', freq: 3200, freqEnd: 1400, q: 2.2, attack: 0.28 } },
    { tone: { wave: 'sine', f0: 1800, f1: 900, dur: 1.2, gain: 0.1, attack: 0.5 } },
  ],
  // Magix: a magic sparkle and a pop.
  'fin-confetti': [
    { tone: { wave: 'triangle', f0: 600, f1: 2400, dur: 0.6, gain: 0.25, attack: 0.05 } },
    { noise: { dur: 0.25, gain: 0.7, type: 'bandpass', freq: 1500, q: 0.9, attack: 0.002 } },
    { crackle: { dur: 1.0, gain: 0.3, count: 22 } },
  ],
  // Prismor: glassy ringing and a shatter.
  'fin-crystal': [
    { tone: { wave: 'sine', f0: 2200, f1: 2100, dur: 1.0, gain: 0.2 } },
    { tone: { wave: 'sine', f0: 3300, f1: 3150, dur: 0.9, gain: 0.15 } },
    { crackle: { dur: 0.9, gain: 0.55, count: 34 } },
  ],
  // Rawa: creaking vines and a wet squelch.
  'fin-marsh': [
    { noise: { dur: 1.6, gain: 0.35, type: 'bandpass', freq: 400, freqEnd: 250, q: 2, attack: 0.2 } },
    { tone: { wave: 'sawtooth', f0: 90, f1: 70, dur: 1.4, gain: 0.18, drive: 0.4 } },
    { crackle: { dur: 1.2, gain: 0.25, count: 12 } },
  ],
  // Reson: pulsing ring tones that crack apart.
  'fin-resonance': [
    { tone: { wave: 'sine', f0: 440, f1: 440, dur: 1.4, gain: 0.3, attack: 0.1 } },
    { tone: { wave: 'sine', f0: 880, f1: 870, dur: 1.4, gain: 0.2, attack: 0.1 } },
    { noise: { dur: 0.3, gain: 0.5, type: 'highpass', freq: 2500, q: 0.8, attack: 0.002 } },
  ],
  // Shroud: a soft airy exhale and a low whisper.
  'fin-vanish': [
    { noise: { dur: 1.6, gain: 0.35, type: 'bandpass', freq: 1200, freqEnd: 400, q: 1, attack: 0.3 } },
    { tone: { wave: 'sine', f0: 70, f1: 45, dur: 1.5, gain: 0.3, attack: 0.2 } },
  ],
  // Vexoris: bubbling hiss of gas.
  'fin-toxic': [
    { noise: { dur: 1.8, gain: 0.4, type: 'highpass', freq: 2000, freqEnd: 1000, q: 0.5, attack: 0.1 } },
    { crackle: { dur: 1.8, gain: 0.35, count: 30 } },
    { tone: { wave: 'sine', f0: 200, f1: 110, dur: 1.0, gain: 0.2 } },
  ],
  // Kurojin: a wet brush stroke and a slow drip.
  'fin-ink': [
    { noise: { dur: 0.7, gain: 0.4, type: 'bandpass', freq: 1400, freqEnd: 500, q: 1.1, attack: 0.05 } },
    { tone: { wave: 'sine', f0: 700, f1: 260, dur: 0.25, gain: 0.3 } },
    { tone: { wave: 'sine', f0: 90, f1: 60, dur: 1.2, gain: 0.3 } },
  ],
  // Bohemeth: a drumroll of thumps ending in a heavy hit.
  'fin-pummel': [
    { crackle: { dur: 0.8, gain: 0.8, count: 16 } },
    { noise: { dur: 0.8, gain: 0.35, type: 'lowpass', freq: 500, q: 0.8, attack: 0.002 } },
    { tone: { wave: 'sine', f0: 100, f1: 36, dur: 0.7, gain: 0.7, drive: 0.4 } },
  ],
  // Brock's finisher: a grinding crack as the body turns to stone, then a dry crumble.
  'fin-petrify': [
    { noise: { dur: 1.4, gain: 0.5, type: 'lowpass', freq: 600, freqEnd: 180, q: 1, attack: 0.1, flutter: 9 } },
    { crackle: { dur: 1.2, gain: 0.6, count: 22 } },
    { tone: { wave: 'sine', f0: 70, f1: 32, dur: 1.0, gain: 0.55, delay: 0.45 } },
  ],
  // Aquaris's finisher: a rising rush of water, then a splash.
  'fin-drown': [
    { tone: { wave: 'sine', f0: 220, f1: 640, dur: 0.6, gain: 0.3 } },
    { noise: { dur: 0.9, gain: 0.35, type: 'bandpass', freq: 900, freqEnd: 2600, q: 1.2, attack: 0.1, flutter: 9 } },
    { noise: { dur: 0.5, gain: 0.3, type: 'highpass', freq: 3000, freqEnd: 6000, q: 1, attack: 0.02, delay: 0.5 } },
  ],
  // Dr. Puncture's finisher: a run of tiny dry ticks (needles going in), a held thin tone as the body locks, then a soft exhale.
  'fin-pinned': [
    { crackle: { dur: 0.6, gain: 0.3, count: 6 } },
    { tone: { wave: 'sine', f0: 1800, f1: 1700, dur: 0.7, gain: 0.12, delay: 0.5 } },
    { noise: { dur: 0.8, gain: 0.2, type: 'bandpass', freq: 1400, freqEnd: 500, q: 1, attack: 0.1, delay: 1.0 } },
  ],
  // Kahrok's finisher: a deep rumble of hooves that builds, one heavy thud, then settling dust.
  'fin-doorway': [
    { tone: { wave: 'sine', f0: 240, f1: 880, dur: 1.0, gain: 0.18, attack: 0.3 } },
    { noise: { dur: 0.7, gain: 0.22, type: 'bandpass', freq: 500, freqEnd: 2600, q: 2, attack: 0.2, delay: 0.6 } },
    { tone: { wave: 'sine', f0: 1200, f1: 90, dur: 0.35, gain: 0.4, delay: 1.35 } },
  ],
  'fin-stampede': [
    { noise: { dur: 1.0, gain: 0.4, type: 'lowpass', freq: 260, freqEnd: 90, q: 1, attack: 0.3, flutter: 12 } },
    { tone: { wave: 'sine', f0: 90, f1: 40, dur: 0.5, gain: 0.5, delay: 0.7 } },
    { noise: { dur: 0.8, gain: 0.22, type: 'bandpass', freq: 900, freqEnd: 400, q: 1, attack: 0.1, delay: 1.0 } },
  ],
  // Crazella's finisher: a brittle glassy crack, then a soft shimmering burst.
  // Mimic (owner brief 24/12/2026): a wet creak of bone for each reshaping, then each animal's own voice and blow.
  'mimic-shift-ape': [
    { crackle: { dur: 0.3, gain: 0.3, count: 7 } },
    { tone: { wave: 'sawtooth', f0: 70, f1: 130, dur: 0.35, gain: 0.22 } },
  ],
  'mimic-shift-cat': [
    { crackle: { dur: 0.22, gain: 0.25, count: 6 } },
    { noise: { dur: 0.3, gain: 0.25, type: 'highpass', freq: 3200, freqEnd: 5200, q: 1 } },
  ],
  'mimic-shift-croc': [
    { crackle: { dur: 0.32, gain: 0.3, count: 10 } },
    { noise: { dur: 0.35, gain: 0.2, type: 'bandpass', freq: 500, freqEnd: 250, q: 3 } },
  ],
  'mimic-shift-eagle': [
    { crackle: { dur: 0.2, gain: 0.22, count: 5 } },
    { noise: { dur: 0.35, gain: 0.3, type: 'bandpass', freq: 800, freqEnd: 2200, q: 1.5, attack: 0.08 } },
  ],
  'mimic-shift-bear': [
    { crackle: { dur: 0.34, gain: 0.32, count: 8 } },
    { tone: { wave: 'sawtooth', f0: 55, f1: 95, dur: 0.45, gain: 0.25 } },
  ],
  'mimic-ape-roar': [
    { tone: { wave: 'sawtooth', f0: 190, f1: 90, dur: 0.45, gain: 0.3 } },
    { crackle: { dur: 0.3, gain: 0.2, count: 12 } },
  ],
  'mimic-ape-slam': [
    { tone: { wave: 'sine', f0: 100, f1: 34, dur: 0.35, gain: 0.55 } },
    { noise: { dur: 0.25, gain: 0.35, type: 'lowpass', freq: 500, q: 0.7 } },
  ],
  'mimic-cat-pounce': [
    { noise: { dur: 0.3, gain: 0.3, type: 'bandpass', freq: 1500, freqEnd: 3600, q: 2 } },
    { tone: { wave: 'sawtooth', f0: 420, f1: 620, dur: 0.22, gain: 0.14 } },
  ],
  'mimic-cat-bite': [
    { crackle: { dur: 0.16, gain: 0.45, count: 5 } },
    { tone: { wave: 'sawtooth', f0: 210, f1: 150, dur: 0.3, gain: 0.2 } },
  ],
  'mimic-cat-claw': [
    { noise: { dur: 0.12, gain: 0.42, type: 'highpass', freq: 2600, freqEnd: 1200, q: 1.4 } },
    { crackle: { dur: 0.1, gain: 0.3, count: 4 } },
  ],
  'mimic-croc-tail': [
    { noise: { dur: 0.32, gain: 0.4, type: 'bandpass', freq: 300, freqEnd: 1300, q: 1.2, attack: 0.1 } },
    { tone: { wave: 'sine', f0: 120, f1: 45, dur: 0.22, gain: 0.35, delay: 0.14 } },
  ],
  'mimic-eagle-gust': [
    { noise: { dur: 0.45, gain: 0.5, type: 'bandpass', freq: 1100, freqEnd: 260, q: 0.8, attack: 0.05 } },
    { tone: { wave: 'sine', f0: 90, f1: 50, dur: 0.25, gain: 0.3 } },
  ],
  'mimic-croc-lunge': [{ noise: { dur: 0.35, gain: 0.3, type: 'bandpass', freq: 350, freqEnd: 900, q: 2 } }],
  'mimic-croc-clamp': [
    { tone: { wave: 'square', f0: 260, f1: 60, dur: 0.12, gain: 0.4 } },
    { crackle: { dur: 0.25, gain: 0.4, count: 8 } },
  ],
  'mimic-eagle-cry': [
    { tone: { wave: 'triangle', f0: 2300, f1: 1500, dur: 0.45, gain: 0.25, attack: 0.03 } },
    { tone: { wave: 'sawtooth', f0: 2350, f1: 1540, dur: 0.4, gain: 0.08 } },
  ],
  'mimic-eagle-strike': [
    { noise: { dur: 0.18, gain: 0.45, type: 'highpass', freq: 1800, q: 1 } },
    { tone: { wave: 'sine', f0: 150, f1: 50, dur: 0.25, gain: 0.4 } },
  ],
  'mimic-bear-roar': [
    { tone: { wave: 'sawtooth', f0: 110, f1: 65, dur: 0.6, gain: 0.32, attack: 0.08 } },
    { noise: { dur: 0.55, gain: 0.18, type: 'lowpass', freq: 900, q: 1 } },
  ],
  'mimic-bear-maul': [
    { tone: { wave: 'sine', f0: 80, f1: 28, dur: 0.45, gain: 0.6 } },
    { crackle: { dur: 0.3, gain: 0.35, count: 9 } },
  ],
  'mimic-persona': [{ crackle: { dur: 0.4, gain: 0.28, count: 11 } }],
  'mimic-persona-take': [{ tone: { wave: 'sine', f0: 220, f1: 440, dur: 0.25, gain: 0.3 } }],
  // Mimic's finisher: bones creaking through many shapes, then a soft collapse.
  'fin-manyfaces': [
    { crackle: { dur: 1.1, gain: 0.35, count: 20 } },
    { tone: { wave: 'sine', f0: 300, f1: 60, dur: 0.5, gain: 0.35, delay: 1.1 } },
  ],
  // The Sorcerer's finisher: a high chime gathering, a falling star, then a scatter of glassy sparks.
  'fin-starfall': [
    { tone: { wave: 'sine', f0: 660, f1: 1320, dur: 0.7, gain: 0.2, attack: 0.2 } },
    { tone: { wave: 'triangle', f0: 1760, f1: 110, dur: 0.6, gain: 0.3, delay: 0.7 } },
    { crackle: { dur: 0.7, gain: 0.3, count: 9 } },
  ],
  // Hexon: chains rattle tight, then a deep golden gong as the seal swallows the body.
  'fin-shackled': [
    { crackle: { dur: 0.8, gain: 0.4, count: 26 } },
    { tone: { wave: 'sine', f0: 110, f1: 55, dur: 0.9, gain: 0.55, delay: 0.75 } },
    { tone: { wave: 'triangle', f0: 440, f1: 420, dur: 0.8, gain: 0.12, delay: 0.75 } },
  ],
  'fin-heartbreak': [
    { tone: { wave: 'triangle', f0: 880, f1: 440, dur: 0.5, gain: 0.35 } },
    { crackle: { dur: 0.5, gain: 0.45, count: 10 } },
    {
      noise: {
        dur: 0.9,
        gain: 0.3,
        type: 'highpass',
        freq: 3000,
        freqEnd: 6000,
        q: 1,
        attack: 0.05,
        flutter: 12,
        delay: 0.55,
      },
    },
  ],
  // Death's Dominion: a swelling choir-like hiss of souls (noise, no notes) and a low drone.
  'dominion-rise': [
    { noise: { dur: 0.9, gain: 0.4, type: 'bandpass', freq: 700, freqEnd: 1800, q: 2, attack: 0.6, flutter: 7 } },
    { tone: { wave: 'sawtooth', f0: 50, f1: 70, dur: 0.9, gain: 0.25, attack: 0.5, drive: 0.5 } },
  ],
  // Teleport out: a hollow, inward rush of breath (the body breaking into smoke).
  'teleport-out': [
    { noise: { dur: 0.3, gain: 0.4, type: 'bandpass', freq: 2200, freqEnd: 500, q: 2.5, attack: 0.02 } },
    { tone: { wave: 'sine', f0: 420, f1: 160, dur: 0.25, gain: 0.12 } },
  ],
  // Teleport in: a soft, low thump and a rising whisper as he reforms.
  'teleport-in': [
    { tone: { wave: 'sine', f0: 90, f1: 60, dur: 0.18, gain: 0.5 } },
    { noise: { dur: 0.35, gain: 0.3, type: 'bandpass', freq: 500, freqEnd: 1800, q: 2.5, attack: 0.12 } },
  ],
  // Ground Smash: a deep thud through the floor, rubble rattling down after it.
  'ground-smash': [
    { tone: { wave: 'sine', f0: 70, f1: 28, dur: 0.55, gain: 1, drive: 0.3 } },
    { noise: { dur: 0.5, gain: 0.7, type: 'lowpass', freq: 900, freqEnd: 150, attack: 0.004, drive: 0.3 } },
    { noise: { dur: 0.7, gain: 0.18, type: 'bandpass', freq: 2400, q: 0.8, attack: 0.05, delay: 0.08 } },
    { crackle: { dur: 0.8, gain: 0.3, count: 22 } },
  ],
  // Rampage Charge wind-up: a snort and the ground being pawed.
  'charge-stomp': [
    { noise: { dur: 0.3, gain: 0.45, type: 'bandpass', freq: 900, freqEnd: 500, q: 1.5, attack: 0.02 } },
    { noise: { dur: 0.25, gain: 0.35, type: 'bandpass', freq: 800, freqEnd: 450, q: 1.5, attack: 0.02, delay: 0.45 } },
    { tone: { wave: 'sine', f0: 90, f1: 60, dur: 0.12, gain: 0.4, delay: 0.75 } },
  ],
  // The charge: a stampede of heavy footfalls under a rush of air.
  'charge-rush': [
    { tone: { wave: 'sine', f0: 80, f1: 40, dur: 0.1, gain: 0.7 } },
    { tone: { wave: 'sine', f0: 80, f1: 40, dur: 0.1, gain: 0.7, delay: 0.16 } },
    { tone: { wave: 'sine', f0: 80, f1: 40, dur: 0.1, gain: 0.7, delay: 0.32 } },
    { tone: { wave: 'sine', f0: 80, f1: 40, dur: 0.1, gain: 0.7, delay: 0.48 } },
    { noise: { dur: 0.7, gain: 0.35, type: 'bandpass', freq: 600, freqEnd: 250, q: 0.6, attack: 0.05, flutter: 12 } },
  ],
  // The charge connecting: a crunching body blow.
  'charge-impact': [
    { tone: { wave: 'sine', f0: 110, f1: 35, dur: 0.35, gain: 0.95, drive: 0.4 } },
    { noise: { dur: 0.25, gain: 0.6, type: 'lowpass', freq: 1500, freqEnd: 300, attack: 0.003, drive: 0.3 } },
    { crackle: { dur: 0.3, gain: 0.25, count: 8 } },
  ],
  // A swing that found nothing (owner B7 miss slot): a thin dry swish, lighter than any hit.
  'whiff-miss': [
    { noise: { dur: 0.16, gain: 0.32, type: 'bandpass', freq: 900, freqEnd: 2400, q: 0.9, attack: 0.04 } },
  ],
  // An ability gathering power before it fires (owner B7 charge slot): a rising hum with a soft shimmer.
  'ability-charge': [
    { tone: { wave: 'sine', f0: 180, f1: 520, dur: 0.45, gain: 0.3, attack: 0.1 } },
    { noise: { dur: 0.4, gain: 0.12, type: 'highpass', freq: 3000, freqEnd: 6000, attack: 0.15 } },
  ],
  // A huge fist cutting the air.
  'heavy-whoosh': [
    { noise: { dur: 0.3, gain: 0.5, type: 'bandpass', freq: 380, freqEnd: 1100, q: 0.8, attack: 0.08 } },
  ],
  // Crushing Strike landing: a bone-deep crunch and a ringing thud.
  'crushing-impact': [
    { tone: { wave: 'sine', f0: 95, f1: 32, dur: 0.45, gain: 1, drive: 0.45 } },
    { noise: { dur: 0.08, gain: 0.6, type: 'bandpass', freq: 2200, q: 1.2 } },
    { noise: { dur: 0.35, gain: 0.5, type: 'lowpass', freq: 1100, freqEnd: 200, attack: 0.004 } },
    { tone: { wave: 'triangle', f0: 260, f1: 180, dur: 0.3, gain: 0.12, delay: 0.02 } },
  ],
  // Rampage Mode: a long bellowing roar, rough and rising.
  'rampage-roar': [
    { tone: { wave: 'sawtooth', f0: 85, f1: 140, dur: 0.8, gain: 0.35, attack: 0.15, drive: 0.6 } },
    { tone: { wave: 'sawtooth', f0: 128, f1: 210, dur: 0.8, gain: 0.18, attack: 0.15, drive: 0.5 } },
    {
      noise: {
        dur: 0.85,
        gain: 0.45,
        type: 'bandpass',
        freq: 700,
        freqEnd: 1100,
        q: 1,
        attack: 0.12,
        flutter: 20,
        drive: 0.3,
      },
    },
  ],
  // The rage taking hold: a burst of pressure and steam.
  'rage-burst': [
    { tone: { wave: 'sine', f0: 60, f1: 30, dur: 0.5, gain: 0.9, drive: 0.3 } },
    { noise: { dur: 0.9, gain: 0.35, type: 'highpass', freq: 2500, freqEnd: 1200, attack: 0.02 } },
  ],
  // His punches: heavier, deeper and meatier than a normal fighter's.
  'rampage-punch': [
    { tone: { wave: 'sine', f0: 120, f1: 45, dur: 0.16, gain: 0.85, drive: 0.25 } },
    { noise: { dur: 0.08, gain: 0.55, type: 'bandpass', freq: 1500, q: 1 } },
  ],
  'rampage-heavy-punch': [
    { tone: { wave: 'sine', f0: 105, f1: 32, dur: 0.32, gain: 1, drive: 0.4 } },
    { noise: { dur: 0.14, gain: 0.6, type: 'lowpass', freq: 1700, freqEnd: 400, attack: 0.002 } },
    { crackle: { dur: 0.25, gain: 0.2, count: 6 } },
  ],
  // Heavy feet: a low thump with each step, and a ground-shaking landing.
  'heavy-footstep': [{ tone: { wave: 'sine', f0: 70, f1: 40, dur: 0.09, gain: 0.4 } }],
  'heavy-land': [
    { tone: { wave: 'sine', f0: 75, f1: 30, dur: 0.25, gain: 0.8, drive: 0.2 } },
    { noise: { dur: 0.2, gain: 0.3, type: 'lowpass', freq: 600, attack: 0.003 } },
  ],
  // Flame Detonation (owner, 12/11/2026): the gathered fire bursting outward, a short sharp blast
  // with a deep thump and a rush of flame.
  'detonation-blast': [
    { tone: { wave: 'sine', f0: 95, f1: 28, dur: 0.5, gain: 1, drive: 0.4 } },
    { noise: { dur: 0.06, gain: 0.7, type: 'bandpass', freq: 1600, q: 0.8 } },
    {
      noise: {
        dur: 0.55,
        gain: 0.7,
        type: 'lowpass',
        freq: 2400,
        freqEnd: 250,
        attack: 0.003,
        flutter: 22,
        drive: 0.4,
      },
    },
    { crackle: { dur: 0.6, gain: 0.25, count: 14 } },
  ],
  // Fight countdown fallback (owner, 13/11/2026): only while the supplied countdown clip is still
  // loading. FIGHT: a huge impact on the word: a sub-bass drop, a cracking slam, a rush of air and a long
  // ringing metallic tail.
  'intro-fight': [
    { tone: { wave: 'sine', f0: 70, f1: 24, dur: 0.9, gain: 1, drive: 0.5 } },
    { noise: { dur: 0.08, gain: 0.9, type: 'bandpass', freq: 2200, q: 0.7 } },
    { noise: { dur: 0.7, gain: 0.7, type: 'lowpass', freq: 3000, freqEnd: 200, attack: 0.002, drive: 0.4 } },
    { noise: { dur: 0.5, gain: 0.3, type: 'highpass', freq: 3500, freqEnd: 1500, attack: 0.01 } },
    { tone: { wave: 'triangle', f0: 523, f1: 510, dur: 1.2, gain: 0.08, delay: 0.02 } },
    { tone: { wave: 'triangle', f0: 784, f1: 770, dur: 1, gain: 0.05, delay: 0.02 } },
  ],
  // ---- Shroud (owner, 12/11/2026): steel and cloth, breath and blood; quiet and close.
  // A blade cutting air: a thin, fast, high whistle.
  'knife-slash': [
    { noise: { dur: 0.13, gain: 0.45, type: 'bandpass', freq: 2400, freqEnd: 5200, q: 2.2, attack: 0.02 } },
    { tone: { wave: 'sine', f0: 3100, f1: 2600, dur: 0.06, gain: 0.03, delay: 0.03 } },
  ],
  'knife-slash-b': [
    { noise: { dur: 0.15, gain: 0.42, type: 'bandpass', freq: 1900, freqEnd: 4400, q: 2.6, attack: 0.025 } },
  ],
  // Steel drawn from a sheath: a short scraping ring.
  // Hexon: iron chains, heavy fists and low, ringing hex magic.
  'hex-brand': [
    { tone: { wave: 'sine', f0: 520, f1: 780, dur: 0.25, gain: 0.2, attack: 0.05 } },
    { tone: { wave: 'triangle', f0: 1040, f1: 1560, dur: 0.3, gain: 0.08, delay: 0.05 } },
  ],
  'witch-rush': [{ noise: { dur: 0.3, gain: 0.4, type: 'bandpass', freq: 500, freqEnd: 2200, q: 1.4, attack: 0.06 } }],
  'hex-punch-1': [
    { tone: { wave: 'sine', f0: 150, f1: 62, dur: 0.12, gain: 0.7 } },
    { noise: { dur: 0.09, gain: 0.4, type: 'lowpass', freq: 1500, freqEnd: 400, q: 1 } },
  ],
  'hex-punch-2': [
    { tone: { wave: 'sine', f0: 130, f1: 55, dur: 0.13, gain: 0.75 } },
    { noise: { dur: 0.1, gain: 0.42, type: 'lowpass', freq: 1800, freqEnd: 400, q: 1 } },
  ],
  'hex-detonate': [
    { tone: { wave: 'sine', f0: 95, f1: 38, dur: 0.4, gain: 0.9 } },
    { noise: { dur: 0.3, gain: 0.5, type: 'lowpass', freq: 2400, freqEnd: 300, q: 1 } },
    { tone: { wave: 'triangle', f0: 880, f1: 660, dur: 0.45, gain: 0.18, delay: 0.02 } },
  ],
  'chain-coil': [
    { crackle: { dur: 0.3, gain: 0.3, count: 14 } },
    { noise: { dur: 0.25, gain: 0.15, type: 'bandpass', freq: 2600, freqEnd: 3400, q: 4 } },
  ],
  'chain-fling': [
    { crackle: { dur: 0.35, gain: 0.4, count: 22 } },
    { noise: { dur: 0.3, gain: 0.35, type: 'bandpass', freq: 700, freqEnd: 3200, q: 1.6 } },
  ],
  'chain-hook': [
    { tone: { wave: 'triangle', f0: 1900, f1: 900, dur: 0.12, gain: 0.25 } },
    { tone: { wave: 'sine', f0: 140, f1: 60, dur: 0.14, gain: 0.6 } },
    { crackle: { dur: 0.2, gain: 0.35, count: 9 } },
  ],
  'chain-snare': [
    { crackle: { dur: 0.3, gain: 0.4, count: 14 } },
    { tone: { wave: 'triangle', f0: 1300, f1: 1700, dur: 0.16, gain: 0.2 } },
    { tone: { wave: 'sine', f0: 170, f1: 75, dur: 0.16, gain: 0.5 } },
  ],
  'witch-burrow': [
    { noise: { dur: 0.8, gain: 0.55, type: 'lowpass', freq: 180, freqEnd: 420, q: 1, attack: 0.2 } },
    { crackle: { dur: 0.7, gain: 0.25, count: 18 } },
  ],
  'grave-erupt': [
    { tone: { wave: 'sine', f0: 80, f1: 35, dur: 0.45, gain: 0.85 } },
    { crackle: { dur: 0.5, gain: 0.45, count: 30 } },
    { noise: { dur: 0.3, gain: 0.3, type: 'bandpass', freq: 900, freqEnd: 3000, q: 1.2 } },
  ],
  'grave-bind': [
    { tone: { wave: 'sine', f0: 110, f1: 48, dur: 0.22, gain: 0.7 } },
    { crackle: { dur: 0.35, gain: 0.45, count: 16 } },
    { tone: { wave: 'triangle', f0: 1500, f1: 700, dur: 0.16, gain: 0.2 } },
  ],
  'reaper-bite': [
    { tone: { wave: 'triangle', f0: 2100, f1: 420, dur: 0.12, gain: 0.35 } },
    { crackle: { dur: 0.16, gain: 0.5, count: 9 } },
    { tone: { wave: 'sine', f0: 150, f1: 60, dur: 0.14, gain: 0.6 } },
  ],
  'reaper-summon': [
    { crackle: { dur: 0.45, gain: 0.4, count: 24 } },
    { tone: { wave: 'triangle', f0: 330, f1: 660, dur: 0.4, gain: 0.2, delay: 0.1, attack: 0.1 } },
    { tone: { wave: 'sine', f0: 1320, f1: 1300, dur: 0.5, gain: 0.08, delay: 0.3 } },
  ],
  'hex-bolt': [
    { tone: { wave: 'sine', f0: 900, f1: 420, dur: 0.25, gain: 0.25 } },
    { noise: { dur: 0.2, gain: 0.15, type: 'highpass', freq: 3000, freqEnd: 5000, q: 1 } },
  ],
  'eclipse-chant': [
    { tone: { wave: 'sine', f0: 110, f1: 108, dur: 1.0, gain: 0.35, attack: 0.3 } },
    { tone: { wave: 'triangle', f0: 165, f1: 163, dur: 1.0, gain: 0.2, delay: 0.1, attack: 0.3 } },
    { tone: { wave: 'sine', f0: 220, f1: 330, dur: 0.9, gain: 0.12, delay: 0.3, attack: 0.3 } },
  ],
  'eclipse-open': [
    { tone: { wave: 'sine', f0: 70, f1: 70, dur: 1.4, gain: 0.6, attack: 0.05 } },
    { tone: { wave: 'triangle', f0: 440, f1: 435, dur: 1.2, gain: 0.14 } },
    { crackle: { dur: 0.8, gain: 0.2, count: 16 } },
  ],
  'eclipse-crash': [
    { tone: { wave: 'sine', f0: 70, f1: 28, dur: 0.9, gain: 1.0 } },
    { noise: { dur: 0.7, gain: 0.7, type: 'lowpass', freq: 3000, freqEnd: 200, q: 1 } },
    { crackle: { dur: 0.9, gain: 0.5, count: 40 } },
    { tone: { wave: 'triangle', f0: 660, f1: 330, dur: 0.7, gain: 0.2 } },
  ],
  'knife-draw': [
    { noise: { dur: 0.22, gain: 0.25, type: 'bandpass', freq: 3800, freqEnd: 6000, q: 6, attack: 0.04 } },
    { tone: { wave: 'triangle', f0: 2650, f1: 2600, dur: 0.25, gain: 0.03, delay: 0.08 } },
  ],
  // A thrown knife spinning away: a rising, fluttering whirr.
  // The blade going in: a wet, dull thud with a short sharp cut on top.
  'knife-stab': [
    { tone: { wave: 'sine', f0: 140, f1: 60, dur: 0.14, gain: 0.7 } },
    { noise: { dur: 0.05, gain: 0.45, type: 'bandpass', freq: 3200, q: 1.6 } },
    { noise: { dur: 0.18, gain: 0.25, type: 'lowpass', freq: 900, freqEnd: 300, attack: 0.01, delay: 0.02 } },
  ],
  'knife-slash-hit': [
    { tone: { wave: 'sine', f0: 160, f1: 70, dur: 0.1, gain: 0.55 } },
    { noise: { dur: 0.09, gain: 0.5, type: 'bandpass', freq: 4200, freqEnd: 2500, q: 1.4 } },
    { noise: { dur: 0.16, gain: 0.2, type: 'lowpass', freq: 700, attack: 0.01, delay: 0.03 } },
  ],
  // Rending Flurry: three quick cuts in a row.
  'knife-flurry': [
    { noise: { dur: 0.09, gain: 0.4, type: 'bandpass', freq: 2600, freqEnd: 5000, q: 2.4 } },
    { noise: { dur: 0.09, gain: 0.4, type: 'bandpass', freq: 2300, freqEnd: 4600, q: 2.4, delay: 0.08 } },
    { noise: { dur: 0.1, gain: 0.45, type: 'bandpass', freq: 2800, freqEnd: 5400, q: 2.4, delay: 0.16 } },
  ],
  // Rending Flurry (owner, 20/11/2026): three slashes, one sound each, matching the blows. Airy cloth-and-blade swishes
  // with a short wet bite on the end, rising a little in weight: two quick cuts, then a deeper, longer upward rip.
  'flurry-draw': [
    { noise: { dur: 0.09, gain: 0.2, type: 'bandpass', freq: 900, freqEnd: 1800, q: 0.9, attack: 0.02 } },
  ],
  'flurry-slash-1': [
    { noise: { dur: 0.11, gain: 0.42, type: 'bandpass', freq: 1700, freqEnd: 3400, q: 1.4, attack: 0.015 } },
    { noise: { dur: 0.05, gain: 0.35, type: 'lowpass', freq: 1500, freqEnd: 500, delay: 0.07 } },
  ],
  'flurry-slash-2': [
    { noise: { dur: 0.11, gain: 0.42, type: 'bandpass', freq: 3000, freqEnd: 1500, q: 1.4, attack: 0.015 } },
    { noise: { dur: 0.05, gain: 0.35, type: 'lowpass', freq: 1300, freqEnd: 450, delay: 0.07 } },
  ],
  'flurry-slash-3': [
    { noise: { dur: 0.2, gain: 0.55, type: 'bandpass', freq: 800, freqEnd: 2800, q: 1.1, attack: 0.03 } },
    { noise: { dur: 0.09, gain: 0.5, type: 'lowpass', freq: 1100, freqEnd: 300, delay: 0.14 } },
    { tone: { wave: 'sine', f0: 120, f1: 55, dur: 0.16, gain: 0.5, delay: 0.14 } },
  ],
  // The lunge: a low rush of dark cloth.
  'shade-rush': [
    { noise: { dur: 0.35, gain: 0.5, type: 'bandpass', freq: 300, freqEnd: 1200, q: 0.8, attack: 0.04, flutter: 18 } },
  ],
  // Bloodfade (owner, 13/11/2026): a sharp, bright metallic pierce, then the wet give of the wound.
  'blade-pierce': [
    { noise: { dur: 0.04, gain: 0.6, type: 'highpass', freq: 5200, attack: 0.002 } },
    { tone: { wave: 'triangle', f0: 3400, f1: 2900, dur: 0.07, gain: 0.05 } },
    { tone: { wave: 'sine', f0: 170, f1: 55, dur: 0.16, gain: 0.75, delay: 0.015 } },
    { noise: { dur: 0.2, gain: 0.3, type: 'lowpass', freq: 1100, freqEnd: 260, attack: 0.01, delay: 0.03 } },
  ],
  // Stalker Lunge (owner, 13/11/2026): three quick stabs, each its own pitch and bite.
  'blade-stab-1': [
    { noise: { dur: 0.035, gain: 0.5, type: 'bandpass', freq: 4200, q: 1.8 } },
    { tone: { wave: 'sine', f0: 150, f1: 70, dur: 0.1, gain: 0.55 } },
    { noise: { dur: 0.12, gain: 0.2, type: 'lowpass', freq: 900, freqEnd: 300, delay: 0.015 } },
  ],
  'blade-stab-2': [
    { noise: { dur: 0.035, gain: 0.5, type: 'bandpass', freq: 3500, q: 1.8 } },
    { tone: { wave: 'sine', f0: 130, f1: 60, dur: 0.1, gain: 0.6 } },
    { noise: { dur: 0.12, gain: 0.22, type: 'lowpass', freq: 800, freqEnd: 260, delay: 0.015 } },
  ],
  'blade-stab-3': [
    { noise: { dur: 0.05, gain: 0.6, type: 'bandpass', freq: 4800, q: 1.5 } },
    { tone: { wave: 'sine', f0: 120, f1: 45, dur: 0.16, gain: 0.75 } },
    { noise: { dur: 0.18, gain: 0.28, type: 'lowpass', freq: 1000, freqEnd: 220, attack: 0.01, delay: 0.02 } },
  ],
  // Shadow gathering round him: a breathy, hollow inhale.
  'shade-gather': [{ noise: { dur: 0.3, gain: 0.3, type: 'bandpass', freq: 600, freqEnd: 1500, q: 2.5, attack: 0.2 } }],
  // Hunting Frenzy: a building, ragged heartbeat and breath, then a sharp snap into the frenzy.
  'frenzy-build': [
    { tone: { wave: 'sine', f0: 60, f1: 50, dur: 0.12, gain: 0.7 } },
    { tone: { wave: 'sine', f0: 62, f1: 50, dur: 0.12, gain: 0.8, delay: 0.25 } },
    { tone: { wave: 'sine', f0: 64, f1: 50, dur: 0.12, gain: 0.9, delay: 0.45 } },
    { noise: { dur: 0.6, gain: 0.25, type: 'bandpass', freq: 500, freqEnd: 1300, q: 1.8, attack: 0.4, flutter: 9 } },
  ],
  // Curse of Decay (owner, 12/11/2026): rot gathered with a wet, sucking hiss; flung with a low,
  // sour groan; landing as a soft rotten splatter with a fizz; and, when it wears off, a dry crumble.
  'decay-gather': [
    { noise: { dur: 0.45, gain: 0.3, type: 'bandpass', freq: 500, freqEnd: 1400, q: 3, attack: 0.3, flutter: 11 } },
    { tone: { wave: 'triangle', f0: 70, f1: 95, dur: 0.45, gain: 0.18, attack: 0.3, drive: 0.3 } },
  ],
  'decay-cast': [
    { noise: { dur: 0.3, gain: 0.4, type: 'bandpass', freq: 900, freqEnd: 400, q: 2, attack: 0.02 } },
    { tone: { wave: 'sawtooth', f0: 160, f1: 85, dur: 0.3, gain: 0.14, drive: 0.4 } },
  ],
  'decay-hit': [
    { noise: { dur: 0.12, gain: 0.6, type: 'lowpass', freq: 900, attack: 0.004 } },
    { noise: { dur: 0.6, gain: 0.25, type: 'highpass', freq: 3200, freqEnd: 1800, attack: 0.05, flutter: 14 } },
    { tone: { wave: 'sine', f0: 140, f1: 60, dur: 0.2, gain: 0.35 } },
  ],
  'decay-fade': [
    { crackle: { dur: 0.5, gain: 0.25, count: 18 } },
    { noise: { dur: 0.4, gain: 0.12, type: 'bandpass', freq: 2400, freqEnd: 900, q: 1.5 } },
  ],
  // Hunting Frenzy's activation (owner, 12/11/2026): a light bulb bursting overhead. A brief
  // electric fizz, a sharp glassy pop, then thin shards tinkling down, with the frenzy's own snap
  // underneath. Original synthesis.
  'bulb-burst': [
    { tone: { wave: 'sawtooth', f0: 120, f1: 100, dur: 0.09, gain: 0.08, drive: 0.6 } },
    { noise: { dur: 0.05, gain: 0.9, type: 'highpass', freq: 2600, delay: 0.07 } },
    { tone: { wave: 'sine', f0: 2400, f1: 900, dur: 0.05, gain: 0.25, delay: 0.07 } },
    { noise: { dur: 0.05, gain: 0.35, type: 'bandpass', freq: 6200, q: 6, delay: 0.16 } },
    { noise: { dur: 0.04, gain: 0.3, type: 'bandpass', freq: 7400, q: 7, delay: 0.24 } },
    { noise: { dur: 0.05, gain: 0.25, type: 'bandpass', freq: 5600, q: 6, delay: 0.33 } },
    { noise: { dur: 0.04, gain: 0.18, type: 'bandpass', freq: 8000, q: 8, delay: 0.44 } },
    { tone: { wave: 'sine', f0: 90, f1: 30, dur: 0.4, gain: 0.7, drive: 0.4, delay: 0.08 } },
  ],
  'frenzy-snap': [
    { tone: { wave: 'sine', f0: 90, f1: 30, dur: 0.4, gain: 0.9, drive: 0.4 } },
    { noise: { dur: 0.06, gain: 0.6, type: 'bandpass', freq: 3000, q: 1.2 } },
    { noise: { dur: 0.5, gain: 0.3, type: 'highpass', freq: 2500, freqEnd: 1200, attack: 0.02 } },
  ],
  'fire-charge': [
    { noise: { dur: 0.28, gain: 0.22, type: 'bandpass', freq: 400, freqEnd: 1700, q: 1.5, attack: 0.16 } },
  ],
  'fire-whoosh': [
    { noise: { dur: 0.4, gain: 0.45, type: 'bandpass', freq: 260, freqEnd: 1400, q: 0.7, attack: 0.1, flutter: 24 } },
    { crackle: { dur: 0.35, gain: 0.12, count: 4 } },
  ],
  'fire-rush': [
    {
      noise: {
        dur: 0.55,
        gain: 0.5,
        type: 'bandpass',
        freq: 240,
        freqEnd: 1500,
        q: 0.7,
        attack: 0.08,
        flutter: 26,
        drive: 0.25,
      },
    },
    { noise: { dur: 0.5, gain: 0.12, type: 'highpass', freq: 2800, attack: 0.1 } },
    { crackle: { dur: 0.5, gain: 0.2, count: 10 } },
  ],
  'fire-burst-small': [
    { tone: { wave: 'sine', f0: 110, f1: 42, dur: 0.24, gain: 0.6 } },
    {
      noise: {
        dur: 0.45,
        gain: 0.55,
        type: 'lowpass',
        freq: 1300,
        freqEnd: 260,
        attack: 0.015,
        flutter: 23,
        drive: 0.25,
      },
    },
    { noise: { dur: 0.35, gain: 0.1, type: 'highpass', freq: 4000, attack: 0.08, delay: 0.1 } },
    { crackle: { dur: 0.45, gain: 0.22, count: 9 } },
  ],
  'ground-rumble': [
    { noise: { dur: 0.5, gain: 0.5, type: 'lowpass', freq: 320 } },
    { tone: { wave: 'sine', f0: 58, f1: 40, dur: 0.5, gain: 0.4 } },
  ],
  'fire-warning': [{ tone: { wave: 'sawtooth', f0: 280, f1: 640, dur: 0.42, gain: 0.07, attack: 0.1 } }],
  'fire-eruption': [
    { tone: { wave: 'sine', f0: 85, f1: 28, dur: 0.65, gain: 1 } },
    { noise: { dur: 0.75, gain: 0.8, type: 'lowpass', freq: 1400, freqEnd: 300 } },
    { crackle: { dur: 0.7, gain: 0.3, count: 12 } },
  ],
  // Eruption landing (owner: "doesn't feel that fire, no excitement"): a growling build-up while
  // aiming, a rushing launch, and a double explosion with a long, crackling, sizzling tail.
  'fire-roar': [
    {
      noise: {
        dur: 0.75,
        gain: 0.5,
        type: 'bandpass',
        freq: 260,
        freqEnd: 900,
        q: 0.7,
        attack: 0.45,
        flutter: 16,
        drive: 0.4,
      },
    },
    { tone: { wave: 'sawtooth', f0: 55, f1: 110, dur: 0.7, gain: 0.12, attack: 0.4, drive: 0.6 } },
    { crackle: { dur: 0.7, gain: 0.16, count: 10 } },
  ],
  'leap-whoosh': [
    {
      noise: {
        dur: 0.7,
        gain: 0.55,
        type: 'bandpass',
        freq: 300,
        freqEnd: 1800,
        q: 0.7,
        attack: 0.08,
        flutter: 24,
        drive: 0.3,
      },
    },
    { noise: { dur: 0.6, gain: 0.18, type: 'highpass', freq: 2500, freqEnd: 5000, attack: 0.1 } },
    { crackle: { dur: 0.6, gain: 0.18, count: 10 } },
  ],
  'meteor-impact': [
    { tone: { wave: 'sine', f0: 70, f1: 22, dur: 1.4, gain: 1.3, drive: 0.35 } },
    { noise: { dur: 0.06, gain: 0.7, type: 'bandpass', freq: 3000, q: 1 } },
    { noise: { dur: 1.5, gain: 1, type: 'lowpass', freq: 2000, freqEnd: 160, attack: 0.01, flutter: 17, drive: 0.5 } },
    { tone: { wave: 'sine', f0: 55, f1: 24, dur: 0.9, gain: 0.9, delay: 0.14 } },
    { noise: { dur: 0.9, gain: 0.55, type: 'bandpass', freq: 600, freqEnd: 200, q: 0.6, delay: 0.14, flutter: 14 } },
    { noise: { dur: 1.3, gain: 0.16, type: 'highpass', freq: 4000, attack: 0.15, delay: 0.3 } },
    { crackle: { dur: 1.6, gain: 0.32, count: 30 } },
  ],
  // Punch Clash: a rising rush as the fighters lock up…
  'clash-start': [
    { noise: { dur: 0.45, gain: 0.35, type: 'bandpass', freq: 500, freqEnd: 2600, q: 1.2, attack: 0.3 } },
    { tone: { wave: 'sawtooth', f0: 110, f1: 220, dur: 0.4, gain: 0.08, attack: 0.25 } },
  ],
  // …fists meeting head-on: a bright double crack…
  'clash-collide': [
    { noise: { dur: 0.06, gain: 0.6, type: 'bandpass', freq: 2800, q: 1.5 } },
    { noise: { dur: 0.05, gain: 0.45, type: 'bandpass', freq: 4200, q: 2, delay: 0.025 } },
    { tone: { wave: 'sine', f0: 160, f1: 70, dur: 0.12, gain: 0.5 } },
  ],
  // …and the guard breaking: a huge thump with a cracking tail.
  'clash-break': [
    { tone: { wave: 'sine', f0: 90, f1: 26, dur: 0.7, gain: 1.2 } },
    { noise: { dur: 0.5, gain: 0.8, type: 'lowpass', freq: 1800, freqEnd: 250 } },
    { noise: { dur: 0.05, gain: 0.6, type: 'bandpass', freq: 3500, q: 1.2 } },
    { crackle: { dur: 0.35, gain: 0.2, count: 6 } },
  ],
  // Furniture (owner, 11/11/2026: realistic destruction). Wood: a dry crack and crunch over a thud.
  'hit-wood': [
    { tone: { wave: 'sine', f0: 190, f1: 95, dur: 0.1, gain: 0.45 } },
    { noise: { dur: 0.06, gain: 0.3, type: 'lowpass', freq: 1200 } },
  ],
  'break-wood': [
    { noise: { dur: 0.05, gain: 0.7, type: 'bandpass', freq: 1700, q: 1.5 } },
    { tone: { wave: 'sine', f0: 140, f1: 55, dur: 0.25, gain: 0.6 } },
    { crackle: { dur: 0.35, gain: 0.35, count: 14 } },
    { noise: { dur: 0.3, gain: 0.3, type: 'lowpass', freq: 900, freqEnd: 300, delay: 0.04 } },
  ],
  // Heavy steel (owner, 12/11/2026: filing cabinets sounded like pots and pans; "a realistic
  // metallic impact ... resonance, vibration and weight"). Not a bright ping: the dull, heavy BOOM
  // of a big sheet-steel body. A deep thump of mass, a gritty contact crunch, a low inharmonic
  // resonance (two near partials beat against each other, so the panel visibly hums and shudders),
  // a fluttering sheet-metal shimmer, and the drawers rattling in their runners as it settles.
  'hit-metal': [
    { tone: { wave: 'sine', f0: 78, f1: 42, dur: 0.24, gain: 0.85, drive: 0.25 } },
    { noise: { dur: 0.08, gain: 0.55, type: 'lowpass', freq: 2400, freqEnd: 500, attack: 0.002, drive: 0.3 } },
    { tone: { wave: 'triangle', f0: 182, f1: 176, dur: 0.75, gain: 0.2 } },
    { tone: { wave: 'triangle', f0: 187, f1: 181, dur: 0.7, gain: 0.16 } },
    { tone: { wave: 'sine', f0: 433, f1: 425, dur: 0.5, gain: 0.07 } },
    { tone: { wave: 'sine', f0: 897, f1: 884, dur: 0.28, gain: 0.03 } },
    { noise: { dur: 0.55, gain: 0.08, type: 'bandpass', freq: 1150, q: 6, attack: 0.01, flutter: 17 } },
    { crackle: { dur: 0.3, gain: 0.12, count: 6 } },
  ],
  // A steel cabinet wrecked: a bigger, longer boom, buckling panels, a crunch and drawers clattering out.
  'break-metal': [
    { tone: { wave: 'sine', f0: 70, f1: 30, dur: 0.45, gain: 1, drive: 0.35 } },
    { noise: { dur: 0.16, gain: 0.7, type: 'lowpass', freq: 2600, freqEnd: 350, attack: 0.002, drive: 0.4 } },
    { tone: { wave: 'triangle', f0: 158, f1: 140, dur: 1.1, gain: 0.24 } },
    { tone: { wave: 'triangle', f0: 163, f1: 146, dur: 1, gain: 0.18 } },
    { tone: { wave: 'sine', f0: 377, f1: 350, dur: 0.7, gain: 0.08 } },
    { noise: { dur: 0.9, gain: 0.12, type: 'bandpass', freq: 950, freqEnd: 700, q: 5, attack: 0.02, flutter: 13 } },
    { crackle: { dur: 0.7, gain: 0.3, count: 16 } },
  ],
  // Glass and screens: a bright shatter and a tinkle of falling shards.
  'break-glass': [
    { noise: { dur: 0.18, gain: 0.6, type: 'highpass', freq: 2800 } },
    { crackle: { dur: 0.6, gain: 0.35, count: 18 } },
    { tone: { wave: 'sine', f0: 3200, f1: 2900, dur: 0.12, gain: 0.05, delay: 0.05 } },
  ],
  'hit-plastic': [
    { noise: { dur: 0.04, gain: 0.35, type: 'bandpass', freq: 2200, q: 1.2 } },
    { tone: { wave: 'sine', f0: 300, f1: 180, dur: 0.05, gain: 0.25 } },
  ],
  'break-plastic': [
    { noise: { dur: 0.07, gain: 0.55, type: 'bandpass', freq: 2000, q: 1 } },
    { crackle: { dur: 0.3, gain: 0.25, count: 8 } },
    { tone: { wave: 'sine', f0: 220, f1: 110, dur: 0.12, gain: 0.3 } },
  ],
  // Fabric and plants: a muffled thump and a rip.
  'hit-soft': [{ tone: { wave: 'sine', f0: 130, f1: 80, dur: 0.1, gain: 0.4 } }],
  'break-soft': [
    { tone: { wave: 'sine', f0: 120, f1: 60, dur: 0.18, gain: 0.5 } },
    { noise: { dur: 0.25, gain: 0.35, type: 'bandpass', freq: 900, freqEnd: 1600, q: 1.2 } },
  ],
  // A wall section giving way: a crunching crack, a heavy thump and plaster raining down.
  'break-wall': [
    { noise: { dur: 0.08, gain: 0.7, type: 'bandpass', freq: 1500, q: 1.2 } },
    { tone: { wave: 'sine', f0: 90, f1: 32, dur: 0.45, gain: 0.9 } },
    { noise: { dur: 0.6, gain: 0.45, type: 'lowpass', freq: 1200, freqEnd: 250, delay: 0.03 } },
    { crackle: { dur: 0.7, gain: 0.3, count: 18 } },
  ],
  // A burst fire extinguisher: a sharp pop and a long, fading hiss of foam.
  'foam-burst': [
    { tone: { wave: 'sine', f0: 160, f1: 60, dur: 0.12, gain: 0.5 } },
    { noise: { dur: 1.2, gain: 0.45, type: 'highpass', freq: 2500, freqEnd: 5000, attack: 0.02 } },
    { noise: { dur: 0.9, gain: 0.2, type: 'bandpass', freq: 900, q: 0.6, attack: 0.05 } },
  ],
  // KO: a heavy, final boom.
  ko: [
    { tone: { wave: 'sine', f0: 95, f1: 28, dur: 0.65, gain: 1 } },
    { noise: { dur: 0.45, gain: 0.5, type: 'lowpass', freq: 700, freqEnd: 150 } },
  ],
  // Dissolving into dust: a soft rising shimmer of sand.
  dust: [
    { noise: { dur: 1.3, gain: 0.13, type: 'highpass', freq: 3500, freqEnd: 7000, attack: 0.45 } },
    { tone: { wave: 'sine', f0: 900, f1: 2100, dur: 1.0, gain: 0.025, attack: 0.3, delay: 0.1 } },
  ],
};

/** Every sound id the game can play (for the Admin Console's sound list). */
export const soundIds = (): string[] => Object.keys(RECIPES);

export function hasSound(id: string): boolean {
  return id in RECIPES;
}

/** The effects' level at full volume (the compressor keeps stacked hits from clipping). */
const SFX_LEVEL = 0.55;

export class SoundBoard {
  private ctx: Ctx | null = null;
  private out: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private unlocked = false;
  muted = false;
  /** Sound-effect volume from the settings, 0..1 (applied at once). */
  private volume = 1;
  private seed = 7;
  private readonly curves = new Map<number, Float32Array<ArrayBuffer>>();
  private bus: AudioNode | null = null;

  /** The audio context once unlocked (the music player shares it). */
  get context(): AudioContext | null {
    return this.ctx;
  }

  /** Where music connects: through the same limiter as the effects, at its own level. */
  get musicBus(): AudioNode | null {
    return this.bus;
  }

  /** Call from a user input event (browsers block audio before one). */
  unlock(): void {
    if (this.unlocked) return;
    const Ctor = typeof window === 'undefined' ? undefined : window.AudioContext;
    if (!Ctor) return;
    this.unlocked = true;
    const ctx = new Ctor();
    const comp = ctx.createDynamicsCompressor(); // stacked hits must not clip
    const master = ctx.createGain();
    master.gain.value = SFX_LEVEL * this.volume;
    master.connect(comp).connect(ctx.destination);
    this.bus = comp;
    const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = this.rand() * 2 - 1;
    this.ctx = ctx;
    this.out = master;
    this.noise = buffer;
    void ctx.resume();
    this.warmCustom();
  }

  /** Sound-effect volume 0..1 (settings); takes effect immediately, music is separate. */
  setVolume(v: number): void {
    this.volume = Math.min(1, Math.max(0, v));
    if (this.out && this.ctx) this.out.gain.setTargetAtTime(SFX_LEVEL * this.volume, this.ctx.currentTime, 0.02);
  }

  get effectsVolume(): number {
    return this.volume;
  }

  /** Decoded admin replacements, by the file they came from; `null` while decoding or when the file cannot be decoded. */
  private readonly decoded = new WeakMap<Blob, AudioBuffer | null>();
  private readonly decoding = new WeakMap<Blob, Promise<void>>();

  /** Decode an uploaded replacement once; until it is ready the default plays. */
  private warm(blob: Blob): AudioBuffer | null {
    if (this.decoded.has(blob)) return this.decoded.get(blob) ?? null;
    this.startDecode(blob);
    return null;
  }

  private startDecode(blob: Blob): Promise<void> {
    const have = this.decoding.get(blob);
    if (have) return have;
    const ctx = this.ctx;
    if (!ctx) return Promise.resolve();
    this.decoded.set(blob, null);
    const job = blob
      .arrayBuffer()
      .then((bytes) => ctx.decodeAudioData(bytes))
      .then((buffer) => void this.decoded.set(blob, buffer))
      .catch(() => undefined); // an undecodable file just leaves the default in place
    this.decoding.set(blob, job);
    return job;
  }

  /** Decode every replacement (after unlock or a change in the Admin Console), so the first play already uses it. Resolves when they are ready. */
  warmCustom(): Promise<void> {
    const jobs: Promise<void>[] = [];
    for (const id of customSounds().playableIds()) {
      if (id.startsWith('music-')) continue; // background tracks are decoded by their own loops
      const c = customSounds().get(id);
      if (c) jobs.push(this.startDecode(c.blob));
    }
    return Promise.all(jobs).then(() => undefined);
  }

  /** Play a sound; `gain` scales its loudness (the Punch Clash builds it up). An admin replacement stands in for the default (never both). */
  play(id: string, gain = 1, useCustom = true): void {
    const ctx = this.ctx;
    const out = this.out;
    if (!ctx || !out || this.muted) return;
    const custom = useCustom ? customSounds().get(id) : null;
    const buffer = custom ? this.warm(custom.blob) : null;
    if (custom && buffer) {
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      const g = ctx.createGain();
      g.gain.value = gain * custom.entry.volume;
      src.connect(g).connect(out);
      src.start(ctx.currentTime + 0.005);
      return;
    }
    const recipe = RECIPES[id];
    if (!recipe) return;
    const t = ctx.currentTime + 0.005;
    const pitch = 0.94 + this.rand() * 0.12;
    const level = (0.88 + this.rand() * 0.24) * gain;
    for (const layer of recipe) {
      if ('tone' in layer) this.tone(ctx, out, t, layer.tone, pitch, level);
      else if ('noise' in layer) this.noiseLayer(ctx, out, t, layer.noise, pitch, level);
      else this.crackle(ctx, out, t, layer.crackle, level);
    }
  }

  /** Play a recorded clip (the UI click) at the effects volume. Returns false if it could not. */
  playClip(buffer: AudioBuffer | null, gain = 1): boolean {
    const ctx = this.ctx;
    const out = this.out;
    if (!ctx || !out || !buffer || this.muted) return false;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const g = ctx.createGain();
    g.gain.value = gain;
    src.connect(g).connect(out);
    src.start(ctx.currentTime + 0.005);
    return true;
  }

  /**
   * Play one stretch of a recorded clip, now (the countdown's words: each is cut from the voice clip and started by the scene's own timeline). A short fade on both
   * ends keeps the cut from clicking. Returns false if it could not play.
   */
  playClipSlice(buffer: AudioBuffer | null, startS: number, durS: number, gain = 1): boolean {
    const ctx = this.ctx;
    const out = this.out;
    // A context the browser has not unblocked keeps its clock stopped: words queued on it would all sound at once later.
    if (!ctx || !out || !buffer || this.muted || ctx.state === 'suspended') return false;
    const dur = Math.max(0.05, Math.min(durS, buffer.duration - startS));
    const at = ctx.currentTime + 0.005;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.linearRampToValueAtTime(gain, at + 0.012);
    g.gain.setValueAtTime(gain, at + dur - 0.03);
    g.gain.linearRampToValueAtTime(0.0001, at + dur);
    src.connect(g).connect(out);
    src.start(at, startS, dur);
    return true;
  }

  private envelope(ctx: Ctx, t: number, dur: number, gain: number, attack = 0.002): GainNode {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    return g;
  }

  private tone(ctx: Ctx, out: AudioNode, t0: number, s: ToneSpec, pitch: number, level: number): void {
    const t = t0 + (s.delay ?? 0);
    const osc = ctx.createOscillator();
    osc.type = s.wave;
    osc.frequency.setValueAtTime(s.f0 * pitch, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, s.f1 * pitch), t + s.dur);
    osc
      .connect(this.shaper(ctx, s.drive))
      .connect(this.envelope(ctx, t, s.dur, s.gain * level, s.attack))
      .connect(out);
    osc.start(t);
    osc.stop(t + s.dur + 0.02);
  }

  private noiseLayer(ctx: Ctx, out: AudioNode, t0: number, s: NoiseSpec, pitch: number, level: number): void {
    if (!this.noise) return;
    const t = t0 + (s.delay ?? 0);
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const filter = ctx.createBiquadFilter();
    filter.type = s.type;
    filter.Q.value = s.q ?? 0.7;
    filter.frequency.setValueAtTime(s.freq * pitch, t);
    if (s.freqEnd) filter.frequency.exponentialRampToValueAtTime(s.freqEnd * pitch, t + s.dur);
    const env = this.envelope(ctx, t, s.dur, s.gain * level, s.attack);
    src.connect(filter).connect(this.shaper(ctx, s.drive)).connect(env);
    if (s.flutter) {
      // Flame turbulence: a wobbling gain stage (a slightly random rate so no two roars match).
      const trem = ctx.createGain();
      trem.gain.value = 0.7;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = s.flutter * (0.85 + this.rand() * 0.3);
      const depth = ctx.createGain();
      depth.gain.value = 0.3;
      lfo.connect(depth).connect(trem.gain);
      env.connect(trem).connect(out);
      lfo.start(t);
      lfo.stop(t + s.dur + 0.02);
    } else {
      env.connect(out);
    }
    src.start(t, this.rand() * 0.5);
    src.stop(t + s.dur + 0.02);
  }

  /** Overdrive for grit (`drive` 0..1); a pass-through gain when there is none. Curves are cached. */
  private shaper(ctx: Ctx, drive = 0): AudioNode {
    if (drive <= 0) return ctx.createGain();
    const key = Math.round(drive * 20);
    let curve = this.curves.get(key);
    if (!curve) {
      const k = 1 + key * 2.5;
      curve = new Float32Array(1024);
      for (let i = 0; i < curve.length; i++) {
        const x = (i / (curve.length - 1)) * 2 - 1;
        curve[i] = Math.tanh(k * x) / Math.tanh(k);
      }
      this.curves.set(key, curve);
    }
    const ws = ctx.createWaveShaper();
    ws.curve = curve;
    return ws;
  }

  /** Fire crackle: a scatter of tiny high clicks. */
  private crackle(
    ctx: Ctx,
    out: AudioNode,
    t0: number,
    s: { dur: number; gain: number; count: number },
    level: number,
  ): void {
    for (let i = 0; i < s.count; i++) {
      this.noiseLayer(
        ctx,
        out,
        t0,
        {
          dur: 0.012 + this.rand() * 0.015,
          gain: s.gain * (0.5 + this.rand()),
          type: 'highpass',
          freq: 3000 + this.rand() * 4000,
          delay: this.rand() * s.dur,
        },
        1,
        level,
      );
    }
  }

  private rand(): number {
    this.seed = (this.seed * 1664525 + 1013904223) >>> 0;
    return this.seed / 4294967296;
  }
}
