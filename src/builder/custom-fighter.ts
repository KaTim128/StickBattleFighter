import type { AbilityDef, AbilityKit } from '../abilities/ability-def';
import { ABILITY_KITS } from '../abilities/kits';
import {
  BODY_STYLES,
  type BodyStyle,
  type CharacterDefinition,
  type CharacterLibrary,
  HEAD_STYLES,
  type HeadStyle,
} from '../characters/schema';
import { cleanParts, type SkinParts } from '../data/skins/part-library';
import { DRAFT_ABILITIES } from './custom-ability';
import { type CustomAnimation, cleanAnimation, customProfile, NO_ANIMATION } from './custom-animation';
import {
  type Attributes,
  type BodyShape,
  cleanAttributes,
  cleanBody,
  NEUTRAL_ATTRIBUTES,
  NEUTRAL_BODY,
  shapeRig,
  shapeStats,
} from './custom-body';
import { isFeaturelessHead } from './roster-reference';

/**
 * A custom fighter made in the Stickman Builder (plan Phase 4; owner decisions 09/12/2026: a constrained part library, abilities composed from existing ones,
 * single-player only). It is a small plain record: a base fighter that supplies the rig, moves, stats, AI and sounds, a body colour and worn parts, and which
 * existing ability fills each of the five slots and the ultimate. Everything else is borrowed from the base by id, so a custom fighter needs no new drawing,
 * animation or fight code and the originals are never touched.
 */
export const CUSTOM_PREFIX = 'custom-';
export const MAX_CUSTOM_FIGHTERS = 12;
export const NAME_MAX = 20;

export const ABILITY_SLOTS = ['a1', 'a2', 'a3', 'a4', 'a5', 'ult'] as const;
export type AbilitySlot = (typeof ABILITY_SLOTS)[number];

/** One borrowed ability: the kit it comes from and the slot it sits in there. */
export interface AbilityRef {
  readonly kit: string;
  readonly slot: AbilitySlot;
}

export interface CustomFighter {
  readonly id: string;
  readonly name: string;
  /** A playable built-in fighter: supplies the body style, rig, moves, stats, AI and sounds. */
  readonly base: string;
  /** Main body colour (0xRRGGBB), or null for the base fighter's own. */
  readonly skinColour: number | null;
  readonly parts: SkinParts;
  /** Fighting style, move mix and edited keyframes (presentation only, Phase 4c). */
  readonly animation: CustomAnimation;
  /** Body proportions (multipliers on the base fighter's rig, 1 = unchanged). */
  readonly body: BodyShape;
  /** HP, speed, weight, power, stamina, defence and avoid (multipliers on the base fighter's stats). */
  readonly attributes: Attributes;
  /** How the body is drawn (owner, 09/12/2026): null keeps the base fighter's own, 'muscle' is the bulky Titan build. Presentation only. */
  readonly look: CustomLook | null;
  /** How the head is drawn; null keeps the base fighter's own. */
  readonly head: HeadStyle | null;
  readonly abilities: Readonly<Record<AbilitySlot, AbilityRef>>;
}

/** Plain body styles that draw the same on any fighter (the others carry a fighter's own parts and are not offered). */
export const CUSTOM_LOOKS = [
  'solid',
  'muscle',
  'weathered',
  'soldier',
  'samurai',
  'bones',
  'robe',
  'cloak',
] as const satisfies readonly BodyStyle[];
export type CustomLook = (typeof CUSTOM_LOOKS)[number];
export const CUSTOM_LOOK_LABEL: Readonly<Record<CustomLook, string>> = {
  solid: 'Stick figure',
  muscle: 'Muscular (Titan build)',
  weathered: 'Heavy and weathered',
  soldier: 'Soldier',
  samurai: 'Samurai',
  bones: 'Skeleton',
  robe: 'Robed',
  cloak: 'Cloaked',
};
const isLook = (v: unknown): v is CustomLook =>
  (CUSTOM_LOOKS as readonly unknown[]).includes(v) && (BODY_STYLES as readonly unknown[]).includes(v);
const isHead = (v: unknown): v is HeadStyle => (HEAD_STYLES as readonly unknown[]).includes(v);
export const customEffectsId = (id: string): string => `${id}-fx`;

export const customKitId = (id: string): string => `${id}-kit`;

/** Kits whose abilities cannot be lent to another body (summoned creatures' own kits and Builder kits themselves). */
const isLendable = (kitId: string): boolean => !kitId.startsWith('ink-') && !kitId.startsWith(CUSTOM_PREFIX);

export interface PoolEntry {
  readonly ref: AbilityRef;
  readonly def: AbilityDef;
  /** The fighter it comes from, for the picker. */
  readonly kitLabel: string;
}

const kitLabel = (kitId: string): string => {
  if (kitId.startsWith('cab-')) return 'Custom';
  const s = kitId.replace(/-kit$/, '');
  return s.charAt(0).toUpperCase() + s.slice(1);
};

/** Every ability that can be put in a custom fighter's slots. */
export function abilityPool(kits: Readonly<Record<string, AbilityKit>> = ABILITY_KITS): PoolEntry[] {
  const out: PoolEntry[] = [];
  for (const [kitId, kit] of Object.entries(kits)) {
    if (!isLendable(kitId) || DRAFT_ABILITIES.has(kitId)) continue;
    // A custom ability fills every slot of its own one-ability kit; it is offered once.
    for (const slot of kitId.startsWith('cab-') ? (['a1'] as const) : ABILITY_SLOTS) {
      const def = kit[slot];
      if (def) out.push({ ref: { kit: kitId, slot }, def, kitLabel: kitLabel(kitId) });
    }
  }
  return out;
}

const isSlot = (v: unknown): v is AbilitySlot => (ABILITY_SLOTS as readonly unknown[]).includes(v);

function cleanRef(raw: unknown, kits: Readonly<Record<string, AbilityKit>>): AbilityRef | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { kit, slot } = raw as Record<string, unknown>;
  if (typeof kit !== 'string' || !isLendable(kit) || !kits[kit] || !isSlot(slot) || !kits[kit]![slot]) return null;
  return { kit, slot };
}

const slug = (s: string): string =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 24);

/** The id a new custom fighter gets from its name (unique among `taken`). */
export function newCustomId(name: string, taken: ReadonlySet<string>): string {
  const base = `${CUSTOM_PREFIX}${slug(name) || 'fighter'}`;
  let id = base;
  for (let n = 2; taken.has(id); n++) id = `${base}-${n}`;
  return id;
}

/**
 * Keep a custom fighter only if it is whole and valid against the library it will be built from: a known base with a premium body, a name, and a real ability
 * in every slot. Anything unknown is dropped rather than repaired, and an invalid fighter is dropped entirely (null).
 */
export function cleanCustomFighter(
  raw: unknown,
  lib: CharacterLibrary,
  kits: Readonly<Record<string, AbilityKit>> = ABILITY_KITS,
): CustomFighter | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const r = raw as Record<string, unknown>;
  const id = typeof r.id === 'string' && /^custom-[a-z0-9-]{1,40}$/.test(r.id) ? r.id : null;
  const name =
    typeof r.name === 'string'
      ? r.name
          .replace(/\p{Cc}/gu, ' ')
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, NAME_MAX)
      : '';
  const base = typeof r.base === 'string' ? lib.characters[r.base] : undefined;
  if (!id || !name || !base || base.id.startsWith(CUSTOM_PREFIX) || !base.capabilities.isPlayable) return null;
  if (!base.abilityKit) return null;
  const abilities = {} as Record<AbilitySlot, AbilityRef>;
  const given = typeof r.abilities === 'object' && r.abilities !== null ? (r.abilities as Record<string, unknown>) : {};
  for (const slot of ABILITY_SLOTS) {
    const ref = cleanRef(given[slot], kits);
    if (!ref) return null;
    abilities[slot] = ref;
  }
  const colour = r.skinColour;
  const skinColour =
    typeof colour === 'number' && Number.isInteger(colour) && colour >= 0 && colour <= 0xffffff ? colour : null;
  return {
    id,
    name,
    base: base.id,
    skinColour,
    parts: cleanParts(r.parts),
    animation: cleanAnimation(r.animation),
    body: cleanBody(r.body),
    attributes: cleanAttributes(r.attributes),
    look: isLook(r.look) ? r.look : null,
    // A new fighter's head is always plain (owner, 10/12/2026): a head style that carries a face is dropped to the plain round head.
    head: isHead(r.head) ? (isFeaturelessHead(r.head) ? r.head : 'round') : null,
    abilities,
  };
}

/** A new custom fighter that starts as a copy of a built-in one (its own abilities, no parts). Null when the base has no kit. */
export function startFrom(
  base: string,
  name: string,
  taken: ReadonlySet<string>,
  lib: CharacterLibrary,
  kits: Readonly<Record<string, AbilityKit>> = ABILITY_KITS,
): CustomFighter | null {
  const def = lib.characters[base];
  const kit = def?.abilityKit ? kits[def.abilityKit] : undefined;
  if (!def?.abilityKit || !kit) return null;
  const abilities = {} as Record<AbilitySlot, AbilityRef>;
  for (const slot of ABILITY_SLOTS) {
    // A kit without a fifth ability repeats its first one there.
    abilities[slot] = { kit: def.abilityKit, slot: kit[slot] ? slot : 'a1' };
  }
  return cleanCustomFighter(
    {
      id: newCustomId(name, taken),
      name,
      base,
      skinColour: null,
      parts: {},
      animation: NO_ANIMATION,
      body: NEUTRAL_BODY,
      attributes: NEUTRAL_ATTRIBUTES,
      look: null,
      head: null,
      abilities,
    },
    lib,
    kits,
  );
}

/** The kit a custom fighter fights with: each slot filled with the borrowed ability. */
export function composeKit(
  f: CustomFighter,
  lib: CharacterLibrary,
  kits: Readonly<Record<string, AbilityKit>> = ABILITY_KITS,
): AbilityKit {
  // The base fighter's kit supplies everything that is not a slot (ultimate charge, passive, icons).
  const baseKit = kits[lib.characters[f.base]!.abilityKit!]!;
  const pick = (slot: AbilitySlot): AbilityDef => {
    const ref = f.abilities[slot];
    const def = kits[ref.kit]![ref.slot]!;
    // An ability moved to another button remembers where it started (as the loadout does), so its cast, cooldown and AI role follow the button it is on.
    return slot === 'a5' || def.slot === slot ? def : { ...def, slot, homeSlot: def.homeSlot ?? def.slot };
  };
  return {
    ...baseKit,
    a1: pick('a1'),
    a2: pick('a2'),
    a3: pick('a3'),
    a4: pick('a4'),
    a5: pick('a5'),
    ult: pick('ult'),
  };
}

/** The library entry (a character definition) for a custom fighter: the base fighter with a new identity, parts and kit; every profile is shared by id. */
export function customCharacter(f: CustomFighter, lib: CharacterLibrary): CharacterDefinition {
  const base = lib.characters[f.base]!;
  return {
    ...base,
    id: f.id,
    displayName: f.name,
    description: `A custom stickman built on ${base.displayName}.`,
    rig: {
      ...base.rig,
      ...shapeRig(base.rig, f.body),
      parts: f.parts,
      featureless: true,
      ...(f.skinColour !== null ? { skinColour: `#${f.skinColour.toString(16).padStart(6, '0')}` } : {}),
    },
    abilityKit: customKitId(f.id),
    profiles: {
      ...base.profiles,
      animation: `${f.id}-anim`,
      stats: `${f.id}-stats`,
      ...(f.look || f.head ? { effects: customEffectsId(f.id) } : {}),
    },
  };
}

/** Put the custom fighters' kits where the ability lookups find them. Built-in kit ids can never be replaced. */
export function registerCustomKits(list: readonly CustomFighter[], lib: CharacterLibrary): void {
  const table = ABILITY_KITS as Record<string, AbilityKit>;
  for (const k of Object.keys(table))
    if (k.startsWith(CUSTOM_PREFIX) && !list.some((f) => customKitId(f.id) === k)) delete table[k];
  for (const f of list) table[customKitId(f.id)] = composeKit(f, lib);
}

/** The library with the custom fighters added (the built-in ones untouched). */
export function withCustomFighters(lib: CharacterLibrary, list: readonly CustomFighter[]): CharacterLibrary {
  if (list.length === 0) return lib;
  return {
    ...lib,
    characters: { ...lib.characters, ...Object.fromEntries(list.map((f) => [f.id, customCharacter(f, lib)])) },
    stats: {
      ...lib.stats,
      ...Object.fromEntries(
        list.map((f) => {
          const base = lib.characters[f.base]!;
          const p = shapeStats(lib.stats[base.profiles.stats]!, f.attributes, f.body, `${f.id}-stats`);
          return [p.id, p];
        }),
      ),
    },
    effects: {
      ...lib.effects,
      ...Object.fromEntries(
        list
          .filter((f) => f.look || f.head)
          .map((f) => {
            const fx = lib.effects[lib.characters[f.base]!.profiles.effects]!;
            return [
              customEffectsId(f.id),
              {
                ...fx,
                id: customEffectsId(f.id),
                ...(f.look ? { body: f.look } : {}),
                ...(f.head ? { head: f.head } : {}),
              },
            ];
          }),
      ),
    },
    animation: {
      ...lib.animation,
      ...Object.fromEntries(
        list.map((f) => {
          const p = customProfile(f.id, lib.characters[f.base]!.profiles.animation, f.animation);
          return [p.id, p];
        }),
      ),
    },
  };
}
