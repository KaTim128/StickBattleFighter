import type { SettingDef } from '../config/settings-registry';
import type { ConfigPageId } from './config-pages';

/**
 * Plain-language notes for the info buttons (owner, 13/12/2026): what a setting does, how it changes the game, what moving it up or down means. Written for an
 * admin who has never seen the code. Pure text, so a test can require a note for every setting and every page.
 */
const UNITS = 'The built-in value is shown beside the box; Local Save keeps your change on this device only.';

const FIXED: Readonly<Record<string, string>> = {
  'tournament.regulationS':
    'How many seconds a match lasts before overtime starts. Longer gives fighters more time to win normally; shorter pushes matches into overtime sooner.',
  'tournament.overtimeS':
    'How many seconds overtime lasts after normal time runs out. If nobody has won when it ends, the match is decided on health.',
  'tournament.overtimeDamageRampPerS':
    'In overtime every hit hurts a little more each second, so overtime ends faster. 0.04 means 4 % extra damage per second. 0 turns the effect off.',
  'clash.triggerContacts':
    'A Punch Clash starts when two fighters trade this many punches and blocks in a row. A low number makes clashes happen often; a high number makes them rare.',
  'clash.cooldownS':
    'Seconds before the same two fighters can clash again, so clashes cannot be chained one after another.',
  'clash.mashS':
    'How many seconds both fighters have to mash their button during a clash. The faster masher wins the clash.',
  'motion.enabled':
    'Turns the springy movement of ponytails and chests on (1) or off (0). It is only for looks and never changes who wins a fight.',
  'motion.stiffness':
    'How tightly soft parts snap back to rest. A higher number is stiffer and quicker; a lower number is floppier.',
  'motion.damping': 'How quickly the swinging of soft parts settles down. A higher number stops the wobble sooner.',
  'motion.intensity':
    'How strongly soft parts react to movement. 0 means they stay still, 1 is as designed, 2 is exaggerated.',
  'throwing.reachM':
    'How far away (in metres) a fighter can grab an object. A bigger number makes picking things up easier.',
  'throwing.dropHoldS':
    'How long (in seconds) the pick-up button must be held to put an object down gently instead of throwing it.',
  'throwing.aimRangeM':
    'How far (in metres) a throw can be aimed. A bigger number lets fighters throw across more of the arena.',
  'electric.stunS':
    'How many seconds an electric hit paralyses a fighter. A longer stun gives the attacker more time to follow up.',
  'electric.chainImmunityS':
    'After being paralysed, a fighter cannot be paralysed again for this many seconds. It stops endless stun loops: raise it to give victims more breathing room.',
  'throw.knockdown.massRatio':
    'A thrown big object knocks a fighter down only if it weighs at least this share of the fighter’s own weight. 0.6 means 60 %. Lower means more knockdowns.',
};

const MODE_NOTE =
  'Switches this game mode on (1) or off (0) for every player. An off mode disappears from the menus; its saved data is kept, so turning it back on loses nothing.';

const CATEGORY_FIELD: Readonly<Record<string, string>> = {
  min: 'The lowest damage any object of this size can do, however weak the throw.',
  base: 'The normal damage of this size of object before the throw’s strength and speed change it.',
  max: 'The highest damage any object of this size can do, however strong the throw.',
  refMassKg:
    'The weight (in kilograms) that counts as a normal object of this size. Heavier objects do more damage, lighter ones less.',
  refVolumeM3:
    'The bulk (in cubic metres) that counts as a normal object of this size. Bigger objects do more damage, smaller ones less.',
};

const FACTOR_NAME: Readonly<Record<string, string>> = {
  weight: 'how heavy the object is',
  power: 'how strong the thrower is',
  velocity: 'how fast the object is flying',
  size: 'how big the object is',
  impactForce: 'the force of the crash itself',
};

const FACTOR_FIELD: Readonly<Record<string, (what: string) => string>> = {
  enabled: (w) => `Whether ${w} changes throw damage at all: 1 for yes, 0 for no.`,
  influence: (w) => `How much ${w} matters. 0 means not at all, 0.2 means it can move the damage by about 20 %.`,
  minMul: (w) => `The most that damage can be reduced because of ${w}. 0.7 means at worst 70 % of the normal damage.`,
  maxMul: (w) => `The most that damage can be increased because of ${w}. 1.5 means at best 150 % of the normal damage.`,
};

const ITEM_FIELD: Readonly<Record<string, string>> = {
  base: 'The normal damage of this object when thrown at ordinary strength and speed.',
  min: 'The least damage this object can ever do, however weak the throw.',
  max: 'The most damage this object can ever do, however strong the throw.',
};

const FINISHER_FIELD: Readonly<Record<string, string>> = {
  enabled:
    'Whether this fighter plays its victory move after winning: 1 for yes, 0 for no. Turning it off never changes who wins.',
  durationS: 'How many seconds the victory move lasts. Shorter gets players back to the menu sooner.',
  intensity: 'How strong the effects of the victory move look. 1 is as designed, 0 is almost none, 2 is double.',
  volume: 'How loud the victory move’s sound is. 1 is as designed, 0 is silent, 2 is twice as loud.',
  style:
    'Which visual style the move uses. The numbers are listed in the finishers design guide, so a fighter can borrow another fighter’s look.',
  sound: 'Which sound the move uses. The numbers match the styles, so a fighter can borrow another fighter’s sound.',
};

/** A short plain-language note for one setting. */
export function settingHelp(s: SettingDef): string {
  const fixed = FIXED[s.id];
  if (fixed) return fixed;
  const [a, b, c, d] = s.id.split('.');
  if (a === 'display')
    return 'Desktop only. Enabled: the game fills the screen. Disabled: it stays in the browser window and the whole game is scaled to fit. Phones are not changed.';
  if (a === 'modes') return MODE_NOTE;
  if (a === 'throw' && b === 'cat') return CATEGORY_FIELD[d ?? ''] ?? 'A damage limit for this size of object.';
  if (a === 'throw' && b === 'factor') {
    const what = FACTOR_NAME[c ?? ''] ?? 'this factor';
    return (FACTOR_FIELD[d ?? ''] ?? (() => `A limit on how much ${what} counts.`))(what);
  }
  if (a === 'throw' && b === 'item') return ITEM_FIELD[d ?? ''] ?? 'A damage limit for this object.';
  if (a === 'buttons')
    return d?.endsWith('Size')
      ? 'How large this text is on the button. 1 is the usual size, 2 is twice as big, 0.5 is half.'
      : 'Where this text sits on the button, as a percentage across or down it. -1 leaves it in its usual place; set both across and down to place it.';
  if (a === 'finisher') return FINISHER_FIELD[c ?? ''] ?? 'A setting of this fighter’s victory move.';
  return `${s.label}. ${UNITS}`;
}

export const PAGE_HELP: Readonly<Record<ConfigPageId, string>> = {
  general:
    'Game-wide switches. Turning a game mode off hides it from the menus for everyone; the soft-motion numbers only change how ponytails and similar parts wobble.',
  combat:
    'Rules for the moments when two fighters lock together or get shocked. These affect every fighter equally; per-fighter damage and speed live in Stickman Management.',
  rules: 'Match length, overtime and zombie lifetime. These apply to every match of the mode, whoever is playing.',
  objects:
    'How picking up and throwing objects works for everyone, and the formula that turns an object’s weight, size and the thrower’s strength into damage.',
  small:
    'Each small object has a normal damage and a lowest and highest allowed damage. Use the search box to find an object quickly.',
  medium:
    'Each medium object has a normal damage and a lowest and highest allowed damage. Use the search box to find an object quickly.',
  big: 'Each big object has a normal damage and a lowest and highest allowed damage. Use the search box to find an object quickly.',
  finishers: 'The victory move of each fighter. Pick a fighter from the list; every fighter has the same six settings.',
  buttons:
    'Where the title and the description sit on each game mode button, and how large their text is. Easier to set by dragging: open a menu as admin and press Edit buttons. The words and pictures are edited there too.',
  advanced: 'Settings that do not fit another page.',
};

export const STEP_HELP = {
  review:
    'A list of every difference between what this browser plays and what everyone currently plays. Nothing here changes the game; it only shows you what a Public Save would publish.',
  publish:
    'Publishing sends your reviewed changes to GitHub so every player gets them after the site rebuilds. It needs the admin token and cannot be undone by closing the page; an earlier version can be loaded again from History.',
  restore:
    'Every Local Save is kept as a restore point. Restoring one brings those values back as local changes you can test, review, and only then publish.',
} as const;

export const FIGHTER_HELP = {
  appearance: 'How this one fighter looks: colours, size and body shape. It never changes how the fighter plays.',
  stats: 'This one fighter’s health, speed, power and other numbers. Changing them changes only this fighter.',
  moves: 'This one fighter’s attacks and abilities: damage, cooldown, range, how long effects last and how they aim.',
  other: 'Extra settings for this one fighter, such as how the computer plays it.',
} as const;

export const WORKSPACE_HELP: Readonly<Record<string, string>> = {
  dashboard: 'What is saved only on this device, what is published, and a shortcut into each section.',
  config:
    'Everything that changes how the game plays: fighters, statistics, abilities, combat, modes, arenas, rewards and AI. Pick a category on the left; each one opens its own workspace.',
  lore: 'The written names, descriptions and biographies players read in the game. Edits are saved on this device first.',
  assets: 'Pictures and sounds the game uses, with the originals kept so a change can be undone.',
  publish:
    'The one place that publishes. Review what changed, save it on this device, discard it, or publish it to GitHub for every player.',
};

/** What each Game Configuration category is for, shown under its title and behind its info button. */
export const CATEGORY_HELP: Readonly<Record<string, { blurb: string; help: string }>> = {
  roster: {
    blurb: 'Who is in the game: names, looks, finishers, availability, and building new fighters.',
    help: 'Pick a fighter to change its name, colours, size, whether players can choose it and what it can do. Finishers, the Stickman Builder, the Generator and presets are also here.',
  },
  stats: {
    blurb: 'Health, speed, power, stamina and clash strength of each fighter.',
    help: 'Changes one fighter’s numbers. The Clash ranking view compares every fighter so none is far too strong or too weak.',
  },
  abilities: {
    blurb: 'Every ability and ultimate of every fighter: damage, cooldown, animation, effects and hit detection.',
    help: 'Search or filter the directory, pick an ability and edit all of its settings in one place. Ability Studio designs a brand new one.',
  },
  combat: {
    blurb: 'Punch clashes, electric stun, throwing furniture, and each fighter’s melee moves.',
    help: 'Rules that decide close fights and how objects hurt. The melee view edits the basic attacks of one fighter at a time.',
  },
  behaviour: {
    blurb: 'How abilities react to being interrupted: knocked down, stunned, cancelled.',
    help: 'Shows, for every ability, whether it carries on when its user is knocked down and whether it knocks others down. Pick one to change it.',
  },
  modes: {
    blurb: 'Which game modes players can choose, match rules, and the menu buttons.',
    help: 'Switch modes on or off, set match length and zombie lifetime, and change how the mode buttons look.',
  },
  arenas: {
    blurb: 'The arenas and environments in the game.',
    help: 'Lists the arenas. Arena layouts are built into the game, so nothing about them can be changed here yet.',
  },
  economy: {
    blurb: 'Currency, rewards and unlocks.',
    help: 'The game has no currency, rewards or unlocks yet, so there is nothing to set. They will appear here when they exist.',
  },
  ai: {
    blurb: 'How the computer plays each fighter, and how hard it plays.',
    help: 'Pick a fighter to set how aggressive it is, where it stands, when it retreats and how much it likes each ability.',
  },
  other: {
    blurb: 'Gameplay settings that belong to no other category.',
    help: 'Smaller game-wide numbers such as how soft parts of a fighter move.',
  },
};
