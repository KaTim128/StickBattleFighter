import { playableFighters } from '../../characters/roster';
import type { CharacterLibrary, HeadStyle } from '../../characters/schema';
import { FALLBACK_THEME, THEMES, type Theme, themeById } from '../../data/generator/themes';
import { cleanParts, defaultPart, type SkinParts } from '../../data/skins/part-library';
import { ABILITY_LABEL_MAX, ABILITY_NAME_MAX, type CustomAbility, cleanCustomAbility } from '../custom-ability';
import { type CustomAnimation, IDLE_STYLES, NO_ANIMATION } from '../custom-animation';
import {
  ATTRIBUTE_RANGES,
  type Attributes,
  BODY_RANGES,
  type BodyShape,
  NEUTRAL_ATTRIBUTES,
  NEUTRAL_BODY,
} from '../custom-body';
import { ABILITY_SLOTS, type AbilitySlot, CUSTOM_LOOKS, type CustomLook, NAME_MAX } from '../custom-fighter';
import { FEATURELESS_HEADS, isFeaturelessHead } from '../roster-reference';
import { type ArchetypeId, NOUN, RECIPES } from './archetypes';
import { hashText, makeRng, type Rng } from './rng';

/**
 * What the generator makes (TD-251): a whole fighter as plain data. It is the "AI design" layer; the admin-approved layer is what is saved in the Builder and
 * Ability Studio stores. Each section can be regenerated on its own, and every section is a plain value, so a targeted edit changes only the paths it names.
 */
export interface Appearance {
  readonly base: string;
  readonly skinColour: number | null;
  readonly parts: SkinParts;
  readonly look: CustomLook | null;
  readonly head: HeadStyle | null;
  readonly body: BodyShape;
}

export interface Design {
  readonly name: string;
  readonly theme: string;
  readonly description: string;
  readonly personality: string;
  readonly appearance: Appearance;
  /** The movement and fighting style (idle style; walk and run follow it). */
  readonly animation: CustomAnimation;
  readonly attributes: Attributes;
  readonly archetypes: Readonly<Record<AbilitySlot, ArchetypeId>>;
  readonly abilities: Readonly<Record<AbilitySlot, CustomAbility>>;
}

export const SECTIONS = ['appearance', 'abilities', 'animation', 'statistics'] as const;
export type Section = (typeof SECTIONS)[number];

/** Words that tilt a fighter's numbers or look. Each is a plain, documented rule. */
interface Modifier {
  readonly words: readonly string[];
  readonly note: string;
  apply(d: Draft): void;
}

/** A design while it is being assembled. */
interface Draft {
  appearance: { -readonly [K in keyof Appearance]: Appearance[K] };
  attributes: { -readonly [K in keyof Attributes]: Attributes[K] };
  idle: string | null;
  personality: string[];
  colour: number;
}

const COLOURS: Readonly<Record<string, number>> = {
  red: 0xc0392b,
  crimson: 0xa31d33,
  orange: 0xe8873a,
  yellow: 0xe8c43a,
  gold: 0xd9b24a,
  golden: 0xd9b24a,
  green: 0x4f9d4b,
  teal: 0x2fa89a,
  cyan: 0x3fc1d9,
  blue: 0x3a6fd8,
  purple: 0x7b4fc0,
  violet: 0x8a5fd0,
  pink: 0xe46fa8,
  white: 0xeeeeee,
  grey: 0x8a8f99,
  gray: 0x8a8f99,
  black: 0x25232b,
  brown: 0x7a5230,
  silver: 0xb9c0cc,
  bronze: 0xb07a3a,
};

const PART_WORDS: Readonly<Record<string, string>> = {
  cape: 'cape',
  cloak: 'cape',
  wing: 'wings',
  halo: 'halo',
  ring: 'halo',
  helmet: 'helm',
  helm: 'helm',
  horn: 'helm',
  crown: 'helm',
  hair: 'hair',
  backpack: 'backpack',
  glass: 'glasses',
  holster: 'holsters',
};

const MODIFIERS: readonly Modifier[] = [
  {
    words: ['fast', 'quick', 'agile', 'nimble', 'swift', 'speedy'],
    note: 'faster movement',
    apply: (d) => (d.attributes.speed = Math.max(d.attributes.speed, 1.2)),
  },
  {
    words: ['slow', 'sluggish', 'lumbering', 'ponderous'],
    note: 'slower movement',
    apply: (d) => (d.attributes.speed = Math.min(d.attributes.speed, 0.82)),
  },
  {
    words: ['tall', 'lanky', 'towering'],
    note: 'taller body',
    apply: (d) => (d.appearance.body = { ...d.appearance.body, height: Math.max(d.appearance.body.height, 1.25) }),
  },
  {
    words: ['small', 'tiny', 'short', 'little', 'petite'],
    note: 'smaller body',
    apply: (d) => (d.appearance.body = { ...d.appearance.body, height: Math.min(d.appearance.body.height, 0.82) }),
  },
  {
    words: ['muscular', 'buff', 'ripped', 'bulky', 'massive', 'huge'],
    note: 'bulky muscular build',
    apply: (d) => {
      d.appearance.look = 'muscle';
      d.appearance.body = { ...d.appearance.body, thickness: Math.max(d.appearance.body.thickness, 1.25) };
    },
  },
  {
    words: ['thin', 'skinny', 'slim', 'wiry', 'slender'],
    note: 'thin build',
    apply: (d) => (d.appearance.body = { ...d.appearance.body, thickness: Math.min(d.appearance.body.thickness, 0.8) }),
  },
  {
    words: ['hunched', 'hunchback', 'crouching', 'creeping', 'shambling', 'limping'],
    note: 'hunched, shambling gait',
    apply: (d) => (d.idle = 'proc.idle.crawler'),
  },
  {
    words: ['aggressive', 'ruthless', 'berserk', 'savage', 'fierce', 'violent', 'brutal'],
    note: 'aggressive: hits harder, takes more damage',
    apply: (d) => {
      d.attributes.power = Math.max(d.attributes.power, 1.2);
      d.attributes.defence = Math.min(d.attributes.defence, 0.95);
      d.personality.push('aggressive');
    },
  },
  {
    words: ['cautious', 'defensive', 'patient', 'cowardly', 'careful'],
    note: 'defensive: tougher, hits lighter',
    apply: (d) => {
      d.attributes.defence = Math.max(d.attributes.defence, 1.25);
      d.attributes.power = Math.min(d.attributes.power, 0.95);
      d.personality.push('defensive');
    },
  },
  {
    words: ['tough', 'sturdy', 'resilient', 'durable', 'tanky'],
    note: 'more health',
    apply: (d) => (d.attributes.hp = Math.max(d.attributes.hp, 1.3)),
  },
  {
    words: ['frail', 'fragile', 'weak', 'glass'],
    note: 'less health',
    apply: (d) => (d.attributes.hp = Math.min(d.attributes.hp, 0.78)),
  },
];

/** Lower-case words with a trailing plural stripped, so "zombies" matches "zombie". */
/** A generated fighter's head is always plain (owner, 10/12/2026): a theme's head that carries a face becomes the plain round head. */
const plainHead = (head: HeadStyle | null): HeadStyle | null => (isFeaturelessHead(head) ? head : 'round');

export function tokens(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\- ]+/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => (w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w));
}

/** Which theme a description names (the one with most matching words; earlier themes win ties). The fallback when nothing matches. */
export function detectTheme(words: readonly string[]): { theme: Theme; matched: boolean } {
  let best: { t: Theme; n: number } | null = null;
  for (const t of THEMES) {
    const n = words.filter((w) => t.words.includes(w)).length;
    if (n > 0 && (!best || n > best.n)) best = { t, n };
  }
  return best ? { theme: best.t, matched: true } : { theme: FALLBACK_THEME, matched: false };
}

const clampRange = (v: number, r: { min: number; max: number }): number => Math.min(r.max, Math.max(r.min, v));

function resolveBase(theme: Theme, lib: CharacterLibrary): string {
  const playable = new Set(playableFighters(lib).map((c) => c.id));
  return theme.bases.find((b) => playable.has(b)) ?? [...playable][0]!;
}

/** The colours and parts the description names ("a red cape", "green skin"). Unnamed things come from the theme. */
function describeLook(words: readonly string[], d: Draft): string[] {
  const notes: string[] = [];
  // Parts first, so "a red cape" can colour the cape it just added.
  for (const w of words) {
    const part = PART_WORDS[w];
    if (part && !d.appearance.parts[part]) {
      d.appearance.parts = cleanParts({ ...d.appearance.parts, [part]: defaultPart(part) });
      notes.push(`adds ${part === 'helm' ? 'a helmet' : `a ${part}`}`);
    }
  }
  let bodyDone = false;
  for (let i = 0; i < words.length; i++) {
    const colour = COLOURS[words[i]!];
    if (colour === undefined) continue;
    const w = words[i]!;
    const next = words[i + 1] ?? '';
    const target = PART_WORDS[next];
    if (target && d.appearance.parts[target]) {
      const first = Object.keys(d.appearance.parts[target]!)[0];
      if (first)
        d.appearance.parts = cleanParts({
          ...d.appearance.parts,
          [target]: { ...d.appearance.parts[target], [first]: colour },
        });
      notes.push(`${w} ${target}`);
    } else if (['glow', 'magic', 'energy', 'light', 'aura', 'eye', 'effect'].includes(next)) {
      d.colour = colour;
      notes.push(`${w} effects`);
    } else if (!bodyDone && !target) {
      d.appearance.skinColour = colour;
      d.colour = colour;
      bodyDone = true;
      notes.push(`${w} body`);
    }
  }
  return notes;
}

function newDraft(theme: Theme, lib: CharacterLibrary): Draft {
  return {
    appearance: {
      base: resolveBase(theme, lib),
      skinColour: theme.skin,
      parts: cleanParts(theme.parts),
      look: theme.look,
      head: plainHead(theme.head),
      body: Object.fromEntries(
        Object.entries(NEUTRAL_BODY).map(([k, v]) => [
          k,
          clampRange((theme.body as Record<string, number | undefined>)[k] ?? v, BODY_RANGES[k as keyof BodyShape]),
        ]),
      ) as unknown as BodyShape,
    },
    attributes: Object.fromEntries(
      Object.entries(NEUTRAL_ATTRIBUTES).map(([k, v]) => [
        k,
        clampRange(
          (theme.attributes as Record<string, number | undefined>)[k] ?? v,
          ATTRIBUTE_RANGES[k as keyof Attributes],
        ),
      ]),
    ) as unknown as Attributes,
    idle: theme.idle && IDLE_STYLES.includes(theme.idle) ? theme.idle : null,
    personality: [],
    colour: theme.colour,
  };
}

const shorten = (s: string, n: number): string => (s.length <= n ? s : s.slice(0, n).trim());

/** Give every slot of the theme an ability recipe (the seed picks among the theme's options) with a name, colour and sounds that fit it. */
export function makeAbilities(
  theme: Theme,
  ids: Readonly<Record<AbilitySlot, string>>,
  colour: number,
  rng: Rng,
  keep?: Partial<Readonly<Record<AbilitySlot, ArchetypeId>>>,
): { archetypes: Record<AbilitySlot, ArchetypeId>; abilities: Record<AbilitySlot, CustomAbility> } {
  const archetypes = {} as Record<AbilitySlot, ArchetypeId>;
  const abilities = {} as Record<AbilitySlot, CustomAbility>;
  const usedNames = new Set<string>();
  const usedArch = new Set<ArchetypeId>();
  for (const slot of ABILITY_SLOTS) {
    const options = theme.slots[slot];
    const free = options.filter((a) => !usedArch.has(a));
    const arch = keep?.[slot] ?? rng.pick(free.length ? free : options);
    usedArch.add(arch);
    archetypes[slot] = arch;
    let name = '';
    for (let tries = 0; tries < 12 && (!name || usedNames.has(name)); tries++)
      name = shorten(`${rng.pick(theme.adjectives)} ${rng.pick(NOUN[arch])}`, ABILITY_NAME_MAX);
    usedNames.add(name);
    const made = RECIPES[arch]({
      id: ids[slot],
      name,
      colour,
      minion: theme.minions.length ? rng.pick(theme.minions) : 'skeleton-warrior',
      sounds: theme.sounds[theme.soundKind],
    });
    abilities[slot] = cleanCustomAbility({ ...made, label: shorten(name.toUpperCase(), ABILITY_LABEL_MAX) })!;
  }
  return { archetypes, abilities };
}

export interface GenerateResult {
  readonly design: Design;
  /** What was understood and what was not, shown to the admin. */
  readonly notes: readonly string[];
  readonly unrecognised: readonly string[];
}

const KNOWN = new Set<string>([
  ...THEMES.flatMap((t) => t.words),
  ...Object.keys(COLOURS),
  ...Object.keys(PART_WORDS),
  ...MODIFIERS.flatMap((m) => m.words),
]);
const FILLER = new Set(
  'a an the and or of with that who which is are was has have its it his her their to in on for from by as at be can very really quite more most make create generate build fighter stickman character stickmen creature with into one two three some any like looks look called named name skin body glow magic energy light aura eye effect shoulder cape wing halo helmet helm horn crown hair backpack glass holster ring cloak'.split(
    ' ',
  ),
);

/** Make a whole design from a description. The same text, seed and library always give the same design. */
export function generate(
  description: string,
  seed: number,
  lib: CharacterLibrary,
  ids: Readonly<Record<AbilitySlot, string>>,
): GenerateResult {
  const words = tokens(description);
  const { theme, matched } = detectTheme(words);
  const rng = makeRng(seed ^ hashText(description));
  const d = newDraft(theme, lib);
  const notes: string[] = [];
  notes.push(
    matched
      ? `Theme: ${theme.id} — ${theme.blurb}.`
      : 'No theme word was recognised, so this is a plain all-rounder. Try words like zombie, vampire, knight, ninja, fire, ice, robot, ghost, wizard, beast, giant, assassin, plague, nature or gunslinger.',
  );
  for (const m of MODIFIERS)
    if (words.some((w) => m.words.includes(w))) {
      m.apply(d);
      notes.push(`Understood: ${m.note}.`);
    }
  for (const n of describeLook(words, d)) notes.push(`Look: ${n}.`);
  const { archetypes, abilities } = makeAbilities(theme, ids, d.colour, rng);
  const name = shorten(rng.pick(theme.names), NAME_MAX);
  const unrecognised = [...new Set(words.filter((w) => !KNOWN.has(w) && !FILLER.has(w) && w.length > 2))];
  return {
    design: {
      name,
      theme: theme.id,
      description: description.trim(),
      personality: d.personality.join(', ') || 'balanced',
      appearance: d.appearance,
      animation: { ...NO_ANIMATION, idle: d.idle },
      attributes: d.attributes,
      archetypes,
      abilities,
    },
    notes,
    unrecognised,
  };
}

/** Regenerate one section of a design (another variation), leaving every other section exactly as it is. */
export function regenerateSection(
  design: Design,
  section: Section,
  seed: number,
  ids: Readonly<Record<AbilitySlot, string>>,
): Design {
  const theme = themeById(design.theme);
  const rng = makeRng(seed ^ hashText(`${design.name}:${section}`));
  switch (section) {
    case 'appearance': {
      const looks = [theme.look, ...CUSTOM_LOOKS.filter((l) => l !== theme.look)];
      const heads = [plainHead(theme.head), ...FEATURELESS_HEADS] as const;
      const parts = Object.keys(theme.parts).length ? theme.parts : {};
      const extra = rng.pick(['cape', 'wings', 'halo', 'helm', 'hair', 'backpack']);
      const colour = rng.pick(Object.values(COLOURS));
      return {
        ...design,
        appearance: {
          ...design.appearance,
          look: rng.pick(looks),
          head: rng.pick(heads) as HeadStyle | null,
          skinColour: colour,
          parts: cleanParts({ ...parts, [extra]: defaultPart(extra) }),
          body: {
            ...design.appearance.body,
            height: clampRange(0.85 + rng.next() * 0.45, BODY_RANGES.height),
            arms: clampRange(0.85 + rng.next() * 0.4, BODY_RANGES.arms),
            legs: clampRange(0.85 + rng.next() * 0.4, BODY_RANGES.legs),
            thickness: clampRange(0.8 + rng.next() * 0.55, BODY_RANGES.thickness),
          },
        },
      };
    }
    case 'abilities': {
      const colour = Object.values(design.abilities)[0]?.effects.colour ?? theme.colour;
      const made = makeAbilities(theme, ids, colour, rng);
      return { ...design, archetypes: made.archetypes, abilities: made.abilities };
    }
    case 'animation': {
      const styles = IDLE_STYLES.filter((s) => s !== design.animation.idle);
      return { ...design, animation: { ...design.animation, idle: rng.pick(styles) } };
    }
    case 'statistics': {
      const jitter = (base: number, key: keyof Attributes): number =>
        clampRange(base * (0.85 + rng.next() * 0.3), ATTRIBUTE_RANGES[key]);
      const a = design.attributes;
      return {
        ...design,
        attributes: {
          hp: jitter(a.hp, 'hp'),
          speed: jitter(a.speed, 'speed'),
          weight: jitter(a.weight, 'weight'),
          power: jitter(a.power, 'power'),
          stamina: jitter(a.stamina, 'stamina'),
          defence: jitter(a.defence, 'defence'),
          avoid: jitter(a.avoid, 'avoid'),
        },
      };
    }
  }
}
