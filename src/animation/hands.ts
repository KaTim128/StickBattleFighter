import type { Blow } from './body-mechanics';
import type { IdleStyle } from './greybox-motion';
import type { Limb, Pose } from './skeleton';

/**
 * What a hand is doing (owner, 26/12/2026: "The stickman should have fingers like the monk, based on whether they are holding a weapon or punching or
 * karate chopping"). A pose names one for each hand; the figure eases its fingers from one to the next (`figure3d/hand-pose.ts`). A hand with something in it
 * always grips, whatever the pose says.
 */
export type HandShape =
  /** Closed for a punch. */
  | 'fist'
  /** Closed round a handle. */
  | 'grip'
  /** Closed round the grip of a gun, the first fingers to its trigger. */
  | 'trigger'
  /** Straight and flat, fingers together: a karate chop or a knife hand. */
  | 'chop'
  /** Bent back at the wrist, the heel of the hand leading: a palm strike or a push. */
  | 'palm'
  /** Open, fingers a little apart: letting magic go. */
  | 'open'
  /** Turned up as if something lay in it. */
  | 'cup'
  /** Fingers spread and hooked. */
  | 'claw'
  /** The first two fingers straight, the others folded. */
  | 'point'
  /** At rest: fingers half curled. */
  | 'loose';

type Pair = readonly [front: HandShape, back: HandShape];
const both = (s: HandShape): Pair => [s, s];
/** A pose's hands. */
export type Hands = Pick<Pose, 'handFront' | 'handBack'>;
const named = ([handFront, handBack]: Pair): Hands => ({ handFront, handBack });

/**
 * How each stance holds its empty hands (owner, 26/12/2026: a hand "should only ball up when punching, if not it should be relaxed, or when in the fighting stance
 * for certain fighters"). Only those who really stand in a guard keep their fists up: the boxers, the brawlers and the ones whose art closes a hand.
 */
const STANCE: Readonly<Partial<Record<IdleStyle, Pair>>> = {
  boxer: both('fist'),
  taekwondo: both('fist'),
  heavyweight: both('fist'),
  bruiser: both('fist'),
  karate: ['chop', 'fist'],
  fourarm: both('fist'),
  crystal: ['open', 'loose'],
  storm: ['open', 'loose'],
  acupuncture: ['point', 'loose'],
  mage: both('claw'),
  psychic: both('open'),
  sorcerer: both('open'),
  // The first two fingers of his lead hand point at the opponent (owner, 26/12/2026; before that he showed his palm).
  sonic: ['point', 'loose'],
  temporal: ['cup', 'loose'],
  aerial: both('loose'),
  tide: both('open'),
  rift: ['chop', 'loose'],
  shade: ['claw', 'fist'],
  silat: ['chop', 'claw'],
  kungfu: both('claw'),
  prowl: both('claw'),
  crawler: both('claw'),
  vampire: both('claw'),
  looming: both('claw'),
  reacher: both('claw'),
  rotting: both('claw'),
  binder: both('claw'),
  sage: both('open'),
  lotus: both('cup'),
};
export const stanceHands = (style: IdleStyle): Hands => named(STANCE[style] ?? both('loose'));
/** Out of the fight, and running: the fingers hang half curled. */
export const LOOSE: Hands = named(both('loose'));
export const OPEN: Hands = named(both('open'));

/** Blows thrown with something other than a fist, by clip: a word of the clip's name says what the hand is. */
const NAMED: readonly (readonly [RegExp, HandShape])[] = [
  [/cane-chop|knife-hand|cloud-hands|wing-slash/, 'chop'],
  [/palm|push|shove|force-wave|impulse|tide-push|surge|door-jab/, 'palm'],
  [/claw|tiger|rake|fang|pounce|maul|bite|soul-rend|night-dive/, 'claw'],
  [/^puncture\.(jab|cross|hook|thrust|snap)/, 'point'],
  [/^gutrot\.(swat|backhand)/, 'claw'],
  [/^mimic\.heel|^sorcerer\.(sweep|heel)/, 'open'],
];
/** How far forward a hand is, in arm lengths. */
const reach = (l: Limb | undefined): number => (l ? Math.sin(l.root) + Math.sin(l.root + l.bend) : -2);

/**
 * The hands of a strike: the blow's own shape in the hand that reaches the opponent. A punch closes the other hand
 * too, as it draws back; otherwise that one, and both in a kick, stay as the stance has them. */
export function strikeHands(clipId: string, blow: Blow, strike: Partial<Pose>): Hands {
  const shape = NAMED.find(([word]) => word.test(clipId))?.[1] ?? 'fist';
  if (blow === 'both' || (shape === 'fist' && blow !== 'legFront' && blow !== 'legBack')) return named(both(shape));
  if (blow === 'legFront' || blow === 'legBack') return {};
  return reach(strike.armFront) >= reach(strike.armBack) ? { handFront: shape } : { handBack: shape };
}

/**
 * What the hands do in each cast: while it gathers, and as it is let go. A cast that is not here leaves
 * them easy. */
const cast = (gather: Pair | HandShape, letGo: Pair | HandShape = gather): readonly [Pair, Pair] => [
  typeof gather === 'string' ? both(gather) : gather,
  typeof letGo === 'string' ? both(letGo) : letGo,
];
const GATHER_THEN_PUSH = cast('cup', 'palm');
export const CASTS: Readonly<Record<string, readonly [Pair, Pair]>> = {
  // Punches.
  eruption: cast('fist'),
  groundSmash: cast('fist'),
  crushingStrike: cast('fist'),
  colossalSweep: cast('fist'),
  wreckingFist: cast('fist'),
  relentlessBarrage: cast('fist'),
  tectonicCataclysm: cast('fist'),
  rocketFist: cast('fist'),
  vibrationPunch: cast('fist'),
  uppercutCombo: cast('fist'),
  bohemethGroundSmash: cast('fist'),
  quakeBarrage: cast('fist'),
  flameDash: cast('fist'),
  flashstep: cast('fist'),
  voltageRush: cast('fist'),
  // Aquaris
  surf: cast('cup', 'open'),
  waterCannon: GATHER_THEN_PUSH,
  waterVortex: cast('open'),
  waterOrb: cast('cup', 'open'),
  risingCurrents: cast('cup'),
  oceansWrath: cast('open'),
  // Gutrot
  vomitSpill: cast('claw'),
  ripperPouncer: cast('claw'),
  vigorousInfection: cast('claw'),
  zombieSwarm: cast('claw'),
  halfDead: cast('claw'),
  // Voltar
  voltOverdrive: cast('claw'),
  lightningExecution: cast('claw', 'open'),
  arcLash: cast(['open', 'loose'], ['chop', 'loose']),
  // Magix
  grandIllusion: cast('open'),
  disappearingAct: cast('open'),
  cardBarrage: cast(['open', 'point'], ['open', 'open']),
  luckyHat: cast('cup'),
  // Inferno
  fireball: cast('cup', 'palm'),
  fireBeam: GATHER_THEN_PUSH,
  blueFire: cast('claw'),
  flameDetonation: cast('cup', 'open'),
  // Brock
  groundWall: cast('cup', 'open'),
  groundCannons: cast('cup', 'open'),
  groundStep: cast('open'),
  seismicSpikes: cast('open'),
  // Dr. Puncture
  nervePin: cast('point'),
  deadArm: cast('point'),
  nerveLock: cast('point'),
  puncturePoint: cast('point'),
  needleFan: cast('point', 'open'),
  adrenalinePoint: cast('point'),
  // Stacey
  sweetKiss: cast(['open', 'loose'], ['cup', 'loose']),
  jealousRage: cast('claw'),
  // Goliath
  hitMeIfYouDare: cast('open'),
  humiliatingReversal: cast('open'),
  // Necro
  soulDrain: cast('claw', 'open'),
  curseOfDecay: cast('claw'),
  deathEruption: cast('claw', 'cup'),
  undeadArmy: cast('claw', 'cup'),
  soulTether: cast('claw'),
  // Hexon
  hexbreaker: cast('claw'),
  soulSnatcher: cast('claw'),
  graveboundChains: cast('claw', 'open'),
  hexboundPursuit: cast('claw'),
  eclipseOfTheDamned: cast('claw', 'open'),
  // Vexoris
  venomSpray: cast('open', 'palm'),
  vaporStep: cast('open'),
  plagueBloom: cast('cup', 'open'),
  // Aerion
  windBlade: cast('chop'),
  tornadoSurge: cast('cup', 'open'),
  gustImpact: cast('open', 'palm'),
  blindingLight: cast('open'),
  hailingLight: cast('cup', 'open'),
  skyDive: cast('chop'),
  // Psion
  gravityVortex: cast('claw', 'open'),
  telekineticToss: cast('cup', 'palm'),
  psychicRupture: cast('open', 'palm'),
  floatingPrison: cast('cup'),
  gravityWell: cast('claw', 'palm'),
  mindstorm: cast('cup'),
  // Geargrind
  repulseBlaster: cast('palm'),
  attackDrone: cast('open'),
  laserPylons: cast('open'),
  // The archer of ink: fingers hooked round the string, then opened.
  inkArrow: cast(['claw', 'grip'], ['open', 'grip']),
  // Reson
  sonicBoom: cast('cup', 'palm'),
  resonanceBreak: cast('open', 'palm'),
  harmonicShield: cast('palm'),
  dissonance: cast('open'),
  shatterwave: cast('cup', 'open'),
  // Chronos
  rewindTime: cast('open'),
  timeSnare: cast('cup', 'open'),
  chronoSlash: cast('chop'),
  afterimage: cast('open'),
  ageAcceleration: cast('cup', 'palm'),
  timeStop: cast('cup', 'open'),
  // Prismor
  shardVolley: cast('cup', 'open'),
  crystalWall: cast('cup'),
  crystalSlide: cast('open'),
  crystalGroundstrike: cast('open', 'palm'),
  // Bohemeth
  thunderClap: cast('open', 'chop'),
  grappleSlam: cast('claw', 'grip'),
  skeletalBrute: cast('claw', 'cup'),
  // Vesper
  nightwingVolley: cast('claw', 'open'),
  vampiricDevour: cast('claw'),
  umbralFlight: cast('open'),
  nocturneCage: cast('claw'),
  bloodfangRend: cast('claw'),
  batTempest: cast('claw', 'open'),
  // Rawa
  belitAkar: cast('claw'),
  rajaPaya: cast('claw', 'open'),
  empatTetak: cast('claw'),
  // Spiritual Monk
  jadeMonkeyKing: cast('chop'),
  jadeRepulsion: cast('claw', 'palm'),
  jadePalm: cast('cup', 'palm'),
  guardianIntercept: cast('open', 'palm'),
  spiritualSanctuary: cast('chop'),
  spiritCommand: cast('open', 'point'),
  // Riftwalker: an open hand parts the air, then the limb goes through.
  infiniteDrop: cast('open', 'palm'),
  dimensionalReturn: cast('open', 'chop'),
  reverseDimension: cast('open', 'palm'),
  dimensionalKick: cast('open', 'loose'),
  dimensionalReflect: cast('open', 'palm'),
  riftEmergence: cast('open', 'fist'),
  // Zanei
  shadowVeil: cast('claw'),
  shadowJutsu: cast('point'),
  shadowSubstitution: cast('open'),
  shadowOrb: cast('cup', 'palm'),
  shadowZone: cast('claw', 'open'),
  shadowStorm: cast('claw', 'open'),
  shadowStepFeint: cast(['point', 'loose']),
  shadowImpale: cast(['open', 'loose'], ['claw', 'loose']),
  shadowRealm: cast('open'),
  // Sorcerer
  monsterSlam: cast('claw', 'palm'),
  monsterBreath: cast('claw', 'open'),
  arcaneBolt: cast('cup', 'palm'),
  tripleOrb: cast('cup', 'open'),
  chargedCataclysm: cast('cup', 'palm'),
  mysticBarrage: cast('open', 'palm'),
  arcaneRift: cast('open', 'claw'),
  celestialAnnihilation: cast('cup', 'open'),
};
export function castHands(abilityId: string, phase: 'windup' | 'recovery'): Hands {
  return named(CASTS[abilityId]?.[phase === 'windup' ? 0 : 1] ?? both('loose'));
}
