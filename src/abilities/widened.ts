import type { AbilityDef, Delivery } from './ability-def';

/**
 * An ability with every area it hits (blast, hit and trail radii, beam width) multiplied by `factor`, with the impact art grown to match
 * (Blue Inferno, owner 24/12/2026). Damage, range, cooldown and timing are untouched.
 */
export function widened(def: AbilityDef, factor: number): AbilityDef {
  if (factor === 1) return def;
  const d = def.delivery as Delivery & {
    radiusM?: number;
    hitRadiusM?: number;
    widthM?: number;
    trail?: { radiusM: number };
  };
  const delivery = {
    ...d,
    ...(d.radiusM === undefined ? {} : { radiusM: d.radiusM * factor }),
    ...(d.hitRadiusM === undefined ? {} : { hitRadiusM: d.hitRadiusM * factor }),
    ...(d.widthM === undefined ? {} : { widthM: d.widthM * factor }),
    ...(d.trail ? { trail: { ...d.trail, radiusM: d.trail.radiusM * factor } } : {}),
  } as Delivery;
  const impact = def.look?.impact;
  const look =
    def.look && impact
      ? {
          ...def.look,
          impact: {
            ...impact,
            flashM: impact.flashM * factor,
            ringM: impact.ringM * factor,
            ...(impact.scorchM === undefined ? {} : { scorchM: impact.scorchM * factor }),
          },
        }
      : def.look;
  return { ...def, delivery, look };
}
