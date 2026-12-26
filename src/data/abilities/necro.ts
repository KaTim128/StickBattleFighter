import type { AbilityKit } from '../../abilities/ability-def';
import { chargeFor } from '../../abilities/ultimate-charge';

/**
 * Necro's kit (owner, 12/11/2026): a hooded death mage. Q Soul Drain (blinds), E Death Eruption,
 * F Curse of Decay (weakens attack and defence, SUP-25) and the ultimate Undead
 * Army (6 skeletons near the enemy for 6 s; replaced Death's Dominion, SUP-19/SUP-24). His magic is in the violet of drawn souls and the
 * bone-white of the dead (Magic Attack VFX Standard: each fighter in his own colours). All his magic
 * glows in the violet soul palette (the bone spikes and skeletons are drawn in bone by their own art),
 * and the energy gathering round him is subtle so it never hides him (CHARACTER_STYLE_QA S7). All numbers
 * PROVISIONAL (OQ-05).
 */
/** Soul Drain's colours (restored, owner 26/11/2026): the violet of drawn souls with a pale core. */
const DRAIN = { deep: 0x2b0a52, hot: 0x7a1fe0, bright: 0xb45cff, core: 0xf2e4ff, matter: 'spirit' } as const;
const SOUL = { deep: 0x2b0a52, hot: 0x7a1fe0, bright: 0xb45cff, core: 0xf2e4ff, matter: 'spirit' } as const;
/** Curse of Decay's colours: rot green over the grave's dark. */
const DECAY = { deep: 0x1c2410, hot: 0x5d8a1e, bright: 0xa8d84c, core: 0xecffc8, matter: 'spirit' } as const;

export const NECRO_KIT: AbilityKit = {
  comboIcon: 'staff-swing',
  heavyIcon: 'soul-rend',
  // A1: Soul Drain. A dark bolt of drawn souls flies from the staff; when it lands it blinds the target for 3 s (owner, 12/11/2026).
  // Owner 08/12/2026: it heals nothing; every 15 HP of damage it really removes raises a skeleton at a random spot of the arena.
  a1: {
    id: 'soulDrain',
    name: 'Soul Drain',
    label: 'DRAIN',
    icon: 'soul-drain',
    description:
      'A bolt of drawn souls that blinds the target for {payload.blindS|secs}. For every {payload.soulSkeletons.perHp} health it takes from the target, a skeleton claws out of the ground at a random spot of the arena, fights for {payload.soulSkeletons.summon.lifeS|secs} and crumbles. No more than {payload.soulSkeletons.summon.maxAlive} stand at once. It heals nothing.',
    slot: 'a1',
    staminaCost: 20,
    cooldownS: 4.5,
    castS: 0.35,
    recoveryS: 0.3,
    aimRangeM: 10,
    moveFactor: 0.3,
    interruptible: true,
    payload: {
      damage: 56,
      knockbackMps: 2,
      heavy: false,
      strength: 200,
      impact: 'knuckle-light',
      soulSkeletons: {
        perHp: 50,
        summon: {
          character: 'skeleton-warrior',
          count: 1,
          lifeS: 8,
          maxAlive: 6,
          near: 'random',
          tag: 'soul-drain',
        },
      },
      blindS: 3,
    },
    delivery: { type: 'projectile', speedMps: 14, radiusM: 0.3, maxRangeM: 10 },
    vfx: 'soul-drain',
    sfx: { cast: 'soul-gather', release: 'soul-cast', impact: 'soul-drain-hit' },
    look: {
      palette: DRAIN,
      charge: { gatherRadiusM: 0.9, motesPerS: 45, coreMaxM: 0.2 },
      flight: { trailPerS: 100, sparksPerS: 26, shimmer: true },
      impact: { flashM: 0.8, sparks: 26, motes: 34, ringM: 1.1, smoke: 10, groundFire: false, smokeColour: 0x3a3a42 },
      hitFlash: 0xd0d0d8,
    },
  },
  // A2: Death Eruption. Where he points, the ground darkens; then skeletal hands and bone spikes
  // burst up, hurting everyone inside and holding them in place for a moment.
  a2: {
    id: 'deathEruption',
    name: 'Death Eruption',
    label: 'ERUPT',
    icon: 'death-eruption',
    description:
      'Marks the ground where he aims; a moment later bone spikes and skeletal hands burst up, hurting and trapping everyone inside.',
    slot: 'a2',
    staminaCost: 30,
    cooldownS: 7,
    castS: 0.4,
    recoveryS: 0.45,
    aimRangeM: 7,
    moveFactor: 0,
    interruptible: true,
    payload: { damage: 102, knockbackMps: 0.5, heavy: false, strength: 600, impact: 'knuckle-heavy', stunS: 1.2 },
    delivery: { type: 'nova', radiusM: 1.6, telegraphS: 0.6, atTarget: true },
    vfx: 'death-eruption',
    sfx: { cast: 'grave-call', release: 'grave-rumble', impact: 'bone-eruption' },
    look: {
      palette: SOUL,
      charge: { gatherRadiusM: 0.8, motesPerS: 35, coreMaxM: 0 },
      impact: { flashM: 1, sparks: 40, motes: 50, ringM: 1.8, smoke: 18, groundFire: false, smokeColour: 0x2e2438 },
      hitFlash: 0xd9c8ff,
    },
  },
  // A3 (F): Curse of Decay (owner, 12/11/2026, SUP-25, replacing Teleport). He draws rot out of
  // the staff's skull and flings a sickly green bolt of decay at the opponent. If it lands, the
  // target rots for 6 s: its blows deal 30% less damage and its defence drops by 20% (it takes
  // 25% more). A new curse refreshes the time; it never stacks. When it ends the rot flakes away.
  a3: {
    id: 'curseOfDecay',
    name: 'Curse of Decay',
    label: 'DECAY',
    icon: 'curse-of-decay',
    description:
      'Flings a bolt of decay at the opponent. If it hits, the target rots for {payload.decay.durationS|secs}: it deals {payload.decay.attackFactor|down}% less damage and its defence drops by {payload.decay.defenceFactor|down}%.',
    slot: 'a3',
    staminaCost: 30,
    cooldownS: 12,
    castS: 0.45,
    recoveryS: 0.3,
    aimRangeM: 10,
    moveFactor: 0.3,
    interruptible: true,
    payload: {
      damage: 40,
      knockbackMps: 1.5,
      heavy: false,
      strength: 150,
      impact: 'knuckle-light',
      decay: { durationS: 6, attackFactor: 0.7, defenceFactor: 0.8 },
    },
    delivery: { type: 'projectile', speedMps: 13, radiusM: 0.3, maxRangeM: 10 },
    vfx: 'curse-of-decay',
    sfx: { cast: 'decay-gather', release: 'decay-cast', impact: 'decay-hit' },
    look: {
      palette: DECAY,
      charge: { gatherRadiusM: 0.9, motesPerS: 50, coreMaxM: 0.2 },
      flight: { trailPerS: 110, sparksPerS: 22, shimmer: true },
      impact: { flashM: 0.8, sparks: 22, motes: 40, ringM: 1.1, smoke: 12, groundFire: false, smokeColour: 0x24301a },
      hitFlash: 0xc8f08a,
    },
  },
  // A4 (R): Skeletal Brute (owner, 26/11/2026, replacing Grave Chains). Two armoured skeletons with swords and shields claw out of the ground
  // beside him, follow him, hunt the nearest enemy, strike with their swords and block with their shields, and crumble after exactly 8 seconds.
  a4: {
    id: 'skeletalBrute',
    name: 'Skeletal Brute',
    label: 'BRUTE',
    description:
      'Two armoured skeleton warriors with swords and shields claw out of the ground beside him. They follow him, hunt the nearest enemy, strike with their swords and block with their shields for exactly {delivery.lifeS|secs}, then crumble. They can be fought and destroyed, and no more than two stand at once.',
    icon: 'skeletal-brute',
    slot: 'a4',
    staminaCost: 32,
    cooldownS: 18,
    castS: 0.5,
    recoveryS: 0.4,
    aimRangeM: 0,
    moveFactor: 0,
    interruptible: true,
    payload: { damage: 0, knockbackMps: 0, heavy: false, strength: 0 },
    delivery: { type: 'summon', character: 'skeleton-brute', count: 2, lifeS: 8, maxAlive: 2, near: 'caster' },
    vfx: 'skeletal-brute',
    sfx: { cast: 'soul-gather', release: 'brute-rise', impact: 'brute-clatter' },
    look: {
      palette: SOUL,
      impact: { flashM: 0.4, sparks: 6, motes: 18, ringM: 2.2, smoke: 6, groundFire: false, smokeColour: 0x2e2438 },
    },
  },
  // A5 (master plan B13): Soul Tether (reworked by the owner, 26/12/2026: no chain). A death symbol opens beneath the opponent and charges; staying
  // in it for a full second links the two, and most of the damage Necro then takes is taken from the opponent too. The alternative to Grave
  // Chains (it takes the a4 slot when equipped).
  a5: {
    id: 'soulTether',
    name: 'Soul Tether',
    label: 'TETHER',
    description:
      'Opens a death symbol beneath the nearest enemy. If it stays inside for {delivery.chargeS|secs} without leaving, it is linked to Necro for {delivery.linkS|secs}: {delivery.reflect|pct}% of all damage Necro takes is dealt to it as well. Stepping out in time breaks the spell.',
    retiredDescriptions: [
      'A bolt of bound souls that reels the target in to {payload.pull.stopM|metres} and binds it with a purple chain for {payload.tether.durationS|secs}. Every point of damage the bound target deals to Necro is dealt back to it, one way only.',
    ],
    retiredFields: ['payload.tether.durationS', 'payload.pull.speedMps', 'payload.pull.stopM', 'payload.damage'],
    icon: 'soul-tether',
    slot: 'a4',
    staminaCost: 25,
    cooldownS: 11,
    castS: 0.4,
    recoveryS: 0.3,
    aimRangeM: 9,
    moveFactor: 0.3,
    interruptible: true,
    payload: { damage: 0, knockbackMps: 0, heavy: false, strength: 0, noFlinch: true },
    delivery: { type: 'soulSeal', rangeM: 9, radiusM: 1.3, chargeS: 1, linkS: 5, reflect: 0.8 },
    vfx: 'soul-drain',
    sfx: { cast: 'soul-gather', release: 'tether-cast', impact: 'tether-bind' },
    look: {
      palette: SOUL,
      charge: { gatherRadiusM: 0.9, motesPerS: 45, coreMaxM: 0.2 },
      impact: { flashM: 0.8, sparks: 22, motes: 30, ringM: 1, smoke: 8, groundFire: false, smokeColour: 0x3a2850 },
      hitFlash: 0xd9c8ff,
    },
  },
  // ULTIMATE: Undead Army (owner, 12/11/2026, replacing Death's Dominion). He rises off the ground
  // with his free arm raised and six skeleton warriors claw up at random spots around the enemy.
  // They fight for 10 s (owner, SUP-24: the timer is back), then crumble; they also fall with him.
  ult: {
    id: 'undeadArmy',
    name: 'Undead Army',
    label: 'ULT',
    icon: 'undead-army',
    description:
      '{delivery.count} skeleton warriors claw out of the ground around the enemy and fight for Necro for {delivery.lifeS|secs}, then crumble.',
    slot: 'ult',
    staminaCost: 0,
    cooldownS: 1,
    castS: 0.9,
    recoveryS: 0.4,
    aimRangeM: 0,
    moveFactor: 0,
    interruptible: false,
    payload: { damage: 0, knockbackMps: 0, heavy: false, strength: 0 },
    delivery: {
      type: 'summon',
      character: 'skeleton-warrior',
      // Owner, 10/12/2026: six skeletons by default; the quantity is its own admin setting.
      count: 6,
      // Owner, 12/11/2026 (SUP-24): the skeletons are on a timer again, as Undead Army first was.
      lifeS: 6,
      maxAlive: 6,
      near: 'enemy',
    },
    vfx: 'undead-army',
    sfx: { cast: 'dominion-rise', release: 'grave-call', impact: 'summon-rise' },
    look: {
      palette: SOUL,
      // A low ring of grave energy at his feet; it never hides him (CHARACTER_STYLE_QA S7).
      impact: { flashM: 0.4, sparks: 6, motes: 16, ringM: 2, smoke: 5, groundFire: false, smokeColour: 0x2e2438 },
    },
  },
  // B10: a stronger ultimate charges slower (src/abilities/ultimate-charge.ts).
  charge: chargeFor('undeadArmy'),
};
