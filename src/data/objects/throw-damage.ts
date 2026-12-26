/**
 * Thrown-object damage (owner, 08/12/2026, Addendum §7 plus the later per-item request). It replaces the old "mass x speed" curve.
 *
 * Three categories, each with its own damage range: small 10-30 (owner: supersedes the Addendum's 40-70), medium 100-150, big 170-250. Every throwable
 * prop has its own base, min and max INSIDE its category. A fixed set of factors (weight, power, velocity, size, impact force) nudges the base up or
 * down by a small, bounded amount; the result is rounded and clamped to the item's own range. A miss deals nothing (no hit, no call).
 *
 * Classification rule, written down so every number can be traced: by mass, under 10 kg small, 10 to under 100 kg medium, 100 kg and up big
 * (a chair that a fighter can lift one-handed is small, a desk or cabinet is medium, ruins and big furniture are big). The base grows with the log
 * of the mass inside its category. All values are plain numbers the Admin Console can change (`settings-registry.ts`); `validateThrowTuning` is the
 * check the admin and the tests run.
 */
import { PROP_KINDS } from './props';

export type ThrowCategory = 'small' | 'medium' | 'big';

export interface ThrowCategoryDef {
  min: number;
  base: number;
  max: number;
  /** Reference mass and volume that "average for this category" is measured against (weight and size factors). */
  refMassKg: number;
  refVolumeM3: number;
}

export const THROW_CATEGORIES: Record<ThrowCategory, ThrowCategoryDef> = {
  small: { min: 10, base: 20, max: 30, refMassKg: 3, refVolumeM3: 0.05 },
  medium: { min: 100, base: 125, max: 150, refMassKg: 40, refVolumeM3: 0.5 },
  big: { min: 170, base: 210, max: 250, refMassKg: 400, refVolumeM3: 2 },
};

export interface ThrowFactorDef {
  /** 1 = counts, 0 = ignored (a number so the admin's number fields can switch it). */
  enabled: number;
  /** How strongly the measured value moves the damage: multiplier = 1 + (value / reference - 1) x influence. */
  influence: number;
  /** The multiplier never goes below / above these. */
  minMul: number;
  maxMul: number;
}

export type ThrowFactorId = 'weight' | 'power' | 'velocity' | 'size' | 'impactForce';

export const THROW_FACTORS: Record<ThrowFactorId, ThrowFactorDef> = {
  weight: { enabled: 1, influence: 0.2, minMul: 0.8, maxMul: 1.25 },
  power: { enabled: 1, influence: 0.15, minMul: 0.8, maxMul: 1.3 },
  velocity: { enabled: 1, influence: 0.25, minMul: 0.8, maxMul: 1.25 },
  size: { enabled: 1, influence: 0.1, minMul: 0.9, maxMul: 1.15 },
  impactForce: { enabled: 1, influence: 0.15, minMul: 0.85, maxMul: 1.2 },
};

/**
 * Knockdown (owner, 09/12/2026): big furniture knocks the opponent down only if it weighs at least this share of the opponent's own weight
 * (0.6 = 60 %). Lighter objects keep the general rule (`THROWING.heavyFromKg`).
 */
export const THROW_KNOCKDOWN = { massRatio: 0.6 };

/** Speed a throw is measured against (m/s), and the throw power of a fighter with no bonus. */
export const THROW_REFERENCE = { speedMps: 10, power: 1, overlapScale: 0.5 } as const;

export interface ThrowPropDef {
  readonly category: ThrowCategory;
  base: number;
  min: number;
  max: number;
}

/** One entry per prop kind in `props.ts` (mass in the comment). */
export const THROW_PROPS: Record<string, ThrowPropDef> = {
  pillar: { category: 'big', base: 245, min: 196, max: 250 }, // Pillar, 2000 kg
  desk: { category: 'medium', base: 127, min: 102, max: 150 }, // Desk, 35 kg
  'meeting-table': { category: 'medium', base: 148, min: 118, max: 150 }, // Meeting table, 90 kg
  'office-chair': { category: 'medium', base: 104, min: 100, max: 130 }, // Office chair, 12 kg
  computer: { category: 'small', base: 27, min: 22, max: 30 }, // Computer monitor, 5 kg
  keyboard: { category: 'small', base: 19, min: 15, max: 24 }, // Keyboard, 0.8 kg
  mouse: { category: 'small', base: 10, min: 10, max: 12 }, // Mouse, 0.1 kg
  'coffee-cup': { category: 'small', base: 15, min: 12, max: 19 }, // Coffee cup, 0.3 kg
  cabinet: { category: 'medium', base: 139, min: 111, max: 150 }, // Filing cabinet, 60 kg
  'drawer-unit': { category: 'medium', base: 133, min: 106, max: 150 }, // Steel drawer pedestal, 45 kg
  'glass-partition': { category: 'medium', base: 130, min: 104, max: 150 }, // Glass partition, 40 kg
  plant: { category: 'medium', base: 109, min: 100, max: 136 }, // Potted plant, 15 kg
  'water-dispenser': { category: 'medium', base: 120, min: 100, max: 150 }, // Water dispenser, 25 kg
  bin: { category: 'small', base: 23, min: 18, max: 29 }, // Rubbish bin, 2 kg
  printer: { category: 'medium', base: 130, min: 104, max: 150 }, // Printer, 40 kg
  'cubicle-panel': { category: 'medium', base: 113, min: 100, max: 141 }, // Cubicle wall, 18 kg
  'executive-desk': { category: 'big', base: 175, min: 170, max: 219 }, // Executive desk, 120 kg
  'boss-chair': { category: 'medium', base: 120, min: 100, max: 150 }, // Boss chair, 25 kg
  'visitor-chair': { category: 'small', base: 30, min: 24, max: 30 }, // Visitor chair, 9 kg
  bookshelf: { category: 'medium', base: 145, min: 116, max: 150 }, // Bookshelf, 80 kg
  rug: { category: 'medium', base: 100, min: 100, max: 125 }, // Rug, 10 kg
  'kitchen-counter': { category: 'big', base: 175, min: 170, max: 219 }, // Kitchen counter, 120 kg
  'coffee-machine': { category: 'small', base: 29, min: 23, max: 30 }, // Coffee machine, 8 kg
  microwave: { category: 'medium', base: 104, min: 100, max: 130 }, // Microwave, 12 kg
  'snack-shelf': { category: 'medium', base: 133, min: 106, max: 150 }, // Snack shelf, 45 kg
  'vending-machine': { category: 'big', base: 193, min: 170, max: 241 }, // Vending machine, 250 kg
  'phone-booth': { category: 'big', base: 198, min: 170, max: 248 }, // Phone booth, 300 kg
  book: { category: 'small', base: 19, min: 15, max: 24 }, // Book, 0.8 kg
  stapler: { category: 'small', base: 16, min: 13, max: 20 }, // Stapler, 0.4 kg
  'water-bottle': { category: 'small', base: 18, min: 14, max: 22 }, // Water bottle, 0.6 kg
  'paper-stack': { category: 'small', base: 22, min: 18, max: 28 }, // Paper stack, 1.5 kg
  'fire-extinguisher': { category: 'small', base: 30, min: 24, max: 30 }, // Fire extinguisher, 9 kg
  sofa: { category: 'medium', base: 135, min: 108, max: 150 }, // Sofa, 50 kg
  'house-chair': { category: 'small', base: 28, min: 22, max: 30 }, // Chair, 6 kg
  'house-armchair': { category: 'medium', base: 117, min: 100, max: 146 }, // Armchair, 22 kg
  'house-sofa': { category: 'medium', base: 137, min: 110, max: 150 }, // Sofa, 55 kg
  'house-table': { category: 'medium', base: 124, min: 100, max: 150 }, // Table, 30 kg
  'house-small-table': { category: 'small', base: 28, min: 22, max: 30 }, // Small table, 7 kg
  'house-lamp': { category: 'small', base: 26, min: 21, max: 30 }, // Floor lamp, 4 kg
  'house-chest': { category: 'medium', base: 120, min: 100, max: 150 }, // Chest, 25 kg
  'house-storage': { category: 'medium', base: 148, min: 118, max: 150 }, // Cupboard, 90 kg
  'house-counter': { category: 'big', base: 170, min: 170, max: 212 }, // Kitchen unit, 100 kg
  'house-rug': { category: 'medium', base: 100, min: 100, max: 125 }, // Rug, 10 kg
  'roman-column-fallen': { category: 'big', base: 250, min: 200, max: 250 }, // Fallen column, 2400 kg
  'column-stub': { category: 'big', base: 243, min: 194, max: 250 }, // Broken column, 1800 kg
  'column-piece': { category: 'big', base: 206, min: 170, max: 250 }, // Marble column piece, 420 kg
  'broken-arch': { category: 'big', base: 238, min: 190, max: 250 }, // Broken arch fragment, 1500 kg
  'stone-block': { category: 'big', base: 182, min: 170, max: 228 }, // Stone block, 160 kg
  rubble: { category: 'big', base: 187, min: 170, max: 234 }, // Rubble, 200 kg
  crate: { category: 'medium', base: 122, min: 100, max: 150 }, // Wooden crate, 28 kg
  'training-crate': { category: 'medium', base: 100, min: 100, max: 125 }, // Practice crate, 10 kg
  'training-pillar': { category: 'big', base: 240, min: 192, max: 250 }, // Training pillar, 1600 kg
  'training-block': { category: 'big', base: 185, min: 170, max: 231 }, // Concrete training block, 180 kg
  'practice-block': { category: 'small', base: 22, min: 18, max: 28 }, // Foam practice block, 6 kg
  sandbag: { category: 'small', base: 28, min: 22, max: 30 }, // Sandbag, 14 kg
  barrel: { category: 'medium', base: 125, min: 100, max: 150 }, // Barrel, 32 kg
  amphora: { category: 'small', base: 30, min: 24, max: 30 }, // Amphora, 9 kg
  'neon-vending': { category: 'big', base: 193, min: 170, max: 241 }, // Neon vending machine, 250 kg
  'street-lamp': { category: 'big', base: 185, min: 170, max: 231 }, // Street lamp, 180 kg
  'sign-stand': { category: 'medium', base: 122, min: 100, max: 150 }, // A-frame sign, 30 kg
  'road-barrier': { category: 'big', base: 206, min: 170, max: 250 }, // Road barrier, 420 kg
  'parked-car': { category: 'big', base: 245, min: 196, max: 250 }, // Parked car, 1300 kg
  'garden-water': { category: 'big', base: 250, min: 200, max: 250 }, // Garden pool, 9000 kg
  'stone-parapet': { category: 'big', base: 250, min: 200, max: 250 }, // Stone bridge parapet, 2400 kg
  'scholar-rock': { category: 'big', base: 250, min: 200, max: 250 }, // Scholar rock, 1900 kg
  'guardian-lion': { category: 'big', base: 250, min: 200, max: 250 }, // Guardian lion, 2100 kg
  'incense-burner': { category: 'big', base: 212, min: 170, max: 250 }, // Bronze incense burner, 520 kg
  'lantern-post': { category: 'big', base: 190, min: 170, max: 238 }, // Red lantern post, 260 kg
  'stone-lantern': { category: 'big', base: 188, min: 170, max: 235 }, // Stone lantern, 210 kg
  bonsai: { category: 'big', base: 174, min: 170, max: 218 }, // Bonsai on its stone table, 95 kg
  'blossom-tree': { category: 'big', base: 245, min: 196, max: 250 }, // Blossom tree, 1800 kg
  'wing-chun-dummy': { category: 'big', base: 172, min: 170, max: 215 }, // Wing Chun dummy, 85 kg
  'weapon-rack': { category: 'big', base: 172, min: 170, max: 215 }, // Weapon rack, 70 kg
  'training-post': { category: 'big', base: 178, min: 170, max: 222 }, // Plum blossom post, 120 kg
  'stone-platform': { category: 'big', base: 250, min: 200, max: 250 }, // Stone training platform, 9000 kg
  'hanging-bag': { category: 'big', base: 176, min: 170, max: 220 }, // Hanging training bag, 110 kg
  'clay-jar': { category: 'medium', base: 112, min: 100, max: 138 }, // Clay training jar, 18 kg
  tree: { category: 'big', base: 245, min: 196, max: 250 }, // Tree: rooted, never thrown
  'dead-tree': { category: 'big', base: 230, min: 184, max: 250 }, // Dead tree: rooted, never thrown
  bush: { category: 'small', base: 12, min: 10, max: 15 }, // Bush: rooted, never thrown
  'overturned-car': { category: 'big', base: 250, min: 200, max: 250 }, // Overturned car, 1200 kg: never thrown
  'rubble-pile': { category: 'big', base: 230, min: 184, max: 250 }, // Rubble pile: never thrown
  'ruined-lamp': { category: 'big', base: 250, min: 200, max: 250 }, // Broken street lamp: carried by the strong, breaks when hit
  'fallen-lamp': { category: 'big', base: 250, min: 200, max: 250 }, // Fallen street lamp: carried by the strong, breaks when hit
  'ruined-sign': { category: 'big', base: 250, min: 200, max: 250 }, // Broken signboard: never thrown
  'wrecked-trailer': { category: 'big', base: 250, min: 200, max: 250 }, // Wrecked trailer, 4200 kg: never thrown
  'wrecked-truck': { category: 'big', base: 250, min: 200, max: 250 }, // Wrecked truck, 6500 kg: never thrown
  'wrecked-car': { category: 'big', base: 250, min: 200, max: 250 }, // Wrecked car, 1100 kg: never thrown
  'collapsed-building': { category: 'big', base: 250, min: 200, max: 250 }, // Collapsed building: never thrown
  tyre: { category: 'small', base: 22, min: 17, max: 28 }, // Worn tyre, 9 kg
  'tyre-upright': { category: 'small', base: 23, min: 18, max: 29 }, // Standing tyre, 9 kg
  'tyre-stack': { category: 'medium', base: 118, min: 100, max: 140 }, // Stack of three tyres, 27 kg
  railing: { category: 'big', base: 190, min: 170, max: 240 }, // Railing: fixed, never thrown
  platform: { category: 'big', base: 170, min: 170, max: 170 }, // Parkour pad: fixed to the floor, never thrown
};

export interface ThrowContext {
  /** Speed of the object when it hits, m/s. */
  readonly speedMps: number;
  /** The thrower's power multiplied by the ability's power factor (1 for a plain throw). */
  readonly power: number;
}

export interface ThrowBody {
  readonly kind: string;
  readonly massKg: number;
  readonly w: number;
  readonly d: number;
  readonly h: number;
}

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

function multiplier(f: ThrowFactorDef, measured: number, reference: number, influenceScale = 1): number {
  if (f.enabled < 0.5 || reference <= 0) return 1;
  return clamp(1 + (measured / reference - 1) * f.influence * influenceScale, f.minMul, f.maxMul);
}

/**
 * Damage of one thrown object hitting one fighter. Only a real hit calls this (a miss is 0 because nothing is dealt).
 * When the impact force factor counts, weight and velocity are already inside it, so their influence is scaled down (`overlapScale`).
 */
export function throwDamage(body: ThrowBody, ctx: ThrowContext): number {
  const item = THROW_PROPS[body.kind];
  const cat = THROW_CATEGORIES[item?.category ?? 'small'];
  const base = item?.base ?? cat.base;
  const lo = item?.min ?? cat.min;
  const hi = item?.max ?? cat.max;
  const overlap = THROW_FACTORS.impactForce.enabled >= 0.5 ? THROW_REFERENCE.overlapScale : 1;
  const volume = body.w * body.d * body.h;
  const m =
    multiplier(THROW_FACTORS.weight, body.massKg, cat.refMassKg, overlap) *
    multiplier(THROW_FACTORS.power, ctx.power, THROW_REFERENCE.power) *
    multiplier(THROW_FACTORS.velocity, ctx.speedMps, THROW_REFERENCE.speedMps, overlap) *
    multiplier(THROW_FACTORS.size, volume, cat.refVolumeM3) *
    multiplier(THROW_FACTORS.impactForce, body.massKg * ctx.speedMps, cat.refMassKg * THROW_REFERENCE.speedMps);
  return clamp(Math.round(base * m), lo, hi);
}

export interface ThrowTuning {
  readonly categories: Record<ThrowCategory, ThrowCategoryDef>;
  readonly factors: Record<ThrowFactorId, ThrowFactorDef>;
  readonly props: Record<string, ThrowPropDef>;
}

/** What is wrong with the numbers (empty = fine): ranges ordered and apart, items inside their category, factors sensible. */
export function validateThrowTuning(
  t: ThrowTuning = { categories: THROW_CATEGORIES, factors: THROW_FACTORS, props: THROW_PROPS },
): string[] {
  const out: string[] = [];
  for (const [id, c] of Object.entries(t.categories)) {
    if (!(c.min >= 0 && c.min <= c.base && c.base <= c.max)) out.push(`${id} objects: needs min <= base <= max.`);
  }
  const { small, medium, big } = t.categories;
  if (!(small.max < medium.min && medium.max < big.min))
    out.push('The small, medium and big damage ranges must not overlap.');
  for (const [kind, p] of Object.entries(t.props)) {
    const c = t.categories[p.category];
    const name = PROP_KINDS[kind as keyof typeof PROP_KINDS]?.label ?? kind;
    if (!(p.min <= p.base && p.base <= p.max)) out.push(`${name}: needs min <= base <= max.`);
    if (p.min < c.min || p.max > c.max)
      out.push(`${name}: must stay inside the ${p.category} range ${c.min}-${c.max}.`);
  }
  for (const [id, f] of Object.entries(t.factors)) {
    if (!(f.influence >= 0 && f.minMul > 0 && f.minMul <= 1 && f.maxMul >= 1))
      out.push(`${id} factor: bad influence or limits.`);
  }
  return out;
}

/** True when this thrown object knocks the fighter it hits down (a heavy blow). Big furniture follows the weight-ratio rule; everything else the plain heavy-mass rule. */
export function throwKnocksDown(kind: string, massKg: number, targetMassKg: number, heavyFromKg: number): boolean {
  if (THROW_PROPS[kind]?.category === 'big') return massKg >= THROW_KNOCKDOWN.massRatio * targetMassKg;
  return massKg >= heavyFromKg;
}
