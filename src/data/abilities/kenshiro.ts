import type { AbilityKit } from '../../abilities/ability-def';
import { chargeFor } from '../../abilities/ultimate-charge';

/**
 * Kenshiro's kit (master plan section 4, fighter 10): a disciplined two-sword duelist and counterattacker. Every ability
 * is a sword ability (`payload.sword`) so Sword Mastery can sharpen the next one. He wins by reading the opponent: the
 * parry window is short and the counter is the biggest single blow he has. Values are PROVISIONAL (OQ-05).
 */
const CRIMSON = { deep: 0x4a0a12, hot: 0xc01f30, bright: 0xff6a72, core: 0xffe9e9, matter: 'steel' } as const;
const SLASH = { colour: 0xcfd7e2, edge: 0xff5a64 } as const;

export const KENSHIRO_KIT: AbilityKit = {
  comboIcon: 'katana-combo',
  heavyIcon: 'overhead-cut',
  passive: {
    id: 'mastery',
    name: 'Sword Mastery',
    description:
      'Every landed blow builds sword mastery, and a perfect parry builds three. At 8 the next sword ability is enhanced by 30% for all its cuts, and the mastery is spent.',
    maxStacks: 8,
    durationS: 0,
    speedPerStack: 0,
    mastery: { threshold: 8, damageFactor: 1.3, windowS: 2.5 },
  },
  // A1 (Q): One Cut (owner, 22/12/2026; it replaced Iaido Strike). A full second of stillness with the blade sheathed, then the draw: a short step in
  // and one horizontal cut, longer than the heavy attack. He holds the finish and puts the sword away.
  a1: {
    id: 'oneCut',
    name: 'One Cut',
    label: 'ONE CUT',
    description:
      'Settles into the iaido stance and charges for {castS|secs}, then draws and steps in up to {delivery.distanceM|metres} with one horizontal cut reaching {delivery.finishSlash.reachM|metres}, for {payload.damage} damage and a hard knock back. Being hit during the charge loses it.',
    icon: 'iaido-draw',
    retiredFields: ['payload.finisher'],
    slot: 'a1',
    staminaCost: 26,
    cooldownS: 11,
    castS: 1,
    recoveryS: 0.9,
    aimRangeM: 4,
    moveFactor: 0,
    interruptible: true,
    payload: {
      damage: 130,
      knockbackMps: 7,
      heavy: true,
      strength: 700,
      impact: 'knuckle-heavy',
      sword: true,
    },
    delivery: { type: 'dash', distanceM: 1.8, speedMps: 16, hitRadiusM: 0, finishSlash: { reachM: 2.4, radiusM: 0.9 } },
    vfx: 'iaido-draw',
    sfx: { cast: 'katana-ready', release: 'iaido-draw', impact: 'iaido-hit' },
    look: {
      palette: CRIMSON,
      impact: { flashM: 0.8, sparks: 20, motes: 10, ringM: 0.9, groundFire: false, smokeColour: 0x3a1015 },
      hitFlash: 0xffffff,
      slash: SLASH,
    },
  },
  // A2 (E): Perfect Parry. A brief defensive stance. The first physical blow from the front that connects in that
  // window is negated (the attacker staggers) and he answers in the same instant for double the damage of that blow.
  a2: {
    id: 'perfectParry',
    name: 'Perfect Parry',
    label: 'PARRY',
    description:
      'Enters a brief guarded stance for {delivery.windowS|secs}. If an opponent physically hits him from the front inside that window the blow is negated, the attacker staggers and he counters at once for {delivery.counterFactor} times the damage of the blow he deflected. Shots, missed swings and anything that is not a blow that connects do nothing, and miss the timing and the stance is wasted.',
    icon: 'perfect-parry',
    slot: 'a2',
    staminaCost: 18,
    cooldownS: 8,
    castS: 0.08,
    recoveryS: 0.5,
    aimRangeM: 0,
    moveFactor: 0.15,
    interruptible: false,
    payload: { damage: 56, knockbackMps: 7, heavy: true, strength: 700, impact: 'knuckle-heavy', sword: true },
    delivery: { type: 'parry', windowS: 0.4, stunS: 0.9, physicalOnly: true, counterFactor: 2 },
    vfx: 'perfect-parry',
    sfx: { cast: 'katana-ready', release: 'parry-stance', impact: 'parry-counter' },
    look: {
      palette: CRIMSON,
      impact: { flashM: 1, sparks: 28, motes: 10, ringM: 1.2, groundFire: false, smokeColour: 0x3a1015 },
      hitFlash: 0xffffff,
      aura: 'quiet',
    },
  },
  // A3 (F): Blade Tempest. He drives forward through a rapid string of six distinct cuts.
  a3: {
    id: 'bladeTempest',
    name: 'Blade Tempest',
    label: 'TEMPEST',
    description:
      "Drives forward through a rapid string of {delivery.stabs} different katana cuts, each with its own trail, the last one the hardest. Every opponent standing in front of him in the cuts' reach is hit, not only one.",
    icon: 'blade-tempest',
    slot: 'a3',
    staminaCost: 34,
    cooldownS: 11,
    castS: 0.2,
    recoveryS: 0.5,
    aimRangeM: 4.5,
    moveFactor: 0.3,
    interruptible: true,
    payload: {
      damage: 18,
      knockbackMps: 1.2,
      heavy: false,
      strength: 300,
      noFlinch: true,
      impact: 'knuckle-heavy',
      sword: true,
    },
    delivery: {
      type: 'assault',
      approachSpeedMps: 10,
      maxApproachS: 0.45,
      reachM: 2.2,
      radiusM: 1.1,
      stabs: 6,
      stabIntervalS: 0.12,
      finalFactor: 1.8,
      stabSfx: ['katana-cut-1', 'katana-cut-2', 'katana-cut-3'],
    },
    vfx: 'blade-tempest',
    sfx: { cast: 'katana-draw', release: 'katana-cut-2', impact: 'tempest-hit' },
    look: {
      palette: CRIMSON,
      impact: { flashM: 0.7, sparks: 20, motes: 10, ringM: 0.9, groundFire: false, smokeColour: 0x3a1015 },
      hitFlash: 0xffe0e0,
      slash: SLASH,
    },
  },
  // A4 (R): Shadow Step. He streaks at the nearest enemy, slips out the far side of them and cuts across their back. Below 15% health it kills.
  a4: {
    id: 'shadowStep',
    name: 'Shadow Step',
    label: 'SHADOW',
    description:
      'Dashes at the nearest opponent faster than the eye can follow, slips past them and cuts across their back with a horizontal slash. The dash dodges blows for {delivery.evadeS|secs} only. The cut deals {payload.damage} damage, and an opponent below {delivery.executeBelowHp|pct}% of their health is killed outright.',
    icon: 'shadow-step',
    slot: 'a4',
    staminaCost: 28,
    cooldownS: 12,
    castS: 0.12,
    recoveryS: 0.4,
    aimRangeM: 6,
    moveFactor: 0,
    interruptible: true,
    payload: {
      damage: 50,
      knockbackMps: 0,
      heavy: false,
      strength: 300,
      noFlinch: true,
      impact: 'knuckle-heavy',
      sword: true,
    },
    delivery: {
      type: 'shadowStep',
      rangeM: 6,
      dashS: 0.35,
      speedMps: 26,
      behindM: 0.8,
      evadeS: 0.3,
      executeBelowHp: 0.15,
    },
    vfx: 'shadow-step',
    sfx: { cast: 'katana-ready', release: 'slide-slice', impact: 'slice-hit' },
    look: {
      palette: CRIMSON,
      impact: { flashM: 0.7, sparks: 22, motes: 10, ringM: 0.9, groundFire: false, smokeColour: 0x3a1015 },
      hitFlash: 0xffe0e0,
      slash: SLASH,
    },
  },
  // A5 (fifth, in the place of Shadow Step): Focus Stance. He settles into a swordmaster's stance: red light gathers along both blades. 6 seconds of 20%
  // sharper cuts, 10% less damage taken, and a Perfect Parry cast meanwhile lasts 50% longer. No crits, no free damage.
  a5: {
    id: 'focusStance',
    name: 'Focus Stance',
    label: 'FOCUS',
    description:
      'Settles into a disciplined stance for {delivery.durationS|secs}: sword attacks {delivery.meleeDamageFactor|up}% stronger, {delivery.damageTakenFactor|down}% less damage taken, and Perfect Parry lasts {delivery.parryWindowFactor|up}% longer. A subtle red glow runs along his blades.',
    icon: 'focus-stance',
    slot: 'a4',
    staminaCost: 20,
    cooldownS: 14,
    castS: 0.3,
    recoveryS: 0.25,
    aimRangeM: 0,
    moveFactor: 0.5,
    interruptible: true,
    payload: { damage: 0, knockbackMps: 0, heavy: false, strength: 0 },
    delivery: {
      type: 'buff',
      durationS: 6,
      speedFactor: 1,
      damageTakenFactor: 0.9,
      abilityDamageFactor: 1.2,
      meleeDamageFactor: 1.2,
      parryWindowFactor: 1.5,
    },
    vfx: 'focus-stance',
    sfx: { cast: 'katana-ready', release: 'focus-breath', impact: 'focus-breath' },
    look: {
      palette: CRIMSON,
      impact: { flashM: 0.4, sparks: 4, motes: 14, ringM: 1.1, smoke: 2, groundFire: false, smokeColour: 0x3a1015 },
      aura: 'quiet',
    },
  },
  // ULT (I): Final Judgement. He rushes through every enemy nearby and cuts eight times faster than the eye follows, none of it
  // landing yet; he is back where he began, sheathing the blade, before the cuts all land at once on everyone he cut. Untouchable until then.
  ult: {
    id: 'finalJudgement',
    name: 'Final Judgement',
    label: 'ULT',
    description:
      'Assumes a deadly samurai stance, then dashes through every opponent nearby, cutting {delivery.strikes} times, unseen, before returning to where he began and calmly sheathing his katana. Half a second later every opponent he cut suffers the finishing slash at once: a devastating blow that knocks them down. He cannot be hit until it lands.',
    icon: 'final-judgement',
    slot: 'ult',
    staminaCost: 0,
    cooldownS: 1,
    castS: 0.35,
    recoveryS: 0.6,
    aimRangeM: 7,
    moveFactor: 0,
    interruptible: false,
    payload: { damage: 14, knockbackMps: 10, heavy: true, strength: 900, impact: 'knuckle-heavy', sword: true },
    delivery: { type: 'judgement', rangeM: 7, strikes: 8, strikeIntervalS: 0.09, resolveDelayS: 0.5, multi: true },
    vfx: 'final-judgement',
    sfx: { cast: 'katana-ready', release: 'judgement-cut', impact: 'judgement-land' },
    look: {
      palette: CRIMSON,
      impact: {
        flashM: 2.2,
        sparks: 40,
        motes: 30,
        ringM: 2.6,
        smoke: 8,
        groundFire: false,
        smokeColour: 0x2a0a10,
        shake: 0.55,
      },
      hitFlash: 0xffffff,
      slash: SLASH,
    },
  },
  charge: chargeFor('finalJudgement'),
};
