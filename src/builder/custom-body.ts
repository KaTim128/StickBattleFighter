import type { StatsProfile } from '../characters/schema';

/**
 * Body proportions and attributes of a custom fighter (owner, 09/12/2026). Every value is a multiplier on the base fighter's own, 1 meaning unchanged, so a
 * fighter that never touches them is exactly its base. Proportions change the rig's bone lengths, so every animation (which is solved from the bones) adapts to
 * the new build by itself; attributes change the base stats the combat engine already reads, so each one has a real effect in a fight.
 */
export interface BodyShape {
  /** Overall drawn height. */
  readonly height: number;
  readonly head: number;
  readonly neck: number;
  /** Torso length. */
  readonly torso: number;
  readonly arms: number;
  readonly legs: number;
  /** Line thickness of limbs and outline (a bulky or a thin build). */
  readonly thickness: number;
}

export interface Attributes {
  readonly hp: number;
  readonly speed: number;
  readonly weight: number;
  readonly power: number;
  readonly stamina: number;
  readonly defence: number;
  readonly avoid: number;
}

export type BodyKey = keyof BodyShape;
export type AttributeKey = keyof Attributes;

interface Range {
  readonly min: number;
  readonly max: number;
  readonly label: string;
}

export const BODY_RANGES: Readonly<Record<BodyKey, Range>> = {
  height: { min: 0.7, max: 1.5, label: 'Overall height' },
  head: { min: 0.6, max: 1.7, label: 'Head size' },
  neck: { min: 0.5, max: 2, label: 'Neck length' },
  torso: { min: 0.6, max: 1.8, label: 'Torso length' },
  arms: { min: 0.6, max: 1.9, label: 'Arm length' },
  legs: { min: 0.6, max: 1.9, label: 'Leg length' },
  thickness: { min: 0.5, max: 2.6, label: 'Thickness' },
};

export const ATTRIBUTE_RANGES: Readonly<Record<AttributeKey, Range>> = {
  hp: { min: 0.5, max: 1.6, label: 'HP' },
  speed: { min: 0.6, max: 1.4, label: 'Speed' },
  weight: { min: 0.5, max: 2, label: 'Weight' },
  power: { min: 0.5, max: 1.6, label: 'Power' },
  stamina: { min: 0.5, max: 1.6, label: 'Stamina' },
  defence: { min: 0.5, max: 1.6, label: 'Defence' },
  avoid: { min: 0.5, max: 1.6, label: 'Avoid' },
};

export const BODY_KEYS = Object.keys(BODY_RANGES) as BodyKey[];
export const ATTRIBUTE_KEYS = Object.keys(ATTRIBUTE_RANGES) as AttributeKey[];

export const NEUTRAL_BODY: BodyShape = { height: 1, head: 1, neck: 1, torso: 1, arms: 1, legs: 1, thickness: 1 };
export const NEUTRAL_ATTRIBUTES: Attributes = {
  hp: 1,
  speed: 1,
  weight: 1,
  power: 1,
  stamina: 1,
  defence: 1,
  avoid: 1,
};

const clamp = (v: number, r: Range): number => Math.round(Math.min(r.max, Math.max(r.min, v)) * 100) / 100;

function cleanRecord<K extends string>(
  raw: unknown,
  ranges: Readonly<Record<K, Range>>,
  neutral: Readonly<Record<K, number>>,
): Record<K, number> {
  const out: Record<K, number> = { ...neutral };
  if (typeof raw === 'object' && raw !== null) {
    for (const k of Object.keys(ranges) as K[]) {
      const v = (raw as Record<string, unknown>)[k];
      if (typeof v === 'number' && Number.isFinite(v)) out[k] = clamp(v, ranges[k]);
    }
  }
  return out;
}

export const cleanBody = (raw: unknown): BodyShape => cleanRecord(raw, BODY_RANGES, NEUTRAL_BODY);
export const cleanAttributes = (raw: unknown): Attributes => cleanRecord(raw, ATTRIBUTE_RANGES, NEUTRAL_ATTRIBUTES);

type Bones = {
  readonly spine: number;
  readonly neck: number;
  readonly headRadius: number;
  readonly upperArm: number;
  readonly foreArm: number;
  readonly thigh: number;
  readonly shin: number;
  readonly lowerArms?: number;
};

/** The rig for a body shape: each bone scaled by its own multiplier. Overall height scales the whole figure (`scale`), so it also scales what is drawn, not the reach. */
export function shapeRig(
  rig: { readonly bones: Bones; readonly limbWidthM: number; readonly outlineWidthM: number; readonly scale?: number },
  b: BodyShape,
): { bones: Bones; limbWidthM: number; outlineWidthM: number; scale: number } {
  const o = rig.bones;
  return {
    bones: {
      ...o,
      spine: o.spine * b.torso,
      neck: o.neck * b.neck,
      headRadius: o.headRadius * b.head,
      upperArm: o.upperArm * b.arms,
      foreArm: o.foreArm * b.arms,
      thigh: o.thigh * b.legs,
      shin: o.shin * b.legs,
    },
    limbWidthM: rig.limbWidthM * b.thickness,
    outlineWidthM: rig.outlineWidthM * Math.min(b.thickness, 1.6),
    scale: (rig.scale ?? 1) * b.height,
  };
}

/** The base stats with the attributes applied. Each attribute scales exactly what the combat engine reads for it. */
export function shapeStats(s: StatsProfile, a: Attributes, b: BodyShape, id: string): StatsProfile {
  return {
    ...s,
    id,
    maxHp: Math.round(s.maxHp * a.hp),
    maxStamina: Math.round(s.maxStamina * a.stamina),
    staminaRegenPerS: s.staminaRegenPerS * a.stamina,
    movement: s.movement,
    multipliers: { ...s.multipliers, movementSpeed: s.multipliers.movementSpeed * a.speed },
    body: {
      // A taller or heavier body takes more room (its reach and moves stay as they are).
      footRadiusM: Math.round(s.body.footRadiusM * Math.min(1.3, Math.max(0.8, Math.sqrt(b.height))) * 1000) / 1000,
      massKg: Math.round(s.body.massKg * a.weight),
    },
    power: s.power * a.power,
    defence: s.defence * a.defence,
    avoid: (s.avoid ?? 1) * a.avoid,
  };
}
