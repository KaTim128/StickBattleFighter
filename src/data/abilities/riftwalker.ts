import type { AbilityDef, AbilityKit, MagicLook, RiftStrikeMove, RiftStrikeSpec } from '../../abilities/ability-def';
import { chargeFor } from '../../abilities/ultimate-charge';

/**
 * Riftwalker's kit (TD-383): a portal specialist. A pair of portals that drops an opponent through itself, a portal left behind to step back to, a walk
 * backwards out of the world and a punch from behind, a kick that sends people through a door and out of another, and a mirror that sends shots back. His
 * ultimate, Dimensional Onslaught, strikes from where he stands: his own fists and feet come out of portals round the target. The fifth ability is the
 * mirror. All numbers PROVISIONAL (OQ-05).
 */
const RIFT = { deep: 0x04204f, hot: 0x1668ff, bright: 0x22e6ff, core: 0xeaffff } as const;

const RIFT_LOOK: MagicLook = {
  palette: RIFT,
  impact: { flashM: 0.5, sparks: 7, motes: 6, ringM: 1.1, smoke: 0, groundFire: false, smokeColour: 0x1668ff },
  hitFlash: 0x9df3ff,
};

const infiniteDrop: AbilityDef = {
  id: 'infiniteDrop',
  name: 'Infinite Drop',
  label: 'DROP',
  description:
    'Opens a portal under the nearest opponent within {delivery.rangeM|metres} and another above. After {delivery.openS|secs} anyone still on the floor portal falls in, and drops through both {delivery.loops} times for {payload.damage} damage a fall before being thrown out onto the ground. Walking or dodging off it in time escapes it; once falling there is no way out.',
  icon: 'infinite-drop',
  slot: 'a1',
  staminaCost: 30,
  cooldownS: 16,
  castS: 0.35,
  recoveryS: 0.3,
  aimRangeM: 8,
  moveFactor: 0.2,
  interruptible: true,
  payload: { damage: 14, knockbackMps: 0, heavy: false, strength: 100, noFlinch: true, sure: true },
  delivery: {
    type: 'riftDrop',
    rangeM: 8,
    openS: 0.65,
    radiusM: 0.75,
    loops: 4,
    loopS: 0.45,
    heightM: 2.4,
    landing: { damage: 30, knockbackMps: 1, heavy: true, strength: 320, impact: 'knuckle-heavy', sure: true },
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
  moveFactor: 0.4,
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
    'Opens a portal in front of him and another beside him. Shots, thrown weapons and beams that enter the first come out of the second toward the attacker, one for one and just as strong. It lasts up to {delivery.durationS|secs} and guards only that side: blows, and anything from elsewhere, still land.',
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
  delivery: { type: 'riftMirror', durationS: 5, widthM: 1.6, aheadM: 0.9, sideM: 1.3, quietS: 0.8 },
  vfx: 'rift-cast',
  sfx: { cast: 'rift-charge', release: 'rift-open-mirror', impact: 'rift-hit-mirror' },
  look: RIFT_LOOK,
};

/** One blow of the Onslaught: when it lands, where its portal opens (turned from the line back to him, degrees) and how high. */
function blow(move: RiftStrikeMove, atS: number, angleDeg: number, heightM: number, damage: number): RiftStrikeSpec {
  return {
    move,
    atS,
    warnS: 0.4,
    angleRad: (angleDeg * Math.PI) / 180,
    heightM,
    reachM: 0.75,
    // No flinch: a blow that lands never pins them in place for the next one.
    payload: { damage, knockbackMps: 0.5, heavy: false, strength: 180, impact: 'knuckle-light', noFlinch: true },
  };
}

const dimensionalOnslaught: AbilityDef = {
  id: 'dimensionalOnslaught',
  name: 'Dimensional Onslaught',
  label: 'ULT',
  description:
    'Stands where he is and strikes through portals round an opponent at least {delivery.minM|metres} away: punches and kicks from every side, each portal glowing before its blow, aimed where they stood when it opened. It ends with a fist from overhead for {delivery.finish.payload.damage} damage and a knockdown. A flinch or knockdown on him shuts every portal.',
  icon: 'dimensional-onslaught',
  slot: 'ult',
  staminaCost: 0,
  cooldownS: 1,
  castS: 0.6,
  recoveryS: 0.4,
  aimRangeM: 12,
  moveFactor: 0,
  interruptible: true,
  payload: { damage: 24, knockbackMps: 0.5, heavy: false, strength: 180 },
  delivery: {
    type: 'riftStorm',
    minM: 3.5,
    rangeM: 12,
    portalM: 1.15,
    strikes: [
      blow('straight', 0.6, 0, 1.3, 22),
      blow('hook', 1.15, 90, 1.4, 22),
      blow('roundhouse', 1.6, 180, 1.2, 28),
      blow('uppercut', 2.3, 30, 0.4, 24),
      blow('sideKick', 2.75, -90, 1, 28),
      blow('highKick', 3.25, 50, 1.55, 28),
      blow('cross', 3.9, -130, 1.3, 24),
      blow('backKick', 4.4, 150, 0.9, 28),
      blow('axeKick', 4.95, -30, 2.1, 30),
    ],
    finish: {
      move: 'slam',
      atS: 6,
      warnS: 0.75,
      angleRad: 0,
      heightM: 3.1,
      reachM: 1.1,
      payload: { damage: 90, knockbackMps: 4, heavy: true, strength: 500, impact: 'knuckle-heavy' },
    },
  },
  vfx: 'rift-cast',
  sfx: { cast: 'rift-charge', release: 'rift-open-storm', impact: 'rift-hit-storm' },
  look: RIFT_LOOK,
};

export const RIFTWALKER_KIT: AbilityKit = {
  comboIcon: 'rift-jab',
  heavyIcon: 'rift-heavy',
  a1: infiniteDrop,
  a2: dimensionalReturn,
  a3: reverseDimension,
  a4: dimensionalKick,
  a5: dimensionalReflect,
  ult: dimensionalOnslaught,
  charge: chargeFor('dimensionalOnslaught'),
};
