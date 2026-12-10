import type { CharacterLibrary, HeadStyle } from '../../characters/schema';
import { cleanParts, defaultPart, type SkinParts } from '../../data/skins/part-library';
import { type CustomAbility, cleanCustomAbility } from '../custom-ability';
import { IDLE_STYLES } from '../custom-animation';
import { ATTRIBUTE_RANGES, BODY_RANGES, cleanAttributes, cleanBody } from '../custom-body';
import { ABILITY_SLOTS, type AbilitySlot, type CustomLook, NAME_MAX } from '../custom-fighter';
import { type Design, generate, regenerateSection, SECTIONS, type Section, tokens } from './design';

/**
 * Targeted edits through the description box (owner, 10/12/2026: "only the mentioned properties change"). An instruction is turned into a plan: a list of exact
 * changes (path, old value, new value), the sections to regenerate, and what is kept. Nothing is applied until the admin approves the plan, and applying it
 * touches only the listed paths, so every other value, manual edits included, is left as it is. What the free local reader cannot place is reported back, not guessed.
 */
export type Path = readonly (string | number)[];

export interface Op {
  readonly path: Path;
  readonly from: unknown;
  readonly to: unknown;
  /** One readable line: "Grave Bite (ability 1): damage 36 → 47". */
  readonly label: string;
}

export interface Plan {
  readonly ops: readonly Op[];
  /** Sections to regenerate from scratch (other sections are never touched). */
  readonly regenerate: readonly Section[];
  /** A full redesign: everything except what the instruction says to keep. */
  readonly full: boolean;
  readonly keep: readonly Section[];
  /** Clauses (or parts of them) that could not be placed. */
  readonly unmatched: readonly string[];
  /** Honest side notes ("walk pace follows the speed stat"). */
  readonly notes: readonly string[];
}

export const SLOT_LABEL: Readonly<Record<AbilitySlot, string>> = {
  a1: 'ability 1',
  a2: 'ability 2',
  a3: 'ability 3',
  a4: 'ability 4',
  a5: 'ability 5',
  ult: 'ultimate',
};

const ORDINAL: Readonly<Record<string, AbilitySlot>> = {
  first: 'a1',
  second: 'a2',
  third: 'a3',
  fourth: 'a4',
  fifth: 'a5',
  last: 'a5',
};
const NUMBER_WORD: Readonly<Record<string, number>> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
};
const UP = new Set(
  'more higher increase bigger larger longer stronger greater faster extra boost add wider further deadlier harder heavier taller thicker raise improve upgrade'.split(
    ' ',
  ),
);
const DOWN = new Set(
  'less lower decrease reduce shorter smaller weaker slower fewer lessen nerf narrower softer lighter thinner shrink cut drop'.split(
    ' ',
  ),
);
const STRONG = new Set('much lot significantly greatly far massively way hugely drastically'.split(' '));
const SLIGHT = new Set('slightly bit little somewhat marginally touch'.split(' '));

const KEYWORDS: readonly { words: readonly string[]; test: (a: CustomAbility) => boolean }[] = [
  { words: ['summon', 'minion', 'zombie', 'skeleton', 'horde', 'army', 'legion'], test: (a) => a.shape === 'summon' },
  {
    words: ['infect', 'infection', 'poison', 'plague', 'toxic', 'disease', 'cloud', 'fog', 'miasma', 'venom'],
    test: (a) => a.shape === 'cloud' || a.mechanics.dot.on,
  },
  { words: ['bite', 'drain', 'vampiric', 'lifesteal', 'leech'], test: (a) => a.mechanics.lifesteal.on },
  { words: ['slam', 'stomp', 'quake', 'stun'], test: (a) => a.shape === 'nova' && a.mechanics.stun.on },
  { words: ['fireball', 'projectile', 'bolt', 'shot', 'shoot', 'spit'], test: (a) => a.shape === 'projectile' },
  { words: ['dash', 'lunge', 'charge', 'rush', 'pounce'], test: (a) => a.shape === 'dash' },
  { words: ['heal', 'healing', 'regenerate', 'regen', 'mend'], test: (a) => a.mechanics.heal.on },
  { words: ['shield', 'armour', 'armor', 'guard'], test: (a) => a.mechanics.armour.on || a.mechanics.shield.on },
  { words: ['rage', 'frenzy'], test: (a) => a.mechanics.attackSpeed.on },
  { words: ['slash', 'claw', 'strike', 'punch', 'melee'], test: (a) => a.shape === 'strike' },
];

const BODY_WORDS: Readonly<Record<string, keyof typeof BODY_RANGES>> = {
  arm: 'arms',
  leg: 'legs',
  head: 'head',
  neck: 'neck',
  torso: 'torso',
  chest: 'torso',
  height: 'height',
  tall: 'height',
  taller: 'height',
  thick: 'thickness',
  thicker: 'thickness',
  thin: 'thickness',
  thinner: 'thickness',
  bulky: 'thickness',
  bulkier: 'thickness',
  build: 'thickness',
  wide: 'thickness',
  wider: 'thickness',
};
const STAT_WORDS: Readonly<Record<string, keyof typeof ATTRIBUTE_RANGES>> = {
  health: 'hp',
  hp: 'hp',
  vitality: 'hp',
  speed: 'speed',
  movement: 'speed',
  power: 'power',
  strength: 'power',
  defence: 'defence',
  defense: 'defence',
  toughness: 'defence',
  stamina: 'stamina',
  weight: 'weight',
  dodge: 'avoid',
  evasion: 'avoid',
};
const ANIM_WORDS = new Set([
  'walk',
  'walking',
  'run',
  'running',
  'gait',
  'stride',
  'animation',
  'posture',
  'stance',
  'move',
  'moves',
  'moving',
]);
const POSTURE: Readonly<Record<string, string>> = {
  hunched: 'proc.idle.crawler',
  hunch: 'proc.idle.crawler',
  crouched: 'proc.idle.crawler',
  creeping: 'proc.idle.stalker',
  sneaky: 'proc.idle.stalker',
  stealthy: 'proc.idle.stalker',
  heavy: 'proc.idle.heavyweight',
  lumbering: 'proc.idle.heavyweight',
  upright: 'proc.idle.samurai',
  proud: 'proc.idle.samurai',
  noble: 'proc.idle.samurai',
  bouncy: 'proc.idle.boxer',
  energetic: 'proc.idle.boxer',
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
const COLOUR_WORDS: Readonly<Record<string, number>> = {
  red: 0xc0392b,
  orange: 0xe8873a,
  yellow: 0xe8c43a,
  gold: 0xd9b24a,
  green: 0x4f9d4b,
  teal: 0x2fa89a,
  blue: 0x3a6fd8,
  purple: 0x7b4fc0,
  pink: 0xe46fa8,
  white: 0xeeeeee,
  grey: 0x8a8f99,
  gray: 0x8a8f99,
  black: 0x25232b,
  brown: 0x7a5230,
  silver: 0xb9c0cc,
};
const LOOK_WORDS: Readonly<Record<string, CustomLook>> = {
  muscular: 'muscle',
  buff: 'muscle',
  skeletal: 'bones',
  skeleton: 'bones',
  robed: 'robe',
  cloaked: 'cloak',
  samurai: 'samurai',
  soldier: 'soldier',
  weathered: 'weathered',
};
// No 'mask' (owner, 10/12/2026): every new fighter has a plain, featureless head.
const HEAD_WORDS: Readonly<Record<string, HeadStyle>> = {
  skull: 'skull',
  hood: 'hood',
  flame: 'flame',
  brute: 'brute',
};

const slotName = (d: Design, s: AbilitySlot): string => `${d.abilities[s].name} (${SLOT_LABEL[s]})`;
const round = (n: number): number => Math.round(n * 100) / 100;
const get = (root: unknown, path: Path): unknown =>
  path.reduce<unknown>((o, k) => (o as Record<string | number, unknown>)?.[k], root);

/** Which ability a clause names: by its own name, its slot, "ultimate", or what it does. Null when none. */
function findAbility(text: string, words: readonly string[], d: Design): AbilitySlot | null {
  // An explicit slot ("ability 2", "the second ability", "ultimate") beats a name match, which beats a guess from what it does.
  const digit = /\b(?:ability|slot|a)\s*([1-5])\b/.exec(text);
  if (digit) return `a${digit[1]}` as AbilitySlot;
  for (const w of words) if (ORDINAL[w] && /ability|skill|move/.test(text)) return ORDINAL[w]!;
  if (words.includes('ultimate') || words.includes('ult')) return 'ult';
  for (const slot of ABILITY_SLOTS) {
    const a = d.abilities[slot];
    const own = tokens(`${a.name} ${a.label}`).filter((w) => w.length >= 4);
    if (own.some((w) => words.includes(w))) return slot;
  }
  for (const k of KEYWORDS) {
    if (!k.words.some((w) => words.includes(w))) continue;
    const hit = ABILITY_SLOTS.find((s) => k.test(d.abilities[s]));
    if (hit) return hit;
  }
  return null;
}

function direction(words: readonly string[], timeLike: boolean): 1 | -1 | 0 {
  let up = 0;
  let down = 0;
  for (const w of words) {
    if (timeLike && (w === 'faster' || w === 'quicker' || w === 'quick')) down++;
    else if (timeLike && w === 'slower') up++;
    else if (UP.has(w)) up++;
    else if (DOWN.has(w)) down++;
  }
  return up === down ? 0 : up > down ? 1 : -1;
}

/** The new value for a number: an absolute one ("to 12", "five zombies"), a percentage, double/half, or a default nudge. Null when the clause gives no direction or value. */
function amount(
  text: string,
  words: readonly string[],
  current: number,
  opts: { timeLike?: boolean; count?: boolean },
): number | null {
  const to = /\bto\s+(\d+(?:\.\d+)?)\b/.exec(text);
  if (to) return Number(to[1]);
  const beforeInstead = text.split(/\binstead\b/)[0]!;
  const bw = beforeInstead.split(/\s+/);
  const num = bw.map((w) => NUMBER_WORD[w] ?? (/^\d+$/.test(w) ? Number(w) : null)).find((n) => n !== null);
  if (opts.count && num !== undefined && num !== null) return num;
  const pct = /(\d+(?:\.\d+)?)\s*%/.exec(text);
  const dir = direction(words, !!opts.timeLike);
  if (pct) {
    if (dir === 0) return null;
    return current * (1 + dir * (Number(pct[1]) / 100));
  }
  if (words.includes('double') || words.includes('twice')) return current * 2;
  if (words.includes('triple')) return current * 3;
  if (words.includes('half')) return current * 0.5;
  if (dir === 0) return null;
  if (opts.count) return current + dir * (words.some((w) => STRONG.has(w)) ? 2 : 1);
  const f = words.some((w) => STRONG.has(w)) ? 1.6 : words.some((w) => SLIGHT.has(w)) ? 1.15 : 1.3;
  return dir > 0 ? current * f : current / f;
}

interface Collector {
  ops: Op[];
  unmatched: string[];
  notes: string[];
}

function pushOp(c: Collector, d: Design, path: Path, to: unknown, label: string): void {
  const from = get(d, path);
  if (JSON.stringify(from) === JSON.stringify(to)) return;
  c.ops.push({ path, from, to, label });
}

/** A number edit on one ability field. */
function abilityNumber(
  c: Collector,
  d: Design,
  slot: AbilitySlot,
  path: readonly string[],
  noun: string,
  text: string,
  words: readonly string[],
  opts: { timeLike?: boolean; count?: boolean; unit?: string; round?: number },
): boolean {
  const full: Path = ['abilities', slot, ...path];
  const cur = get(d, full);
  if (typeof cur !== 'number') return false;
  const next = amount(text, words, cur, opts);
  if (next === null) return false;
  const value = opts.round === 0 ? Math.round(next) : round(next);
  const unit = opts.unit ?? '';
  pushOp(c, d, full, value, `${slotName(d, slot)}: ${noun} ${round(cur)}${unit} → ${value}${unit}`);
  return true;
}

function editAbility(c: Collector, d: Design, slot: AbilitySlot, text: string, words: readonly string[]): boolean {
  const a = d.abilities[slot];
  const m = a.mechanics;
  const has = (...ws: string[]): boolean => ws.some((w) => words.includes(w));
  let done = false;
  const num = (path: string[], noun: string, o: Parameters<typeof abilityNumber>[7] = {}): boolean => {
    const ok = abilityNumber(c, d, slot, path, noun, text, words, o);
    done ||= ok;
    return ok;
  };
  if (has('cooldown', 'recharge', 'reload')) num(['timing', 'cooldownS'], 'cooldown', { timeLike: true, unit: ' s' });
  if (has('damage', 'hurt', 'harder', 'stronger', 'deadlier', 'dps')) {
    if (a.shape === 'cloud') num(['cloud', 'chipDps'], 'damage per second inside');
    else if (m.damage.on) {
      const cur = m.damage.max;
      const next = amount(text, words, cur, {});
      if (next !== null) {
        const hi = round(next);
        const lo = round(m.damage.min * (next / cur));
        pushOp(
          c,
          d,
          ['abilities', slot, 'mechanics', 'damage', 'max'],
          hi,
          `${slotName(d, slot)}: damage ${cur} → ${hi}`,
        );
        pushOp(
          c,
          d,
          ['abilities', slot, 'mechanics', 'damage', 'min'],
          lo,
          `${slotName(d, slot)}: minimum damage ${m.damage.min} → ${lo}`,
        );
        done = true;
      }
    } else if (m.dot.on) num(['mechanics', 'dot', 'dps'], 'damage over time per second');
  }
  if (a.shape === 'summon' && has('zombie', 'skeleton', 'minion', 'summon', 'count', 'number', 'many')) {
    const before = c.ops.length;
    if (num(['summon', 'count'], 'minions per cast', { count: true, round: 0 })) {
      const cnt = get({ abilities: { [slot]: applyToCopy(a, c.ops.slice(before)) } }, [
        'abilities',
        slot,
        'summon',
        'count',
      ]) as number;
      if (cnt > a.summon.maxAlive)
        pushOp(
          c,
          d,
          ['abilities', slot, 'summon', 'maxAlive'],
          cnt,
          `${slotName(d, slot)}: most alive at once ${a.summon.maxAlive} → ${cnt}`,
        );
    }
  }
  if (has('heal', 'healing', 'regen')) {
    if (m.heal.on) num(['mechanics', 'heal', 'perS'], 'healing per second');
    else if (m.lifesteal.on) num(['mechanics', 'lifesteal', 'pct'], 'health regained from damage', { unit: '%' });
  }
  if (has('stun') && m.stun.on) num(['mechanics', 'stun', 'durationS'], 'stun time', { unit: ' s' });
  if (has('knockback') && m.knockback.on) num(['mechanics', 'knockback', 'mps'], 'knockback');
  if (has('range', 'reach', 'distance', 'far')) num(['behaviour', 'rangeM'], 'range', { unit: ' m' });
  if (has('radius', 'area', 'size', 'wide')) num(['behaviour', 'radiusM'], 'radius', { unit: ' m' });
  if (has('duration', 'lasts', 'last', 'lifetime')) {
    if (a.shape === 'buff') num(['timing', 'activeS'], 'duration', { unit: ' s' });
    else if (a.shape === 'summon') num(['summon', 'lifeS'], 'minions live for', { unit: ' s' });
    else if (a.shape === 'cloud') num(['cloud', 'lifeS'], 'cloud lasts', { unit: ' s' });
    else if (m.dot.on) num(['mechanics', 'dot', 'durationS'], 'effect lasts', { unit: ' s' });
  }
  if (has('speed') && (a.shape === 'projectile' || a.shape === 'dash')) num(['behaviour', 'speedMps'], 'speed');
  if (has('cast', 'windup', 'charge')) num(['timing', 'castS'], 'wind-up time', { timeLike: true, unit: ' s' });
  return done;
}

function applyToCopy(a: CustomAbility, ops: readonly Op[]): CustomAbility {
  let out: unknown = a;
  for (const op of ops) out = setPath(out, op.path.slice(2), op.to);
  return out as CustomAbility;
}

function setPath(root: unknown, path: Path, value: unknown): unknown {
  if (path.length === 0) return value;
  const [k, ...rest] = path as [string | number, ...(string | number)[]];
  const base = Array.isArray(root) ? [...root] : { ...(root as object) };
  (base as Record<string | number, unknown>)[k] = setPath((root as Record<string | number, unknown>)?.[k], rest, value);
  return base;
}

/** A plain reading of an instruction against the current design. */
export function planEdit(instruction: string, d: Design): Plan {
  const text = instruction.toLowerCase().replace(/\s+/g, ' ').trim();
  const c: Collector = { ops: [], unmatched: [], notes: [] };
  const regenerate = new Set<Section>();
  const keep = new Set<Section>();
  let full = false;

  for (const [s, re] of [
    ['abilities', /\bkeep (?:all |every |each )?(?:of )?(?:its|his|her|their|the)? ?(?:same )?abilit/],
    ['appearance', /\bkeep (?:all |every )?(?:of )?(?:its|his|her|their|the)? ?(?:same )?(?:appearance|look|design)/],
    ['animation', /\bkeep (?:all |every )?(?:of )?(?:its|his|her|their|the)? ?(?:same )?animation/],
    ['statistics', /\bkeep (?:all |every )?(?:of )?(?:its|his|her|their|the)? ?(?:same )?(?:stat|statistic)/],
  ] as const)
    if (re.test(text)) keep.add(s);
  const stripped = text.replace(/\bkeep [^,.;]*/g, ' ');

  if (
    /\b(completely |totally |entirely )?(re-?design|start over|from scratch|rebuild|re-?create|reinvent)\b/.test(
      stripped,
    )
  ) {
    full = true;
    if (
      /\b(?:its|the|this)? ?(?:appearance|look)\b/.test(stripped) &&
      !/\babilit|\bfighter\b|\bstickman\b|\beverything\b/.test(stripped)
    ) {
      full = false;
      regenerate.add('appearance');
    }
  } else if (
    /\b(?:completely |totally |entirely )?(?:different|new|another|fresh) (?:appearance|look|design|style)\b|\bchange (?:its|the) (?:appearance|look)\b/.test(
      stripped,
    )
  )
    regenerate.add('appearance');
  if (/\b(?:different|new|another|fresh|re-?roll|shuffle) (?:set of )?abilities\b/.test(stripped))
    regenerate.add('abilities');
  if (/\b(?:different|new|another) (?:animation|walk|movement style)\b/.test(stripped)) regenerate.add('animation');
  for (const s of keep) regenerate.delete(s);

  const rename =
    /\b(?:rename (?:it|him|her|them)? ?to|call (?:it|him|her|them)|named) ([a-z0-9][a-z0-9 \-']{0,19})/.exec(text);
  if (rename) {
    const name = instruction
      .slice(text.indexOf(rename[1]!), text.indexOf(rename[1]!) + rename[1]!.length)
      .trim()
      .slice(0, NAME_MAX);
    if (name) pushOp(c, d, ['name'], name, `Name: ${d.name} → ${name}`);
  }

  if (!full) {
    const clauses = stripped
      .split(
        /\s*(?:[.;,]|\bbut\b|\band also\b|\bthen\b)\s*|\s+and\s+(?=(?:its|his|her|their|make|give|change|increase|reduce|add|remove)\b)/,
      )
      .map((s) => s.trim())
      .filter((s) => s.length > 2);
    let lastSlot: AbilitySlot | null = null;
    for (const clause of clauses) {
      if (/^(?:please|can you|could you)$/.test(clause)) continue;
      const words = tokens(clause);
      const slot = findAbility(clause, words, d);
      if (slot) lastSlot = slot;
      const abilityProp = words.some((w) =>
        [
          'cooldown',
          'damage',
          'range',
          'radius',
          'duration',
          'lasts',
          'heal',
          'healing',
          'stun',
          'knockback',
          'cast',
          'windup',
          'recharge',
        ].includes(w),
      );
      const target = slot ?? (abilityProp && !words.some((w) => BODY_WORDS[w] || STAT_WORDS[w]) ? lastSlot : null);
      if (target) {
        if (!editAbility(c, d, target, clause, words))
          c.unmatched.push(
            `"${clause}": nothing in ${slotName(d, target)} matches (the property is missing or the clause gives no direction or number).`,
          );
        continue;
      }
      if (editFighter(c, d, clause, words)) continue;
      if (regenerate.size || /different|new|redesign/.test(clause)) continue;
      c.unmatched.push(`"${clause}": not understood.`);
    }
  }
  // A section regeneration replaces whatever small edits were made to the same section.
  const regen = [...regenerate];
  const ops = c.ops.filter((o) => !(regen as readonly string[]).includes(sectionOf(o.path)));
  return { ops, regenerate: regen, full, keep: [...keep], unmatched: c.unmatched, notes: c.notes };
}

export function sectionOf(path: Path): Section | 'name' {
  const k = path[0];
  if (k === 'abilities') return 'abilities';
  if (k === 'attributes') return 'statistics';
  if (k === 'animation') return 'animation';
  if (k === 'appearance') return 'appearance';
  return 'name';
}

/** Body, statistics, animation and look words in a clause with no ability named. */
function editFighter(c: Collector, d: Design, clause: string, words: readonly string[]): boolean {
  let done = false;
  const body = words.find((w) => BODY_WORDS[w] || BODY_WORDS[w.replace(/s$/, '')]);
  const animation = words.some((w) => ANIM_WORDS.has(w));
  const posture = words.find((w) => POSTURE[w]);
  const colour = words.find((w) => COLOUR_WORDS[w]);
  const partWord = words.find((w) => PART_WORDS[w]);
  if (posture && (animation || !body)) {
    const style = POSTURE[posture]!;
    if (IDLE_STYLES.includes(style)) {
      pushOp(
        c,
        d,
        ['animation', 'idle'],
        style,
        `Movement style: ${d.animation.idle ?? 'base fighter'} → ${style.replace('proc.idle.', '')} (${posture})`,
      );
      c.notes.push('Walk and run follow the idle style, so a posture word reshapes the whole gait.');
      done = true;
    }
  }
  if (animation) {
    // Only speed words count here: "slower and more hunched" must not cancel itself out.
    const dir = words.some((w) => ['slower', 'slow', 'sluggish', 'slowly'].includes(w))
      ? -1
      : words.some((w) => ['faster', 'quicker', 'quick', 'fast', 'speedier'].includes(w))
        ? 1
        : 0;
    if (dir !== 0 && !words.some((w) => STAT_WORDS[w])) {
      const cur = d.attributes.speed;
      const next = dir > 0 ? cur * 1.2 : cur / 1.2;
      const v = round(Math.min(ATTRIBUTE_RANGES.speed.max, Math.max(ATTRIBUTE_RANGES.speed.min, next)));
      pushOp(c, d, ['attributes', 'speed'], v, `Walking and running pace (speed stat): ${round(cur)}× → ${v}×`);
      c.notes.push(
        'There is no separate animation-speed setting: the walk cycle follows the movement speed stat, so a slower walk also moves slower in a fight.',
      );
      done = true;
    }
  }
  const stat = words.find((w) => STAT_WORDS[w]);
  if (stat && !(animation && !words.includes(stat))) {
    const key = STAT_WORDS[stat]!;
    if (!(key === 'speed' && done)) {
      const cur = d.attributes[key];
      const next = amount(clause, words, cur, {});
      if (next !== null) {
        const r = ATTRIBUTE_RANGES[key];
        const v = round(Math.min(r.max, Math.max(r.min, next)));
        pushOp(c, d, ['attributes', key], v, `${key}: ${round(cur)}× → ${v}×`);
        done = true;
      }
    }
  }
  if (body && !stat) {
    const key = BODY_WORDS[body] ?? BODY_WORDS[body.replace(/s$/, '')]!;
    const cur = d.appearance.body[key];
    const dir = direction(words, false);
    const next = amount(clause, words, cur, {});
    if (next !== null && dir !== 0) {
      const r = BODY_RANGES[key];
      const v = round(Math.min(r.max, Math.max(r.min, next)));
      pushOp(c, d, ['appearance', 'body', key], v, `${key}: ${round(cur)}× → ${v}×`);
      done = true;
    }
  }
  const remove = /\b(remove|without|no more|take off|get rid)\b/.test(clause);
  if (partWord) {
    const id = PART_WORDS[partWord]!;
    const worn = d.appearance.parts[id];
    if (remove && worn) {
      const next = { ...d.appearance.parts } as Record<string, Record<string, number>>;
      delete next[id];
      pushOp(c, d, ['appearance', 'parts'], cleanParts(next), `Appearance: removes the ${id}`);
      done = true;
    } else if (!remove) {
      const values = { ...(worn ?? defaultPart(id)) };
      if (colour) values[Object.keys(values)[0]!] = COLOUR_WORDS[colour]!;
      if (!worn || colour) {
        pushOp(
          c,
          d,
          ['appearance', 'parts'],
          cleanParts({ ...d.appearance.parts, [id]: values }),
          `Appearance: ${worn ? 'recolours' : 'adds'} the ${id}${colour ? ` (${colour})` : ''}`,
        );
        done = true;
      }
    }
  } else if (colour && !done) {
    pushOp(c, d, ['appearance', 'skinColour'], COLOUR_WORDS[colour]!, `Body colour: → ${colour}`);
    done = true;
  }
  const look = words.find((w) => LOOK_WORDS[w]);
  if (look && !done) {
    pushOp(
      c,
      d,
      ['appearance', 'look'],
      LOOK_WORDS[look]!,
      `Body style: ${d.appearance.look ?? 'base'} → ${LOOK_WORDS[look]}`,
    );
    done = true;
  }
  const head = words.find((w) => HEAD_WORDS[w]);
  if (head && words.includes('head') && !done) {
    pushOp(c, d, ['appearance', 'head'], HEAD_WORDS[head]!, `Head: → ${head}`);
    done = true;
  }
  return done;
}

/** What a plan will change and what stays, as lines for the admin to read before approving. */
export function describePlan(
  plan: Plan,
  d: Design,
  manual: readonly string[] = [],
): { changes: string[]; kept: string[] } {
  const changes = plan.ops.map((o) => o.label);
  if (plan.full)
    changes.push(`Redesigns the whole fighter${plan.keep.length ? ` except ${plan.keep.join(', ')}` : ''}.`);
  for (const s of plan.regenerate) changes.push(`Regenerates the ${s} section only.`);
  const touched = new Set<string>([...plan.regenerate, ...plan.ops.map((o) => sectionOf(o.path))]);
  const kept = plan.full
    ? [...plan.keep.map((s) => `${s} (kept as it is)`)]
    : SECTIONS.filter((s) => !touched.has(s)).map((s) => `${s} (unchanged)`);
  if (!plan.full) {
    const slots = new Set(plan.ops.filter((o) => o.path[0] === 'abilities').map((o) => o.path[1] as AbilitySlot));
    if (slots.size)
      kept.push(
        ...ABILITY_SLOTS.filter((s) => !slots.has(s)).map((s) => `${d.abilities[s].name} (${SLOT_LABEL[s]}) unchanged`),
      );
  }
  for (const m of manual) kept.push(`${m}: your manual changes are kept`);
  return { changes, kept };
}

export interface ApplyContext {
  readonly lib: CharacterLibrary;
  readonly ids: Readonly<Record<AbilitySlot, string>>;
  readonly seed: number;
  readonly description: string;
  /** The instruction text, used to colour a full redesign. */
  readonly instruction: string;
}

/** Apply an approved plan: the listed paths change, the listed sections regenerate, and nothing else does. */
export function applyPlan(plan: Plan, d: Design, ctx: ApplyContext): Design {
  let out: Design = d;
  if (plan.full) {
    const text = ctx.instruction.replace(
      /\b(completely|totally|entirely|redesign|re-?design|start over|from scratch|rebuild)\b/gi,
      ' ',
    );
    const fresh = generate(
      text.trim().length > 3 ? `${text} ${ctx.description}` : ctx.description,
      ctx.seed,
      ctx.lib,
      ctx.ids,
    ).design;
    out = {
      ...fresh,
      description: ctx.description,
      ...(plan.keep.includes('appearance') ? { appearance: d.appearance } : {}),
      ...(plan.keep.includes('abilities') ? { abilities: d.abilities, archetypes: d.archetypes } : {}),
      ...(plan.keep.includes('animation') ? { animation: d.animation } : {}),
      ...(plan.keep.includes('statistics') ? { attributes: d.attributes } : {}),
    };
  }
  for (const s of plan.regenerate) out = regenerateSection(out, s, ctx.seed, ctx.ids);
  for (const op of plan.ops) out = setPath(out, op.path, op.to) as Design;
  return cleanDesign(out);
}

/** Every number back inside its legal range (the same cleaners the saved data goes through). */
export function cleanDesign(d: Design): Design {
  const abilities = {} as Record<AbilitySlot, CustomAbility>;
  for (const s of ABILITY_SLOTS) abilities[s] = cleanCustomAbility(d.abilities[s]) ?? d.abilities[s];
  return {
    ...d,
    name: d.name.trim().slice(0, NAME_MAX) || d.name,
    appearance: {
      ...d.appearance,
      body: cleanBody(d.appearance.body),
      parts: cleanParts(d.appearance.parts) as SkinParts,
    },
    attributes: cleanAttributes(d.attributes),
    abilities,
  };
}
