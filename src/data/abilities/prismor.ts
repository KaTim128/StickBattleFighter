import type { AbilityKit } from '../../abilities/ability-def';
import { chargeFor } from '../../abilities/ultimate-charge';

/**
 * Prismor's kit (owner 21/11/2026, reworked 22/11/2026): a crystal specialist with ordinary hands who grows a random weapon
 * (Crystal Arsenal), slides on crystal, fires shards, raises a curved crystal wall and splits the ground. A separate fighter from
 * Frostweld (crystal, never ice). No passive. Unarmed taps are standard combat controls, never an ability. Values are
 * PROVISIONAL (OQ-05).
 */
const CRYSTAL = { deep: 0x1b1450, hot: 0x7b5cff, bright: 0x4aa8ff, core: 0xe9e2ff, matter: 'crystal' } as const;
/** How long Shard Blade's swords last. */
const ARSENAL_S = 10;
const shards = (n: number, ring: number, shake = 0.3) => ({
  flashM: 1.0,
  sparks: 18,
  motes: 12,
  ringM: ring,
  smoke: 0,
  groundFire: false,
  shards: n,
  shake,
});

export const PRISMOR_KIT: AbilityKit = {
  comboIcon: 'crystal-combo',
  heavyIcon: 'crystal-crush',
  // A1 (Q): Shard Blade. Two crystal swords grow from his hands for a few seconds; the taps become a dual-sword combo and the heavy a hammer slam.
  // While Crystal Sovereign's armour is up it swaps between these swords and the two-handed longsword instead (`swapsTo`).
  a1: {
    id: 'shardBlade',
    name: 'Shard Blade',
    label: 'BLADE',
    description:
      'Grows a crystal sword from each hand for {delivery.durationS|secs}. The taps become a five-blow dual-sword combo, and the last blow turns his back hand into a sharp crystal blade for a powerful punch. The heavy swells his front hand into a massive crystal hammer and slams it down. A hit does not end it; using another ability, or being knocked out, does. While his Crystal Sovereign armour is up, using it switches between the dual swords and the two-handed longsword for as long as the armour lasts, without touching the armour.',
    icon: 'crystal-arsenal',
    slot: 'a1',
    staminaCost: 28,
    cooldownS: 7,
    castS: 0.55,
    recoveryS: 0.3,
    aimRangeM: 0,
    moveFactor: 0.5,
    interruptible: true,
    payload: { damage: 0, knockbackMps: 0, heavy: false, strength: 0 },
    delivery: { type: 'arsenal', durationS: ARSENAL_S, swapsTo: 'longsword' },
    vfx: 'shard-blade',
    sfx: { cast: 'crystal-grow', release: 'arsenal-roll', impact: 'arsenal-form' },
    look: { palette: CRYSTAL, impact: shards(14, 1.8), hitFlash: 0xe9e2ff },
  },
  // A2 (E): Crystal Slide. A fast slide along the ground on a glowing crystal trail; thorns erupt where it stops.
  a2: {
    id: 'crystalSlide',
    name: 'Crystal Slide',
    label: 'SLIDE',
    description:
      'Slides rapidly across the ground toward his opponent on a glowing crystal trail. Contact deals damage and knocks them off balance for a moment. Where the slide stops, sharp crystal thorns erupt from the ground and hurt anyone caught in them.',
    icon: 'crystal-slide',
    slot: 'a2',
    staminaCost: 26,
    cooldownS: 11,
    castS: 0.3,
    recoveryS: 0.5,
    aimRangeM: 8,
    moveFactor: 0.4,
    interruptible: true,
    payload: { damage: 33, knockbackMps: 4, heavy: false, strength: 400, impact: 'knuckle-heavy', stunS: 0.6 },
    delivery: {
      type: 'dash',
      distanceM: 7.5,
      speedMps: 17,
      hitRadiusM: 0.85,
      slide: {
        trailLifeS: 2.5,
        thorns: {
          radiusM: 1.7,
          warnS: 0.12,
          payload: { damage: 32, knockbackMps: 6, heavy: false, strength: 500, impact: 'knuckle-heavy' },
        },
      },
    },
    vfx: 'crystal-slide',
    sfx: { cast: 'crystal-grow', release: 'slide-whoosh', impact: 'slide-hit' },
    look: { palette: CRYSTAL, telegraph: 'crystal', impact: shards(10, 1.4, 0.2), hitFlash: 0xe9e2ff },
  },
  // A3 (F): Shard Volley. A rapid fan of crystal shards from both hands.
  a3: {
    id: 'shardVolley',
    name: 'Shard Volley',
    label: 'SHARDS',
    description:
      'Fires a rapid fan of sharp crystal shards from his hands. A mid-range attack: each shard hits for little, but several can land on one target.',
    icon: 'shard-volley',
    slot: 'a3',
    staminaCost: 24,
    cooldownS: 9,
    castS: 0.35,
    recoveryS: 0.3,
    aimRangeM: 8,
    moveFactor: 0.5,
    interruptible: true,
    payload: { damage: 18, knockbackMps: 1.2, heavy: false, strength: 120, impact: 'knuckle-light' },
    delivery: {
      type: 'projectile',
      speedMps: 16,
      radiusM: 0.22,
      maxRangeM: 8.5,
      fan: { count: 11, spreadRad: 0.7 },
    },
    vfx: 'shard-volley',
    sfx: { cast: 'crystal-grow', release: 'volley-fire', impact: 'volley-hit' },
    look: {
      palette: CRYSTAL,
      flight: { trailPerS: 30, sparksPerS: 14, shimmer: false, shard: true },
      impact: shards(4, 0.7, 0.05),
      hitFlash: 0xe9e2ff,
    },
  },
  // A4 (R): Crystal Wall (replaced Crystal Shield, owner 16/12/2026). A curved wall of solid crystal that nothing can break, kick or knock away.
  a4: {
    id: 'crystalWall',
    name: 'Crystal Wall',
    label: 'WALL',
    description:
      'Raises a curved wall of solid crystal in an arc across his front, bowing {delivery.radiusM|metres} out from a centre just behind him. It is completely indestructible: nothing can break it, kick it or knock it away. It blocks every opponent, shot and ability that has to get past it, and it sinks away after exactly {delivery.lifeS|secs}.',
    icon: 'crystal-wall',
    slot: 'a4',
    staminaCost: 30,
    cooldownS: 16,
    castS: 0.5,
    recoveryS: 0.35,
    aimRangeM: 0,
    moveFactor: 0.4,
    interruptible: true,
    payload: { damage: 0, knockbackMps: 0, heavy: false, strength: 0 },
    delivery: {
      type: 'crystalWall',
      radiusM: 3.2,
      behindM: 0.8,
      spanRad: 2.1,
      segments: 9,
      thicknessM: 0.6,
      lifeS: 4,
      riseS: 0.25,
    },
    vfx: 'crystal-wall',
    sfx: { cast: 'crystal-grow', release: 'cwall-rise', impact: 'cwall-lock' },
    look: { palette: CRYSTAL, impact: shards(12, 1.6, 0.25), hitFlash: 0xe9e2ff },
  },
  // A5: Crystal Groundstrike. A hand on the floor and four separate eruption zones.
  a5: {
    id: 'crystalGroundstrike',
    name: 'Crystal Groundstrike',
    label: 'STRIKE',
    description:
      'Plants a hand on the ground and four separate crystal eruptions are marked at random spots around his opponent. Each shows a warning, then bursts upward on its own, hitting hard anyone caught in it.',
    icon: 'crystal-groundstrike',
    slot: 'a4',
    staminaCost: 36,
    cooldownS: 16,
    castS: 0.7,
    recoveryS: 0.6,
    aimRangeM: 6,
    moveFactor: 0,
    interruptible: true,
    payload: { damage: 61, knockbackMps: 5, heavy: true, strength: 800, impact: 'knuckle-heavy', wallDamage: 200 },
    delivery: { type: 'eruptions', count: 4, radiusM: 1.45, warnS: 0.9, staggerS: 0.15, spreadM: 4.6 },
    vfx: 'crystal-groundstrike',
    sfx: { cast: 'ground-plant', release: 'ground-plant', impact: 'ground-erupt' },
    look: { palette: CRYSTAL, telegraph: 'crystal', impact: shards(16, 2.4, 0.4), hitFlash: 0xe9e2ff },
  },
  // Ultimate: Crystal Sovereign. A suit of crystal armour with its own health pool and a heavy two-handed longsword. The armour takes the damage in his
  // place and shatters only when its health or its time runs out; swapping weapons with Shard Blade never touches it.
  ult: {
    id: 'crystalSovereign',
    name: 'Crystal Sovereign',
    label: 'SOVEREIGN',
    description:
      'Grows a full suit of crystal armour with {delivery.sovereign.armourHp} health of its own: while it lasts, damage wears the armour down and not his own health, and it shatters only when that health is gone or after {delivery.sovereign.armourS|secs}, whichever comes first. In his hands is a two-handed crystal longsword, slower and much heavier than the dual swords: two different cuts, a spinning cut that catches everything round him, and a wide sweeping heavy cut with the longest reach he has. Shard Blade switches between the longsword and the dual swords without ever removing or resetting the armour.',
    icon: 'crystal-sovereign',
    slot: 'ult',
    staminaCost: 0,
    cooldownS: 0,
    castS: 0.9,
    recoveryS: 0.5,
    aimRangeM: 0,
    moveFactor: 0,
    interruptible: false,
    payload: { damage: 0, knockbackMps: 0, heavy: false, strength: 0 },
    delivery: {
      type: 'buff',
      durationS: 12,
      speedFactor: 1,
      damageTakenFactor: 1,
      meleeDamageFactor: 1.2,
      sovereign: { armourHp: 200, armourS: 12 },
    },
    vfx: 'crystal-sovereign',
    sfx: { cast: 'crystal-grow', release: 'sovereign-form', impact: 'sovereign-hit' },
    look: { palette: CRYSTAL, aura: 'quiet', impact: shards(30, 3.2, 0.5) },
  },
  charge: chargeFor('crystalSovereign'),
};
