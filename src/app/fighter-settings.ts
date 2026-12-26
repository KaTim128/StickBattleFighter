import type { AbilityDef } from '../abilities/ability-def';
import { ABILITY_KITS } from '../abilities/kits';
import { ABILITY_SECTIONS } from '../admin/directory';
import { ABILITY_TEXT_FIELDS, abilityPictureSlot, BUTTON_SCALE } from '../characters/ability-text-fields';
import { BUILT_IN_LIBRARY } from '../characters/library';
import { loadCharacter } from '../characters/load';
import {
  checkOverride,
  type FighterOverride,
  getPath,
  kitWithOverrides,
  loadOverrides,
  type OverrideSlot,
  publishedOverrides,
  saveOverride,
  withOverrides,
} from '../characters/overrides';
import { fighterRatings, RATING_KEYS, RATING_LABELS } from '../characters/ratings';
import { playableFighters } from '../characters/roster';
import { CAPABILITY_KEYS, type CharacterLibrary } from '../characters/schema';
import { clashEntry, rankClash } from '../combat/clash-ranking';
import { abilitySettings } from '../config/ability-settings';
import { rosterProblems } from '../config/config-check';
import {
  ABILITY_FIELDS,
  ABILITY_SLOTS,
  AI_FIELDS,
  BRAIN_FIELDS,
  MOVE_FIELDS,
  SLOT_TITLE,
  STAT_FIELDS,
  words,
} from '../config/field-tables';
import { mergeOverrides } from '../config/game-config';
import { publishedLibrary } from '../config/published-library';
import { brainDesignFor } from '../data/ai/brains';
import type { ConfigField, ConfigGroup, ConfigLink, ConfigTab, FighterConfigHost } from '../interface/fighter-config';

/**
 * The admin fighter settings behind the menu's fighter page (owner, 13/11/2026): which fields can be
 * edited, their current and built-in values, and turning the edited values into a checked, saved
 * override (`src/characters/overrides.ts`). Field keys say where a value goes:
 * `def:<path>`, `stats:<path>`, `ai:<path>`, `move:<moveId>:<path>`, `ab:<slot>:<path>`.
 */

/** The ability kit as the PUBLIC config has it (the local changes are laid over this). */
const { words: WORDS, timing: TIMING, effects: EFFECTS, mechanics: MECHANICS } = ABILITY_SECTIONS;

const publicKit = (id: string, kitId: string | null | undefined) =>
  kitId && ABILITY_KITS[kitId] ? kitWithOverrides(id, ABILITY_KITS[kitId]!, publishedOverrides()) : undefined;

/** A summoning ability whose own hit does nothing: its damage and knockback boxes would only mislead (they belong to the summoned minions). */
function unusedPayload(a: AbilityDef, path: string): boolean {
  const p = a.payload;
  const inert = !p.damage && !p.knockbackMps && !p.stunS && !p.blindS && !p.burn && !p.lifesteal;
  return path.startsWith('payload.') && a.delivery.type === 'summon' && inert;
}

const minionsOf = (a: AbilityDef): readonly string[] =>
  a.delivery.type === 'summon' ? [...new Set(a.delivery.squad ?? [a.delivery.character])] : [];

/** From a summoning ability to the pages of what it summons. */
const minionLinks = (a: AbilityDef): ConfigLink[] =>
  minionsOf(a).map((id) => ({
    label: `${BUILT_IN_LIBRARY.characters[id]?.displayName ?? id} (${id}): health, speed, attack damage`,
    fighter: id,
    field: 'stats:maxHp',
  }));

/** On a minion's page: where the rest of its settings are kept, so nobody has to guess which page to change. */
function minionSignposts(id: string): { note?: string; moveNote?: string; links?: ConfigLink[] } {
  const char = BUILT_IN_LIBRARY.characters[id];
  if (char?.characterType !== 'summon') return {};
  const links: ConfigLink[] = [];
  let pokes = false;
  for (const owner of playableFighters(BUILT_IN_LIBRARY)) {
    const kit = publicKit(owner.id, owner.abilityKit);
    for (const slot of ABILITY_SLOTS) {
      const a = kit?.[slot] as AbilityDef | undefined;
      if (!a || !minionsOf(a).includes(id)) continue;
      const spear = a.delivery.type === 'summon' && a.delivery.spear !== undefined;
      pokes ||= spear;
      links.push({
        label: `${owner.displayName}: ${a.name} (${spear ? 'knockback, pause between pokes, ' : ''}how many, how long)`,
        fighter: owner.id,
        slot,
        field: `ab:${slot}:${spear ? 'delivery.spear.shoveChance' : 'delivery.lifeS'}`,
      });
    }
  }
  if (!links.length) return {};
  const twins = Object.values(BUILT_IN_LIBRARY.characters).filter(
    (c) => c.id !== id && c.characterType === 'summon' && c.profiles.moveset === char.profiles.moveset,
  );
  const shared = twins.length
    ? ` Its stats, attacks and AI are shared with ${twins.map((c) => c.id).join(', ')}, so change them on one of these pages only.`
    : '';
  return {
    note: `This page holds the minion’s body and attacks. How it is summoned is set on the summoner’s ability.${shared}`,
    moveNote: pokes
      ? 'Knockback here is a push on every hit (0 = none). The poke’s chance to knock back is set on the summoner’s ability, not here.'
      : undefined,
    links,
  };
}

export function fighterSettingsHost(onSaved: (fighterId: string) => void): FighterConfigHost {
  // The field behind each problem this host reports exactly (the panel matches every other message to a field by its name).
  const fieldOfProblem = new Map<string, string>();
  const keyed = (key: string, message: string): string => {
    fieldOfProblem.set(message, key);
    return message;
  };
  // Everything here is measured against the PUBLIC game (built-in data with the published config applied): a local change is a difference from public,
  // so setting a value back to the built-in one still overrides a public change (Admin Configuration Manager, TD-194).
  const base: CharacterLibrary = publishedLibrary();
  return {
    tabs(id) {
      const override = loadOverrides()[id] ?? {};
      const char = base.characters[id];
      if (!char) return [];
      const stats = base.stats[char.profiles.stats];
      const moveset = base.moveset[char.profiles.moveset];
      const ai = base.ai[char.profiles.ai];
      const brainDesign = brainDesignFor(ai?.designId ?? ai?.id ?? '', undefined, ai?.brain);
      const field = (
        key: string,
        label: string,
        kind: ConfigField['kind'],
        builtIn: unknown,
        now: unknown,
        lim?: [number, number, number],
        section?: string,
        wide?: boolean,
      ): ConfigField => ({
        key,
        label,
        kind,
        ...(section ? { section } : {}),
        ...(wide ? { wide } : {}),
        value: (now ?? builtIn ?? (kind === 'bool' ? false : kind === 'number' ? 0 : '')) as string | number | boolean,
        changed: now !== undefined && now !== builtIn,
        ...(lim ? { min: lim[0], max: lim[1], step: lim[2] } : {}),
      });
      const def = override.definition ?? {};
      const appearance: ConfigGroup = {
        title: 'Appearance',
        fields: [
          field('def:displayName', 'Name', 'text', char.displayName, def.displayName),
          field('def:rig.colour', 'Accent colour (HUD, menu)', 'colour', char.rig.colour, def['rig.colour']),
          field(
            'def:rig.glow',
            'Glow colour (armour seams, core)',
            'colour',
            char.rig.glow ?? char.rig.colour,
            def['rig.glow'],
          ),
          field('def:rig.scale', 'Size (1 = normal)', 'number', char.rig.scale ?? 1, def['rig.scale'], [0.5, 2, 0.05]),
        ],
      };
      // The six ratings the menu shows (Avoidance has no single stored number: it comes from the dodge cooldown and hit-stun resistance).
      let ratingsNote = '';
      try {
        const r = fighterRatings(loadCharacter(id, withOverrides(BUILT_IN_LIBRARY).library).def);
        ratingsNote = `Ratings now (10 to 90 out of 100): ${RATING_KEYS.map((k) => `${RATING_LABELS[k]} ${Math.round(r[k])}`).join(' · ')}. Avoidance is worked out from the dodge cooldown and hit-stun resistance, so it follows the stats below.`;
        // Clash (owner, 08/12/2026): how easily this fighter wins a Punch Clash, worked out by the game's own formula from the strength, weight and parry fields below.
        const lib = withOverrides(BUILT_IN_LIBRARY).library;
        const ranked = rankClash(playableFighters(lib).map((c) => clashEntry(loadCharacter(c.id, lib).def)));
        const at = ranked.findIndex((e) => e.id === id);
        if (at >= 0)
          ratingsNote += ` Clash strength now ${ranked[at]!.factor.toFixed(2)}, rank ${at + 1} of ${ranked.length} (1.00 is an average clash; weight counts too).`;
      } catch {
        ratingsNote = '';
      }
      const minion = minionSignposts(id);
      const statsTab: ConfigGroup = {
        title: 'Stats',
        note: [minion.note, ratingsNote].filter(Boolean).join(' ') || undefined,
        links: minion.links,
        // A stat only some fighters have (the monk's bubble) is shown for those alone.
        fields: STAT_FIELDS.filter(([p]) => !p.startsWith('ward.') || getPath(stats, p) !== undefined).map(
          ([p, label, lo, hi, step]) =>
            field(`stats:${p}`, label, 'number', getPath(stats, p), override.stats?.[p], [lo, hi, step]),
        ),
      };
      const moves: ConfigGroup[] = (moveset?.moves ?? []).map((m) => ({
        title: `Move: ${m.displayName ?? m.id}`,
        note: minion.moveNote,
        links: minion.links,
        fields: MOVE_FIELDS.map(([p, label, lo, hi, step]) =>
          field(`move:${m.id}:${p}`, label, 'number', getPath(m, p), override.moves?.[m.id]?.[p], [lo, hi, step]),
        ),
      }));
      const kit = publicKit(id, char.abilityKit);
      const abilities: ConfigGroup[] = kit
        ? ABILITY_SLOTS.filter((slot) => kit[slot] !== undefined).map((slot) => {
            const a = kit[slot] as AbilityDef;
            const changes = override.abilities?.[slot] ?? {};
            const key = SLOT_TITLE[slot];
            return {
              title: `${key}: ${a.name}`,
              tag: slot === 'a5' ? 'ALTERNATE' : slot === 'ult' ? 'ULTIMATE' : slot.toUpperCase(),
              note: a.description,
              links: minionLinks(a),
              fields: [
                // Words and look (owner, 13/12/2026: name, description, picture and the size of the touch button are all editable).
                field(`ab:${slot}:name`, 'Name', 'text', a.name, changes.name, undefined, WORDS),
                field(
                  `ab:${slot}:label`,
                  'Button label (short, it sits on the button)',
                  'text',
                  a.label,
                  changes.label,
                  undefined,
                  WORDS,
                ),
                field(
                  `ab:${slot}:description`,
                  'Description (plain words, so it will not follow later number changes)',
                  'area',
                  a.description ?? '',
                  changes.description,
                  undefined,
                  WORDS,
                  true,
                ),
                {
                  key: `pic:${slot}`,
                  label: 'Picture (replaces the drawn icon on buttons and screens)',
                  kind: 'picture',
                  value: '',
                  slotId: abilityPictureSlot(id, slot),
                  section: WORDS,
                  wide: true,
                },
                field(
                  `ab:${slot}:buttonScale`,
                  `Touch button size (${BUTTON_SCALE.min} to ${BUTTON_SCALE.max}, 1 = usual)`,
                  'number',
                  a.buttonScale ?? 1,
                  changes.buttonScale,
                  [BUTTON_SCALE.min, BUTTON_SCALE.max, BUTTON_SCALE.step],
                  WORDS,
                ),
                ...ABILITY_FIELDS.filter(([p]) => !unusedPayload(a, p)).map(([p, label, lo, hi, step]) =>
                  field(
                    `ab:${slot}:${p}`,
                    label,
                    'number',
                    getPath(a, p),
                    changes[p],
                    [lo, hi, step],
                    p.startsWith('payload.') ? EFFECTS : TIMING,
                  ),
                ),
                ...(unusedPayload(a, 'payload.heavy')
                  ? []
                  : [
                      field(
                        `ab:${slot}:payload.heavy`,
                        'Effect: knocks down (heavy)',
                        'bool',
                        a.payload.heavy,
                        changes['payload.heavy'],
                        undefined,
                        EFFECTS,
                      ),
                    ]),
                field(
                  `ab:${slot}:survivesKnockdown`,
                  'Allow Ability Activation While Knocked Down (the ability can be activated while its user is knocked down)',
                  'bool',
                  a.survivesKnockdown === true,
                  changes.survivesKnockdown,
                  undefined,
                  EFFECTS,
                ),
                // This ability's own mechanics (owner, 09/12/2026): each one named for what it does in THIS ability, with limits that fit it.
                ...abilitySettings(a)
                  .filter((m) => !unusedPayload(a, m.path))
                  .map((m) =>
                    field(
                      `ab:${slot}:${m.path}`,
                      m.named ? m.spec.label : `Mechanics: ${m.spec.label}`,
                      typeof m.value === 'boolean' ? 'bool' : 'number',
                      m.value,
                      changes[m.path],
                      typeof m.value === 'number' ? [m.spec.min, m.spec.max, m.spec.step] : undefined,
                      MECHANICS,
                    ),
                  ),
              ],
            };
          })
        : [];
      const other: ConfigGroup[] = [
        {
          title: 'Opponent behaviour (this fighter only)',
          fields: AI_FIELDS.map(([p, label, lo, hi, step]) =>
            field(`ai:${p}`, label, 'number', getPath(ai, p), override.ai?.[p], [lo, hi, step]),
          ),
        },
        {
          title: 'Opponent brain (this fighter only)',
          note: 'How the computer plays this fighter: where it stands, how it fights up close, when it retreats and when it likes each ability. Ranges are in metres.',
          fields: BRAIN_FIELDS.map(([p, label, lo, hi, step]) =>
            field(`brain:${p}`, label, 'number', getPath(brainDesign, p), override.brain?.[p], [lo, hi, step]),
          ),
        },
        {
          title: 'Roster',
          note: 'Switch off to take this fighter out of fighter select and out of random picks. Its data stays, so it can come back.',
          fields: [
            field(
              'def:capabilities.isPlayable',
              'Available to players',
              'bool',
              char.capabilities.isPlayable ?? true,
              def['capabilities.isPlayable'],
            ),
          ],
        },
        {
          title: 'Capabilities',
          fields: CAPABILITY_KEYS.filter((k) => k !== 'isPlayable').map((k) =>
            field(`def:capabilities.${k}`, words(k), 'bool', char.capabilities[k] ?? true, def[`capabilities.${k}`]),
          ),
        },
      ];
      return [
        { id: 'appearance', label: 'Appearance', groups: [appearance] },
        { id: 'stats', label: 'Stats', groups: [statsTab] },
        { id: 'moves', label: 'Move Config', groups: [...abilities, ...moves] },
        { id: 'other', label: 'Other', groups: other },
      ] satisfies ConfigTab[];
    },

    save(id, values) {
      const char = base.characters[id];
      if (!char) return [`Unknown fighter ${id}.`];
      const kit = publicKit(id, char.abilityKit);
      const stats = base.stats[char.profiles.stats];
      const moveset = base.moveset[char.profiles.moveset];
      const ai = base.ai[char.profiles.ai];
      const definition: Record<string, string | number | boolean> = {};
      const statOut: Record<string, number> = {};
      const aiOut: Record<string, number> = {};
      const brainOut: Record<string, number> = {};
      const brainDesign = brainDesignFor(ai?.designId ?? ai?.id ?? '', undefined, ai?.brain);
      const moves: Record<string, Record<string, number | boolean>> = {};
      const abilities: Partial<Record<OverrideSlot, Record<string, number | boolean | string>>> = {};
      const problems: string[] = [];
      for (const [key, v] of Object.entries(values)) {
        const [scope, a, b] = key.split(':') as [string, string, string | undefined];
        if (scope === 'def') {
          const builtIn =
            getPath(char, a) ?? (a.startsWith('capabilities.') ? true : a === 'rig.scale' ? 1 : undefined);
          if (a === 'rig.glow' && v === char.rig.colour && char.rig.glow === undefined) continue;
          if (v !== builtIn) definition[a] = v;
        } else if (scope === 'stats' && typeof v === 'number') {
          const was = getPath(stats, a);
          if (v !== was && !(was === undefined && v === 0)) statOut[a] = v; // an unset bonus left at 0 is not a change
        } else if (scope === 'ai' && typeof v === 'number') {
          if (v !== getPath(ai, a)) aiOut[a] = v;
        } else if (scope === 'brain' && typeof v === 'number') {
          if (v !== getPath(brainDesign, a)) brainOut[a] = v;
        } else if (scope === 'move' && b) {
          const m = moveset?.moves.find((x) => x.id === a);
          if (m && v !== getPath(m, b)) {
            moves[a] = { ...(moves[a] ?? {}), [b]: v as number | boolean };
          }
        } else if (scope === 'ab' && b && kit) {
          const slot = a as OverrideSlot;
          const builtIn = getPath(kit[slot], b);
          if (b in ABILITY_TEXT_FIELDS) {
            const text = typeof v === 'string' ? v.trim().replace(/\s+/g, ' ') : '';
            const max = ABILITY_TEXT_FIELDS[b]!;
            const kept = text.slice(0, max); // only a safety cap: long text is kept, never refused
            if (kept && kept !== builtIn) abilities[slot] = { ...(abilities[slot] ?? {}), [b]: kept };
            continue; // an empty box means "keep the name it has"
          }
          if (b === 'buttonScale' && typeof v === 'number') {
            if (v < BUTTON_SCALE.min || v > BUTTON_SCALE.max)
              problems.push(
                keyed(
                  `ab:${slot}:buttonScale`,
                  `The touch button size of ${slot} must be between ${BUTTON_SCALE.min} and ${BUTTON_SCALE.max}.`,
                ),
              );
            else if (v !== 1) abilities[slot] = { ...(abilities[slot] ?? {}), buttonScale: v };
            continue;
          }
          // An effect the ability does not have stays off unless given a value.
          if (v === builtIn || (builtIn === undefined && (v === 0 || v === false))) continue;
          abilities[slot] = { ...(abilities[slot] ?? {}), [b]: v as number | boolean };
        }
      }
      const override: FighterOverride = {
        ...(Object.keys(definition).length ? { definition } : {}),
        ...(Object.keys(statOut).length ? { stats: statOut } : {}),
        ...(Object.keys(aiOut).length ? { ai: aiOut } : {}),
        ...(Object.keys(brainOut).length ? { brain: brainOut } : {}),
        ...(Object.keys(moves).length ? { moves } : {}),
        ...(Object.keys(abilities).length ? { abilities } : {}),
      };
      if (problems.length > 0) return problems;
      const errors = checkOverride(base, id, override);
      if (errors.length > 0) return errors;
      // Taking a fighter off the roster must leave a playable game (Inferno for the tutorial, and at least two to choose from).
      if (definition['capabilities.isPlayable'] !== undefined) {
        const trial = withOverrides(
          BUILT_IN_LIBRARY,
          mergeOverrides(publishedOverrides(), { ...loadOverrides(), [id]: override }),
        ).library;
        const roster = rosterProblems(trial);
        if (roster.length > 0) return roster;
      }
      // An effect needs both of its numbers (burn: damage per second and duration).
      if (kit) {
        const tried = kitWithOverrides(id, kit, { [id]: override });
        for (const slot of ABILITY_SLOTS) {
          for (const eff of ['burn'] as const) {
            const t = tried[slot];
            const e = t?.payload[eff];
            if (t && e && (!(e.dps > 0) || !(e.durationS > 0)) && (e.dps > 0 || e.durationS > 0))
              return [
                keyed(
                  `ab:${slot}:payload.${eff}.dps`,
                  `${t.name}: ${eff} needs both damage per second and a duration.`,
                ),
              ];
          }
        }
      }
      saveOverride(id, Object.keys(override).length ? override : null);
      onSaved(id);
      return [];
    },

    setStat(id, path, value) {
      const char = base.characters[id];
      if (!char) return [`Unknown fighter ${id}.`];
      if (!Number.isFinite(value)) return ['That is not a number.'];
      const was = getPath(base.stats[char.profiles.stats], path);
      const current = loadOverrides()[id] ?? {};
      const stats: Record<string, number> = { ...(current.stats ?? {}) };
      if (value === was || (was === undefined && value === 0)) delete stats[path];
      else stats[path] = value;
      const override: FighterOverride = { ...current, stats };
      if (Object.keys(stats).length === 0) delete (override as { stats?: unknown }).stats;
      const errors = checkOverride(base, id, override);
      if (errors.length > 0) return errors;
      saveOverride(id, Object.keys(override).length ? override : null);
      onSaved(id);
      return [];
    },

    fieldFor: (problem) => fieldOfProblem.get(problem) ?? null,

    reset(id) {
      saveOverride(id, null);
      onSaved(id);
    },
  };
}
