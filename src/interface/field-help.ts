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

export function helpForField(key: string, label: string): string | null {
  const path = key.includes(':') ? key.split(':').slice(2).join('.') || key.split(':')[1]! : key;
  const last = path.split('.').pop() ?? path;
  const hit = NOTES[last] ?? NOTES[path];
  if (hit) return hit;
  if (last.endsWith('Mps'))
    return `${label}: a speed in metres per second. Higher is faster; change it when this feels too slow or too quick.`;
  if (last.endsWith('Factor')) return `${label}: a multiplier. 1 is the normal amount, 2 is double, 0.5 is half.`;
  if (last.endsWith('S'))
    return `${label}: a time in seconds. Longer makes it last or wait longer; shorter makes it quicker.`;
  if (last.endsWith('M')) return `${label}: a distance in metres. Bigger reaches or covers more.`;
  return null;
}
