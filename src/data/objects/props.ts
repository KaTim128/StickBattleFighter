/**
 * Prop catalogue (Physics owns behaviour, Rendering owns looks). Every arena
 * prop is a kind from this list plus a placement. Material, mass and
 * durability are recorded now for Phase 7 (pickup, throw, break; REQ-PHY-5..10);
 * in Phase 4 props are static, and only `solid` kinds block movement.
 * Sizes are metres: w = width (left-right), d = depth (up-down the screen),
 * h = height (drawn rising up the screen).
 */
export type Material = 'wood' | 'metal' | 'glass' | 'plastic' | 'plant' | 'paper' | 'fabric' | 'stone' | 'ceramic';

/**
 * How much of a blow's damage a material actually takes (owner, 11/11/2026: "make metal objects
 * harder to break"). Metal shrugs off most of it; everything else takes it in full.
 */
export const MATERIAL_TOUGHNESS: Readonly<Record<Material, number>> = {
  metal: 0.45,
  stone: 0.6,
  wood: 1,
  glass: 1,
  plastic: 1,
  plant: 1,
  paper: 1,
  fabric: 1,
  ceramic: 1,
};

export interface PropKind {
  readonly label: string;
  readonly w: number;
  readonly d: number;
  readonly h: number;
  /** Blocks fighters (has a collider). */
  readonly solid: boolean;
  readonly material: Material;
  readonly massKg: number;
  /** Hit points before breaking; null = cannot be destroyed (REQ-PHY-6). */
  readonly durability: number | null;
  /** Can be pushed or moved in Phase 7. */
  readonly movable: boolean;
  /** Can be picked up and thrown in Phase 7 (REQ-PHY-9). */
  readonly throwable: boolean;
  /** Flat floor decoration (rugs): drawn under everything, never blocks. */
  readonly decal?: boolean;
  /**
   * Has a firm, flat top a fighter can jump onto, or grab and climb when it is too high
   * (owner, 12/11/2026). Chairs, plants, bins and thin panels are not climbable.
   */
  readonly climbable?: boolean;
  /**
   * Heavy ruins that are still carried and thrown by the fighters strong enough to lift furniture (Titan) and by Psion's Telekinetic Toss,
   * whatever they weigh (owner, 25/11/2026: pillars and the like can be carried). The throw stays capped by `THROWING`.
   */
  readonly carriable?: boolean;
  /** Lies flat on the ground: it still blocks bodies and blows, but projectiles fly over it. */
  readonly shotsPassOver?: boolean;
  /** At zero durability it becomes a standing wreck instead of breaking into pieces and vanishing (a car). */
  readonly wrecks?: boolean;
  /** Fire that takes hold keeps burning until it explodes (`CAR_EXPLOSION`); a blow never ignites one that is already a dead wreck. */
  readonly explosive?: boolean;
}

/**
 * What a charging beast does about an object (owner, 23/12/2026). It smashes the fragile ones without breaking stride, leaps any other low one it can land
 * beyond (cars included), and goes round or shoulders off furniture, tall things and big slabs.
 */
export const HURDLE = { maxHeightM: 1.5, maxSpanM: 5 } as const;
/** Breakable with this much durability or less is smashed by a charge. */
export const FRAGILE_MAX_DURABILITY = 90;
/** Wooden boxes and casks splinter under a charge although they outlast a few punches. */
const SPLINTERS: ReadonlySet<string> = new Set(['crate', 'training-crate', 'barrel']);
/** Furniture is never leapt. */
const FURNITURE: ReadonlySet<string> = new Set([
  'desk',
  'meeting-table',
  'executive-desk',
  'office-chair',
  'boss-chair',
  'visitor-chair',
  'cabinet',
  'drawer-unit',
  'bookshelf',
  'kitchen-counter',
  'snack-shelf',
  'vending-machine',
  'neon-vending',
  'phone-booth',
  'cubicle-panel',
  'glass-partition',
  'water-dispenser',
  'printer',
  'sofa',
  'house-chair',
  'house-armchair',
  'house-sofa',
  'house-table',
  'house-small-table',
  'house-lamp',
  'house-chest',
  'house-storage',
  'house-counter',
]);
export const isFragile = (name: string): boolean => {
  const durability = PROP_KINDS[name as PropKindId].durability;
  return durability !== null && (durability <= FRAGILE_MAX_DURABILITY || SPLINTERS.has(name));
};
export const isHurdle = (name: string): boolean => {
  const kind: PropKind = PROP_KINDS[name as PropKindId];
  if (isFragile(name) || FURNITURE.has(name)) return false;
  return kind.shotsPassOver === true || (kind.h <= HURDLE.maxHeightM && Math.max(kind.w, kind.d) <= HURDLE.maxSpanM);
};

/**
 * A burning car's end (owner, 18/12/2026): the fire runs for `fuseS`, then the car explodes once. Everything standing within `radiusM` is hurt by `maxDamage`
 * at the centre down to `minDamage` at the edge, and thrown away from it at `maxKnockbackMps` down to `minKnockbackMps`. Fighters only: one blast, one
 * application each, because the car can explode only once.
 */
export const CAR_EXPLOSION = {
  fuseS: 6,
  radiusM: 5.5,
  maxDamage: 260,
  minDamage: 45,
  maxKnockbackMps: 12,
  minKnockbackMps: 3.5,
  /** Furniture in the blast loses this much durability at the centre (falling off with distance too). */
  propDamage: 160,
} as const;

export const PROP_KINDS = {
  'parked-car': {
    climbable: true,
    label: 'Parked car',
    w: 4.4,
    d: 1.9,
    h: 1.5,
    solid: true,
    material: 'metal',
    massKg: 1300,
    durability: 420, // metal takes 45 % of a blow (MATERIAL_TOUGHNESS), so about 930 raw damage
    movable: true,
    throwable: false,
    carriable: true, // only the fighters strong enough to lift furniture (liftsFurniture) can carry it
    wrecks: true,
    explosive: true,
  },
  pillar: {
    climbable: true,
    label: 'Pillar',
    w: 0.9,
    d: 0.64,
    h: 2,
    solid: true,
    material: 'stone',
    massKg: 2000,
    durability: null,
    movable: false,
    throwable: false,
  },
  desk: {
    climbable: true,
    label: 'Desk',
    w: 1.6,
    d: 0.8,
    h: 0.75,
    solid: true,
    material: 'wood',
    massKg: 35,
    durability: 320, // owner 11/11/2026: tables are tough (was 120)
    movable: true,
    throwable: false,
  },
  'meeting-table': {
    climbable: true,
    label: 'Meeting table',
    w: 4,
    d: 1.6,
    h: 0.75,
    solid: true,
    material: 'wood',
    massKg: 90,
    durability: 200,
    movable: false,
    throwable: false,
  },
  'office-chair': {
    label: 'Office chair',
    w: 0.55,
    d: 0.55,
    h: 1,
    solid: true,
    material: 'fabric',
    massKg: 12,
    durability: 60,
    movable: true,
    throwable: true,
  },
  computer: {
    label: 'Computer monitor',
    w: 0.55,
    d: 0.2,
    h: 0.45,
    solid: false,
    material: 'glass', // the screen shatters
    massKg: 5,
    durability: 20,
    movable: true,
    throwable: true,
  },
  keyboard: {
    label: 'Keyboard',
    w: 0.45,
    d: 0.15,
    h: 0.03,
    solid: false,
    material: 'plastic',
    massKg: 0.8,
    durability: 10,
    movable: true,
    throwable: true,
  },
  mouse: {
    label: 'Mouse',
    w: 0.07,
    d: 0.11,
    h: 0.04,
    solid: false,
    material: 'plastic',
    massKg: 0.1,
    durability: 5,
    movable: true,
    throwable: true,
  },
  'coffee-cup': {
    label: 'Coffee cup',
    w: 0.09,
    d: 0.09,
    h: 0.11,
    solid: false,
    material: 'ceramic',
    massKg: 0.3,
    durability: 3,
    movable: true,
    throwable: true,
  },
  cabinet: {
    climbable: true,
    label: 'Filing cabinet',
    w: 0.9,
    d: 0.6,
    h: 1.3,
    solid: true,
    material: 'metal',
    massKg: 60,
    durability: 450, // steel: very tough, but breakable (owner 11/11/2026)
    movable: true,
    throwable: false,
  },
  'drawer-unit': {
    climbable: true,
    label: 'Steel drawer pedestal',
    w: 0.4,
    d: 0.55,
    h: 0.65,
    solid: true,
    material: 'metal',
    massKg: 45,
    durability: 260,
    movable: true,
    throwable: false,
  },
  'glass-partition': {
    label: 'Glass partition',
    w: 2,
    d: 0.1,
    h: 1.6,
    solid: true,
    material: 'glass',
    massKg: 40,
    durability: 30,
    movable: false,
    throwable: false,
  },
  plant: {
    label: 'Potted plant',
    w: 0.6,
    d: 0.6,
    h: 1.2,
    solid: true,
    material: 'plant',
    massKg: 15,
    durability: 25,
    movable: true,
    throwable: false,
  },
  'water-dispenser': {
    label: 'Water dispenser',
    w: 0.4,
    d: 0.4,
    h: 1.3,
    solid: true,
    material: 'plastic',
    massKg: 25,
    durability: 40,
    movable: true,
    throwable: false,
  },
  bin: {
    label: 'Rubbish bin',
    w: 0.4,
    d: 0.4,
    h: 0.5,
    solid: true,
    material: 'plastic',
    massKg: 2,
    durability: 15,
    movable: true,
    throwable: true,
  },
  printer: {
    climbable: true,
    label: 'Printer',
    w: 0.8,
    d: 0.6,
    h: 1.1,
    solid: true,
    material: 'plastic',
    massKg: 40,
    durability: 60,
    movable: true,
    throwable: false,
  },
  'cubicle-panel': {
    label: 'Cubicle wall',
    w: 2.4,
    d: 0.08,
    h: 1.3,
    solid: true,
    material: 'fabric',
    massKg: 18,
    durability: 50,
    movable: false,
    throwable: false,
  },
  'executive-desk': {
    climbable: true,
    label: 'Executive desk',
    w: 2.4,
    d: 1.1,
    h: 0.8,
    solid: true,
    material: 'wood',
    massKg: 120,
    durability: 450,
    movable: false,
    throwable: false,
  },
  'boss-chair': {
    label: 'Boss chair',
    w: 0.75,
    d: 0.75,
    h: 1.3,
    solid: true,
    material: 'fabric',
    massKg: 25,
    durability: 80,
    movable: true,
    throwable: false,
  },
  'visitor-chair': {
    label: 'Visitor chair',
    w: 0.6,
    d: 0.6,
    h: 0.95,
    solid: true,
    material: 'wood',
    massKg: 9,
    durability: 50,
    movable: true,
    throwable: true,
  },
  bookshelf: {
    climbable: true,
    label: 'Bookshelf',
    w: 2,
    d: 0.45,
    h: 2,
    solid: true,
    material: 'wood',
    massKg: 80,
    durability: 150,
    movable: false,
    throwable: false,
  },
  rug: {
    label: 'Rug',
    w: 4,
    d: 3,
    h: 0.01,
    solid: false,
    material: 'fabric',
    massKg: 10,
    durability: null,
    movable: false,
    throwable: false,
    decal: true,
  },
  // ---- Office fill-in (owner, 11/11/2026: "shelves, coffee machine, printer, a calling room, a food
  // shelf, file cabinets… fill in the empty spaces"). All original greybox designs.
  'kitchen-counter': {
    climbable: true,
    label: 'Kitchen counter',
    w: 2.4,
    d: 0.6,
    h: 0.9,
    solid: true,
    material: 'wood',
    massKg: 120,
    durability: 300,
    movable: false,
    throwable: false,
  },
  'coffee-machine': {
    label: 'Coffee machine',
    w: 0.38,
    d: 0.34,
    h: 0.45,
    solid: false,
    material: 'metal',
    massKg: 8,
    durability: 40,
    movable: true,
    throwable: true,
  },
  microwave: {
    label: 'Microwave',
    w: 0.5,
    d: 0.36,
    h: 0.3,
    solid: false,
    material: 'glass', // the door window shatters
    massKg: 12,
    durability: 45,
    movable: true,
    throwable: true,
  },
  'snack-shelf': {
    climbable: true,
    label: 'Snack shelf',
    w: 1.2,
    d: 0.45,
    h: 1.8,
    solid: true,
    material: 'metal',
    massKg: 45,
    durability: 150,
    movable: true,
    throwable: false,
  },
  'vending-machine': {
    climbable: true,
    label: 'Vending machine',
    w: 0.9,
    d: 0.75,
    h: 1.9,
    solid: true,
    material: 'glass',
    massKg: 250,
    durability: 260,
    movable: false,
    throwable: false,
  },
  'phone-booth': {
    climbable: true,
    label: 'Phone booth',
    w: 1.1,
    d: 1.0,
    h: 2.1,
    solid: true,
    material: 'glass',
    massKg: 300,
    durability: 220,
    movable: false,
    throwable: false,
  },
  // ---- Phase 7 throwables (REQ-PHY-9): small things on desks, and extinguishers by the walls.
  book: {
    label: 'Book',
    w: 0.22,
    d: 0.16,
    h: 0.05,
    solid: false,
    material: 'paper',
    massKg: 0.8,
    durability: 8,
    movable: true,
    throwable: true,
  },
  stapler: {
    label: 'Stapler',
    w: 0.16,
    d: 0.05,
    h: 0.06,
    solid: false,
    material: 'metal',
    massKg: 0.4,
    durability: 15,
    movable: true,
    throwable: true,
  },
  'water-bottle': {
    label: 'Water bottle',
    w: 0.08,
    d: 0.08,
    h: 0.24,
    solid: false,
    material: 'plastic',
    massKg: 0.6,
    durability: 6,
    movable: true,
    throwable: true,
  },
  'paper-stack': {
    label: 'Paper stack',
    w: 0.3,
    d: 0.22,
    h: 0.1,
    solid: false,
    material: 'paper',
    massKg: 1.5,
    durability: 10,
    movable: true,
    throwable: true,
  },
  'fire-extinguisher': {
    label: 'Fire extinguisher',
    w: 0.22,
    d: 0.22,
    h: 0.55,
    solid: true,
    material: 'metal',
    massKg: 9,
    durability: 40,
    movable: true,
    throwable: true,
  },
  sofa: {
    climbable: true,
    label: 'Sofa',
    w: 2,
    d: 0.85,
    h: 0.8,
    solid: true,
    material: 'fabric',
    massKg: 50,
    durability: 160,
    movable: true,
    throwable: false,
  },
  // ---- House of Nightmare (Fight mode): the Hide and Seek house's own furniture, drawn with the house's art (`PropPlacement.house`).
  // Sizes come from each placed piece; these set what it is made of, how heavy it is and what a fight can do with it.
  'house-chair': {
    label: 'Chair',
    w: 0.6,
    d: 0.6,
    h: 0.5,
    solid: true,
    material: 'wood',
    massKg: 6,
    durability: 70,
    movable: true,
    throwable: true,
  },
  'house-armchair': {
    label: 'Armchair',
    w: 1.1,
    d: 1.1,
    h: 0.9,
    solid: true,
    material: 'fabric',
    massKg: 22,
    durability: 140,
    movable: true,
    throwable: false,
    climbable: true,
  },
  'house-sofa': {
    label: 'Sofa',
    w: 2.7,
    d: 1.2,
    h: 0.9,
    solid: true,
    material: 'fabric',
    massKg: 55,
    durability: 180,
    movable: true,
    throwable: false,
    climbable: true,
  },
  'house-table': {
    label: 'Table',
    w: 1.5,
    d: 1.6,
    h: 0.75,
    solid: true,
    material: 'wood',
    massKg: 30,
    durability: 160,
    movable: true,
    throwable: false,
    climbable: true,
  },
  'house-small-table': {
    label: 'Small table',
    w: 0.7,
    d: 0.7,
    h: 0.55,
    solid: true,
    material: 'wood',
    massKg: 7,
    durability: 80,
    movable: true,
    throwable: true,
    climbable: true,
  },
  'house-lamp': {
    label: 'Floor lamp',
    w: 0.5,
    d: 0.5,
    h: 1.6,
    solid: true,
    material: 'metal',
    massKg: 4,
    durability: 40,
    movable: true,
    throwable: true,
  },
  'house-chest': {
    label: 'Chest',
    w: 1.3,
    d: 0.7,
    h: 0.5,
    solid: true,
    material: 'wood',
    massKg: 25,
    durability: 200,
    movable: true,
    throwable: false,
    climbable: true,
  },
  'house-storage': {
    label: 'Cupboard',
    w: 1.2,
    d: 0.7,
    h: 1.9,
    solid: true,
    material: 'wood',
    massKg: 90,
    durability: 420,
    movable: false,
    throwable: false,
    climbable: true,
  },
  'house-counter': {
    label: 'Kitchen unit',
    w: 1.2,
    d: 0.8,
    h: 0.95,
    solid: true,
    material: 'metal',
    massKg: 100,
    durability: 360,
    movable: false,
    throwable: false,
    climbable: true,
  },
  'house-rug': {
    label: 'Rug',
    w: 5,
    d: 4,
    h: 0.02,
    solid: false,
    material: 'fabric',
    massKg: 10,
    durability: null,
    movable: false,
    throwable: false,
    decal: true,
  },
  // The Colosseum's ruins and cargo (owner, 25/11/2026): ancient Roman objects, none of them weapons.
  'roman-column-fallen': {
    label: 'Fallen column',
    w: 3.4,
    d: 0.85,
    h: 0.85,
    solid: true,
    material: 'stone',
    massKg: 2400,
    durability: null,
    movable: false,
    throwable: false,
    climbable: true,
    carriable: true,
  },
  'column-stub': {
    label: 'Broken column',
    w: 0.95,
    d: 0.95,
    h: 1.7,
    solid: true,
    material: 'stone',
    massKg: 1800,
    durability: null,
    movable: false,
    throwable: false,
    climbable: true,
    carriable: true,
  },
  'column-piece': {
    label: 'Marble column piece',
    w: 0.95,
    d: 0.95,
    h: 0.75,
    solid: true,
    material: 'stone',
    massKg: 420,
    durability: 700,
    movable: false,
    throwable: false,
    climbable: true,
    carriable: true,
  },
  'broken-arch': {
    label: 'Broken arch fragment',
    w: 1.9,
    d: 0.9,
    h: 1.35,
    solid: true,
    material: 'stone',
    massKg: 1500,
    durability: null,
    movable: false,
    throwable: false,
    climbable: true,
    carriable: true,
  },
  'stone-block': {
    label: 'Stone block',
    w: 0.95,
    d: 0.7,
    h: 0.6,
    solid: true,
    material: 'stone',
    massKg: 160,
    durability: 450,
    movable: true,
    throwable: false,
    climbable: true,
    carriable: true,
  },
  /**
   * A parkour platform (owner, 09/12/2026): a plain slab to land on, whose size, height and tint come from its placement. It never moves, breaks or gets carried, so a
   * course can never be wrecked by an ability.
   */
  platform: {
    label: 'Platform',
    w: 1.6,
    d: 1.6,
    h: 0.4,
    solid: true,
    material: 'stone',
    massKg: 4000,
    durability: null,
    movable: false,
    throwable: false,
    climbable: true,
  },
  rubble: {
    label: 'Rubble',
    w: 1.2,
    d: 0.85,
    h: 0.3,
    solid: false,
    material: 'stone',
    massKg: 200,
    durability: null,
    movable: false,
    throwable: false,
  },
  crate: {
    label: 'Wooden crate',
    w: 0.9,
    d: 0.9,
    h: 0.8,
    solid: true,
    material: 'wood',
    massKg: 28,
    durability: 170,
    movable: true,
    throwable: true,
    climbable: true,
  },
  /** The tutorial's light practice crate (owner, 04/12/2026): looks like a crate, light enough for any fighter to lift. */
  'training-crate': {
    label: 'Practice crate',
    w: 0.9,
    d: 0.9,
    h: 0.8,
    solid: true,
    material: 'wood',
    massKg: 10,
    durability: 170,
    movable: true,
    throwable: true,
    climbable: true,
  },
  /**
   * Tokyo Streets street furniture (owner, 18/12/2026): a glowing drinks machine, a lamp post, a lit sign board and a concrete road barrier. Cover and steps up
   * on the street's pavements and road; none can be thrown.
   */
  'neon-vending': {
    climbable: true,
    label: 'Neon vending machine',
    w: 0.9,
    d: 0.75,
    h: 1.9,
    solid: true,
    material: 'glass',
    massKg: 250,
    durability: 260,
    movable: false,
    throwable: false,
  },
  'street-lamp': {
    label: 'Street lamp',
    w: 0.3,
    d: 0.3,
    h: 3.8,
    solid: true,
    material: 'metal',
    massKg: 180,
    durability: null,
    movable: false,
    throwable: false,
  },
  'sign-stand': {
    label: 'Lit sign board',
    w: 0.9,
    d: 0.3,
    h: 1.25,
    solid: true,
    material: 'metal',
    massKg: 30,
    durability: 70,
    movable: true,
    throwable: false,
  },
  'road-barrier': {
    climbable: true,
    label: 'Road barrier',
    w: 1.8,
    d: 0.5,
    h: 0.8,
    solid: true,
    material: 'stone',
    massKg: 420,
    durability: 420,
    movable: false,
    throwable: false,
  },
  /**
   * The Tutorial Zone's training kit (owner, 18/12/2026: "blocks and pillars that look like the flooring theme for throwing"). The pillar and the big block are
   * the slate concrete of the zone's floor with its yellow safety paint; only the strongest lifters (and Psion's Toss) can carry them. The foam block and the
   * sandbag are light enough for anyone to throw.
   */
  'training-pillar': {
    label: 'Training pillar',
    w: 0.9,
    d: 0.9,
    h: 2.2,
    solid: true,
    material: 'stone',
    massKg: 1600,
    durability: null,
    movable: false,
    throwable: false,
    climbable: true,
    carriable: true,
  },
  'training-block': {
    label: 'Concrete training block',
    w: 1.1,
    d: 0.8,
    h: 0.7,
    solid: true,
    material: 'stone',
    massKg: 180,
    durability: 480,
    movable: true,
    throwable: false,
    climbable: true,
    carriable: true,
  },
  'practice-block': {
    label: 'Foam practice block',
    w: 0.6,
    d: 0.45,
    h: 0.45,
    solid: true,
    material: 'plastic',
    massKg: 6,
    durability: 90,
    movable: true,
    throwable: true,
  },
  sandbag: {
    label: 'Sandbag',
    w: 0.7,
    d: 0.45,
    h: 0.3,
    solid: true,
    material: 'fabric',
    massKg: 14,
    durability: 110,
    movable: true,
    throwable: true,
  },
  /** THE SHAOLIN TRAINING GARDEN (owner, 26/12/2026): what stands in the monastery's courtyard, garden and training ground. */
  'garden-water': {
    label: 'Garden pool',
    w: 4,
    d: 4,
    h: 0.3,
    solid: true,
    material: 'stone',
    massKg: 9000,
    durability: null,
    movable: false,
    throwable: false,
    /** The arena draws the water: this only keeps fighters out of it, and shots cross it. */
    shotsPassOver: true,
  },
  'stone-parapet': {
    label: 'Stone bridge parapet',
    w: 4,
    d: 0.32,
    h: 0.75,
    solid: true,
    material: 'stone',
    massKg: 2400,
    durability: null,
    movable: false,
    throwable: false,
    shotsPassOver: true,
  },
  'scholar-rock': {
    label: 'Scholar rock',
    w: 1.5,
    d: 1,
    h: 1.25,
    solid: true,
    material: 'stone',
    massKg: 1900,
    durability: null,
    movable: false,
    throwable: false,
  },
  'guardian-lion': {
    label: 'Guardian lion',
    w: 1.1,
    d: 1.2,
    h: 1.9,
    solid: true,
    material: 'stone',
    massKg: 2100,
    durability: null,
    movable: false,
    throwable: false,
  },
  'incense-burner': {
    label: 'Bronze incense burner',
    w: 1.1,
    d: 1.1,
    h: 1.35,
    solid: true,
    material: 'metal',
    massKg: 520,
    durability: 420,
    movable: false,
    throwable: false,
    carriable: true,
  },
  'lantern-post': {
    label: 'Red lantern post',
    w: 0.36,
    d: 0.36,
    h: 3.3,
    solid: true,
    material: 'wood',
    massKg: 260,
    durability: null,
    movable: false,
    throwable: false,
  },
  'stone-lantern': {
    label: 'Stone lantern',
    w: 0.62,
    d: 0.62,
    h: 1.5,
    solid: true,
    material: 'stone',
    massKg: 210,
    durability: 260,
    movable: false,
    throwable: false,
    carriable: true,
  },
  bonsai: {
    label: 'Bonsai on its stone table',
    w: 1.15,
    d: 0.8,
    h: 1.5,
    solid: true,
    material: 'ceramic',
    massKg: 95,
    durability: 90,
    movable: false,
    throwable: false,
    carriable: true,
  },
  'blossom-tree': {
    label: 'Blossom tree',
    w: 0.6,
    d: 0.6,
    h: 4.4,
    solid: true,
    material: 'wood',
    massKg: 1800,
    durability: null,
    movable: false,
    throwable: false,
  },
  'wing-chun-dummy': {
    label: 'Wing Chun dummy',
    w: 0.75,
    d: 0.75,
    h: 1.75,
    solid: true,
    material: 'wood',
    massKg: 85,
    durability: 300,
    movable: false,
    throwable: false,
    carriable: true,
  },
  'weapon-rack': {
    label: 'Weapon rack',
    w: 2.3,
    d: 0.55,
    h: 1.7,
    solid: true,
    material: 'wood',
    massKg: 70,
    durability: 170,
    movable: false,
    throwable: false,
  },
  'training-post': {
    label: 'Plum blossom post',
    w: 0.34,
    d: 0.34,
    h: 1,
    solid: true,
    material: 'wood',
    massKg: 120,
    durability: 240,
    movable: false,
    throwable: false,
  },
  'stone-platform': {
    label: 'Stone training platform',
    w: 4.4,
    d: 3.4,
    h: 0.5,
    solid: true,
    material: 'stone',
    massKg: 9000,
    durability: null,
    movable: false,
    throwable: false,
    climbable: true,
    shotsPassOver: true,
  },
  'hanging-bag': {
    label: 'Hanging training bag',
    w: 1.9,
    d: 0.6,
    h: 2.3,
    solid: true,
    material: 'wood',
    massKg: 110,
    durability: 260,
    movable: false,
    throwable: false,
  },
  'clay-jar': {
    label: 'Clay training jar',
    w: 0.52,
    d: 0.52,
    h: 0.72,
    solid: true,
    material: 'ceramic',
    massKg: 18,
    durability: 45,
    movable: true,
    throwable: true,
  },
  /**
   * THE RUINED CITY'S DRESSING (owner, 20/12/2026: Zombie Survival in a large abandoned street reclaimed by nature). Trees and bushes are living scenery: a tree's
   * trunk blocks, a bush can be walked through; wrecks, rubble heaps and railings are solid cover that never moves or gets carried.
   */
  tree: {
    label: 'Tree',
    w: 0.7,
    d: 0.7,
    h: 4.6,
    solid: true,
    material: 'wood',
    massKg: 3000,
    durability: null,
    movable: false,
    throwable: false,
  },
  'dead-tree': {
    label: 'Dead tree',
    w: 0.6,
    d: 0.6,
    h: 3.8,
    solid: true,
    material: 'wood',
    massKg: 2200,
    durability: null,
    movable: false,
    throwable: false,
  },
  bush: {
    label: 'Overgrown bush',
    w: 1.3,
    d: 1.1,
    h: 0.8,
    solid: false,
    material: 'plant',
    massKg: 60,
    durability: null,
    movable: false,
    throwable: false,
  },
  'overturned-car': {
    label: 'Overturned car',
    w: 4.1,
    d: 1.9,
    h: 1.25,
    solid: true,
    material: 'metal',
    massKg: 1300,
    durability: null,
    movable: false,
    throwable: false,
    climbable: false, // scenery: only the designed platforms can be climbed
  },
  'ruined-lamp': {
    label: 'Broken street lamp',
    w: 0.3,
    d: 0.3,
    h: 3.6,
    solid: true,
    material: 'metal',
    massKg: 180,
    durability: 150, // breaks when hit (owner, 20/12/2026); metal takes 45 % of a blow
    movable: false,
    throwable: false,
    climbable: false,
    carriable: true, // the fighters strong enough to lift furniture can carry it (owner, 20/12/2026)
  },
  'fallen-lamp': {
    label: 'Fallen street lamp',
    shotsPassOver: true,
    w: 4.4,
    d: 0.6,
    h: 0.45,
    solid: true,
    material: 'metal',
    massKg: 180,
    durability: 150, // breaks when hit (owner, 20/12/2026); metal takes 45 % of a blow
    movable: false,
    throwable: false,
    climbable: false,
    carriable: true, // the fighters strong enough to lift furniture can carry it (owner, 20/12/2026)
  },
  'ruined-sign': {
    label: 'Broken signboard',
    w: 1.7,
    d: 0.35,
    h: 1.9,
    solid: true,
    material: 'metal',
    massKg: 60,
    durability: null,
    movable: false,
    throwable: false,
    climbable: false,
  },
  'wrecked-trailer': {
    label: 'Wrecked trailer',
    w: 8.6,
    d: 2.6,
    h: 3,
    solid: true,
    material: 'metal',
    massKg: 4200,
    durability: null,
    movable: false,
    throwable: false,
    climbable: false, // scenery: only the designed platforms can be climbed
  },
  'wrecked-truck': {
    label: 'Wrecked truck',
    w: 5.8,
    d: 2.4,
    h: 2.4,
    solid: true,
    material: 'metal',
    massKg: 6500,
    durability: null,
    movable: false,
    throwable: false,
    climbable: false, // scenery: only the designed platforms can be climbed
  },
  'wrecked-car': {
    label: 'Wrecked car',
    w: 4.2,
    d: 1.9,
    h: 1.3,
    solid: true,
    material: 'metal',
    massKg: 1100,
    durability: null,
    movable: false,
    throwable: false,
    climbable: false,
  },
  'collapsed-building': {
    label: 'Collapsed building',
    w: 12,
    d: 6,
    h: 2.4,
    solid: true,
    material: 'stone',
    massKg: 200000,
    durability: null,
    movable: false,
    throwable: false,
    climbable: false,
  },
  'rubble-pile': {
    label: 'Rubble heap',
    w: 2.2,
    d: 1.5,
    h: 0.75,
    solid: true,
    material: 'stone',
    massKg: 2500,
    durability: null,
    movable: false,
    throwable: false,
    climbable: false, // scenery: only the designed platforms can be climbed
  },
  tyre: {
    label: 'Worn tyre',
    w: 0.95,
    d: 0.95,
    h: 0.3,
    solid: true,
    material: 'plastic',
    massKg: 9,
    durability: 90,
    movable: true,
    throwable: true,
  },
  'tyre-stack': {
    label: 'Stack of tyres',
    w: 0.98,
    d: 0.98,
    h: 0.9,
    solid: true,
    material: 'plastic',
    massKg: 27,
    durability: 160,
    movable: true,
    throwable: true,
  },
  'tyre-upright': {
    label: 'Standing tyre',
    w: 0.95,
    d: 0.32,
    h: 0.95,
    solid: true,
    material: 'plastic',
    massKg: 9,
    durability: 90,
    movable: true,
    throwable: true,
  },
  railing: {
    label: 'Broken railing',
    w: 2.2,
    d: 0.14,
    h: 1.0,
    solid: true,
    material: 'metal',
    massKg: 120,
    durability: null,
    movable: false,
    throwable: false,
  },
  barrel: {
    label: 'Barrel',
    w: 0.7,
    d: 0.7,
    h: 0.95,
    solid: true,
    material: 'wood',
    massKg: 32,
    durability: 140,
    movable: true,
    throwable: true,
  },
  amphora: {
    label: 'Amphora',
    w: 0.5,
    d: 0.5,
    h: 0.95,
    solid: true,
    material: 'ceramic',
    massKg: 9,
    durability: 45,
    movable: true,
    throwable: true,
  },
} as const satisfies Record<string, PropKind>;

export type PropKindId = keyof typeof PROP_KINDS;

/** One prop in an arena. Position = centre of its footprint on the floor. */
/** Everything that stands or lies in The House (owner, 26/12/2026). */
export type HomeArt =
  | 'sofa'
  | 'sofa-left'
  | 'sofa-right'
  | 'ottoman'
  | 'tub-chair'
  | 'coffee-table'
  | 'side-table'
  | 'arc-lamp'
  | 'floor-vase'
  | 'pouf'
  | 'dining-table'
  | 'dining-chair'
  | 'bar-stool'
  | 'counter'
  | 'counter-coffee'
  | 'counter-plain'
  | 'sink'
  | 'hob'
  | 'island'
  | 'island-sink'
  | 'island-bowl'
  | 'fridge'
  | 'oven-tower'
  | 'bed'
  | 'nightstand'
  | 'wardrobe'
  | 'bench'
  | 'console'
  | 'bookcase'
  | 'desk'
  | 'office-chair'
  | 'bath'
  | 'vanity'
  | 'toilet'
  | 'piano'
  | 'piano-stool'
  | 'fig'
  | 'monstera'
  | 'snake-plant'
  | 'olive'
  | 'rug-living'
  | 'rug-bed'
  | 'rug-dining'
  | 'rug-hall';

export interface PropPlacement {
  readonly kind: PropKindId;
  readonly x: number;
  readonly y: number;
  /** Rotate the footprint 90° (swap width and depth). */
  readonly rotated?: boolean;
  /**
   * Which way its front faces (owner, 11/11/2026: furniture against a wall faces into the room,
   * chairs face their desk): n = up the map, s = down, e = right, w = left. Default: s for pieces
   * wider than deep, e otherwise; chairs default to s.
   */
  readonly facing?: 'n' | 's' | 'e' | 'w';
  /** The colour of a parkour platform (0xRRGGBB). */
  readonly tint?: number;
  /** A platform drawn as a surviving piece of a destroyed building (broken edges, layers, overgrowth) instead of a clean slab. Looks only; the footprint is the same. */
  readonly broken?: boolean;
  /** Override width (e.g. long glass partitions or table runs). */
  readonly w?: number;
  /** Height above the floor it sits at (e.g. 0.75 for items on a desk). */
  readonly elevationM?: number;
  /** Depth-sort position (y) when it sits on another prop, so it draws on top of it. */
  readonly sortY?: number;
  /** Override depth and height (a piece of house furniture keeps its own size). */
  readonly d?: number;
  readonly h?: number;
  /** A piece of the Hide and Seek house's furniture: drawn with the house's own art (House of Nightmare Fight mode). */
  readonly house?: {
    readonly kind: string;
    readonly colour: number;
    readonly id: string /** A rug without wear, stains or bald patches. */;
    readonly clean?: boolean;
  };
  /** A piece of the modern home (The House): what it is drawn as (`src/rendering/home-furniture.ts`); its physics stay its `kind`'s. */
  readonly home?: HomeArt;
}

/** Footprint size of a placed prop, after rotation and overrides. */
export function footprint(p: PropPlacement): { w: number; d: number; h: number } {
  const kind = PROP_KINDS[p.kind];
  const w = p.w ?? kind.w;
  const d = p.d ?? kind.d;
  const h = p.h ?? kind.h;
  return p.rotated ? { w: d, d: w, h } : { w, d, h };
}

/** The catalogue entry for a kind, as the general PropKind type (for optional fields like `decal`). */
export function kindOf(id: PropKindId): PropKind {
  return PROP_KINDS[id];
}
