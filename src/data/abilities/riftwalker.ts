import type { AbilityDef, AbilityKit, MagicLook } from '../../abilities/ability-def';
import { chargeFor } from '../../abilities/ultimate-charge';

/**
 * Riftwalker's kit (TD-383, TD-390): a portal specialist. A drop into his own portal to come up where he likes with a blow, a portal left behind to
 * step back to, a walk backwards out of the world and a punch from behind, a kick that sends people through a door and out of another, and a mirror
 * that sends shots back. His ultimate, Infinite Drop, loops an opponent through a pair of portals eight times and slams them into the floor. The
 * fifth ability is the mirror. All numbers PROVISIONAL (OQ-05).
 */
const RIFT = { deep: 0x04204f, hot: 0x1668ff, bright: 0x22e6ff, core: 0xeaffff } as const;

const RIFT_LOOK: MagicLook = {
  palette: RIFT,
  impact: { flashM: 0.5, sparks: 7, motes: 6, ringM: 1.1, smoke: 0, groundFire: false, smokeColour: 0x1668ff },
  hitFlash: 0x9df3ff,
};

const riftEmergence: AbilityDef = {
  id: 'riftEmergence',
  name: 'Rift Emergence',
  label: 'DIVE',
  description:
    'Drops into a portal at his feet and is out of the fight, untouchable, for {delivery.durationS|secs} while the movement controls steer the exit, which the opponent cannot see. He comes out of it with an uppercut for {payload.damage} damage that launches, or from behind them with a punch for {delivery.punch.damage}. Weak furniture over the exit is punched through; heavy furniture moves the exit beside it.',
  icon: 'rift-emergence',
  slot: 'a1',
  staminaCost: 35,
  cooldownS: 18,
  castS: 0.05,
  recoveryS: 0.3,
  aimRangeM: 10,
  moveFactor: 0,
  interruptible: false,
  holdsCooldown: true,
  payload: { damage: 52, knockbackMps: 1, heavy: true, strength: 340, impact: 'knuckle-heavy' },
  delivery: {
    type: 'riftEmerge',
    enterS: 0.45,
    durationS: 2.5,
    portalMps: 10,
    reachM: 1.4,
    liftM: 1.8,
    liftS: 0.75,
    punch: { damage: 62, knockbackMps: 9, heavy: true, strength: 360, impact: 'knuckle-heavy' },
  },
  vfx: 'rift-cast',
  sfx: { cast: 'rift-charge', release: 'rift-open-drop', impact: 'rift-hit-drop' },
  look: RIFT_LOOK,
};

const dimensionalReturn: AbilityDef = {
  id: 'dimensionalReturn',
  name: 'Dimensional Return',
  label: 'PLACE',
  description:
    'Leaves a portal where he stands for {delivery.durationS|secs}. Press again to step back to it from anywhere. It closes on its own if he does not, and the cooldown starts only once it is used or gone.',
  icon: 'dimensional-return',
  slot: 'a2',
  staminaCost: 20,
  cooldownS: 14,
  castS: 0.25,
  recoveryS: 0.2,
  aimRangeM: 1,
  moveFactor: 0,
  interruptible: true,
  holdsCooldown: true,
  payload: { damage: 0, knockbackMps: 0, heavy: false, strength: 0 },
  delivery: { type: 'riftHome', durationS: 20 },
  vfx: 'rift-cast',
  sfx: { cast: 'rift-charge', release: 'rift-open-home', impact: 'rift-hit-home' },
  look: RIFT_LOOK,
};

const reverseDimension: AbilityDef = {
  id: 'reverseDimension',
  name: 'Reverse Dimension',
  label: 'BEHIND',
  description:
    'Walks backwards into a portal and vanishes, then steps out of a second one behind the nearest opponent within {delivery.rangeM|metres} and throws a heavy back punch: {payload.damage} damage and a knockdown. The exit is fixed as he vanishes, so moving, turning away or dodging avoids it.',
  icon: 'reverse-dimension',
  slot: 'a3',
  staminaCost: 32,
  cooldownS: 15,
  castS: 0.15,
  recoveryS: 0.4,
  aimRangeM: 9,
  moveFactor: 0,
  interruptible: true,
  payload: { damage: 78, knockbackMps: 6, heavy: true, strength: 340, impact: 'knuckle-heavy' },
  delivery: {
    type: 'riftReverse',
    rangeM: 9,
    backM: 1,
    walkS: 0.5,
    hiddenS: 0.45,
    behindM: 1,
    windupS: 0.3,
    reachM: 1.3,
  },
  vfx: 'rift-cast',
  sfx: { cast: 'rift-charge', release: 'rift-open-back', impact: 'rift-hit-back' },
  look: RIFT_LOOK,
};

const dimensionalKick: AbilityDef = {
  id: 'dimensionalKick',
  name: 'Dimensional Kick',
  label: 'KICK',
  description:
    'A driving front kick for {payload.damage} damage. Whoever it meets is sent through a portal and fired out of another across the floor for {delivery.launch.damage} more, knocked off their feet. A miss does nothing, so it can be dodged.',
  icon: 'dimensional-kick',
  slot: 'a4',
  staminaCost: 28,
  cooldownS: 12,
  castS: 0.32,
  recoveryS: 0.45,
  aimRangeM: 1.7,
  moveFactor: 0.1,
  interruptible: true,
  payload: { damage: 28, knockbackMps: 0, heavy: false, strength: 200, impact: 'knuckle-light', noFlinch: true },
  delivery: {
    type: 'riftKick',
    reachM: 1.7,
    throughS: 0.3,
    exitM: 4.5,
    launch: { damage: 44, knockbackMps: 11, heavy: true, strength: 340, impact: 'knuckle-heavy', sure: true },
  },
  vfx: 'rift-cast',
  sfx: { cast: 'rift-charge', release: 'rift-open-kick', impact: 'rift-hit-kick' },
  look: RIFT_LOOK,
};

const dimensionalReflect: AbilityDef = {
  id: 'dimensionalReflect',
  name: 'Dimensional Reflect',
  label: 'MIRROR',
  description:
    'Holds a large portal open in front of him that draws in enemy shots, thrown weapons and beams and keeps them. After {delivery.holdS|secs} a second portal bursts open beside it and fires everything back at the opponents nearby, each shot as strong as it came. It guards only that side: blows, and anything from elsewhere, still land, and being hit out of it shuts both portals.',
  icon: 'dimensional-reflect',
  slot: 'a2',
  staminaCost: 25,
  cooldownS: 14,
  castS: 0.18,
  recoveryS: 0.25,
  aimRangeM: 12,
  moveFactor: 0.4,
  interruptible: true,
  holdsCooldown: true,
  payload: { damage: 0, knockbackMps: 0, heavy: false, strength: 0 },
  delivery: {
    type: 'riftMirror',
    holdS: 2,
    durationS: 3.2,
    widthM: 2,
    aheadM: 1.8,
    clearM: 0.6,
    sideM: 1.35,
    onM: 1,
    pullM: 2,
    gapS: 0.16,
    seekM: 14,
  },
  vfx: 'rift-cast',
  sfx: { cast: 'rift-charge', release: 'rift-open-mirror', impact: 'rift-hit-mirror' },
  look: RIFT_LOOK,
};

const infiniteDrop: AbilityDef = {
  id: 'infiniteDrop',
  name: 'Infinite Drop',
  label: 'ULT',
  description:
    'Opens a portal under the nearest opponent within {delivery.rangeM|metres} and another above. After {delivery.openS|secs} every opponent still on the floor portal falls in, and anyone who steps in while it runs falls with them. They loop through the pair {delivery.loops} times, faster every time, for {payload.damage} damage a loop. Then he shuts the floor portal and each hits the ground for {delivery.landing.damage}. Walking or dodging off it in time escapes it; once falling there is no way out.',
  icon: 'infinite-drop',
  slot: 'ult',
  staminaCost: 0,
  cooldownS: 1,
  castS: 0.6,
  recoveryS: 0.4,
  aimRangeM: 10,
  moveFactor: 0,
  interruptible: true,
  payload: { damage: 20, knockbackMps: 0, heavy: false, strength: 100, noFlinch: true, sure: true },
  delivery: {
    type: 'riftDrop',
    rangeM: 10,
    openS: 0.65,
    radiusM: 1.2, // as wide as a body lying down is long
    loops: 8,
    firstLoopsPerS: 1.1,
    lastLoopsPerS: 9,
    heightM: 2.4,
    landing: { damage: 130, knockbackMps: 9, heavy: true, strength: 520, impact: 'knuckle-heavy', sure: true },
  },
  vfx: 'rift-cast',
  sfx: { cast: 'rift-charge', release: 'rift-open-storm', impact: 'rift-hit-storm' },
  look: RIFT_LOOK,
};

export const RIFTWALKER_KIT: AbilityKit = {
  comboIcon: 'rift-jab',
  heavyIcon: 'rift-heavy',
  a1: riftEmergence,
  a2: dimensionalReturn,
  a3: reverseDimension,
  a4: dimensionalKick,
  a5: dimensionalReflect,
  ult: infiniteDrop,
  charge: chargeFor('infiniteDrop'),
};
