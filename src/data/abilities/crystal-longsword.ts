import type { MoveInput } from '../../characters/schema';
import type { AttackDef } from '../../combat/attacks';

/**
 * Crystal Longsword (Prismor, owner 16/12/2026): the two-handed sword he carries while Crystal Sovereign's armour is up (and can put away for the
 * dual swords again, see `swapsTo`). It is the heavy counterpart of Shard Blade: every blow is slower to start and to recover from, reaches
 * further and lands about twice as hard (a dual-sword blow is 30-56). The taps are two different slashes (a falling cut, then a rising backhand cut) and a
 * full spin that catches everything around him; the heavy is one wide sweeping cut. The blade is long, so the blows are judged along their whole
 * swing (`sweep`, not `contact`). Values are PROVISIONAL (OQ-05).
 */
export interface CrystalLongswordMoveset {
  readonly moves: Readonly<Record<string, AttackDef>>;
  readonly starters: Partial<Record<MoveInput, string>>;
}

const base = {
  blow: 'strike',
  chainAtRecovery: 0.45,
  aerial: false,
  sfx: null,
  burn: null,
  groundBounce: false,
  category: 'punch',
  contact: false,
  sweep: true,
  heavy: false,
} as const;

export const CRYSTAL_LONGSWORD_MOVESET: CrystalLongswordMoveset = {
  starters: { tap: 'long-slash-a', heavy: 'long-sweep' },
  moves: {
    // A falling cut from over the right shoulder, down across the body.
    'long-slash-a': {
      ...base,
      id: 'long-slash-a',
      label: 'Falling cut',
      windupS: 0.22,
      activeS: 0.1,
      recoveryS: 0.34,
      reachM: 1.7,
      hitRadiusM: 0.7,
      strength: 900,
      damage: 54,
      knockbackSpeedMps: 5,
      moveFactor: 0.35,
      lungeMps: 1.3,
      impact: 'knuckle-heavy',
      trauma: 0.3,
      zoomPunch: 0.02,
      animationState: 'LongSlashA',
      next: { tap: 'long-slash-b' },
      effect: 'crystal-slash',
    },
    // The blade swung back up the other way, low to high.
    'long-slash-b': {
      ...base,
      id: 'long-slash-b',
      label: 'Rising backhand cut',
      windupS: 0.22,
      activeS: 0.1,
      recoveryS: 0.36,
      reachM: 1.7,
      hitRadiusM: 0.7,
      strength: 960,
      damage: 58,
      knockbackSpeedMps: 5.5,
      moveFactor: 0.35,
      lungeMps: 1.3,
      impact: 'knuckle-heavy',
      trauma: 0.32,
      zoomPunch: 0.022,
      animationState: 'LongSlashB',
      next: { tap: 'long-spin' },
      effect: 'crystal-slash',
    },
    // A full turn on the spot with the blade held out level: it catches whoever is round him.
    'long-spin': {
      ...base,
      id: 'long-spin',
      label: 'Spinning cut',
      windupS: 0.26,
      activeS: 0.3,
      recoveryS: 0.48,
      reachM: 0.3,
      hitRadiusM: 3.2,
      strength: 1000,
      damage: 62,
      knockbackSpeedMps: 7,
      moveFactor: 0.3,
      lungeMps: 0.4,
      impact: 'knuckle-heavy',
      trauma: 0.4,
      zoomPunch: 0.028,
      animationState: 'LongSpin',
      next: {},
      effect: 'crystal-wave',
    },
    // The heavy: the whole blade hauled back, then one wide sweeping cut that reaches further than any other blow he has.
    'long-sweep': {
      ...base,
      id: 'long-sweep',
      label: 'Sweeping cut',
      windupS: 0.45,
      activeS: 0.22,
      recoveryS: 0.62,
      reachM: 1.6,
      hitRadiusM: 2.4,
      strength: 1500,
      damage: 92,
      heavy: true,
      knockbackSpeedMps: 11,
      moveFactor: 0.15,
      lungeMps: 1.0,
      impact: 'knuckle-heavy',
      trauma: 0.6,
      zoomPunch: 0.035,
      animationState: 'LongSweep',
      next: {},
      effect: 'crystal-quake',
    },
  },
};
