/**
 * Plain-English notes for the settings of a fighter, each shown behind the small "i" Guide button (owner, 15/12/2026: an admin with no game-making background should
 * be able to tell what a setting does, how it changes the game and when to touch it). The note is chosen from the last word of the setting's name, so every
 * ability setting, present and future, gets one; unit endings (`S`, `M`, `Mps`, `Factor`) give a fallback. Pure text: a test requires a note for the common ones.
 */
const NOTES: Readonly<Record<string, string>> = {
  maxHp:
    'How much health the fighter starts with. More health means longer fights before a knockout. Raise it to make a fighter sturdier.',
  power:
    'A multiplier on all the damage this fighter deals. 1 is normal, 1.2 is 20 % more damage. Change it to make a fighter hit harder or softer overall.',
  defence: 'How much damage is soaked up. A higher number means each hit hurts less. Raise it for a tough fighter.',
  stamina: 'The energy abilities and dodges use. A bigger pool lets the fighter act more before waiting to recover.',
  damage:
    'How much health the hit takes away. Bigger numbers end fights faster; change it when an ability feels too weak or too strong.',
  knockbackMps:
    'How hard the hit shoves the target away, in metres per second. Higher sends them further. Too high can push people across the map, so change it gently.',
  knockbackResistance: 'How much the fighter shrugs off being pushed. 0 is pushed normally; 1 cannot be pushed at all.',
  stunS:
    'How many seconds the target cannot move or act after being hit. Longer gives the attacker more time to follow up.',
  blindS: 'How many seconds the target cannot see properly after being hit.',
  cooldownS: 'How many seconds before the ability can be used again. A shorter wait means it can be used more often.',
  castS:
    'The wind-up: the short moment between pressing the button and the ability going off. Longer gives opponents time to react; shorter feels snappier.',
  startupS:
    'The wind-up: the short moment between pressing the button and the blow landing. Longer gives opponents time to dodge.',
  activeS: 'How many seconds the blow can hurt someone once it has started.',
  recoveryS:
    'How many seconds the fighter is stuck after the ability, unable to act. Longer means a miss is punished more.',
  staminaCost: 'How much energy the ability uses up. Higher means it can be used less often.',
  aimRangeM: 'How far away (in metres) the ability can be aimed at. Larger reaches further across the arena.',
  reachM: 'How far (in metres) in front of the fighter the blow reaches. Bigger is easier to land.',
  radiusM: 'How wide the area is, in metres. A bigger circle is harder to escape.',
  lungeMps: 'How far the fighter steps forward as they strike. A little lunge helps blows connect.',
  strength: 'How forcefully the hit breaks through a guard or an opposing blow. Higher wins more clashes.',
  heavy: 'Marks the hit as heavy: it can knock opponents down and is not stopped by light hits.',
  lifesteal: 'The share of damage dealt that is given back to the attacker as health. 0.5 means half.',
  hp: 'How much damage it takes before it breaks. For the Spiritual Monk this is his jade bubble: when it breaks, his ultimate is over.',
  breakStunS: 'How many seconds the fighter is stunned when their bubble or shield is broken.',
  dps: 'Damage dealt every second while the effect lasts.',
  durationS: 'How many seconds the effect lasts.',
  lifeS: 'How many seconds the summoned helper stays before it disappears on its own.',
  count: 'How many are made each time.',
  maxAlive: 'The most that may exist at the same time. Extra ones are not made until others are gone.',
  moveFactor: 'How fast the fighter may move while using this (1 is normal speed, 0 means rooted to the spot).',
  buttonScale: 'How big the ability button looks on a phone. It does not change the game itself.',
  survivesKnockdown:
    'When ticked, this ability can be started while the fighter is knocked down, and is not stopped by a knockdown.',
  speedMps: 'How fast it travels, in metres per second. Faster is harder to dodge.',
  telegraphS:
    'How many seconds the warning shows on the floor before the ability lands. Longer gives opponents more time to escape.',
};

/**
 * The computer opponent's settings (owner, 15/12/2026): what each controls, how the AI uses it, what raising and lowering do, how it combines with the others and its
 * limits. Keyed by the setting's full path (`aggression`, `meleeBias`, `preferredRangeM.0`); the tactic fields are found by their last word. Each fighter has its own default,
 * shown in the box, so the notes give the range and the direction of change.
 */
const AI_NOTES: Readonly<Record<string, string>> = {
  aggression:
    'How hard this fighter pushes the pace (0 to 1). The AI shortens its pauses between decisions as this rises and lengthens them as it falls (up to 10 % either way, measured from a typical 0.6), so higher means it goes at the opponent sooner and more often, lower means it waits, circles and defends. Training dummies also use it as the chance of a follow-up blow. It stacks with the difficulty level and with "pause between attack strings".',
  attackEveryS:
    'The pause between its attack strings, in seconds (0.1 to 20). After a string of blows the AI waits this long before the next. Lower means constant pressure; higher gives the player gaps to hit back. It stacks with the difficulty level, which also slows or speeds the AI.',
  reactionS:
    'How quickly this fighter notices and answers what you do, in seconds (0 to 2). The difficulty level sets a base reaction time and this fighter scales it: 0.25 leaves it as it is, higher (a slow brute) stretches it up to two and a half times, lower (a twitchy fighter) shortens it down to 40 %. The AI only dodges, blocks or punishes an opening after this delay, so it never reacts faster than a person could. Values under 0.1 feel unfair.',
  clashMashRate:
    'How fast the AI taps when two punches meet in a clash, in presses per second (0 to 30). Higher wins more clashes against a player who is not mashing; lower loses more. Only matters in clashes.',
  settleDecelMps2:
    'How quickly the AI stops sliding after being shoved (1 to 200). Higher means it recovers its footing at once; lower lets it skid on before it can act. It changes only the feel after knockback.',
  meleeBias:
    'How much it prefers to fight hand to hand when close (0 to 1). Higher: it uses its fists or weapon at close range and saves abilities for range. Lower: it reaches for abilities even up close. It competes with the ability weights below, and the one that scores higher wins.',
  heavyBias:
    'How often a close blow is the slow heavy attack (0 to 1). Higher: bigger, slower, riskier blows that can knock down. Lower: quick light strings. Raise it for a brute, lower it for a nimble fighter.',
  retreatBelowHp:
    'When its health falls below this share (0 to 1) the AI backs off to its far range and plays safe, using ranged abilities and defence. 0 means it never retreats; 0.3 means it backs off under 30 % health. Higher makes it cautious and harder to finish; lower makes it fight to the end. A fragile fighter retreats a little earlier on its own.',
  hitAndRunS:
    'After a burst it stays away for this many seconds (0 to 5). 0 means it stays in and trades blows; higher means it lands a combo then backs out, which suits fast or ranged fighters. Longer pauses make it harder to catch but less relentless.',
  'preferredRangeM.0':
    'The closest it likes to stand to its opponent, in metres. Closer than this and it steps back. Raise it for a fighter that should keep its distance; lower it for a close-quarters fighter. Keep it below the "no further than" value.',
  'preferredRangeM.1':
    'The furthest it likes to stand from its opponent, in metres. Further than this and it closes in. Together with the closest value this sets the distance it fights at. Keep it above the "no closer than" value.',
  minM: 'The closest distance (in metres) at which the AI will use this ability. Below it, the ability is not chosen. Raise it for an ability that is weak or risky at close range.',
  maxM: 'The furthest distance (in metres) at which the AI will use this ability. Beyond it, the ability is not chosen. Lower it for a short-ranged ability.',
  weight:
    'How much the AI likes this ability (0 to about 3). When several abilities are usable it prefers the higher weight; 0 means it never uses it by itself. Raise it to see an ability more often, lower it to use it less. It only picks the ability when it is ready, affordable and in its distance window.',
};

export function helpForField(key: string, label: string): string | null {
  const path = key.includes(':') ? key.split(':').slice(2).join('.') || key.split(':')[1]! : key;
  const last = path.split('.').pop() ?? path;
  const hit = AI_NOTES[path] ?? AI_NOTES[last] ?? NOTES[last] ?? NOTES[path];
  if (hit) return hit;
  if (last.endsWith('Mps'))
    return `${label}: a speed in metres per second. Higher is faster; change it when this feels too slow or too quick.`;
  if (last.endsWith('Factor')) return `${label}: a multiplier. 1 is the normal amount, 2 is double, 0.5 is half.`;
  if (last.endsWith('S'))
    return `${label}: a time in seconds. Longer makes it last or wait longer; shorter makes it quicker.`;
  if (last.endsWith('M')) return `${label}: a distance in metres. Bigger reaches or covers more.`;
  return null;
}
