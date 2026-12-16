import type { AbilityKit } from '../../abilities/ability-def';
import { chargeFor } from '../../abilities/ultimate-charge';

/**
 * Rawa's kit (owner redesign, 02/12/2026): a swamp Silat fighter with a chained sabit. All six abilities are new. Belati Rantai swings the sabit round on its
 * chain and, if it bites, hauls him over to land on the target with a slash that bleeds for 3 s; Pusaran Sabit is a close Silat spin that ends in a hard
 * horizontal slash; Jerat Rawa throws the chain low at the legs, wraps and drags the target in for a knee; Belit Akar (replaced Bisa Bertakung, 15/12/2026) raises swamp vines that wrap
 * the nearest opponent's legs, like a crystal prison but vines (a jump avoids them); Empat Tetak (the fifth) is a low, evasive Silat step with two sabit strikes and a sweep; the ultimate,
 * Raja Paya, slams the sabit down so poison roots spread over a wide area and hold every leg in it, then sweeps the whole ring. Physical moves use the murky grey
 * green; the brighter green is kept for poison. Values are PROVISIONAL (OQ-05).
 */
const SWAMP = { deep: 0x1c241a, hot: 0x56684a, bright: 0x93a584, core: 0xdde4c8 } as const;
const TOXIC = { deep: 0x142414, hot: 0x4f7f30, bright: 0x9bd04e, core: 0xe6f7b0 } as const;
const puff = (ringM: number, shake: number) => ({
  flashM: ringM * 0.5,
  sparks: 8,
  motes: 26,
  ringM,
  smoke: 3,
  groundFire: false,
  smokeColour: 0x4a5444,
  shake,
});
const BLEED_DPS = 2.2;

export const RAWA_KIT: AbilityKit = {
  comboIcon: 'sabit-slash',
  heavyIcon: 'root-rend',
  // A1 (Q): Belati Rantai. The sabit is swung out on its chain in a wide circle; if it bites he is hauled over on the chain and lands on the target.
  a1: {
    id: 'belatiRantai',
    name: 'Belati Rantai',
    label: 'BELATI',
    description:
      'Lifts the sharp end of the sabit overhead with one hand and swings it out on its chain in a long, wide circle. If it bites into an opponent, the chain hauls him over in a leap that lands on them with a heavy finishing slash that makes them bleed for {payload.hookLeap.landing.bleedS|secs}. If the swing misses, he only reels the weapon back in.',
    icon: 'belati-rantai',
    slot: 'a1',
    staminaCost: 30,
    cooldownS: 10,
    castS: 0.5,
    recoveryS: 1.0,
    aimRangeM: 8,
    moveFactor: 0,
    interruptible: true,
    payload: {
      damage: 26,
      knockbackMps: 0.5,
      heavy: false,
      strength: 300,
      impact: 'knuckle-light',
      noFlinch: true,
      hookLeap: {
        airS: 0.4,
        peakM: 0.9,
        radiusM: 1.5,
        landing: {
          damage: 86,
          knockbackMps: 4,
          heavy: true,
          strength: 600,
          impact: 'knuckle-heavy',
          bleed: true,
          bleedS: 3,
          bleedDps: BLEED_DPS,
        },
      },
    },
    delivery: { type: 'projectile', speedMps: 15, radiusM: 0.45, maxRangeM: 12, arcRad: 2.6 },
    vfx: 'belati-rantai',
    sfx: { cast: 'sabit-draw', release: 'belati-whirl', impact: 'belati-slash' },
    look: {
      palette: SWAMP,
      steelChain: true,
      flight: { trailPerS: 0, sparksPerS: 0, shimmer: false, sickle: true },
      impact: puff(1.4, 0.3),
      hitFlash: 0xc4cdb0,
    },
  },
  // A2 (E): Pusaran Sabit. A fast close spin of the sabit round his body, ending in one hard horizontal slash.
  a2: {
    id: 'pusaranSabit',
    name: 'Pusaran Sabit',
    label: 'PUSARAN',
    description:
      'Spins on the spot, whirling the sabit round his body three times on its chain. Everyone within close range is cut by each turn. He ends with a hard horizontal slash that throws them backwards and knocks them down.',
    icon: 'pusaran-sabit',
    slot: 'a2',
    staminaCost: 28,
    cooldownS: 9,
    castS: 0.3,
    recoveryS: 0.5,
    aimRangeM: 3,
    moveFactor: 0,
    interruptible: true,
    payload: { damage: 23, knockbackMps: 1, heavy: false, strength: 250, impact: 'knuckle-light', noFlinch: true },
    delivery: {
      type: 'flurry',
      durationS: 1.45,
      moveSpeedMps: 0,
      hits: [
        { atS: 0.3, shape: 'circle', reachM: 2.0, damageFactor: 1, knockbackFactor: 0.4, sfx: 'sabit-cut' },
        { atS: 0.6, shape: 'circle', reachM: 2.0, damageFactor: 1, knockbackFactor: 0.4, sfx: 'sabit-cut' },
        { atS: 0.9, shape: 'circle', reachM: 2.1, damageFactor: 1.1, knockbackFactor: 0.5, sfx: 'sabit-cut' },
        {
          atS: 1.3,
          shape: 'cone',
          reachM: 2.8,
          halfArcRad: 1.3,
          damageFactor: 2.6,
          knockbackFactor: 6,
          heavy: true, // the finishing slash knocks the opponent down (owner, 15/12/2026)
          noFlinch: false,
          impact: 'knuckle-heavy',
          sfx: 'pusaran-clap',
        },
      ],
    },
    vfx: 'pusaran-sabit',
    sfx: { cast: 'sabit-rush', release: 'pusaran-spin', impact: 'pusaran-clap' },
    look: { palette: SWAMP, impact: puff(1.2, 0.3), hitFlash: 0xc4cdb0 },
  },
  // A3 (F): Jerat Rawa. The chained sabit is thrown low at the legs; it wraps them and drags the target in for a knee.
  a3: {
    id: 'jeratRawa',
    name: 'Jerat Rawa',
    label: 'JERAT',
    description:
      "Throws the chained sabit low and flat at the opponent's legs; it can be dodged. If it connects the chain wraps their legs, stopping their movement, and he hauls them in, then drives a knee up into their head that knocks them down.",
    icon: 'jerat-rawa',
    slot: 'a3',
    staminaCost: 30,
    cooldownS: 11,
    castS: 0.4,
    recoveryS: 0.6,
    aimRangeM: 7,
    moveFactor: 0.1,
    interruptible: true,
    payload: {
      damage: 16,
      knockbackMps: 0,
      heavy: false,
      strength: 250,
      impact: 'knuckle-light',
      stunS: 0.5,
      pull: {
        speedMps: 9,
        stopM: 0.85,
        refKg: 80,
        followWindupS: 0.22, // the knee is drawn up while the target is held, so the strike reads before it lands
        followUp: { damage: 58, knockbackMps: 4.5, heavy: true, strength: 520, impact: 'knuckle-heavy' },
      },
    },
    delivery: { type: 'projectile', speedMps: 18, radiusM: 0.4, maxRangeM: 7 },
    vfx: 'jerat-rawa',
    sfx: { cast: 'root-creak', release: 'kelp-lash', impact: 'root-yank' },
    look: {
      palette: SWAMP,
      steelChain: true,
      flight: { trailPerS: 0, sparksPerS: 0, shimmer: false, sickle: true },
      impact: puff(1, 0.25),
      hitFlash: 0xc4cdb0,
    },
  },
  // A4 (R): Belit Akar. Swamp vines rise round the nearest opponent's legs and hold them, like Crystal Prison but vines. Jumping clear avoids them.
  a4: {
    id: 'belitAkar',
    name: 'Belit Akar',
    label: 'BELIT',
    description:
      'Swamp vines creep out of the ground round the legs of the nearest opponent. For a moment they only form: an opponent that jumps, leaps or is launched in that moment is missed. One that stays on the ground is caught, and the vines hold both legs for {delivery.holdS|secs}: no walking, jumping, dodging or movement abilities, but other abilities still work and the opponent can still be hurt.',
    icon: 'belit-akar',
    slot: 'a4',
    staminaCost: 32,
    cooldownS: 16,
    castS: 0.5,
    recoveryS: 0.4,
    aimRangeM: 6.5,
    moveFactor: 0.3,
    interruptible: true,
    payload: { damage: 0, knockbackMps: 0, heavy: false, strength: 0 },
    delivery: { type: 'legTrap', rangeM: 6.5, reactS: 0.5, holdS: 4, style: 'vines' },
    vfx: 'belit-akar',
    sfx: { cast: 'vine-creep', release: 'vine-grow', impact: 'vine-bind' },
    look: { palette: TOXIC, impact: puff(1.3, 0.2) },
  },
  // A5 (alternate): Empat Tetak (replaced Empat Tetak, owner 16/12/2026). Four quick sabit swipes, each a different cut, every one opening a bleeding wound.
  a5: {
    id: 'empatTetak',
    name: 'Empat Tetak',
    label: 'TETAK',
    description:
      'Closes in on the opponent and throws four quick sabit swipes, each a different cut: a downward slash, a backhand across, a rising cut and a wide finishing sweep. He keeps turning to face the opponent, so a moving target is still followed. Every swipe that lands opens a bleeding wound: {payload.bleedDps} health a second for {payload.bleedS|secs}, and a bleeding opponent takes more damage from all sources. The wound is renewed by each swipe, never stacked.',
    icon: 'empat-tetak',
    slot: 'a4',
    staminaCost: 30,
    cooldownS: 10,
    castS: 0.2,
    recoveryS: 0.4,
    aimRangeM: 5,
    moveFactor: 0,
    interruptible: true,
    payload: {
      damage: 23,
      knockbackMps: 1.5,
      heavy: false,
      strength: 350,
      impact: 'knuckle-light',
      bleed: true,
      bleedDps: 3,
      bleedS: 4,
    },
    delivery: {
      type: 'flurry',
      durationS: 1.15,
      moveSpeedMps: 5.5,
      steered: true,
      tracks: { trackM: 5 },
      closeInM: 1.0,
      hits: [
        {
          atS: 0.12,
          shape: 'cone',
          reachM: 2.0,
          halfArcRad: 0.85,
          damageFactor: 1,
          knockbackFactor: 0.5,
          sfx: 'sabit-cut',
        },
        {
          atS: 0.36,
          shape: 'cone',
          reachM: 2.0,
          halfArcRad: 0.9,
          damageFactor: 1,
          knockbackFactor: 0.5,
          sfx: 'sabit-cut',
        },
        {
          atS: 0.6,
          shape: 'cone',
          reachM: 2.1,
          halfArcRad: 0.9,
          damageFactor: 1.1,
          knockbackFactor: 0.6,
          sfx: 'sabit-cut',
        },
        {
          atS: 0.86,
          shape: 'cone',
          reachM: 2.4,
          halfArcRad: 1.2,
          damageFactor: 1.4,
          knockbackFactor: 1.6,
          impact: 'knuckle-heavy',
          sfx: 'tetak-cut',
        },
      ],
    },
    vfx: 'empat-tetak',
    sfx: { cast: 'kelp-rustle', release: 'tetak-rush', impact: 'tetak-cut' },
    look: { palette: SWAMP, impact: puff(1.1, 0.2), hitFlash: 0xc4cdb0 },
  },
  // Ultimate: Raja Paya. The sabit slammed into the ground: poison roots spread across a wide area and hold every leg, then a sweeping cut across the ring.
  ult: {
    id: 'rajaPaya',
    name: 'Raja Paya',
    label: 'RAJA PAYA',
    description:
      'Slams the sabit into the ground and stands planted. Poisonous swamp roots spread outwards from that spot over {delivery.telegraphS|secs} to {delivery.radiusM|metres}, gripping the legs of each enemy the roots reach so they can barely move. He then hauls the chain back and sweeps the sabit across the roots: heavy damage and poison to everyone they gripped.',
    icon: 'raja-paya',
    slot: 'ult',
    staminaCost: 0,
    cooldownS: 0,
    castS: 0.6,
    recoveryS: 2.2, // planted until the sweep has landed: the root warning lasts telegraphS, then the sweep (smaller and faster again, owner 15/12/2026)
    aimRangeM: 0,
    moveFactor: 0,
    interruptible: true,
    breaksOnHit: true,
    survivesKnockdown: true, // can be started while knocked down and is not stopped by one (owner, 15/12/2026)
    payload: { damage: 160, knockbackMps: 6, heavy: true, strength: 800, impact: 'knuckle-heavy', poison: 2 },
    delivery: { type: 'nova', radiusM: 5.5, telegraphS: 1.5, roots: { speedFactor: 0.12, chipDps: 3 } },
    vfx: 'raja-paya',
    sfx: { cast: 'akar-rise', release: 'akar-roar', impact: 'raja-crush' },
    look: { palette: TOXIC, impact: puff(5.5, 0.6), hitFlash: 0xc8e890 },
  },
  charge: chargeFor('rajaPaya'),
};
