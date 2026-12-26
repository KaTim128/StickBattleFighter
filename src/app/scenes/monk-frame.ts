import { smoothing } from '../../animation/animator';
import { FOLDED } from '../../animation/monk-poses';
import { ease } from '../../animation/pose-track';
import type { Limb, Pose } from '../../animation/skeleton';
import type { FighterEntity } from './fighter-entity';

/**
 * What is drawn of the Spiritual Monk and his spirits beyond an ordinary fighter's pose: he sits folded in the air through everything he does while his
 * bubble stands and is on his feet at any other time, and a spirit takes shape from the ground up and goes the same way.
 */
const TAU = Math.PI * 2;
const SHAPED_S = 0.75;
const UNSHAPED_S = 0.55;

const EDGE = { colour: 0x1fbf7d, edge: 0xe2fff0 };

const toward = (a: Limb, b: Limb, k: number): Limb => ({
  root: a.root + (b.root - a.root) * k,
  bend: a.bend + (b.bend - a.bend) * k,
});

/** His stance for this frame: in the air inside the bubble, or on his feet without it. */
export function monkStance(f: FighterEntity): string {
  const { ward } = f.combatant;
  if (!ward) return '';
  const style = ward.up ? 'lotus' : 'sage';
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
  const up = c.ward.up && !down && c.state !== 'gettingUp';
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

type View = NonNullable<FighterEntity['view']>;
/** The staff standing out in a blow (`AbilityWorld.poles`). */
export interface Pole {
  readonly dir: { readonly x: number; readonly y: number };
  readonly lengthM: number;
  readonly fullM: number;
}

/** Out fast and back slower, over 0..1. */
const jab = (k: number): number => (k < 0.16 ? ease(k / 0.16) : 1 - ease((k - 0.42) / 0.4));

/**
 * What the Monkey King's staff is doing: it answers to him, so it grows as long and as thick as the blow needs, whirls like a wheel in his hand while he guards,
 * and shoots out along the very line of the blow however he stands to it.
 */
function staffWork(f: FighterEntity, view: View, dtS: number, pole: Pole | undefined): void {
  const { staff } = view;
  const { attack } = f.combo;
  const cast = f.caster?.cast ?? null;
  const k = f.caster?.phaseProgress ?? 0;
  const out = cast?.phase === 'recovery';
  const id = cast?.def.id;
  const guarding = f.combatant.guarding && !attack && !cast;
  let [reach, girth, along] = [1, 1, 0];
  if (attack?.id === 'staff-thrust') reach = 1 + 0.35 * jab(Math.max(0, (f.combo.progress - 0.3) / 0.7));
  if (attack?.id === 'staff-smash') {
    const swell = ease((f.combo.progress - 0.2) / 0.2) * (1 - ease((f.combo.progress - 0.65) / 0.25));
    [reach, girth] = [1 + 0.25 * swell, 1 + 0.7 * swell];
  }
  if (id === 'reachingStaff' && cast?.def.delivery.type === 'strike') {
    // As long as the blow itself is at this moment, along its very line (an online screen that has not heard of the blow yet goes by the cast).
    const reachM = pole ? pole.fullM : cast.def.delivery.reachM;
    const dir = pole?.dir ?? f.aim;
    const x = (dir.x - dir.y) * Math.SQRT1_2;
    const y = (dir.x + dir.y) * Math.SQRT1_2 * 0.5;
    staff.along = Math.atan2(y, x * (f.facing < 0 ? -1 : 1));
    const far = (reachM * Math.hypot(x, y)) / view.staffM;
    const go = pole ? pole.lengthM / Math.max(0.01, pole.fullM) : out ? jab(k) : 0;
    reach = out ? 1 + (far - 1) * go : 1 - 0.35 * ease(k * 1.5);
    girth = 1 + 0.25 * go;
    along = out ? Math.min(1, go * 3) : 0;
  }
  if (id === 'staffCyclone' && out) reach = 1 + 0.45 * jab(k);
  if (id === 'pillarSlam' && out) {
    const swell = 1 - ease((k - 0.5) / 0.4);
    [reach, girth] = [1 + 0.4 * swell, 1 + 1.5 * swell];
  }
  staff.reach = reach;
  staff.girth = girth;
  staff.alongK = along;
  staff.butt = attack?.id === 'staff-butt';
  const whirl = guarding ? staff.spin + dtS * TAU * 2.6 : 0;
  staff.spin = whirl % TAU;
  const both = (attack || cast) && !guarding ? 1 : 0;
  staff.grip += (both - staff.grip) * smoothing(18, dtS);
}

/** A spirit's light: taking shape, burning brighter under orders, coming apart. */
export function spiritLight(f: FighterEntity, pose: Pose, dtS: number, pole?: Pole): Pose {
  const { view, combatant: c } = f;
  if (!view?.spirit) return pose;
  f.spiritAgeS += dtS;
  view.spiritForm = c.isKo ? 1 - Math.min(1, c.koAge / UNSHAPED_S) : Math.min(1, f.spiritAgeS / SHAPED_S);
  const under = (f.buff?.outgoingDamageFactor ?? 1) > 1;
  if (f.def.effects.held === 'jade-staff') staffWork(f, view, dtS, pole);
  // Every stroke of the staff leaves its light in the air (the abilities draw their own).
  const blow = f.combo.attack;
  const at = blow ? f.combo.progress * (blow.windupS + blow.activeS + blow.recoveryS) : 0;
  // From the swing itself until just after it lands: drawing the weapon back leaves no streak.
  const struck = blow !== null && at > blow.windupS * 0.72 && at < blow.windupS + blow.activeS + 0.06;
  const armed = f.def.effects.held === 'jade-staff';
  // The butt of the staff leaves its own streak, apart from the one off its tip.
  view.slash =
    armed && struck ? { index: f.combo.variant * 2 + (view.staff.butt ? 1 : 0), last: false, ...EDGE } : null;
  view.spiritPower += ((under ? 1 : 0) - view.spiritPower) * smoothing(7, dtS);
  return pose;
}
