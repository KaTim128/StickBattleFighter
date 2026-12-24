import { AbilityCaster } from '../../abilities/ability-caster';
import type { PersonaDelivery } from '../../abilities/ability-def';
import type { FighterDef } from '../../data/fighters/fighter-def';
import type { FighterEntity } from './fighter-entity';

/**
 * Stolen Persona (Mimic, owner brief 24/12/2026): he wears a copy of an opponent's moves, stance, abilities and look; his health, meter and cooldowns stay his
 * own underneath. The scene that owns the fighter does the body, drawing and world clean-up.
 */

/** Put on the copy. Its abilities start fresh (never the original's cooldowns) and without an ultimate. */
export function wearPersona(f: FighterEntity, copy: FighterDef, d: PersonaDelivery): void {
  const own = f.persona?.own ?? f.def;
  const ownCaster = f.persona?.ownCaster ?? f.caster;
  f.wear(copy);
  // A lock on his own abilities holds for the copy's too, and the other way round: changing shape shakes nothing off.
  if (f.caster && ownCaster) {
    f.caster.noUlt = true;
    f.caster.syncWeakness(ownCaster.sealedLeftS, ownCaster.cooldownTax, ownCaster.sealedAll);
  }
  f.persona = {
    own,
    ownCaster,
    durationS: d.durationS,
    morphS: d.morphS,
    damageFactor: d.damageFactor,
    leftS: d.durationS,
    ageS: 0,
  };
  f.unmorph = null;
  f.brain = null; // the computer player fights as the fighter it now is
  f.combatant.raiseBarrier(d.shieldFraction * f.combatant.stats.maxHp, d.durationS);
}

/** Back to himself: same health, the shield gone, his own meter and cooldowns as they stand. */
export function shedPersona(f: FighterEntity): void {
  const p = f.persona;
  if (!p) return;
  const copy = f.def;
  const worn = f.caster;
  f.wear(p.own);
  f.caster = p.ownCaster instanceof AbilityCaster ? p.ownCaster : f.caster;
  if (worn && f.caster && worn !== f.caster) f.caster.syncWeakness(worn.sealedLeftS, worn.cooldownTax, worn.sealedAll);
  f.persona = null;
  f.unmorph = { from: copy, morphS: p.morphS, ageS: 0 };
  f.brain = null;
  f.combatant.clearBarrier();
  f.heldWeapon = null;
  f.weaponLeftS = 0;
}

/** One step of the copy's time. True once it is over (time, a knockdown or a knock-out). */
export function stepPersona(f: FighterEntity, stepS: number): boolean {
  if (f.unmorph) {
    f.unmorph.ageS += stepS;
    if (f.unmorph.ageS >= f.unmorph.morphS) f.unmorph = null;
  }
  const p = f.persona;
  if (!p) return false;
  p.ageS += stepS;
  p.leftS -= stepS;
  p.ownCaster?.update(stepS); // his own cooldowns and the ultimate's recharge carry on underneath
  return p.leftS <= 0 || f.combatant.state === 'knockdown' || f.combatant.isKo;
}
