import type { MoveInput } from '../../characters/schema';
import type { AttackDef } from '../../combat/attacks';

/**
 * Twin Chain Reapers (Hexon): while the two hooked chains are out they replace his taps and heavy. Presses cycle through four swings:
 * Horizontal Whiplash (wide in front), Overhead Execution (a crushing drop), Cross Chain Strike (an X) and the Spinning Chain Assault (all round
 * him). They are live for the whole swing, so one swing can catch several enemies. Values are PROVISIONAL (OQ-05).
 */
export interface TwinReaperMoveset {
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
  effect: null,
  sweep: true,
} as const;

export const TWIN_REAPER_MOVESET: TwinReaperMoveset = {
  starters: { tap: 'reaper-whip', heavy: 'reaper-execution' },
  moves: {
    'reaper-whip': {
      ...base,
      id: 'reaper-whip',
      label: 'Horizontal Whiplash',
      windupS: 0.22,
      activeS: 0.12,
      recoveryS: 0.3,
      reachM: 1.5,
      hitRadiusM: 1.3,
      strength: 900,
      damage: 42,
      heavy: false,
      knockbackSpeedMps: 5,
      moveFactor: 0.45,
      lungeMps: 0.8,
      impact: 'knuckle-heavy',
      trauma: 0.25,
      zoomPunch: 0.018,
      animationState: 'BladeSlashA',
      next: { tap: 'reaper-execution' },
    },
    'reaper-execution': {
      ...base,
      id: 'reaper-execution',
      label: 'Overhead Execution',
      windupS: 0.34,
      activeS: 0.1,
      recoveryS: 0.42,
      reachM: 1.8,
      hitRadiusM: 1.0,
      strength: 1300,
      damage: 66,
      heavy: true,
      knockbackSpeedMps: 4,
      moveFactor: 0.2,
      lungeMps: 0.6,
      impact: 'knuckle-heavy',
      trauma: 0.45,
      zoomPunch: 0.03,
      animationState: 'BladeThrust',
      next: { tap: 'reaper-cross' },
    },
    'reaper-cross': {
      ...base,
      id: 'reaper-cross',
      label: 'Cross Chain Strike',
      windupS: 0.24,
      activeS: 0.1,
      recoveryS: 0.32,
      reachM: 1.7,
      hitRadiusM: 1.1,
      strength: 950,
      damage: 48,
      heavy: false,
      knockbackSpeedMps: 5,
      moveFactor: 0.35,
      lungeMps: 1.2,
      impact: 'knuckle-heavy',
      trauma: 0.3,
      zoomPunch: 0.02,
      animationState: 'BladeSlashB',
      next: { tap: 'reaper-spin' },
    },
    'reaper-spin': {
      ...base,
      id: 'reaper-spin',
      label: 'Spinning Chain Assault',
      windupS: 0.26,
      activeS: 0.34,
      recoveryS: 0.36,
      reachM: 0,
      hitRadiusM: 2.3,
      strength: 1000,
      damage: 54,
      heavy: true,
      knockbackSpeedMps: 6,
      moveFactor: 0.5,
      lungeMps: 0,
      impact: 'knuckle-heavy',
      trauma: 0.35,
      zoomPunch: 0.024,
      animationState: 'Uppercut',
      next: { tap: 'reaper-whip' },
    },
  },
};
