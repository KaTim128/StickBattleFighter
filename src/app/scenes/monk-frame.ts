import { smoothing } from '../../animation/animator';
import { celestialRise, FOLDED } from '../../animation/monk-poses';
import { ease } from '../../animation/pose-track';
import type { Limb, Pose } from '../../animation/skeleton';
import type { FighterEntity } from './fighter-entity';

/**
 * What is drawn of the Spiritual Monk and his spirits beyond an ordinary fighter's pose: he sits folded in the air through everything he does while his
 * barrier stands and comes down onto his feet when it breaks, and a spirit takes shape from the ground up and goes the same way.
 */
const SHAPED_S = 0.75;
const UNSHAPED_S = 0.55;

const EDGE = { colour: 0x1fbf7d, edge: 0xe2fff0 };

const toward = (a: Limb, b: Limb, k: number): Limb => ({
  root: a.root + (b.root - a.root) * k,
  bend: a.bend + (b.bend - a.bend) * k,
});

/** His stance for this frame: in the air inside the barrier, or on his feet without it. */
export function monkStance(f: FighterEntity): string {
  const { ward } = f.combatant;
  if (!ward) return '';
  const style = ward.layers > 0 ? 'lotus' : 'sage';
  if (f.idleStyle !== style) {
    f.idleStyle = style;
    f.animator.idleStyle = style;
  }
  return style;
}

/** Folds his legs under him, whatever the rest of the body is doing. */
export function seated(f: FighterEntity, pose: Pose, down: boolean, dtS: number): Pose {
  const c = f.combatant;
  if (!c.ward) return pose;
  const up = c.ward.layers > 0 && !down && c.state !== 'gettingUp';
  f.seat += ((up ? 1 : 0) - f.seat) * smoothing(up ? 6 : 16, dtS);
  if (f.seat < 0.01) return pose;
  const k = ease(f.seat);
  return {
    ...pose,
    legFront: toward(pose.legFront, FOLDED.legFront, k),
    legBack: toward(pose.legBack, FOLDED.legBack, k),
    toes: (pose.toes ?? 0) + (FOLDED.toes - (pose.toes ?? 0)) * k,
  };
}

/** A spirit's light: taking shape, burning brighter under orders, coming apart. */
export function spiritLight(f: FighterEntity, pose: Pose, dtS: number): Pose {
  const { view, combatant: c } = f;
  if (!view?.spirit) return pose;
  f.spiritAgeS += dtS;
  const celestial = f.def.effects.body === 'jade-celestial';
  view.spiritForm = c.isKo ? 1 - Math.min(1, c.koAge / UNSHAPED_S) : Math.min(1, f.spiritAgeS / SHAPED_S);
  const under = (f.buff?.outgoingDamageFactor ?? 1) > 1 || celestial;
  // Every stroke of the greatsword leaves its light in the air.
  const swing = f.combo.attack ?? (f.caster?.cast?.phase === 'recovery' ? f.caster.cast : null);
  view.slash =
    swing && f.def.effects.held === 'greatsword' ? { index: f.combo.variant, last: celestial, ...EDGE } : null;
  view.spiritPower += ((under ? 1 : 0) - view.spiritPower) * smoothing(7, dtS);
  return celestial && f.spiritAgeS < 1.15 ? celestialRise(pose, f.spiritAgeS / 1.15) : pose;
}
