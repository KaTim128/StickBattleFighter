import type { MoveInput } from '../../characters/schema';
import type { AttackDef } from '../../combat/attacks';

/**
 * Crystal Shield (Prismor, owner 15/12/2026): while it lasts a large crystal shield is held in front of him. The taps become a quick shield bash and the
 * heavy a shield charge: a short rush with the shield out front that shoves the opponent backwards and can knock them down. Whether it floors depends on the
 * opponent's weight (`massScaled`): a target up to `knockdownRatio` times his own mass falls, so one only slightly heavier still goes down because the charge's
 * force makes up the difference, while a significantly heavier one is only staggered and pushed less. Values are PROVISIONAL (OQ-05).
 */
export interface CrystalShieldMoveset {
  readonly moves: Readonly<Record<string, AttackDef>>;
  readonly starters: Partial<Record<MoveInput, string>>;
}

/** How much heavier than Prismor a target can be and still fall to the charge (the caster's own mass is the reference). */
export const SHIELD_CHARGE_KNOCKDOWN_RATIO = 1.45;

const base = {
  blow: 'strike',
  chainAtRecovery: 0.5,
  aerial: false,
  sfx: null,
  burn: null,
  groundBounce: false,
  category: 'punch',
  contact: true,
} as const;

export const CRYSTAL_SHIELD_MOVESET: CrystalShieldMoveset = {
  starters: { tap: 'shield-bash', heavy: 'shield-charge' },
  moves: {
    'shield-bash': {
      ...base,
      id: 'shield-bash',
      label: 'Shield bash',
      windupS: 0.08,
      activeS: 0.07,
      recoveryS: 0.2,
      reachM: 1.35,
      hitRadiusM: 0.8,
      strength: 700,
      damage: 24,
      heavy: false,
      knockbackSpeedMps: 5,
      moveFactor: 0.5,
      lungeMps: 1.4,
      impact: 'knuckle-light',
      trauma: 0.2,
      zoomPunch: 0.015,
      animationState: 'ShieldBash',
      next: { tap: 'shield-bash' },
      effect: 'crystal-slash',
    },
    'shield-charge': {
      ...base,
      id: 'shield-charge',
      label: 'Shield charge',
      windupS: 0.28,
      activeS: 0.4,
      recoveryS: 0.5,
      reachM: 1.3,
      hitRadiusM: 1.1,
      strength: 1200,
      damage: 44,
      heavy: true,
      knockbackSpeedMps: 13,
      moveFactor: 0.2,
      lungeMps: 11,
      impact: 'knuckle-heavy',
      trauma: 0.5,
      zoomPunch: 0.03,
      animationState: 'ShieldCharge',
      next: {},
      effect: 'crystal-quake',
      contact: false, // the whole shield face counts as it rams through
      sweep: true, // live for the whole rush, so the opponent in its path is caught
      massScaled: { knockdownRatio: SHIELD_CHARGE_KNOCKDOWN_RATIO },
    },
  },
};
