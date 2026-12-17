/**
 * Every customisable menu button (owner, 13/12/2026): the picture cards on the Game Modes, Other Game Modes and Practice screens. An administrator can change each
 * one's title, description and picture, and drag and resize its title and description inside the card. The three kinds of change live in the systems that already
 * existed for them, so each keeps its own Local Save and Public Save: the words are lore (`mode:<id>:title`, `mode:<id>:desc`), the picture is an image slot
 * (`mode:<id>`), and the placement is a game setting (`BUTTON_LAYOUT`, the numbers below). A button with none of them changed looks exactly as it always did.
 */
export interface MenuButton {
  readonly id: string;
  /** The screen the card is on, for the admin list. */
  readonly screen: 'Game Modes' | 'Other Game Modes' | 'Practice';
  /** The words it carries until an administrator writes others. */
  readonly title: string;
  readonly text: string;
  /** The picture slot (`mode:<id>`). */
  readonly imageSlot: string;
}

/** The built-in description of each mode card (editable as lore: `mode:<id>:desc`). */
export const MODE_TEXT: Readonly<Record<string, { name: string; text: string }>> = {
  tournament: {
    name: 'Tournament',
    text: 'A knockout bracket of 4 to 16 fighters. Win every round to be champion.',
  },
  '2v2': {
    name: '2 vs 2',
    text: 'Fight beside a partner against two opponents, all four in the arena at once. Pick your fighter; the partner and opponents are random or chosen.',
  },
  battle: {
    name: '1 vs 1 Battle',
    text: 'One fight, nothing else. Pick your fighter, then fight one opponent or spectate two fighters on their own.',
  },
  '4v4': {
    name: '4 vs 4',
    text: 'Four fighters a side, blue against red, all eight in the arena at once. Fight beside three AI teammates, or spectate two AI teams. Pick every fighter or randomise.',
  },
  boss: {
    name: 'Boss Battle',
    text: 'Face one fighter grown into a boss: bigger, tougher and slower, with a red glow. Pick the boss, your fighter and, if you like, an AI partner for a 2 vs 1.',
  },
  '3v3': {
    name: 'Tag Team',
    text: 'Pick three from a pool of five and tag-team against an opposing team.',
  },
  'hide-seek': {
    name: 'Hide and Seek Nightmare',
    text: 'Hide in a dark two-storey house for two minutes while Shroud hunts you. No fighting: stay quiet.',
  },
  parkour: {
    name: 'Parkour Challenge',
    text: 'Pick a fighter and race a course of platforms, gaps and crate walls against the clock. Run, jump and use your abilities; fall and you restart from your last checkpoint.',
  },
  survival: {
    name: 'Zombie Survival',
    text: 'Pick a fighter and an arena, then hold out through ten waves of zombies that hunt you down. Fight them off with your own attacks and abilities.',
  },
  tutorial: {
    name: 'Tutorial',
    text: 'Learn the whole fight step by step: the bars, moves, both dodges, abilities, the ultimate and the Punch Clash.',
  },
  'open-zone': {
    name: 'Open Zone',
    text: 'Try any fighter against the training dummy or an opponent, in any arena.',
  },
};

const on = (id: string, screen: MenuButton['screen']): MenuButton => ({
  id,
  screen,
  title: MODE_TEXT[id]!.name,
  text: MODE_TEXT[id]!.text,
  imageSlot: `mode:${id}`,
});

/** Every card, in the order the admin list shows them. "Other Game Modes" is a door to a screen, so its description is made from the modes behind it. */
export const MENU_BUTTONS: readonly MenuButton[] = [
  on('tournament', 'Game Modes'),
  on('battle', 'Game Modes'),
  {
    id: 'more',
    screen: 'Game Modes',
    title: 'Other Game Modes',
    text: '2 vs 2, 4 vs 4, Boss Battle, Tag Team, Parkour Challenge, Zombie Survival.',
    imageSlot: 'mode:more',
  },
  on('2v2', 'Other Game Modes'),
  on('4v4', 'Other Game Modes'),
  on('boss', 'Other Game Modes'),
  on('3v3', 'Other Game Modes'),
  on('parkour', 'Other Game Modes'),
  on('survival', 'Other Game Modes'),
  on('hide-seek', 'Other Game Modes'),
  on('tutorial', 'Practice'),
  on('open-zone', 'Practice'),
];

export type ButtonPart = 'title' | 'desc';
export type LayoutField = 'X' | 'Y' | 'Size';

/** "Not placed": the card lays the text out as it always did. */
export const UNPLACED = -1;

/**
 * The placement numbers, one object so the game settings registry can edit each (key: `<id>.<part><Field>`, e.g. `tournament.titleX`). X and Y are percent
 * of the card (0 to 100, or UNPLACED); Size is a multiplier on the card's own text size.
 */
export const BUTTON_LAYOUT: Record<string, number> = Object.fromEntries(
  MENU_BUTTONS.flatMap((b) =>
    (['title', 'desc'] as const).flatMap((p) => [
      [`${b.id}.${p}X`, UNPLACED],
      [`${b.id}.${p}Y`, UNPLACED],
      [`${b.id}.${p}Size`, 1],
    ]),
  ),
);

export interface PartLayout {
  /** Percent of the card, or null when the text keeps its usual place. */
  readonly x: number | null;
  readonly y: number | null;
  readonly size: number;
}

export function layoutOf(
  id: string,
  part: ButtonPart,
  from: Readonly<Record<string, number>> = BUTTON_LAYOUT,
): PartLayout {
  const x = from[`${id}.${part}X`] ?? UNPLACED;
  const y = from[`${id}.${part}Y`] ?? UNPLACED;
  const size = from[`${id}.${part}Size`] ?? 1;
  return { x: x >= 0 && y >= 0 ? x : null, y: x >= 0 && y >= 0 ? y : null, size: size > 0 ? size : 1 };
}

export const LAYOUT_LIMITS = { sizeMin: 0.5, sizeMax: 2.5, sizeStep: 0.05 } as const;

export type PartState = 'default' | 'saved' | 'published';

/** Saved on this device beats published beats the original (a local value always shows over the public one). */
export const stateOf = (savedHere: boolean, published: boolean): PartState =>
  savedHere ? 'saved' : published ? 'published' : 'default';

/** What the places that hold a button's changes know about it; the editor and the Admin Console both ask the same questions. */
export interface ButtonProbes {
  /** This browser has a private (Local Save) value for a `buttons.<id>.*` setting. */
  layoutSaved(id: string): boolean;
  /** The public config has a value for a `buttons.<id>.*` setting. */
  layoutPublished(id: string): boolean;
  loreSaved(key: string): boolean;
  lorePublished(key: string): boolean;
  imageSaved(slot: string): boolean;
  imagePublished(slot: string): boolean;
}

export interface ButtonStatus {
  readonly words: PartState;
  readonly layout: PartState;
  readonly picture: PartState;
}

export function buttonStatus(b: MenuButton, p: ButtonProbes): ButtonStatus {
  const keys = [`mode:${b.id}:title`, `mode:${b.id}:desc`];
  return {
    words: stateOf(
      keys.some((k) => p.loreSaved(k)),
      keys.some((k) => p.lorePublished(k)),
    ),
    layout: stateOf(p.layoutSaved(b.id), p.layoutPublished(b.id)),
    picture: stateOf(p.imageSaved(b.imageSlot), p.imagePublished(b.imageSlot)),
  };
}

export const STATE_LABEL: Readonly<Record<PartState, string>> = {
  default: 'Original',
  saved: 'Saved on this device, not published',
  published: 'Published',
};

/** Percent position that keeps a box of `box` width inside `area`, when its left edge is at `left` (the anchor trick used by the card CSS). */
export function anchorPercent(left: number, box: number, area: number): number {
  const room = area - box;
  if (room <= 1) return 0;
  return Math.max(0, Math.min(100, Math.round((left / room) * 200) / 2));
}
