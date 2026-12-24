import type { AbilityDef } from './ability-def';

/** `def` as it leaves after `heldS` of charging: weaker and smaller the sooner it is let go (`delivery.holdCharge`). */
export function chargedDef(def: AbilityDef, heldS: number): AbilityDef {
  const d = def.delivery;
  if (d.type !== 'projectile' || !d.holdCharge) return def;
  const full = Math.max(1e-6, def.castS - d.holdCharge.minS);
  const k = Math.min(1, Math.max(0, (heldS - d.holdCharge.minS) / full));
  const f = d.holdCharge.minFactor + (1 - d.holdCharge.minFactor) * k;
  if (f >= 1) return def;
  return {
    ...def,
    payload: {
      ...def.payload,
      damage: def.payload.damage * f,
      knockbackMps: def.payload.knockbackMps * f,
    },
    delivery: {
      ...d,
      radiusM: d.radiusM * f,
      ...(d.explode
        ? { explode: { ...d.explode, radiusM: d.explode.radiusM * f, knockbackMps: d.explode.knockbackMps * f } }
        : {}),
    },
  };
}
