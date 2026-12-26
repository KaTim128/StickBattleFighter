import { type Container, Graphics } from 'pixi.js';
import type { MagicLook } from '../abilities/ability-def';
import type {
  AbilityFx,
  Beam,
  Cloud,
  FireZone,
  Grenade,
  HailBolt,
  Projectile,
  Telegraph,
} from '../abilities/ability-world';
import type { CrystalWallWorld } from '../abilities/crystal-wall-world';
import type { InkWorld } from '../abilities/ink-world';
import type { MagixWorld } from '../abilities/magix-world';
import type { RiftWorld } from '../abilities/rift-world';
import type { SoulSealView } from '../abilities/soul-seal-world';
import type { SoundWorld } from '../abilities/sound-world';
import type { StoneWorld } from '../abilities/stone-world';
import type { WaterWorld } from '../abilities/water-world';
import type { Point } from '../animation/skeleton';
import { arcPath } from '../rendering/arc-path';
import { graphicsDetail } from '../rendering/graphics-quality';
import { wipe } from '../rendering/graphics-wipe';
import { drawKama } from '../rendering/kama-blade';
import { shade } from '../rendering/painted-light';
import { ISO_T, iso, isoAngle } from '../rendering/projection';
import { drawBoomerang, drawNet, drawSpear, drawTomahawk } from '../rendering/thrown-weapons';
import { BisonRack } from './bison-rack';
import { cheerProjectile, drawHearts, type HeartView } from './cheer-vfx';
import { CreatureFx, drawBatBolt, drawBatSwarm, drawSporeBolt } from './creature-vfx';
import { type CrystalClump, drawCrystalClump, eruption, slideClump, sparRise } from './crystal-growth';
import { drawCrystalWalls } from './crystal-wall-vfx';
import {
  burns,
  drawBroken,
  drawBurst,
  drawCore,
  drawCrescent,
  drawFleck,
  drawJet,
  drawShock,
  drawStrike,
  drawSun,
  drawWall,
  matterOf,
} from './element-fx';
import {
  drawDrone,
  drawExhaust,
  drawLaser,
  drawPylons,
  drawRocketFist,
  drawShellWake,
  drawSiegeCharge,
  type Exhaust,
  gearProjectile,
  LASER_TRAIL_S,
  type LaserTrail,
  type PylonView,
  type RocketFist,
  type ShellWake,
  type SiegeCharge,
  WAKE_S,
} from './gear-vfx';
import { drawGustCocoons, GUST_COCOON_LIFE_S, type GustCocoon, gustProjectile } from './gust-vfx';
import {
  drawInkBeam,
  drawInkMark,
  drawInkWarning,
  INK_MARK_S,
  INK_ROW_M,
  type InkMark,
  type InkMarkKind,
} from './ink-strokes';
import { drawInk } from './ink-vfx';
import {
  drawJadeMarks,
  drawJadeWarning,
  drawPalm,
  drawWards,
  type JadeMark,
  jadeLasts,
  jadeMark,
  type WardView,
} from './jade-vfx';
import { drawMagix } from './magix-vfx';
import { lensM, PylonRack } from './pylon-rack';
import { drawRifts, type RiftLimbLook } from './rift-vfx';
import type { SealLayers } from './seal-layers';
import {
  drawFlyingStar,
  drawFormingStar,
  drawShades,
  type ShadeLayers,
  type ShadeMark,
  type ShadeScene,
  shadeLasts,
  shadeMark,
} from './shade-vfx';
import { SnakeRack } from './snake-rack';
import { SolidRack } from './solid-rack';
import { drawRiftCircle, drawSkyOrb, type RiftCircle, type SkyOrb } from './sorcerer-vfx';
import { drawSoulSeals } from './soul-seal-vfx';
import { drawSound } from './sound-vfx';
import { SpellFx } from './spell-vfx';
import { drawStone } from './stone-vfx';
import { drawSwampRise, drawSwampSweep, SWEEP_S, type SwampSweep } from './swamp-vfx';
import { drawAging, drawHeld, drawTimeField } from './time-vfx';
import { tonesOf, VOLUME, VolumeLayer, type VolumeTones } from './volume-layer';
import { WaterFloor } from './water-floor';
import { WaterSheets } from './water-sheet';
import { drawWater, spawnWaterJet, spawnWaterSplash } from './water-vfx';
import { drawWitch, type WitchScene } from './witch-vfx';

/**
 * Fire effects for abilities (GREYBOX vector VFX, PRS targets in spec §11.2):
 * fireballs with trails, burning floor patches, telegraph rings that fill up
 * before they land (REQ-ABL-6), impact bursts with shockwave rings and embers,
 * scorch marks, and flames on anything burning. Two Graphics layers are
 * redrawn each frame: one on the floor (under fighters and props) and one in
 * the air (over them). Particles are pooled: no per-frame allocation.
 */
export interface BurningThing {
  readonly x: number;
  readonly y: number;
  /** Height of the flames' top above the floor, metres. */
  readonly heightM: number;
  /** Height the flames start from (a burning object in the air); default the floor. */
  readonly baseM?: number;
  /** How wide the fire is, metres (default 0.35: a burning prop). */
  readonly widthM?: number;
}

/** A blow landing (melee or ability): sparks fly along the blow and a burst ring pops. */
export interface ImpactBurst {
  readonly x: number;
  readonly y: number;
  readonly dir: { readonly x: number; readonly y: number };
  readonly sparks: number;
  readonly speedMps: number;
  readonly colour: number;
  readonly burstM: number;
  /** Fire embers rising from the contact (elemental effects). */
  readonly embers?: number;
  /** Leave a scorch mark on the floor, radius metres. */
  readonly scorchM?: number;
  /** A smashed jar (Vexoris): glass shards, liquid droplets and lingering vapour at the contact. */
  readonly shards?: number;
  readonly splash?: { readonly count: number; readonly colour: number };
  readonly mist?: number;
  /** Shards fly in every direction (a jar landing on the ground) instead of along the blow. */
  readonly all?: boolean;
}

/** Points that burn while a fighter attacks (fists and feet), world x, y and height. */
export interface LimbFlames {
  readonly points: readonly { readonly x: number; readonly y: number; readonly z: number }[];
  /** Particle colours (default fire). */
  readonly palette?: Palette;
  /** 0..1 how strongly (peaks at the strike). */
  readonly strength: number;
}

/** A KO'd fighter dissolving: dust rises from points along its body (world x, y and height). */
export interface DustSource {
  readonly points: readonly { readonly x: number; readonly y: number; readonly z: number }[];
  readonly colour: number;
  /** Dust colours to pick from (an Effects Profile's disintegration look); default: own colour and ash. */
  readonly colours?: readonly number[];
  /** Use only `colours` (no own colour or pale dust): ash from a body burned away. */
  readonly onlyColours?: boolean;
  /** Fire embers to release too (ember-and-ash disintegration). */
  readonly embers?: number;
  /** Particles to release this frame. */
  readonly count: number;
}

/** The leaping ultimate being aimed: range ring, path and landing zone. */
export interface AimIndicator {
  readonly from: { readonly x: number; readonly y: number };
  readonly to: { readonly x: number; readonly y: number };
  readonly radiusM: number;
  readonly maxRangeM: number;
  /** A straight line along the ground-hugging path instead of a leaping arc (a hook slingshot). */
  readonly straight?: boolean;
}

/**
 * A cast being charged (Magic Attack VFX Standard, stage 1-2): the element is drawn in from the
 * air to the hand (`hand`, world x, y and height) and, for `body` charges, gathers around the
 * whole body too; a core swells in the palm as `progress` runs 0..1.
 */
export interface ChargeFx {
  readonly x: number;
  readonly y: number;
  readonly hand: { readonly x: number; readonly y: number; readonly z: number };
  /** Both hands, when the cast raises them (Thunder Circuit's crackle gathers round each). */
  readonly hands?: readonly { readonly x: number; readonly y: number; readonly z: number }[];
  /** The way he faces (world). */
  readonly dir: { readonly x: number; readonly y: number };
  /** A volley: how many shots it has, and how many are still in his hands. */
  readonly all?: number;
  readonly left?: number;
  readonly progress: number;
  readonly look: MagicLook;
  readonly body: boolean;
}

/** A fighter under a fury buff: motes and steam rising, a glow on the floor (Rampage Mode). */
export interface AuraFx {
  readonly x: number;
  readonly y: number;
  readonly palette: MagicLook['palette'];
  /** 0..1 (fades out at the end). */
  readonly strength: number;
  /** Only the floor ring: no rising embers or steam. */
  readonly quiet?: boolean;
}

/** A charging body kicking up the ground behind it (Rampage Charge). */
export interface DashTrailFx {
  readonly x: number;
  readonly y: number;
  readonly dirX: number;
  readonly dirY: number;
  readonly look: MagicLook;
}

export interface AbilityVfxInput {
  readonly aim?: AimIndicator | null;
  readonly impacts: readonly ImpactBurst[];
  readonly dust: readonly DustSource[];
  readonly projectiles: readonly Projectile[];
  readonly zones: readonly FireZone[];
  /** Death Marks: a red sigil floats over the marked enemy (Shroud). */
  readonly marks?: readonly {
    readonly x: number;
    readonly y: number;
    readonly phase: 'stalk' | 'ready';
    readonly ageS: number;
  }[];
  /** Lingering gas clouds (Vexoris). */
  readonly clouds?: readonly Cloud[];
  /** Lobbed grenades in flight, landed or stuck (Vexoris). */
  readonly grenades?: readonly Grenade[];
  /** Parry stances up (Kenshiro's Perfect Parry): where, and how much of the window is left (1 to 0). */
  readonly parries?: readonly {
    readonly x: number;
    readonly y: number;
    readonly k: number;
    readonly palette: Palette | null;
  }[];
  /** Nets in the air (Kahrok's Hunter's Net): from his hand to the target, `k` 0 to 1 over the throw; it unfolds as it flies. */
  readonly nets?: readonly {
    readonly x0: number;
    readonly y0: number;
    readonly x1: number;
    readonly y1: number;
    readonly k: number;
  }[];
  /** Tornado funnels (Aerion's Tornado Surge): the shot in flight (small) and the one carrying a target up. */
  readonly funnels?: readonly {
    readonly x: number;
    readonly y: number;
    readonly ageS: number;
    readonly size: number;
    readonly palette: Palette | null;
  }[];
  /** Puncture Point: fighters with every ability locked (where, how high off the floor, and the seconds left). */
  readonly disrupted?: readonly {
    readonly x: number;
    readonly y: number;
    readonly h: number;
    readonly leftS: number;
  }[];
  /** Telekinetic barriers up (Psion's Psychic Barrier): where, how much is left (0..1), and seconds since the last hit. */
  readonly barriers?: readonly {
    readonly sonic?: boolean;
    readonly x: number;
    readonly y: number;
    readonly k: number;
    readonly hitS: number;
    readonly palette: Palette | null;
  }[];
  /** Rewind Time replaying backwards: the path he walked and how far (0..1) the rewind has run. */
  readonly rewindTrails?: readonly {
    readonly path: readonly { x: number; y: number }[];
    readonly k: number;
    readonly palette: Palette | null;
  }[];
  /** Where a Rewind Time started, and how far (0..1) the four seconds have run. */
  readonly rewindMarks?: readonly {
    readonly x: number;
    readonly y: number;
    readonly k: number;
    readonly palette: Palette | null;
  }[];
  /** Life being drawn out of a fighter and carried back to its drainer (Necro's Soul Drain): live end points, progress and palette. */
  readonly drains?: readonly {
    readonly from: { readonly x: number; readonly y: number; readonly z: number };
    readonly to: { readonly x: number; readonly y: number; readonly z: number };
    /** Seconds since the drain landed. */
    readonly ageS: number;
    /** How many particles, from how much was drained. */
    readonly count: number;
    readonly palette: Palette;
  }[];
  /** Fighters muted and/or with shattered defence (Reson's Resonance Break): seconds left of each. */
  readonly afflicted?: readonly {
    readonly x: number;
    readonly y: number;
    readonly muteS: number;
    readonly shatterS: number;
    /** Seconds of Age Acceleration left (Chronos). */
    readonly ageS: number;
    /** Held by Time Stop, and how many blows are waiting to land on it. */
    readonly frozen: boolean;
    readonly heldHits: number;
    readonly heightM: number;
  }[];
  /** Harmless afterimage decoys. */
  readonly decoys?: readonly {
    readonly x: number;
    readonly y: number;
    readonly dirX: number;
    readonly ageS: number;
    readonly lifeS: number;
    readonly palette: Palette | null;
  }[];
  /** Rocket fists out (Geargrind). */
  readonly fists?: readonly RocketFist[];
  /** Auto Repair engines (Geargrind): the box, the end of the wire at the owner's neck, how much durability is left (0..1), and whether the wire is cut. */
  readonly engines?: readonly {
    readonly x: number;
    readonly y: number;
    readonly ownerX: number;
    readonly ownerY: number;
    /** The owner's neck height over the floor, and how far the neck is shifted sideways on screen when the body is tilted. */
    readonly neckZ: number;
    readonly neckDx: number;
    readonly rot: number;
    readonly k: number;
    readonly cut: boolean;
    readonly ageS: number;
    readonly palette: Palette | null;
  }[];
  /** Mechanical Upgrade shoulder launchers: whose, which shoulder (-1 or 1), health left (0..1), and how close the next rocket is (0..1). */
  readonly launchers?: readonly {
    readonly casterId: string;
    readonly x: number;
    readonly y: number;
    readonly shoulderZ: number;
    /** Sideways screen shift and tilt of the body it is bolted to (a fallen body carries it along). */
    readonly dx: number;
    readonly rot: number;
    readonly side: -1 | 1;
    readonly k: number;
    readonly charge: number;
    readonly palette: Palette | null;
  }[];
  /** Geargrind's Laser Pylons and any Siege Protocol charge under way. */
  readonly pylons?: readonly PylonView[];
  readonly siegeCharges?: readonly SiegeCharge[];
  /** Combat drones hovering by their owners, and how much durability they have left (0..1). */
  readonly drones?: readonly {
    readonly x: number;
    readonly y: number;
    readonly ageS: number;
    readonly k: number;
    readonly aimX: number;
    readonly aimY: number;
    readonly palette: Palette | null;
  }[];
  /** Cages round targets Floating Prison has lifted. */
  readonly cages?: readonly {
    readonly x: number;
    readonly y: number;
    readonly ageS: number;
    readonly heightM: number;
    readonly palette: Palette | null;
  }[];
  /** Objects Psion's Toss is raising: where they float, how high, how far through the rise (0..1) and the size of the thing. */
  readonly levitations?: readonly {
    readonly x: number;
    readonly y: number;
    readonly heightM: number;
    readonly k: number;
    readonly radiusM: number;
    readonly palette: Palette;
  }[];
  /** Vibration fields held at a fist (Reson's Vibration Punch): anchored to the fist, aimed along the punch, reaching out as it lands. */
  readonly fields?: readonly {
    readonly fist: { readonly x: number; readonly y: number; readonly z: number };
    readonly dirX: number;
    readonly dirY: number;
    /** How far in front of the fist the field reaches at full extent, metres. */
    readonly lengthM: number;
    readonly widthM: number;
    /** 0..1: how far the field has reached out (0 in the wind-up, 1 as the blow lands). */
    readonly extend: number;
    /** 0..1: how much of the wind-up's gathering has built; and how visible it still is as it fades after the blow. */
    readonly charge: number;
    readonly alpha: number;
    readonly palette: Palette;
  }[];
  /** Spins in progress (Aerion's Wind Blade): the wings sweep round as blades. */
  readonly whirls?: readonly {
    readonly x: number;
    readonly y: number;
    readonly ageS: number;
    readonly durationS: number;
    readonly radiusM: number;
    readonly palette: Palette | null;
  }[];
  readonly telegraphs: readonly Telegraph[];
  /** Everyone the roots of Raja Paya hold just now. */
  readonly rooted?: readonly { x: number; y: number }[];
  /** Warning lanes on the floor (Gutrot's Ripper before it pounces): from where it crouches to where the leap ends, filling in as `k` runs 0..1. */
  readonly lanes?: readonly {
    readonly x: number;
    readonly y: number;
    readonly toX: number;
    readonly toY: number;
    readonly widthM: number;
    readonly k: number;
  }[];
  /** Hailing Light bolts still falling: drawn from this list, which is also the one the damage is resolved from. */
  readonly hails?: readonly HailBolt[];
  /** Glowing crystal patches under a Crystal Slide. */
  readonly slideTrail?: readonly {
    readonly casterId: string;
    readonly x: number;
    readonly y: number;
    readonly ageS: number;
    readonly lifeS: number;
  }[];
  readonly fx: readonly AbilityFx[];
  readonly burning: readonly BurningThing[];
  /** Flames on attacking limbs and auras (Effects Profiles, TD-039). */
  readonly limbFlames?: readonly LimbFlames[];
  /** Fire out of a pack driving its wearer forward (Overdrive Protocol). */
  readonly exhausts?: readonly Exhaust[];
  /** Fighters who burn: their fire lights the floor round them. */
  readonly hearths?: readonly { readonly x: number; readonly y: number }[];
  /** Casts charging this frame. */
  readonly charges?: readonly ChargeFx[];
  readonly auras?: readonly AuraFx[];
  readonly trails?: readonly DashTrailFx[];
  /** The Sorcerer's open circles of light, and the sphere over him (see `sorcerer-vfx.ts`). */
  readonly riftCircles?: readonly RiftCircle[];
  readonly skyOrbs?: readonly SkyOrb[];
  /** Continuous beams (Fire Beam). */
  readonly beams?: readonly Beam[];
  /** Where a beast's breath comes from: deep in its throat and between its lips, on the screen in metres, and how deep it stands among the fighters. */
  readonly throatOf?: (id: string) => { readonly from: Point; readonly lips: Point; readonly depth: number } | null;
  /** Kamaw's spinning sickles (Human Sickle Beyblade): where he is, how far round the blade has turned, and how far the spin has wound down (0..1). */
  readonly beyblades?: readonly {
    readonly x: number;
    readonly y: number;
    readonly lift: number;
    readonly angle: number;
    readonly radiusM: number;
    readonly ending: number;
  }[];
  /** Magix's cards, hat items and mirror dust. */
  readonly magix?: MagixWorld;
  /** Sweet Kiss's horned hearts clinging to their targets. */
  readonly hearts?: readonly HeartView[];
  /** Brock's stone: the wall, the cannon rocks, the slab line, the fist, the snaring hands and the quake. */
  readonly stone?: StoneWorld;
  /** Necro's Soul Tether symbols on the floor. */
  readonly seals?: readonly SoulSealView[];
  /** The Spiritual Monk's barriers and the spirits behind them. */
  readonly wards?: readonly WardView[];
  /** Hexon's chains, seals, marks and blades. */
  readonly witch?: WitchScene;
  /** Zanei's shadows, and who has his realm up. */
  readonly shades?: ShadeScene;
  /** Riftwalker's portals, and the colours of whoever's limbs come out of them. */
  readonly rift?: {
    readonly world: RiftWorld;
    readonly look: (casterId: string) => RiftLimbLook;
    /** True when this screen must not be shown where `casterId` means to come out (Rift Emergence). */
    readonly hides: (casterId: string) => boolean;
  };
  /** Aquaris's water: the surf, the vortex rings (where warded fighters stand), the pillars and the wave. */
  readonly water?: {
    readonly world: WaterWorld;
    readonly at: (id: string) => { x: number; y: number } | null;
    readonly wards: readonly { x: number; y: number }[];
  };
  /** Prismor's Crystal Wall: the curved crystal arc. */
  readonly crystalWalls?: CrystalWallWorld;
  /** Reson's Shatterwave: the great fronts of sound. */
  readonly sound?: SoundWorld;
  /** Inkmaster's living ink (serpent, dragon, cyclone, the Masterpiece) and where a fighter stands by name. */
  readonly ink?: {
    readonly world: InkWorld;
    readonly at: (
      id: string | null,
    ) => { x: number; y: number; lift?: number; lean?: number; lie?: number; facing?: number; depth?: number } | null;
  };
  /**
   * Spectral chains this frame (Grave Chains, owner 12/11/2026): from the caster's staff to the
   * flying hook, then to the enemy being dragged in. World points at chest height.
   */
  readonly chains?: readonly {
    readonly from: { readonly x: number; readonly y: number };
    readonly to: { readonly x: number; readonly y: number };
    readonly palette: Palette;
    /** A real steel chain (Kamaw): from his hand, sagging, with the sickle blade on the end, spinning in flight, bitten into the floor or hooked. */
    readonly steel?: {
      readonly blade: 'spin' | 'hooked' | 'embedded';
      readonly toZ: number;
      readonly fromZ?: number;
      readonly scarf?: boolean;
      readonly reel?: number;
    };
  }[];
  /** Smoke rising this frame (a burn going out, a body burning away), world points. */
  readonly smoke?: readonly { readonly x: number; readonly y: number; readonly z: number; readonly count: number }[];
}

type ParticleKind = 'ember' | 'spark' | 'dust' | 'gather' | 'smoke' | 'rock';

type Palette = MagicLook['palette'];

interface Particle {
  live: boolean;
  kind: ParticleKind;
  colour: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  ageS: number;
  lifeS: number;
  size: number;
  /** Element colours (embers and gathering motes); default fire. */
  pal: Palette;
}

interface Ring {
  /** What the shock is made of; without it, a plain ring of `colour`. */
  pal?: Palette;
  colour: number;
  x: number;
  y: number;
  /** Height above the floor: 0 = a floor ring (shockwave), else a burst ring in the air. */
  z: number;
  r0: number;
  r1: number;
  ageS: number;
  lifeS: number;
}

interface Scorch {
  x: number;
  y: number;
  r: number;
  ageS: number;
  /** Stain colour (default scorch black). */
  colour?: number;
  /** Ground broken by something hot or heavy: cracked, and glowing in these colours while it cools. */
  pal?: Palette;
}

const MAX_PARTICLES = 480;
const CONTACT_FLASH_S = 0.09;
const SCORCH_LIFE_S = 6;
const FIRE: Palette = { deep: 0xd8320c, hot: 0xff6a00, bright: 0xffa53a, core: 0xfff1a8, matter: 'fire' };
/** Curse of Decay flaking away (dry rot green). */
const DECAY_FLAKES: Palette = { deep: 0x1c2410, hot: 0x5d8a1e, bright: 0xa8d84c, core: 0xd8eaa0 };
/** A beam pours at chest height. */
const BEAM_HEIGHT_M = 1.05;
/** Where a scream leaves the head: the mouth, about this high (metres) and a little ahead of the body. */
const MOUTH_HEIGHT_M = 1.58;
const MOUTH_AHEAD_M = 0;
const INK_BIRTHS: ReadonlySet<string> = new Set([
  'ink-serpent-live',
  'ink-bull-rise',
  'ink-bull-start',
  'ink-clone-rise',
]);
/** How high the ink beast's jaws are when it breathes. */
const INK_MOUTH_M = 1.5;
const INK_MOUTH_AHEAD_M = 0.55;
const SMOKE = 0x2c2420;

/** Fire spreading across the floor from a big impact (Eruption). */
interface FlameRing {
  x: number;
  y: number;
  r1: number;
  ageS: number;
  lifeS: number;
  pal: Palette;
}
/** A fireball flies at chest height. */
const BOLT_HEIGHT_M = 1.0;
/** Prismor's crystal eruptions by effect id: how long the stones are, metres. */
const CRYSTAL_ERUPTIONS: Readonly<Record<string, number>> = {
  'crystal-groundstrike': 1.7,
  'crystal-thorns': 1.35,
};
/** Grave Chains run at the staff's height. */
/** A stable pseudo-random 0..1 from a number (lightning shapes hold for a flicker frame, then change). */
function hash01(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

const CHAIN_HEIGHT_M = 1.05;

/** A fine steel needle pointing the way it flies: a thin shaft to a bright point, and a small coloured grip at the tail. No glow, no flame. */
function drawNeedle(
  g: Graphics,
  tip: { x: number; y: number },
  dir: { x: number; y: number },
  lengthM: number,
  pal: { readonly bright: number },
): void {
  // The world direction as it appears on screen (the isometric view).
  const sx = dir.x - dir.y;
  const sy = (dir.x + dir.y) * ISO_T;
  const sl = Math.hypot(sx, sy) || 1;
  const tail = { x: tip.x - (sx / sl) * lengthM, y: tip.y - (sy / sl) * lengthM };
  const hub = { x: tip.x - (sx / sl) * lengthM * 0.72, y: tip.y - (sy / sl) * lengthM * 0.72 };
  g.moveTo(tail.x, tail.y).lineTo(tip.x, tip.y).stroke({ width: 0.028, color: 0x26343a, alpha: 0.8, cap: 'round' });
  g.moveTo(tail.x, tail.y).lineTo(tip.x, tip.y).stroke({ width: 0.014, color: 0xdfe9ee, cap: 'round' });
  g.moveTo(tail.x, tail.y).lineTo(hub.x, hub.y).stroke({ width: 0.034, color: pal.bright, cap: 'round' });
  g.circle(tip.x, tip.y, 0.008).fill({ color: 0xffffff });
}

const NO_SHADES: ShadeScene = { list: [], clear: () => true, caster: () => undefined, enemies: () => [] };

/** How high the sky it falls from is, metres. */
const HAIL_SKY_M = 7;

export class AbilityVfx {
  readonly floor = new Graphics();
  readonly air = new Graphics();
  /** Everything with a body of its own in the air (fire, gas, energy, stone, light), and what lies on the floor. */
  private readonly vol = new VolumeLayer();
  private readonly pool = new VolumeLayer();
  /** What stands behind the fighters: the far half of a wall of flames. */
  private readonly rear = new VolumeLayer();
  private readonly particles: Particle[] = [];
  private readonly rings: Ring[] = [];
  /** Gust Impact's wind cocoons where shots have landed. */
  private readonly cocoons: GustCocoon[] = [];
  private readonly scorches: Scorch[] = [];
  private readonly shellWakes: ShellWake[] = [];
  private readonly lasers: LaserTrail[] = [];
  private readonly pylonRack = new PylonRack();
  private readonly solids = new SolidRack();
  private readonly flashes: {
    x: number;
    y: number;
    z: number;
    r: number;
    ageS: number;
    colour: number;
    lifeS: number;
    /** A burst of an element, not just a flash of light. */
    pal?: Palette;
  }[] = [];
  private readonly flameRings: FlameRing[] = [];
  /** Fractional particle counts carried between frames (rate-based emitters). */
  private carry = 0;
  private readonly creatures = new CreatureFx();
  /** The Sorcerer's spells. */
  private readonly spells = new SpellFx();
  private timeS = 0;
  private seed = 1;

  constructor() {
    this.floor.label = 'vfx-floor';
    this.air.label = 'vfx-air';
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particles.push({
        live: false,
        kind: 'ember',
        colour: 0,
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        ageS: 0,
        lifeS: 1,
        size: 0.1,
        pal: FIRE,
      });
    }
  }

  /**
   * The floor layer goes into the arena's floor (drawn in world metres through the floor
   * projection); the air layer sits above the y-sorted actors (drawn at projected points, TD-045).
   */
  attach(floor: Container, world: Container, actors: Container): void {
    // All of these change every frame: drawn from lists of their own, they never make the arena rebuild its.
    for (const own of [this.floor, this.air, this.rear.root, this.vol.root, this.pool.root, this.pages, this.inMouth])
      own.isRenderGroup = true;
    floor.addChild(this.floor);
    if (this.wetFloor.mesh) floor.addChild(this.wetFloor.mesh);
    floor.addChild(this.pool.root);
    world.addChildAt(this.rear.root, world.getChildIndex(actors));
    world.addChildAt(this.air, world.getChildIndex(actors) + 1);
    world.addChildAt(this.vol.root, world.getChildIndex(this.air) + 1);
    this.actorsLayer = actors;
  }

  /** The layer the great scrolls are drawn on: behind the ones painting them, whichever way they face. */
  private scrolls(ink: InkWorld): Graphics {
    if (this.pages.parent !== this.actorsLayer) this.actorsLayer?.addChild(this.pages);
    this.pages.zIndex = Math.min(...ink.masterpieces.flatMap((m) => [iso(m.x, m.y).y, iso(m.cx, m.cy).y])) - 0.02;
    return this.pages;
  }

  /** The drawing just over a fighter standing at `depth`. */
  private overHead(depth = 0): Graphics {
    if (this.inMouth.parent !== this.actorsLayer) this.actorsLayer?.addChild(this.inMouth);
    this.inMouth.zIndex = depth + 0.01;
    return this.inMouth;
  }

  private actorsLayer: Container | null = null;
  /** One layer per landmine, sorted among the fighters at the mine's own depth, so someone standing in front of it is not drawn under its plate. */
  private readonly mineLayers: Graphics[] = [];
  private minesDrawn = 0;

  /** The depth-sorted layer for the next landmine this frame (falls back to the air layer when there is no actor layer). */
  private mineLayer(c: { x: number; y: number }, fallback: Graphics, bias = 0): Graphics {
    if (!this.actorsLayer) return fallback;
    let layer = this.mineLayers[this.minesDrawn];
    if (!layer) {
      layer = new Graphics({ isRenderGroup: true });
      this.mineLayers.push(layer);
      this.actorsLayer.addChild(layer);
    }
    this.minesDrawn++;
    layer.zIndex = iso(c.x, c.y, 0).y + bias;
    return layer;
  }

  /** Energy that stands among the fighters at its own depth. */
  private readonly sorted: VolumeLayer[] = [];
  private sortedUsed = 0;

  private sortedLayer(c: { x: number; y: number }, bias: number): VolumeLayer {
    if (!this.actorsLayer) return this.vol;
    let layer = this.sorted[this.sortedUsed];
    if (!layer) {
      layer = new VolumeLayer();
      layer.root.isRenderGroup = true;
      this.sorted.push(layer);
      this.actorsLayer.addChild(layer.root);
    }
    this.sortedUsed++;
    layer.begin(this.timeS);
    layer.root.visible = true;
    layer.root.zIndex = iso(c.x, c.y).y + bias;
    return layer;
  }

  private readonly sheets = new WaterSheets();
  private readonly wetFloor = new WaterFloor();

  /** The solid bodies of the bison, the bull and the snake, among the fighters. */
  private readonly bison = new BisonRack();
  private readonly snakes = new SnakeRack();
  /** The part of an ink beast's breath still inside its mouth, sorted just in front of it among the fighters. */

  private readonly inMouth = new Graphics();
  /** Kurojin's great scroll, hanging behind him and before whoever stands further back. */
  private readonly pages = new Graphics();

  update(dtS: number, input: AbilityVfxInput): void {
    this.timeS += dtS;
    for (const layer of this.mineLayers) wipe(layer);
    this.minesDrawn = 0;
    for (const fx of input.fx) {
      this.creatures.onFx(fx);
      this.onFx(fx);
    }
    this.creatures.update(dtS);
    this.spells.step(dtS);
    for (const hit of input.impacts) this.burst(hit);
    for (const d of input.dust) this.dustFrom(d);
    for (const lf of input.limbFlames ?? []) {
      for (const p of lf.points) {
        const n = this.rand() < 0.5 + lf.strength * 0.5 ? 1 + Math.round(lf.strength * 2) : 0;
        this.emitAt(p.x, p.y, p.z, n, 0.4, 0.22 + lf.strength * 0.15, 0.06 + lf.strength * 0.04, lf.palette);
      }
    }
    for (const p of input.projectiles) {
      const look = p.def.look;
      if (look?.telegraph === 'jade') continue; // the great hand carries its own light
      if (look?.flight?.bullet || look?.flight?.needle) continue; // a bullet and a needle are drawn bare: no glowing particle trail
      if (look?.flight) this.flightTrail(p, look, dtS);
      else this.emitAt(p.x, p.y, BOLT_HEIGHT_M, 2, 0.6, 0.3, 0.09);
    }
    for (const cy of input.funnels ?? []) {
      const n = this.count(30 * cy.size * dtS);
      for (let i = 0; i < n; i++) {
        const ang = this.rand() * Math.PI * 2;
        const r = 0.5 * cy.size;
        this.emitAt(
          cy.x + Math.cos(ang) * r,
          cy.y + Math.sin(ang) * r,
          this.rand() * 2.2 * cy.size,
          1,
          0.8,
          0.5,
          0.07,
          cy.palette ?? undefined,
        );
      }
    }
    for (const w of input.whirls ?? []) {
      const n = this.count(60 * dtS);
      for (let i = 0; i < n; i++) {
        const ang = this.rand() * Math.PI * 2;
        const r = w.radiusM * (0.5 + 0.5 * this.rand());
        this.emitAt(
          w.x + Math.cos(ang) * r,
          w.y + Math.sin(ang) * r,
          0.5 + this.rand() * 1.0,
          1,
          0.4,
          0.35,
          0.06,
          w.palette ?? undefined,
        );
      }
    }
    for (const c of input.charges ?? []) this.chargeParticles(c, dtS);
    for (const a of input.auras ?? []) {
      if (a.quiet) continue; // only the floor ring (drawn below)
      const n = this.count(30 * a.strength * dtS);
      for (let i = 0; i < n; i++) {
        const ang = this.rand() * Math.PI * 2;
        this.emitAt(
          a.x + Math.cos(ang) * 0.3,
          a.y + Math.sin(ang) * 0.2,
          0.3 + this.rand() * 1.4,
          1,
          0.3,
          0.6,
          0.08,
          a.palette,
        );
      }
      // Steam off the shoulders.
      if (this.rand() < 4 * a.strength * dtS) {
        const p = this.free();
        if (p) {
          Object.assign(p, {
            live: true,
            kind: 'smoke',
            colour: 0xe8e0d8,
            x: a.x + (this.rand() - 0.5) * 0.3,
            y: a.y,
            z: 1.45,
            vx: (this.rand() - 0.5) * 0.3,
            vy: (this.rand() - 0.5) * 0.2,
            vz: 0.8 + this.rand() * 0.5,
            ageS: 0,
            lifeS: 0.8,
            size: 0.09,
            pal: a.palette,
          });
        }
      }
    }
    for (const tr of input.trails ?? []) {
      const pal = tr.look.palette;
      const n = this.count((tr.look.flight?.trailPerS ?? 60) * dtS);
      for (let i = 0; i < n; i++) {
        const p = this.free();
        if (!p) break;
        Object.assign(p, {
          live: true,
          kind: this.rand() < 0.5 ? 'smoke' : 'ember',
          colour: pal.bright,
          x: tr.x - tr.dirX * 0.3 + (this.rand() - 0.5) * 0.4,
          y: tr.y - tr.dirY * 0.3 + (this.rand() - 0.5) * 0.4,
          z: 0.05 + this.rand() * 0.3,
          vx: -tr.dirX * (1 + this.rand() * 2) + (this.rand() - 0.5),
          vy: -tr.dirY * (1 + this.rand() * 2) + (this.rand() - 0.5),
          vz: 0.4 + this.rand(),
          ageS: 0,
          lifeS: 0.5 + this.rand() * 0.4,
          size: 0.1 + this.rand() * 0.1,
          pal,
        });
      }
    }
    for (const s of input.smoke ?? []) {
      for (let n = 0; n < s.count; n++) {
        const p = this.free();
        if (!p) break;
        Object.assign(p, {
          live: true,
          kind: 'smoke',
          colour: SMOKE,
          x: s.x + (this.rand() - 0.5) * 0.25,
          y: s.y + (this.rand() - 0.5) * 0.15,
          z: s.z,
          vx: 0.2 + this.rand() * 0.3,
          vy: (this.rand() - 0.5) * 0.2,
          vz: 0.5 + this.rand() * 0.6,
          ageS: 0,
          lifeS: 0.9 + this.rand() * 0.7,
          size: 0.07 + this.rand() * 0.07,
          pal: FIRE,
        });
      }
    }
    for (const b of input.beams ?? [])
      if (b.def.look?.beamStyle !== 'scream' && b.def.look?.beamStyle !== 'ink') this.beamParticles(b, dtS);
    for (const c of input.clouds ?? []) this.cloudPuffs(c, dtS);
    for (const z of input.zones) if (this.rand() < 0.35) this.emitAt(z.x, z.y, 0.1, 1, 0.5, 0.25, 0.08);
    for (const b of input.burning)
      if (this.rand() < 0.5) this.emitAt(b.x, b.y, b.heightM * this.rand(), 1, 0.4, 0.25, 0.08);
    for (const m of this.jadeMarks) m.ageS += dtS;
    for (let i = this.jadeMarks.length - 1; i >= 0; i--)
      if (!jadeLasts(this.jadeMarks[i]!)) this.jadeMarks.splice(i, 1);
    for (const s of this.sweeps) s.ageS += dtS;
    if (this.sweeps[0] && this.sweeps[0].ageS >= SWEEP_S) this.sweeps.shift();
    for (const m of this.shadeMarks) m.ageS += dtS;
    for (let i = this.shadeMarks.length - 1; i >= 0; i--)
      if (!shadeLasts(this.shadeMarks[i]!)) this.shadeMarks.splice(i, 1);
    this.stepParticles(dtS);
    this.draw(input, dtS);
  }

  destroy(): void {
    this.floor.destroy();
    this.air.destroy();
    this.vol.destroy();
    for (const layer of this.sorted) layer.destroy();
    this.pool.destroy();
    this.wetFloor.destroy();
    this.rear.destroy();
  }

  /**
   * Bone spikes and skeletal hands bursting from the ground (Death Eruption, owner 12/11/2026):
   * each shoots up fast, holds for a moment, then sinks back into a dark stain.
   */
  private readonly spikes: {
    x: number;
    y: number;
    h: number;
    lean: number;
    hand: boolean;
    ageS: number;
  }[] = [];
  /** Crystals an eruption has thrown up out of the floor (Prismor). */
  private readonly crystals: CrystalClump[] = [];
  /** The way the newest crystal slide went. */
  private slid: { x: number; y: number } | null = null;

  /** A blow that splits the floor and brings crystals up out of it, the tallest the way it went (Prismor's hammer). Only for show. */
  breakGround(at: { x: number; y: number }, r: number, tall: number, dir: { x: number; y: number }): void {
    this.crystals.push(...eruption(at, r, tall, dir, this.rand() * 90));
  }

  private readonly inkMarks: InkMark[] = [];
  private inkSide: 1 | -1 = 1;

  /** A blow of ink, drawn as a few clean brush strokes (`ink-strokes.ts`). `r` is how far it reaches. Only for show. */
  inkBlow(kind: InkMarkKind, at: { x: number; y: number }, dir: { x: number; y: number }, r: number): void {
    const l = Math.hypot(dir.x, dir.y) || 1;
    this.inkSide = this.inkSide > 0 ? -1 : 1;
    this.inkMarks.push({ kind, x: at.x, y: at.y, dirX: dir.x / l, dirY: dir.y / l, r, side: this.inkSide, ageS: 0 });
    if (this.inkMarks.length > 24) this.inkMarks.shift();
  }

  /** What the Spiritual Monk's calls and his spirits' blows leave in the air. */
  private readonly jadeMarks: JadeMark[] = [];

  /** What Zanei's shadows leave for a moment. */
  private readonly shadeMarks: ShadeMark[] = [];
  /** Raja Paya's sickle going round, and the thorns behind it. */
  private readonly sweeps: SwampSweep[] = [];

  private onFx(fx: AbilityFx): void {
    const shade = shadeMark(fx, this.rand() * 90);
    if (shade) {
      this.shadeMarks.push(shade);
      return;
    }
    if (fx.vfx === 'raja-paya' && fx.kind === 'impact' && fx.radiusM)
      this.sweeps.push({ x: fx.x, y: fx.y, r: fx.radiusM, ageS: 0 });
    const jade = jadeMark(fx, this.jadeMarks);
    if (jade) this.jadeMarks.push(jade);
    const r = fx.radiusM ?? 0.5;
    if (fx.kind === 'impact' && fx.vfx === 'death-eruption') {
      for (let i = 0; i < 11; i++) {
        const a = this.rand() * Math.PI * 2;
        const d = Math.sqrt(this.rand()) * r * 0.9;
        this.spikes.push({
          x: fx.x + Math.cos(a) * d,
          y: fx.y + Math.sin(a) * d,
          h: 0.45 + this.rand() * 0.55,
          lean: (this.rand() - 0.5) * 0.5,
          hand: i % 4 === 0,
          ageS: -this.rand() * 0.08,
        });
      }
      if (this.spikes.length > 60) this.spikes.splice(0, this.spikes.length - 60);
    }
    if (fx.kind === 'impact' && CRYSTAL_ERUPTIONS[fx.vfx]) {
      // Prismor's eruptions (Groundstrike zones, Slide thorns, a bursting guard, a Prison closing): crystal spikes jump out of the floor.
      const tall = CRYSTAL_ERUPTIONS[fx.vfx]!;
      // Thorns burst on past the end of the slide that brought them; a strike of the ground throws them up all round.
      const dir = fx.vfx === 'crystal-thorns' ? this.slid : null;
      this.crystals.push(...eruption(fx, r, tall, dir, this.rand() * 90));
    }
    if (fx.kind === 'impact' && fx.vfx === 'vortex-splash') {
      spawnWaterSplash(fx.x, fx.y, fx.dirX ?? 0, fx.dirY ?? -1, 0.7 + (fx.radiusM ?? 1) * 0.5);
      return;
    }
    if (fx.kind === 'release' && fx.vfx === 'water-jet') {
      spawnWaterJet(fx.x, fx.y, fx.dirX ?? 1, fx.dirY ?? 0, fx.radiusM ?? 2);
      return;
    }
    if (fx.kind === 'release' && fx.vfx === 'judgement-cut' && fx.look) {
      // One of Final Judgement's unseen cuts: a hard white flash and a spray of sparks across the target.
      this.flashes.push({ x: fx.x, y: fx.y, z: 1.1, r: 0.55, ageS: 0, colour: 0xffffff, lifeS: 0.07 });
      this.emitAt(fx.x, fx.y, 1.1, 10, 7, 0.22, 0.05, fx.look.palette);
      return;
    }
    if (fx.kind === 'impact' && fx.vfx === 'gust-impact' && fx.look) {
      // Gust Impact lands: the stretched wind cocoon snaps open round the target along the push, with a flash and a spray of air motes.
      const len = Math.hypot(fx.dirX ?? 1, fx.dirY ?? 0) || 1;
      this.cocoons.push({ x: fx.x, y: fx.y, dirX: (fx.dirX ?? 1) / len, dirY: (fx.dirY ?? 0) / len, ageS: 0 });
      this.flashes.push({ x: fx.x, y: fx.y, z: 1.0, r: 0.9, ageS: 0, colour: 0xeaf8ff, lifeS: 0.1 });
      this.emitAt(fx.x, fx.y, 1.0, 22, 4.5, 0.4, 0.07, fx.look.palette);
      return;
    }
    if (fx.kind === 'impact' && fx.stab && fx.look) this.bloodSpray(fx, fx.look.palette);
    if (fx.kind === 'impact' && fx.look?.spell) {
      this.spellImpact(fx, fx.look, fx.look.spell);
      return;
    }
    if (fx.kind === 'impact' && fx.vfx.endsWith('-embed') && fx.look) {
      this.bladeBites(fx.x, fx.y, fx.look.palette);
      return;
    }
    if (fx.kind === 'impact' && fx.look?.impact) {
      this.magicImpact(fx, fx.look);
      return;
    }
    if (fx.kind === 'release' && fx.vfx === 'repulse-blaster' && fx.look) {
      // A Repulsion Blaster blast leaving the palm: a flash and a ring that grow with each of the three (the last is the knockdown).
      const n = fx.stab ?? 1;
      const z = fx.z ?? 1.05;
      this.flashes.push({
        x: fx.x,
        y: fx.y,
        z,
        r: 0.4 + 0.16 * n,
        ageS: 0,
        colour: 0xeaf8ff,
        lifeS: 0.16 + 0.04 * n,
        pal: fx.look.palette,
      });
      this.rings.push({
        colour: 0x9fd8ff,
        x: fx.x,
        y: fx.y,
        z,
        r0: 0.12,
        r1: 0.4 + 0.2 * n,
        ageS: 0,
        lifeS: 0.18 + 0.04 * n,
      });
      this.emitAt(fx.x, fx.y, fx.z ?? 1.05, 6 + 4 * n, 1.8 + 0.8 * n, 0.25, 0.08, fx.look.palette);
      return;
    }
    if (fx.kind === 'release' && fx.vfx === 'squad-deploy' && fx.look) {
      // The drones arrive: a ring on the floor and a downdraught of sparks.
      this.rings.push({ colour: 0xffb455, x: fx.x, y: fx.y, z: 0, r0: 0.5, r1: 3.4, ageS: 0, lifeS: 0.6 });
      this.emitAt(fx.x, fx.y, 1.0, 24, 3, 0.5, 0.1, fx.look.palette);
      return;
    }
    if (fx.kind === 'release' && fx.look?.charge) {
      // The charge lets go: a quick puff of the element where the hand was.
      this.emitAt(fx.x, fx.y, 1.0, 10, 1.8, 0.3, 0.1, fx.look.palette);
      return;
    }
    if (fx.vfx === 'decay-fade') {
      // Curse of Decay ends (owner, 12/11/2026): the rot dries and flakes away up the body.
      for (let i = 0; i < 3; i++) this.emitAt(fx.x, fx.y, 0.3 + i * 0.5, 8, 1.1, 0.6, 0.1, DECAY_FLAKES);
      return;
    }
    if (fx.kind === 'release' && fx.vfx?.endsWith('-whiff') && fx.look) {
      // A knife stab that met nothing: a thin dark swish where the blade went, no blood.
      this.emitAt(fx.x, fx.y, 1.0, 4, 0.8, 0.18, 0.06, fx.look.palette);
      return;
    }
    if (fx.kind === 'release' && fx.vfx === 'teleport' && fx.look) {
      // Teleport out (owner, 12/11/2026): the body breaks into violet smoke that collapses inward,
      // and a dark ring snaps shut on the floor where he stood.
      for (let i = 0; i < 3; i++) this.emitAt(fx.x, fx.y, 0.4 + i * 0.5, 9, 1.2, 0.45, 0.12, fx.look.palette);
      this.rings.push({
        colour: fx.look.palette.bright,
        x: fx.x,
        y: fx.y,
        z: 0,
        r0: 0.9,
        r1: 0.1,
        ageS: 0,
        lifeS: 0.35,
      });
      return;
    }
    switch (fx.kind) {
      case 'release':
        // A small puff where the hand was, in the ability's own colours (never fire for others).
        this.emitAt(fx.x, fx.y, fx.z ?? 1.0, 8, 1.5, 0.35, 0.1, fx.look?.palette);
        break;
      case 'impact': {
        // Bigger blasts: more embers, a shockwave ring and a scorch mark.
        const big = r >= 1.5;
        this.emitAt(
          fx.x,
          fx.y,
          big ? 0.3 : BOLT_HEIGHT_M,
          big ? 60 : 16,
          big ? 5 : 2.5,
          big ? 0.7 : 0.45,
          big ? 0.16 : 0.11,
        );
        this.rings.push({
          colour: FIRE.bright,
          x: fx.x,
          y: fx.y,
          z: 0,
          r0: r * 0.2,
          r1: r * (big ? 1.15 : 1.6),
          ageS: 0,
          lifeS: big ? 0.45 : 0.25,
        });
        if (big) {
          this.rings.push({
            colour: FIRE.bright,
            x: fx.x,
            y: fx.y,
            z: 0,
            r0: r * 0.5,
            r1: r * 1.5,
            ageS: -0.08,
            lifeS: 0.55,
          });
          this.scorches.push({ x: fx.x, y: fx.y, r: r * 0.8, ageS: 0 });
          if (this.scorches.length > 12) this.scorches.shift();
        }
        break;
      }
      case 'fizzle':
        this.emitAt(fx.x, fx.y, 0.8, 6, 0.8, 0.3, 0.07);
        break;
      default:
        break;
    }
  }

  /** Gas rolling off a cloud: soft puffs across its disc that drift up and fade, thicker while it is fresh. */
  private cloudPuffs(c: Cloud, dtS: number): void {
    const pal = c.def.look?.palette ?? FIRE;
    if (c.mine || c.def.look?.field === 'clock') return; // a sleeping mine and a clock give off nothing
    const fresh = 1 - c.ageS / c.lifeS;
    const fog = c.fog !== undefined;
    const n = this.count((fog ? 5 + c.radiusM * 5 : 10 + c.radiusM * 8) * (0.4 + 0.6 * fresh) * dtS);
    for (let i = 0; i < n; i++) {
      const p = this.free();
      if (!p) break;
      const ang = this.rand() * Math.PI * 2;
      const rad = Math.sqrt(this.rand()) * c.radiusM;
      Object.assign(p, {
        live: true,
        kind: 'smoke',
        colour: this.rand() < 0.5 ? pal.hot : pal.bright,
        x: c.x + Math.cos(ang) * rad,
        y: c.y + Math.sin(ang) * rad,
        z: 0.05 + this.rand() * (fog ? 1.4 : 0.25),
        vx: (this.rand() - 0.5) * (fog ? 0.7 : 0.4),
        vy: (this.rand() - 0.5) * (fog ? 0.7 : 0.4),
        vz: 0.25 + this.rand() * 0.4,
        ageS: 0,
        lifeS: (fog ? 1.6 : 0.9) + this.rand() * 0.8,
        size: fog ? 0.45 + this.rand() * 0.4 : 0.16 + this.rand() * 0.14,
        pal,
      });
    }
  }

  /**
   * A jar smashed on someone (Vexoris's heavy): pale glass shards flung out, green liquid droplets splashed wide, a
   * stain on the floor, and a lingering poison mist that rolls up and hangs about the strike point.
   */
  private jarSmash(hit: ImpactBurst): void {
    const base = Math.atan2(hit.dir.y, hit.dir.x);
    for (let n = 0; n < (hit.shards ?? 0); n++) {
      const p = this.free();
      if (!p) break;
      const a = hit.all ? this.rand() * Math.PI * 2 : base + (this.rand() - 0.5) * 2.6;
      const sp = 2.5 + this.rand() * 4.5;
      Object.assign(p, {
        live: true,
        kind: 'spark',
        colour: this.rand() < 0.5 ? 0xe6fbea : 0xb8e8c8,
        x: hit.x,
        y: hit.y,
        z: 0.9 + this.rand() * 0.5,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        vz: 1 + this.rand() * 3,
        ageS: 0,
        lifeS: 0.5 + this.rand() * 0.5,
        size: 0.05 + this.rand() * 0.05,
      });
    }
    for (let n = 0; n < (hit.splash?.count ?? 0); n++) {
      const p = this.free();
      if (!p) break;
      const a = this.rand() * Math.PI * 2;
      const sp = 1.2 + this.rand() * 3.2;
      Object.assign(p, {
        live: true,
        kind: 'spark',
        colour: hit.splash!.colour,
        x: hit.x,
        y: hit.y,
        z: 0.8 + this.rand() * 0.6,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        vz: 0.5 + this.rand() * 2.5,
        ageS: 0,
        lifeS: 0.4 + this.rand() * 0.5,
        size: 0.06 + this.rand() * 0.06,
      });
    }
    if (hit.splash) {
      this.scorches.push({ x: hit.x, y: hit.y, r: 0.55, ageS: 0, colour: hit.splash.colour });
      if (this.scorches.length > 12) this.scorches.shift();
    }
    // Only what splashes leaves poison hanging; any other blow raises a haze in its own colour.
    const poison = hit.splash !== undefined;
    for (let n = 0; n < (hit.mist ?? 0); n++) {
      const p = this.free();
      if (!p) break;
      const a = this.rand() * Math.PI * 2;
      const r = this.rand() * 0.5;
      Object.assign(p, {
        live: true,
        kind: 'smoke',
        colour: poison ? (this.rand() < 0.5 ? 0x4fd81c : 0x8bd44a) : shade(hit.colour, this.rand() < 0.5 ? 0.6 : 0.8),
        x: hit.x + Math.cos(a) * r,
        y: hit.y + Math.sin(a) * r,
        z: 0.4 + this.rand() * 0.8,
        vx: (this.rand() - 0.5) * 0.5,
        vy: (this.rand() - 0.5) * 0.5,
        vz: 0.15 + this.rand() * 0.35,
        ageS: 0,
        lifeS: 1.4 + this.rand() * 1.2,
        size: 0.18 + this.rand() * 0.16,
      });
    }
  }

  /** Sparks thrown along the blow (a cone around its direction) and a quick burst ring at chest height. */
  private burst(hit: ImpactBurst): void {
    const base = Math.atan2(hit.dir.y, hit.dir.x);
    for (let n = 0; n < hit.sparks; n++) {
      const p = this.free();
      if (!p) break;
      const a = base + (this.rand() - 0.5) * 1.3;
      const sp = hit.speedMps * (0.45 + this.rand() * 0.55);
      Object.assign(p, {
        live: true,
        kind: 'spark',
        colour: hit.colour,
        x: hit.x,
        y: hit.y,
        z: 0.9 + this.rand() * 0.5,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        vz: (this.rand() - 0.3) * 3,
        ageS: 0,
        lifeS: 0.14 + this.rand() * 0.18,
        size: 0.045 + this.rand() * 0.04,
      });
    }
    this.rings.push({
      colour: hit.colour,
      x: hit.x,
      y: hit.y,
      z: 1.1,
      r0: hit.burstM * 0.2,
      r1: hit.burstM,
      ageS: 0,
      lifeS: 0.16,
    });
    if (hit.embers) this.emitAt(hit.x, hit.y, 1.0, hit.embers, 3, 0.5, 0.11);
    this.jarSmash(hit);
    if (hit.scorchM) {
      this.scorches.push({ x: hit.x, y: hit.y, r: hit.scorchM, ageS: 0 });
      if (this.scorches.length > 12) this.scorches.shift();
    }
    // A bright contact flash at the point of impact (a few frames).
    this.flashes.push({
      x: hit.x,
      y: hit.y,
      z: 1.1,
      r: hit.burstM * 0.75,
      ageS: 0,
      colour: hit.colour,
      lifeS: CONTACT_FLASH_S,
    });
  }

  /**
   * Impact (Magic Attack VFX Standard, stage 4): a bright flash first, then an explosive burst of
   * sparks and element motes spraying outward in every direction, a burst ring, a scorch mark and
   * smoke. Big blasts (ring 2 m or more) also send a ring of fire spreading across the floor and
   * a second shockwave.
   */
  /** A thrown blade biting into the floor: grit and a few sparks kicked up from the point itself, and the mark it leaves. */
  private bladeBites(x: number, y: number, pal: Palette): void {
    for (let n = 0; n < 16; n++) {
      const p = this.free();
      if (!p) break;
      const a = this.rand() * Math.PI * 2;
      const steel = n < 6;
      const sp = (steel ? 3.2 : 1.6) * (0.4 + this.rand() * 0.6);
      Object.assign(p, {
        live: true,
        kind: steel ? 'spark' : 'dust',
        colour: steel ? pal.core : this.rand() < 0.5 ? 0x8d7a62 : 0x5f5142,
        x,
        y,
        z: 0.03,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        vz: 1.2 + this.rand() * (steel ? 2.6 : 1.4),
        ageS: 0,
        lifeS: 0.22 + this.rand() * 0.25,
        size: steel ? 0.03 : 0.05 + this.rand() * 0.04,
        pal,
      });
    }
    this.scorches.push({ x, y, r: 0.16, ageS: 0 });
  }

  private magicImpact(fx: AbilityFx, look: MagicLook): void {
    const im = look.impact!;
    const pal = look.palette;
    const big = im.ringM >= 2;
    if (matterOf(pal) === 'ink') {
      // Something of ink coming to life draws itself: no blow is struck there.
      if (INK_BIRTHS.has(fx.vfx)) return;
      const dir = { x: fx.dirX ?? 1, y: fx.dirY ?? 0 };
      if (fx.vfx === 'masterpiece-awaken') this.inkBlow('wake', fx, dir, fx.radiusM ?? 3);
      else if (look.telegraph === 'ink' && (fx.radiusM ?? 0) >= 2) this.inkBlow('slam', fx, dir, fx.radiusM!);
      else this.inkBlow('hit', fx, dir, im.ringM * 0.6);
      this.emitAt(fx.x, fx.y, 0.8, im.motes, 3, 0.4, 0.07, pal);
      return;
    }
    const z = big ? 0.4 : BOLT_HEIGHT_M;
    this.flashes.push({ x: fx.x, y: fx.y, z, r: im.flashM, ageS: 0, colour: pal.core, lifeS: big ? 0.34 : 0.26, pal });
    for (let n = 0; n < im.sparks; n++) {
      const p = this.free();
      if (!p) break;
      const a = this.rand() * Math.PI * 2;
      const sp = (big ? 9 : 6) * (0.4 + this.rand() * 0.6);
      Object.assign(p, {
        live: true,
        kind: 'spark',
        colour: this.rand() < 0.5 ? pal.core : pal.bright,
        x: fx.x,
        y: fx.y,
        z: z + this.rand() * 0.3,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        vz: 1 + this.rand() * 4,
        ageS: 0,
        lifeS: 0.25 + this.rand() * 0.3,
        size: 0.04 + this.rand() * 0.04,
        pal,
      });
    }
    this.emitAt(fx.x, fx.y, z, im.motes, big ? 5 : 3, big ? 0.8 : 0.5, big ? 0.17 : 0.12, pal);
    if (im.shards || im.splash || im.mist)
      this.jarSmash({
        x: fx.x,
        y: fx.y,
        dir: { x: 1, y: 0 },
        sparks: 0,
        speedMps: 0,
        colour: pal.bright,
        burstM: 0,
        all: true,
        ...(im.shards ? { shards: im.shards } : {}),
        ...(im.splash ? { splash: im.splash } : {}),
        ...(im.mist ? { mist: im.mist } : {}),
      });
    this.rings.push({
      colour: pal.bright,
      pal,
      x: fx.x,
      y: fx.y,
      z: big ? 0 : 1.05,
      r0: im.ringM * 0.15,
      r1: im.ringM,
      ageS: 0,
      lifeS: big ? 0.45 : 0.22,
    });
    if (big) {
      this.rings.push({
        colour: pal.core,
        pal,
        x: fx.x,
        y: fx.y,
        z: 0,
        r0: im.ringM * 0.4,
        r1: im.ringM, // never wider than the blast's own radius: the picture is the hit area
        ageS: -0.07,
        lifeS: 0.55,
      });
      if (im.groundFire !== false) this.flameRings.push({ x: fx.x, y: fx.y, r1: im.ringM, ageS: 0, lifeS: 0.9, pal });
    }
    for (let n = 1; n < (im.rings ?? 1); n++)
      this.rings.push({
        colour: n % 2 === 0 ? pal.core : pal.bright,
        pal,
        x: fx.x,
        y: fx.y,
        z: 0,
        r0: im.ringM * 0.25,
        r1: im.ringM * (1 - 0.1 * n),
        ageS: -0.1 * n,
        lifeS: 0.5,
      });
    if (im.scorchM) {
      const m = matterOf(pal);
      const broken = burns(m) || m === 'stone' || m === 'lightning';
      this.scorches.push({ x: fx.x, y: fx.y, r: im.scorchM, ageS: 0, ...(broken ? { pal } : {}) });
    }
    if (big && (matterOf(pal) === 'fire' || matterOf(pal) === 'stone' || matterOf(pal) === 'crystal'))
      this.hurlRocks(fx, im.ringM, pal);
    if (im.scorchM) {
      if (this.scorches.length > 12) this.scorches.shift();
    }
    for (let n = 0; n < (im.smoke ?? 0); n++) {
      const p = this.free();
      if (!p) break;
      const a = this.rand() * Math.PI * 2;
      const sp = (big ? 1.6 : 0.6) * this.rand();
      Object.assign(p, {
        live: true,
        kind: 'smoke',
        colour: im.smokeColour ?? SMOKE,
        x: fx.x + Math.cos(a) * 0.2,
        y: fx.y + Math.sin(a) * 0.2,
        z: z * 0.6,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        vz: 0.5 + this.rand() * 0.8,
        ageS: -0.08 - this.rand() * 0.12, // smoke follows the flash, it does not come before it
        lifeS: 1 + this.rand() * 0.8,
        size: (big ? 0.28 : 0.16) * (0.7 + this.rand() * 0.6),
        pal,
      });
    }
  }

  /** Lumps of the broken ground (or of crystal) thrown up by a big blast; they fall back down. */
  private hurlRocks(fx: AbilityFx, reachM: number, pal: Palette): void {
    for (let n = 0; n < 16; n++) {
      const p = this.free();
      if (!p) return;
      const a = this.rand() * Math.PI * 2;
      const from = reachM * (0.3 + 0.4 * this.rand());
      const sp = 0.8 + this.rand() * 1.6;
      Object.assign(p, {
        live: true,
        kind: 'rock',
        colour: 0,
        x: fx.x + Math.cos(a) * from,
        y: fx.y + Math.sin(a) * from,
        z: 0.1,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        vz: 3 + this.rand() * 3,
        ageS: 0,
        lifeS: 0.8 + this.rand() * 0.4,
        size: 0.07 + this.rand() * 0.1,
        pal,
      });
    }
  }

  /** One of the Sorcerer's spells lands: its own burst, a few sparks, and its pull or push on the air. */
  private spellImpact(fx: AbilityFx, look: MagicLook, spell: NonNullable<MagicLook['spell']>): void {
    const im = look.impact;
    this.spells.land(spell, fx.x, fx.y, im?.ringM ?? 0.35, look.palette);
    if (im) this.emitAt(fx.x, fx.y, BOLT_HEIGHT_M * 0.8, im.motes, 1.5 + im.ringM, 0.4, 0.07, look.palette);
  }

  /** The bends in the air this frame, for the page filter. */
  get airBends(): SpellFx['airBends'] {
    return this.spells.airBends;
  }

  /** In flight (stage 3): a stream of element motes and sparks pouring off the back of the core. */
  private flightTrail(p: Projectile, look: MagicLook, dtS: number): void {
    const fl = look.flight!;
    const pal = look.palette;
    const n = this.count(fl.trailPerS * dtS);
    for (let i = 0; i < n; i++) {
      const q = this.free();
      if (!q) break;
      const back = 1.5 + this.rand() * 2;
      Object.assign(q, {
        live: true,
        kind: 'ember',
        colour: 0,
        x: p.x - p.dir.x * this.rand() * 0.25,
        y: p.y - p.dir.y * this.rand() * 0.25,
        z: BOLT_HEIGHT_M + (this.rand() - 0.5) * 0.25,
        vx: -p.dir.x * back + (this.rand() - 0.5) * 1.2,
        vy: -p.dir.y * back + (this.rand() - 0.5) * 1.2,
        vz: 0.3 + this.rand() * 1.2,
        ageS: 0,
        lifeS: 0.2 + this.rand() * 0.25,
        size: 0.06 + this.rand() * 0.07,
        pal,
      });
    }
    const sparks = this.count(fl.sparksPerS * dtS);
    for (let i = 0; i < sparks; i++) {
      const q = this.free();
      if (!q) break;
      const a = Math.atan2(-p.dir.y, -p.dir.x) + (this.rand() - 0.5) * 1.4;
      const sp = 2 + this.rand() * 3;
      Object.assign(q, {
        live: true,
        kind: 'spark',
        colour: pal.core,
        x: p.x,
        y: p.y,
        z: BOLT_HEIGHT_M,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        vz: (this.rand() - 0.2) * 2,
        ageS: 0,
        lifeS: 0.15 + this.rand() * 0.15,
        size: 0.03 + this.rand() * 0.02,
        pal,
      });
    }
  }

  /** Charging (stages 1-2): motes drawn in from the air to the hand, and around the body for body charges. */
  private chargeParticles(c: ChargeFx, dtS: number): void {
    const ch = c.look.charge!;
    const pal = c.look.palette;
    const n = this.count(ch.motesPerS * dtS * (0.5 + c.progress));
    for (let i = 0; i < n; i++) {
      const q = this.free();
      if (!q) break;
      // Half the motes gather on the hand; body charges send the rest to points along the body.
      const toBody = c.body && this.rand() < 0.5;
      const tx = toBody ? c.x : c.hand.x;
      const ty = toBody ? c.y : c.hand.y;
      const tz = toBody ? 0.2 + this.rand() * 1.4 : c.hand.z;
      const a = this.rand() * Math.PI * 2;
      const rr = ch.gatherRadiusM * (0.6 + this.rand() * 0.4);
      const sz = (this.rand() - 0.3) * rr * 0.8;
      const life = 0.3 + this.rand() * 0.2;
      const sx = tx + Math.cos(a) * rr;
      const sy = ty + Math.sin(a) * rr;
      const s0 = Math.max(0.05, tz + sz);
      Object.assign(q, {
        live: true,
        kind: 'gather',
        colour: 0,
        x: sx,
        y: sy,
        z: s0,
        vx: (tx - sx) / life,
        vy: (ty - sy) / life,
        vz: (tz - s0) / life,
        ageS: 0,
        lifeS: life,
        size: 0.05 + this.rand() * 0.05,
        pal,
      });
    }
  }

  /** A beam (stage 3 for beams): fire flowing along it, sparks spitting from the end. */
  private beamParticles(b: Beam, dtS: number): void {
    const spell = b.def.look?.spell;
    if (spell) {
      // Arcane Rift tears small rings open where its beam ends; the rest of it is drawn, not sprayed.
      if (this.count(9 * dtS) > 0) this.spells.land(spell, b.to.x, b.to.y, 0.4, b.def.look!.palette);
      return;
    }
    const pal = b.def.look?.palette ?? FIRE;
    const len = Math.hypot(b.to.x - b.from.x, b.to.y - b.from.y);
    const rate = b.def.look?.flight?.trailPerS ?? 120;
    const n = this.count(rate * dtS);
    for (let i = 0; i < n; i++) {
      const q = this.free();
      if (!q) break;
      const u = this.rand();
      const sp = 6 + this.rand() * 5;
      Object.assign(q, {
        live: true,
        kind: 'ember',
        colour: 0,
        x: b.from.x + (b.to.x - b.from.x) * u + (this.rand() - 0.5) * 0.2,
        y: b.from.y + (b.to.y - b.from.y) * u + (this.rand() - 0.5) * 0.2,
        z: BEAM_HEIGHT_M + (this.rand() - 0.5) * 0.25,
        vx: b.dir.x * sp,
        vy: b.dir.y * sp,
        vz: 0.4 + this.rand(),
        ageS: 0,
        lifeS: Math.min(0.3, (len * (1 - u)) / sp + 0.05),
        size: 0.06 + this.rand() * 0.07,
        pal,
      });
    }
    const sparks = this.count((b.def.look?.flight?.sparksPerS ?? 40) * dtS);
    for (let i = 0; i < sparks; i++) {
      const q = this.free();
      if (!q) break;
      const a = Math.atan2(b.dir.y, b.dir.x) + Math.PI + (this.rand() - 0.5) * 2.4;
      const sp = 2 + this.rand() * 4;
      Object.assign(q, {
        live: true,
        kind: 'spark',
        colour: pal.core,
        x: b.to.x,
        y: b.to.y,
        z: BEAM_HEIGHT_M,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        vz: 1 + this.rand() * 3,
        ageS: 0,
        lifeS: 0.18 + this.rand() * 0.2,
        size: 0.03 + this.rand() * 0.03,
        pal,
      });
    }
  }

  /** How many particles a rate gives this frame, carrying the fraction to the next frame. */
  private count(expected: number): number {
    this.carry += expected;
    const n = Math.floor(this.carry);
    this.carry -= n;
    return n;
  }

  /** Dust motes leave the body and drift up and away on a light breeze, fading as they go. */
  private dustFrom(d: DustSource): void {
    if (d.embers && d.points.length > 0) {
      for (let e = 0; e < d.embers; e++) {
        const at = d.points[Math.floor(this.rand() * d.points.length)]!;
        this.emitAt(at.x, at.y, at.z, 1, 0.6, 0.6, 0.06);
      }
    }
    for (let n = 0; n < d.count && d.points.length > 0; n++) {
      const p = this.free();
      if (!p) break;
      const at = d.points[Math.floor(this.rand() * d.points.length)]!;
      Object.assign(p, {
        live: true,
        kind: 'dust',
        colour:
          d.colours && d.colours.length > 0 && (d.onlyColours || this.rand() < 0.6)
            ? d.colours[Math.floor(this.rand() * d.colours.length)]!
            : this.rand() < 0.65
              ? d.colour
              : 0xd9d4c7,
        x: at.x + (this.rand() - 0.5) * 0.12,
        y: at.y + (this.rand() - 0.5) * 0.08,
        z: at.z,
        vx: 0.25 + this.rand() * 0.6,
        vy: (this.rand() - 0.5) * 0.25,
        vz: 0.3 + this.rand() * 0.9,
        ageS: 0,
        lifeS: 0.9 + this.rand() * 0.8,
        size: 0.03 + this.rand() * 0.045,
      });
    }
  }

  /**
   * A knife going in: a short fan of dark-crimson sparks thrown out the far side along the stab (no blood drops: owner spec 11.1, 30/11/2026). Each stab of a combo sprays at its own
   * angle so the three read as separate wounds.
   */
  private bloodSpray(fx: AbilityFx, pal: Palette): void {
    const dir = Math.atan2(fx.dirY ?? 0, fx.dirX ?? 1);
    const skew = [0, 0.45, -0.45][((fx.stab ?? 1) - 1) % 3]!;
    for (let n = 0; n < 8; n++) {
      const p = this.free();
      if (!p) return;
      const a = dir + skew + (this.rand() - 0.5) * 0.9;
      const sp = 2.5 + this.rand() * 4.5;
      Object.assign(p, {
        live: true,
        kind: 'spark',
        colour: this.rand() < 0.6 ? 0x9a3a4a : 0x6a2432, // dark-crimson slash sparks, not blood (spec 11.1)
        x: fx.x,
        y: fx.y,
        z: 1.0 + this.rand() * 0.3,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        vz: 0.2 + this.rand() * 1.0,
        ageS: 0,
        lifeS: 0.18 + this.rand() * 0.15,
        size: 0.03 + this.rand() * 0.03,
        pal,
      });
    }
  }

  /** Where the search for a dead particle resumes: a scan from the start each time grew with every live particle (eight fighters casting at once). */
  private freeAt = 0;

  /** Particles asked for so far, so Low can drop two of every three. */
  private asked = 0;

  private free(): Particle | undefined {
    if (graphicsDetail().particles === 'low' && ++this.asked % 3 !== 0) return undefined;
    const n = this.particles.length;
    for (let k = 0; k < n; k++) {
      const i = (this.freeAt + k) % n;
      const q = this.particles[i]!;
      if (!q.live) {
        this.freeAt = (i + 1) % n;
        return q;
      }
    }
    return undefined;
  }

  /** Spawn embers that rise, spread and fade. */
  private emitAt(
    x: number,
    y: number,
    z: number,
    count: number,
    spread: number,
    lifeS: number,
    size: number,
    pal: Palette = FIRE,
  ): void {
    for (let n = 0; n < count; n++) {
      const p = this.free();
      if (!p) return;
      const a = this.rand() * Math.PI * 2;
      const s = spread * (0.3 + this.rand() * 0.7);
      // Fields set in place: the commonest emitter runs for every flame and glow of eight fighters, so no throwaway object per particle.
      p.live = true;
      p.kind = 'ember';
      p.colour = 0;
      p.x = x;
      p.y = y;
      p.z = z;
      p.vx = Math.cos(a) * s;
      p.vy = Math.sin(a) * s;
      p.vz = 1 + this.rand() * 2.5;
      p.ageS = 0;
      p.lifeS = lifeS * (0.6 + this.rand() * 0.8);
      p.size = size * (0.6 + this.rand() * 0.8);
      p.pal = pal;
    }
  }

  private stepParticles(dtS: number): void {
    for (let i = this.inkMarks.length - 1; i >= 0; i--) {
      const m = this.inkMarks[i]!;
      m.ageS += dtS;
      if (m.ageS >= INK_MARK_S[m.kind]) this.inkMarks.splice(i, 1);
    }
    for (const p of this.particles) {
      if (!p.live) continue;
      p.ageS += dtS;
      if (p.ageS >= p.lifeS) {
        p.live = false;
        continue;
      }
      if (p.ageS < 0) continue; // delayed (smoke after a flash)
      if (p.kind === 'gather') {
        // Straight in to the hand, speeding up as it arrives.
        p.x += p.vx * dtS;
        p.y += p.vy * dtS;
        p.z += p.vz * dtS;
        continue;
      }
      if (p.kind === 'smoke') {
        p.x += p.vx * dtS;
        p.y += p.vy * dtS;
        p.z += p.vz * dtS;
        p.vx *= 0.94;
        p.vy *= 0.94;
        continue;
      }
      p.x += p.vx * dtS;
      p.y += p.vy * dtS;
      p.z = Math.max(0, p.z + p.vz * dtS);
      if (p.kind === 'rock') p.vz -= 9 * dtS;
      else if (p.kind === 'spark') {
        p.vz -= 9 * dtS; // sparks arc down
        p.vx *= 0.88;
        p.vy *= 0.88;
      } else if (p.kind === 'dust') {
        p.vx *= 0.99;
        p.vy *= 0.99;
      } else {
        p.vx *= 0.92;
        p.vy *= 0.92;
      }
    }
    for (let i = this.cocoons.length - 1; i >= 0; i--) {
      const c = this.cocoons[i]!;
      c.ageS += dtS;
      if (c.ageS >= GUST_COCOON_LIFE_S) this.cocoons.splice(i, 1);
    }
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i]!;
      r.ageS += dtS;
      if (r.ageS >= r.lifeS) this.rings.splice(i, 1);
    }
    for (let i = this.shellWakes.length - 1; i >= 0; i--) {
      const w = this.shellWakes[i]!;
      w.ageS += dtS;
      if (w.ageS >= WAKE_S) this.shellWakes.splice(i, 1);
    }
    for (let i = this.lasers.length - 1; i >= 0; i--) {
      const l = this.lasers[i]!;
      l.ageS += dtS;
      if (l.ageS >= LASER_TRAIL_S) this.lasers.splice(i, 1);
    }
    for (let i = this.flashes.length - 1; i >= 0; i--) {
      const fl = this.flashes[i]!;
      fl.ageS += dtS;
      if (fl.ageS >= fl.lifeS) this.flashes.splice(i, 1);
    }
    for (let i = this.flameRings.length - 1; i >= 0; i--) {
      const fr = this.flameRings[i]!;
      fr.ageS += dtS;
      if (fr.ageS >= fr.lifeS) this.flameRings.splice(i, 1);
    }
    for (let i = this.scorches.length - 1; i >= 0; i--) {
      const s = this.scorches[i]!;
      s.ageS += dtS;
      if (s.ageS >= SCORCH_LIFE_S) this.scorches.splice(i, 1);
    }
  }

  private draw(input: AbilityVfxInput, dtS: number): void {
    // `f` draws flat on the floor in world metres (the floor layer projects it);
    // `g` draws in the air at projected points (P), heights straight up the screen.
    const f = this.floor.clear();
    const g = this.air.clear();
    const t = this.timeS;
    const { vol, pool, rear } = this;
    this.sortedUsed = 0;
    vol.begin(t);
    pool.begin(t);
    rear.begin(t);
    const P = iso;

    for (const s of this.scorches) {
      if (s.pal) {
        drawBroken(pool, s.x, s.y, s.r, s.pal, s.ageS, SCORCH_LIFE_S);
        continue;
      }
      const a = 0.32 * (1 - s.ageS / SCORCH_LIFE_S);
      f.circle(s.x, s.y, s.r).fill({ color: s.colour ?? 0x15100c, alpha: s.colour === undefined ? a : a * 1.3 });
    }

    // Death Eruption: spikes and hands up out of a violet-black stain, then back down.
    for (let i = this.spikes.length - 1; i >= 0; i--) {
      const s = this.spikes[i]!;
      s.ageS += dtS;
      if (s.ageS > 1.1) {
        this.spikes.splice(i, 1);
        continue;
      }
      if (s.ageS < 0) continue;
      const rise = s.ageS < 0.12 ? s.ageS / 0.12 : s.ageS < 0.6 ? 1 : 1 - (s.ageS - 0.6) / 0.5;
      f.circle(s.x, s.y, 0.22).fill({ color: 0x1a0d26, alpha: 0.45 * Math.min(1, rise + 0.3) });
      const base = P(s.x, s.y, 0);
      const h = s.h * rise;
      if (h < 0.02) continue;
      if (!s.hand) {
        const tip = { x: base.x + s.lean * h, y: base.y - h };
        g.poly([base.x - 0.06, base.y, tip.x, tip.y, base.x + 0.06, base.y]).fill(0x2a241c);
        g.poly([base.x - 0.04, base.y, tip.x, tip.y + 0.02, base.x + 0.035, base.y]).fill(0xe6dfcf);
      } else {
        // A skeletal hand clawing up: a forearm bone and three curled fingers.
        const wrist = { x: base.x + s.lean * h * 0.6, y: base.y - h * 0.8 };
        g.moveTo(base.x, base.y).lineTo(wrist.x, wrist.y).stroke({ width: 0.05, color: 0xe6dfcf, cap: 'round' });
        for (const k of [-1, 0, 1]) {
          g.moveTo(wrist.x, wrist.y)
            .lineTo(wrist.x + k * 0.07, wrist.y - 0.12)
            .lineTo(wrist.x + k * 0.1 + 0.03, wrist.y - 0.18)
            .stroke({ width: 0.025, color: 0xe6dfcf, cap: 'round', join: 'round' });
        }
      }
    }

    // Prismor's crystals: what an eruption threw up, and what his slide left standing along its path, raked the way he went.
    for (let i = this.crystals.length - 1; i >= 0; i--) {
      const c = this.crystals[i]!;
      c.ageS += dtS;
      if (c.ageS >= c.lifeS) this.crystals.splice(i, 1);
      else drawCrystalClump(f, this.mineLayer(c, g), c);
    }
    const trail = input.slideTrail ?? [];
    trail.forEach((m, i) => {
      const near = (o?: (typeof trail)[number]) => o?.casterId === m.casterId && Math.hypot(o.x - m.x, o.y - m.y) < 1;
      const [next, last] = [trail[i + 1], trail[i - 1]];
      const [a, b] = near(next) ? [m, next!] : near(last) ? [last!, m] : [m, m];
      const l = Math.hypot(b.x - a.x, b.y - a.y);
      if (l < 1e-3) return;
      this.slid = { x: (b.x - a.x) / l, y: (b.y - a.y) / l };
      const c = slideClump(m, this.slid);
      drawCrystalClump(f, this.mineLayer(m, g), c);
      pool.light(m.x, m.y, 0.7, { deep: 0x2a1f86, hot: 0x4aa8ff, core: 0xe9e2ff }, 0.35 * sparRise(m.ageS, m.lifeS));
    });

    // Ultimate aiming: the maximum-range ring, a dotted arc to the spot and the landing zone.
    if (input.aim) {
      const a = input.aim;
      const pulse = 0.6 + 0.4 * Math.sin(t * 9);
      if (a.maxRangeM > 0)
        f.circle(a.from.x, a.from.y, a.maxRangeM).stroke({ width: 0.05, color: 0xffd23f, alpha: 0.35 });
      const n = a.straight ? 16 : 12;
      for (let i = 1; i < n; i++) {
        const k = i / n;
        const q = P(
          a.from.x + (a.to.x - a.from.x) * k,
          a.from.y + (a.to.y - a.from.y) * k,
          a.straight ? 0.7 : Math.sin(Math.PI * k) * 1.4, // a hook flies straight and low, a leap in an arc
        );
        g.circle(q.x, q.y, 0.06).fill({ color: FIRE.bright, alpha: 0.85 });
      }
      f.circle(a.to.x, a.to.y, a.radiusM).fill({ color: FIRE.hot, alpha: 0.15 + 0.1 * pulse });
      f.circle(a.to.x, a.to.y, a.radiusM).stroke({ width: 0.08, color: 0xffd23f, alpha: 0.9 });
      f.circle(a.to.x, a.to.y, 0.35).fill({ color: 0xffffff, alpha: 0.7 * pulse });
    }

    // Telegraphs (REQ-ABL-6): a clear ring where it will land, filling as the moment approaches.
    // Hailing Light: each bolt's own small impact circle on the floor (exactly the circle that hurts) and the light falling into it.
    for (const b of input.hails ?? []) {
      const u = Math.min(1, b.ageS / b.fallS);
      const pal = b.def.look?.palette ?? FIRE;
      f.circle(b.x, b.y, b.impactRadiusM).fill({ color: pal.deep, alpha: 0.12 + 0.22 * u });
      f.circle(b.x, b.y, b.impactRadiusM).stroke({ width: 0.05, color: pal.hot, alpha: 0.35 + 0.5 * u });
      const top = iso(b.x, b.y, HAIL_SKY_M * (1 - u * u));
      const tail = iso(b.x, b.y, HAIL_SKY_M * (1 - u * u) + 2.2);
      const foot = iso(b.x, b.y, 0);
      pool.light(b.x, b.y, b.impactRadiusM * 1.6, pal, 0.5 * u);
      vol.tube(tail.x, tail.y, top.x, top.y + 0.2, 0.17, pal, 0.95, b.x, VOLUME.spark);
      this.core(top.x, top.y, 0.13 + 0.06 * u, pal, t);
      if (u > 0.6) g.moveTo(top.x, top.y).lineTo(foot.x, foot.y).stroke({ width: 0.03, color: pal.core, alpha: 0.4 });
    }
    for (const ln of input.lanes ?? []) {
      const dx = ln.toX - ln.x;
      const dy = ln.toY - ln.y;
      const len = Math.hypot(dx, dy) || 1;
      const ux = dx / len;
      const uy = dy / len;
      const hw = ln.widthM / 2;
      const nx = -uy * hw;
      const ny = ux * hw;
      const pulse = 0.7 + 0.3 * Math.sin(t * 24);
      // The whole lane in a faint acid green, a brighter strip filling out from the crouch, and a chevron at the landing end.
      f.poly([ln.x + nx, ln.y + ny, ln.toX + nx, ln.toY + ny, ln.toX - nx, ln.toY - ny, ln.x - nx, ln.y - ny]).fill({
        color: 0x5f7a2c,
        alpha: 0.16 + 0.1 * ln.k,
      });
      const fx = ln.x + dx * ln.k;
      const fy = ln.y + dy * ln.k;
      f.poly([ln.x + nx, ln.y + ny, fx + nx, fy + ny, fx - nx, fy - ny, ln.x - nx, ln.y - ny]).fill({
        color: 0xa9cf4a,
        alpha: 0.35 * pulse,
      });
      f.moveTo(ln.x + nx, ln.y + ny)
        .lineTo(ln.toX + nx, ln.toY + ny)
        .stroke({ width: 0.05, color: 0xa9cf4a, alpha: 0.8 * pulse });
      f.moveTo(ln.x - nx, ln.y - ny)
        .lineTo(ln.toX - nx, ln.toY - ny)
        .stroke({ width: 0.05, color: 0xa9cf4a, alpha: 0.8 * pulse });
      const tipX = ln.toX + ux * 0.5;
      const tipY = ln.toY + uy * 0.5;
      f.poly([ln.toX + nx * 1.6, ln.toY + ny * 1.6, tipX, tipY, ln.toX - nx * 1.6, ln.toY - ny * 1.6]).fill({
        color: 0xeeffb0,
        alpha: 0.5 + 0.4 * ln.k,
      });
    }
    for (const tg of input.telegraphs) {
      const k = Math.min(1, tg.ageS / tg.durationS);
      const pulse = 0.75 + 0.25 * Math.sin(t * 22);
      // The ring takes its element's colour for wind dives; everything else keeps the warning orange.
      const tp = tg.def.look?.airBody === 'wind' || tg.def.look?.telegraph ? tg.def.look.palette : FIRE;
      if (tg.def.vfx === 'launcher-rocket') {
        this.drawRocket(f, g, tg, input, k, t);
        continue;
      }
      if (tg.def.vfx === 'raja-paya') continue; // its roots stand among the fighters: drawn below
      if (tg.def.look?.telegraph === 'jade') continue; // drawn with the seals below
      if (tg.def.look?.telegraph === 'ink') {
        drawInkWarning(f, tg.x, tg.y, tg.radiusM, k);
        continue;
      }
      if (tg.def.look?.telegraph === 'crystal') {
        // Prismor's ground warning: a pale crystal ring on the floor, shard marks growing from the middle as the moment nears.
        f.circle(tg.x, tg.y, tg.radiusM).fill({ color: tp.deep, alpha: 0.18 + 0.12 * k });
        f.circle(tg.x, tg.y, tg.radiusM * k).fill({ color: tp.hot, alpha: 0.2 });
        f.circle(tg.x, tg.y, tg.radiusM).stroke({ width: 0.07, color: tp.bright, alpha: pulse });
        for (let i = 0; i < 9; i++) {
          const a0 = (i / 9) * Math.PI * 2 + 0.4;
          const r0 = tg.radiusM * (0.25 + 0.6 * ((i * 0.37) % 1));
          const len = 0.18 + 0.4 * k * (0.5 + ((i * 0.53) % 1));
          const x0 = tg.x + Math.cos(a0) * r0;
          const y0 = tg.y + Math.sin(a0) * r0;
          f.poly([x0 - 0.05, y0, x0, y0 - len * ISO_T * 2, x0 + 0.05, y0]).fill({
            color: tp.core,
            alpha: 0.35 + 0.5 * k,
          });
        }
        continue;
      }
      if (tg.def.look?.telegraph === 'compress') {
        // Mind Crush: the ring closes in on the target, brightening as it squeezes.
        const r = tg.radiusM * (1 - 0.8 * k);
        f.circle(tg.x, tg.y, tg.radiusM).stroke({ width: 0.03, color: tp.hot, alpha: 0.3 });
        f.circle(tg.x, tg.y, r).fill({ color: tp.deep, alpha: 0.12 + 0.2 * k });
        f.circle(tg.x, tg.y, r).stroke({ width: 0.07 + 0.05 * k, color: tp.bright, alpha: pulse });
        for (let i = 0; i < 6; i++) {
          const a0 = t * 2 + (i * Math.PI) / 3;
          f.moveTo(tg.x + Math.cos(a0) * r * 1.1, tg.y + Math.sin(a0) * r * 1.1)
            .lineTo(tg.x + Math.cos(a0) * r * 0.7, tg.y + Math.sin(a0) * r * 0.7)
            .stroke({ width: 0.04, color: tp.core, alpha: 0.7 });
        }
        continue;
      }
      if (tg.def.look?.telegraph === 'rings') {
        // Reson: the limit ring, and sound rings drawn in toward him again and again as the charge builds.
        f.circle(tg.x, tg.y, tg.radiusM).stroke({ width: 0.04, color: tp.hot, alpha: 0.35 + 0.3 * k });
        for (let i = 0; i < 3; i++) {
          const ph = (t * (1.2 + k * 2) + i / 3) % 1;
          f.circle(tg.x, tg.y, tg.radiusM * (1 - ph)).stroke({
            width: 0.05,
            color: tp.bright,
            alpha: (0.25 + 0.5 * k) * (1 - ph * 0.5),
          });
        }
        f.circle(tg.x, tg.y, tg.radiusM * 0.12 * (1 + k)).fill({ color: tp.core, alpha: 0.5 + 0.4 * k });
        continue;
      }
      f.circle(tg.x, tg.y, tg.radiusM).fill({ color: tp.deep, alpha: 0.14 });
      f.circle(tg.x, tg.y, tg.radiusM * k).fill({ color: tp.hot, alpha: 0.22 });
      f.circle(tg.x, tg.y, tg.radiusM).stroke({ width: 0.07, color: tp.bright, alpha: pulse });
      if (tg.def.look?.telegraph === 'debris') {
        // Mindstorm: objects drift up out of the floor and orbit inside the ring before they are flung.
        for (let i = 0; i < 14; i++) {
          const ang = t * (0.8 + (i % 3) * 0.2) + i * 1.7;
          const rad = tg.radiusM * (0.35 + 0.55 * ((i * 0.37) % 1));
          const rise = Math.min(1, k * 1.6) * (0.6 + 1.6 * ((i * 0.53) % 1));
          const c = iso(tg.x + Math.cos(ang) * rad, tg.y + Math.sin(ang) * rad, rise);
          const sz = 0.12 + 0.08 * ((i * 0.29) % 1);
          vol.add(
            VOLUME.rock,
            c.x,
            c.y,
            sz,
            sz,
            { deep: 0x1d1a26, hot: 0x59516e, core: tp.bright },
            1,
            i * 0.17,
            0,
            t * 2 + i,
          );
        }
      }
    }

    // Death Mark (owner, 20/11/2026): a red sigil, a ringed eye with a blade through it, turning slowly over the
    // marked enemy's head while Shroud stalks, and a hard flickering pulse once the mark is charged.
    for (const m of input.marks ?? []) {
      const ready = m.phase === 'ready';
      const pulse = ready ? 0.65 + 0.35 * Math.sin(t * 16) : 0.8 + 0.15 * Math.sin(t * 4);
      const appear = Math.min(1, m.ageS / 0.25);
      const c = P(m.x, m.y, 2.35 + 0.06 * Math.sin(t * 3));
      const r = 0.3 * appear * (ready ? 1.12 : 1);
      const spin = t * (ready ? 2.2 : 0.7);
      g.circle(c.x, c.y, r * 1.35).fill({ color: 0xa30d16, alpha: 0.18 * pulse });
      g.circle(c.x, c.y, r).stroke({ width: 0.035, color: 0xe5242e, alpha: pulse });
      g.circle(c.x, c.y, r * 0.62).stroke({ width: 0.022, color: 0xff9a9a, alpha: 0.8 * pulse });
      for (let i = 0; i < 3; i++) {
        const a = spin + (i * Math.PI * 2) / 3;
        g.moveTo(c.x + Math.cos(a) * r * 1.15, c.y + Math.sin(a) * r * 1.15)
          .lineTo(c.x - Math.cos(a) * r * 1.15, c.y - Math.sin(a) * r * 1.15)
          .stroke({ width: 0.03, color: 0xe5242e, alpha: pulse, cap: 'round' });
      }
      g.circle(c.x, c.y, r * 0.18).fill({ color: 0xff3a3a, alpha: pulse });
      f.circle(m.x, m.y, 0.55 * appear).stroke({ width: 0.05, color: 0xe5242e, alpha: 0.55 * pulse });
    }

    // Toxic clouds: a pool of green on the floor that thins as it fades, and a ring while a trap is arming.
    for (const c of input.clouds ?? []) {
      const pal = c.def.look?.palette ?? FIRE;
      if (c.mine) {
        this.landmine(f, g, c, t);
        continue;
      }
      const life = Math.min(1, (1 - c.ageS / c.lifeS) * 3);
      if (c.fog) {
        // A thick bank of poison fog: a wide green pool with a drifting, pulsing edge.
        const rise = Math.min(1, c.ageS / 0.8);
        const rad = c.radiusM * rise;
        if (c.def.look?.field === 'clock') {
          drawTimeField(f, g, P, c, rad, pal, life, t);
          continue;
        }
        this.billows(c.x, c.y, rad, pal, 0.8 * life, 1.5, t);
        f.circle(c.x, c.y, rad * (0.97 + 0.03 * Math.sin(t * 2.2))).stroke({
          width: 0.12,
          color: pal.bright,
          alpha: 0.4 * life,
        });
        continue;
      }
      const swell = Math.min(1, c.ageS / 0.35);
      this.billows(c.x, c.y, c.radiusM * swell, pal, 0.75 * life, 0.35, t);
      if (c.ageS < c.armS) f.circle(c.x, c.y, c.radiusM).stroke({ width: 0.06, color: pal.bright, alpha: 0.6 });
    }

    // Telekinetic Toss: a purple psychic glow on the floor beneath the object as it rises, with rings pulsing out and motes lifting off it.
    for (const lv of input.levitations ?? []) {
      const pal = lv.palette;
      const pulse = 0.6 + 0.4 * Math.sin(t * 14);
      const r = lv.radiusM * (1.1 + 0.5 * lv.k);
      pool.light(lv.x, lv.y, r * 2, pal, 0.6 + 0.3 * pulse);
      pool.add(VOLUME.gas, lv.x, lv.y, r * 1.2, r * 1.2, pal, 0.5 + 0.2 * lv.k, 0.3);
      for (let i = 0; i < 2; i++) {
        const ph = (t * 1.6 + i * 0.5) % 1;
        f.circle(lv.x, lv.y, r * (0.5 + ph)).stroke({ width: 0.04, color: pal.core, alpha: 0.7 * (1 - ph) });
      }
      for (let i = 0; i < 6; i++) {
        const ang = i * 1.05 + t * 1.3;
        const rise = ((t * 0.9 + i / 6) % 1) * (lv.heightM + 0.4);
        const q = P(lv.x + Math.cos(ang) * r * 0.8, lv.y + Math.sin(ang) * r * 0.8, rise);
        vol.add(VOLUME.orb, q.x, q.y, 0.06, 0.06, pal, 0.9 * (1 - rise / (lv.heightM + 0.5)), i * 0.2);
      }
    }

    // Soul Drain: small particles of life are pulled out of the victim and curve back to the drainer, one after another, each
    // arriving with a faint red pulse where it is taken in.
    for (const dr of input.drains ?? []) {
      const pal = dr.palette;
      for (let i = 0; i < dr.count; i++) {
        const u = (dr.ageS - i * 0.045) / 0.75;
        if (u <= 0 || u >= 1) continue;
        const e = u * u * (3 - 2 * u);
        // A quadratic curve rising and bowing aside, each particle on its own arc; it quickens toward the drainer.
        const side = (((i * 0.618) % 1) - 0.5) * 1.4;
        const mx = (dr.from.x + dr.to.x) / 2;
        const my = (dr.from.y + dr.to.y) / 2;
        const dx = dr.to.x - dr.from.x;
        const dy = dr.to.y - dr.from.y;
        const len = Math.hypot(dx, dy) || 1;
        const cx = mx - (dy / len) * side;
        const cy = my + (dx / len) * side;
        const cz = Math.max(dr.from.z, dr.to.z) + 0.5 + ((i * 0.37) % 1) * 0.5;
        const bez = (a: number, b: number, c: number): number =>
          (1 - e) * (1 - e) * a + 2 * (1 - e) * e * b + e * e * c;
        const q = P(bez(dr.from.x, cx, dr.to.x), bez(dr.from.y, cy, dr.to.y), bez(dr.from.z, cz, dr.to.z));
        const sz = 0.065 * (1 - 0.4 * e);
        // Red where it leaves the victim, turning violet on the way to the drainer, and a purple healing pulse when it arrives.
        const mixc = (c0: number, c1: number, k: number): number => {
          const r = Math.round(((c0 >> 16) & 255) * (1 - k) + ((c1 >> 16) & 255) * k);
          const gg = Math.round(((c0 >> 8) & 255) * (1 - k) + ((c1 >> 8) & 255) * k);
          const bb = Math.round((c0 & 255) * (1 - k) + (c1 & 255) * k);
          return (r << 16) | (gg << 8) | bb;
        };
        const col = mixc(0xff2a2a, pal.bright, Math.min(1, e * 1.4));
        const core = mixc(0xff8a8a, pal.core, Math.min(1, e * 1.4));
        vol.light(q.x, q.y, sz * 4, tonesOf(col), 0.5 * (1 - e * 0.5));
        vol.add(VOLUME.orb, q.x, q.y, sz * 1.25, sz * 1.25, { deep: tonesOf(col).deep, hot: col, core }, 1, i * 0.19);
        // A short fading tail behind it.
        const e2 = Math.max(0, e - 0.035);
        const t0 = P(
          bez2(dr.from.x, cx, dr.to.x, e2),
          bez2(dr.from.y, cy, dr.to.y, e2),
          bez2(dr.from.z, cz, dr.to.z, e2),
        );
        g.moveTo(t0.x, t0.y)
          .lineTo(q.x, q.y)
          .stroke({ width: sz * 1.3, color: col, alpha: 0.4, cap: 'round' });
        if (u > 0.9) {
          const p2 = P(dr.to.x, dr.to.y, dr.to.z);
          const k = (u - 0.9) / 0.1;
          vol.light(p2.x, p2.y, 0.25 + 0.35 * k, pal, 0.8 * (1 - k));
        }
      }
    }

    // Vibration Punch: rippling air held at the fist. Waves of distortion roll away from the knuckles through a cone that widens with
    // distance, with a quivering shimmer around the fist itself; it only ever exists as part of the arm's own movement.
    for (const fd of input.fields ?? []) {
      const pal = fd.palette;
      const len = Math.max(0.05, fd.lengthM * fd.extend);
      const px = -fd.dirY;
      const py = fd.dirX;
      const at = (d: number, s: number, lift = 0): { x: number; y: number } =>
        P(
          fd.fist.x + fd.dirX * d + px * s * (fd.widthM * (0.25 + 0.75 * Math.min(1, d / Math.max(0.3, fd.lengthM)))),
          fd.fist.y + fd.dirY * d + py * s * (fd.widthM * (0.25 + 0.75 * Math.min(1, d / Math.max(0.3, fd.lengthM)))),
          fd.fist.z + lift,
        );
      if (fd.extend > 0.02) {
        // The body of the field: a faint, shimmering cone from the knuckles to the far edge.
        const cone = [at(0, -1), at(len, -1), at(len, 1), at(0, 1)];
        g.poly(cone.flatMap((q) => [q.x, q.y])).fill({ color: pal.hot, alpha: 0.2 * fd.alpha });
        g.poly(cone.flatMap((q) => [q.x, q.y])).stroke({ width: 0.035, color: pal.bright, alpha: 0.55 * fd.alpha });
        // Wave fronts rolling outward, each a wobbling arc; a pale echo is drawn a hair off it, like air bending light.
        const fronts = 6;
        for (let i = 0; i < fronts; i++) {
          const ph = (t * 3.2 + i / fronts) % 1;
          const d = len * ph;
          const a = fd.alpha * (1 - ph) * (0.35 + 0.65 * fd.extend);
          const pts: { x: number; y: number }[] = [];
          const echo: { x: number; y: number }[] = [];
          for (let k = 0; k <= 10; k++) {
            const s = -1 + (k / 10) * 2;
            const wob = Math.sin(t * 38 + k * 1.7 + i * 2.1) * 0.035;
            pts.push(at(d, s, wob));
            echo.push(at(d + 0.05, s, -wob * 0.8));
          }
          g.poly(pts.flatMap((q) => [q.x, q.y])).stroke({
            width: 0.085,
            color: pal.bright,
            alpha: Math.min(1, a * 1.3),
          });
          g.poly(echo.flatMap((q) => [q.x, q.y])).stroke({ width: 0.04, color: pal.core, alpha: Math.min(1, a) });
        }
        // Sound lines streaming along the punch.
        for (let i = 0; i < 4; i++) {
          const s = -0.7 + i * 0.47;
          const a0 = at(len * 0.1, s);
          const a1 = at(len * (0.55 + 0.4 * ((t * 2 + i * 0.31) % 1)), s, Math.sin(t * 45 + i) * 0.03);
          g.moveTo(a0.x, a0.y)
            .lineTo(a1.x, a1.y)
            .stroke({ width: 0.02, color: pal.core, alpha: 0.35 * fd.alpha, cap: 'round' });
        }
      }
      // The fist itself: a shaking halo of tight rings (stronger the longer the wind-up has built), and a bright core.
      const c = P(fd.fist.x, fd.fist.y, fd.fist.z);
      const quiver = Math.sin(t * 60) * 0.012 * (0.4 + fd.charge);
      for (let i = 0; i < 3; i++) {
        const ph = (t * 5 + i / 3) % 1;
        const r = (0.1 + 0.2 * fd.charge + 0.16 * ph) * (1 + 0.5 * fd.extend);
        g.ellipse(c.x + quiver, c.y, r, r * 0.95).stroke({
          width: 0.03,
          color: pal.bright,
          alpha: (1 - ph) * 0.8 * fd.alpha,
        });
      }
      g.circle(c.x - quiver, c.y, 0.05 + 0.07 * fd.charge).fill({
        color: pal.core,
        alpha: (0.45 + 0.4 * fd.charge) * fd.alpha,
      });
    }

    // Perfect Parry: a thin ring round him that closes as the window runs out, with a bright flash of crossed steel.
    for (const pr of input.parries ?? []) {
      const pal = pr.palette ?? FIRE;
      const pulse = 0.6 + 0.4 * Math.sin(t * 24);
      f.circle(pr.x, pr.y, 0.5 + 0.5 * pr.k).stroke({ width: 0.04, color: pal.bright, alpha: 0.7 * pulse });
      f.circle(pr.x, pr.y, 0.3 + 0.2 * pr.k).fill({ color: pal.hot, alpha: 0.12 });
      const c = iso(pr.x, pr.y, 1.0);
      for (const sgn of [-1, 1]) {
        g.moveTo(c.x - 0.28, c.y - 0.28 * sgn)
          .lineTo(c.x + 0.28, c.y + 0.28 * sgn)
          .stroke({ width: 0.03, color: pal.core, alpha: 0.55 * pulse, cap: 'round' });
      }
    }

    // Puncture Point: thin, broken arcs of current travelling down the body and out along the limbs. Kept small and dim so he stays readable.
    for (const d of input.disrupted ?? []) {
      const c = iso(d.x, d.y, d.h + 1.0);
      const fade = Math.min(1, d.leftS / 0.5);
      for (let i = 0; i < 3; i++) {
        const ph = (t * 1.3 + i / 3) % 1;
        const side = i % 2 === 0 ? 1 : -1;
        const y = c.y - 0.7 + 1.3 * ph;
        const reach = 0.16 + 0.22 * Math.sin(Math.PI * ph);
        const jit = Math.sin(t * 40 + i * 7) * 0.05;
        g.moveTo(c.x, y)
          .lineTo(c.x + side * reach * 0.45, y - 0.08 + jit)
          .lineTo(c.x + side * reach * 0.7, y + 0.05 - jit)
          .lineTo(c.x + side * reach, y - 0.02)
          .stroke({ width: 0.028, color: 0x8ff0dc, alpha: 0.75 * fade, cap: 'round' });
        g.circle(c.x + side * reach, y - 0.02, 0.03).fill({ color: 0xe6fffa, alpha: 0.8 * fade });
      }
    }

    // Psychic Barrier: a translucent dome of faint hexagonal facets that flares and ripples where it was struck.
    for (const bar of input.barriers ?? []) {
      const pal = bar.palette ?? FIRE;
      const flare = Math.max(0, 1 - bar.hitS / 0.35);
      const c = iso(bar.x, bar.y, 1.0);
      const rx = 0.95;
      if (bar.sonic) {
        // Resonance Barrier: concentric sound rings that ripple outward, and distort where it was struck.
        g.ellipse(c.x, c.y, rx, rx * 1.05).fill({ color: pal.deep, alpha: 0.1 + 0.1 * bar.k });
        for (let i = 0; i < 3; i++) {
          const ph = (t * 0.9 + i / 3) % 1;
          const r = rx * (0.45 + 0.6 * ph);
          g.ellipse(c.x, c.y, r, r * 1.05).stroke({
            width: 0.03,
            color: pal.bright,
            alpha: (1 - ph) * (0.4 + 0.4 * bar.k),
          });
        }
        g.ellipse(c.x, c.y, rx, rx * 1.05).stroke({
          width: 0.04 + 0.05 * flare,
          color: pal.bright,
          alpha: 0.5 + 0.4 * flare,
        });
        if (flare > 0)
          for (let i = 0; i < 2; i++)
            g.ellipse(
              c.x,
              c.y,
              rx * (1 + 0.12 * (1 - flare) * (i + 1)),
              rx * 1.05 * (1 + 0.1 * (1 - flare) * (i + 1)),
            ).stroke({ width: 0.04, color: pal.core, alpha: 0.6 * flare });
        continue;
      }
      g.ellipse(c.x, c.y, rx, rx * 1.05).fill({ color: pal.deep, alpha: 0.12 + 0.12 * bar.k });
      g.ellipse(c.x, c.y, rx, rx * 1.05).stroke({
        width: 0.03 + 0.03 * flare,
        color: pal.bright,
        alpha: 0.35 + 0.5 * flare,
      });
      for (let i = 0; i < 6; i++) {
        const a0 = t * 0.6 + (i * Math.PI) / 3;
        const px = c.x + Math.cos(a0) * rx * 0.62;
        const py = c.y + Math.sin(a0) * rx * 0.62 * 1.05;
        const hex = Array.from({ length: 6 }, (_, n) => [
          px + Math.cos((n * Math.PI) / 3) * 0.2,
          py + Math.sin((n * Math.PI) / 3) * 0.2,
        ]).flat();
        g.poly(hex).stroke({ width: 0.012, color: pal.core, alpha: 0.18 + 0.4 * flare });
      }
      if (flare > 0)
        g.ellipse(c.x, c.y, rx * (1.02 + 0.1 * (1 - flare)), rx * 1.07).stroke({
          width: 0.05,
          color: pal.core,
          alpha: 0.6 * flare,
        });
    }

    // Resonance Break: a muted fighter has a crossed-out speaker over its head, one whose defence is shattered a cracked ring at its feet.
    for (const af of input.afflicted ?? []) {
      if (af.muteS > 0) {
        const fade = Math.min(1, af.muteS / 0.4);
        const c = P(af.x, af.y, af.heightM + 0.3);
        const pulse = 0.8 + 0.2 * Math.sin(t * 8);
        g.circle(c.x, c.y, 0.2 * pulse).fill({ color: 0x0a1418, alpha: 0.7 * fade });
        g.poly([
          c.x - 0.1,
          c.y - 0.04,
          c.x - 0.04,
          c.y - 0.04,
          c.x + 0.04,
          c.y - 0.1,
          c.x + 0.04,
          c.y + 0.1,
          c.x - 0.04,
          c.y + 0.04,
          c.x - 0.1,
          c.y + 0.04,
        ]).fill({ color: 0xeafcff, alpha: fade });
        g.moveTo(c.x - 0.17, c.y + 0.15)
          .lineTo(c.x + 0.17, c.y - 0.15)
          .stroke({ width: 0.04, color: 0xff5a5a, alpha: fade, cap: 'round' });
      }
      if (af.shatterS > 0) {
        const fade = Math.min(1, af.shatterS / 0.5);
        for (let i = 0; i < 6; i++) {
          const a0 = (i * Math.PI) / 3 + 0.2;
          arcPath(f, af.x, af.y, 0.62, a0, a0 + 0.62).stroke({
            width: 0.05,
            color: 0x7ae8ff,
            alpha: 0.85 * fade,
            cap: 'round',
          });
          f.moveTo(af.x + Math.cos(a0 + 0.31) * 0.62, af.y + Math.sin(a0 + 0.31) * 0.62)
            .lineTo(af.x + Math.cos(a0 + 0.31) * 0.85, af.y + Math.sin(a0 + 0.31) * 0.85)
            .stroke({ width: 0.03, color: 0xeafcff, alpha: 0.7 * fade });
        }
      }
    }
    for (const dc of input.decoys ?? []) {
      const pal = dc.palette ?? FIRE;
      const fade = Math.min(1, (dc.lifeS - dc.ageS) / 0.5);
      // Now and then it repeats the last blow, a pale arc and no more.
      const beat = dc.ageS % 0.9;
      if (beat > 0.45 && beat < 0.6) {
        const c0 = iso(dc.x + dc.dirX * 0.8, dc.y, 1.2);
        arcPath(g, c0.x, c0.y, 0.6, -1.0, 1.0).stroke({
          width: 0.05,
          color: pal.core,
          alpha: 0.5 * fade,
          cap: 'round',
        });
      }
    }

    // Chronos: an aging target is wrapped in falling sand; a target held by Time Stop wears a gold clock ring, with one gold tick
    // above its head for every blow waiting to land.
    for (const af of input.afflicted ?? []) {
      if (af.ageS > 0) {
        const fade = Math.min(1, af.ageS / 0.8);
        drawAging(f, g, P, af, fade, t);
      }
      if (af.frozen) drawHeld(f, g, P, af, t);
    }
    // Rewind Time: while it runs, a pulsing home mark where he started; when it fires, the path he walked lights up back to it.
    for (const m of input.rewindMarks ?? []) {
      const pal = m.palette ?? FIRE;
      const pulse = 0.5 + 0.5 * Math.sin(t * 6);
      f.circle(m.x, m.y, 0.5).stroke({ width: 0.04, color: pal.bright, alpha: 0.5 + 0.3 * pulse });
      f.circle(m.x, m.y, 0.5 * (1 - m.k)).fill({ color: pal.hot, alpha: 0.2 });
      const a0 = -Math.PI / 2 + m.k * Math.PI * 2;
      f.moveTo(m.x, m.y)
        .lineTo(m.x + Math.cos(a0) * 0.5, m.y + Math.sin(a0) * 0.5)
        .stroke({ width: 0.05, color: pal.core, alpha: 0.9, cap: 'round' });
    }
    for (const rt of input.rewindTrails ?? []) {
      const pal = rt.palette ?? FIRE;
      const n = rt.path.length;
      const reached = 1 - rt.k;
      for (let i = 0; i < n; i++) {
        // The path replays from its end back to its start: points near the head of the rewind are brightest.
        const u = i / Math.max(1, n - 1);
        if (u < reached - 0.0001) continue;
        const near = Math.max(0, 1 - Math.abs(u - reached) * 4);
        const p = rt.path[i]!;
        f.circle(p.x, p.y, 0.12 + 0.2 * near).stroke({ width: 0.03, color: pal.core, alpha: 0.5 * near });
      }
    }
    for (const fs of input.fists ?? []) drawRocketFist(g, vol, fs, t);

    // Auto Repair: a bolted steel engine on a base with a spinning fan, a glowing core window, hazard stripes, a smoking exhaust and a health bar;
    // a cable with a plug runs to the owner's neck (a cut cable hangs loose and sparks).
    for (const en of input.engines ?? []) this.drawEngine(f, g, en, t);

    // Mechanical Upgrade: a shoulder-mounted rocket launcher on each side, drawn as shaded hardware.
    // The launcher is on his back: it is drawn in the fighters' depth sort just behind him, so his head and body cover its base.
    for (const ln of input.launchers ?? []) this.drawLauncher(f, this.mineLayer(ln, g, -0.05), ln, t);

    for (const dr of input.drones ?? []) drawDrone(f, g, vol, dr, t);
    for (const c of input.siegeCharges ?? []) drawSiegeCharge(f, vol, c, t);
    this.pylonRack.start();
    if (input.pylons?.length) {
      const actors = this.actorsLayer;
      drawPylons(
        f,
        vol,
        input.pylons,
        t,
        (at) => this.mineLayer(at, g, 0.01),
        (v) => this.pylonRack.stand(v, t, actors),
      );
      for (const v of input.pylons) if (v.laser === 'fire') this.trackLaser(v);
    }
    this.pylonRack.end();
    for (const l of this.lasers) drawLaser(vol, pool, l, t);
    for (const e of input.exhausts ?? []) drawExhaust(vol, e, t);

    // Floating Prison: a cage of turning rings round the lifted target.
    for (const cg of input.cages ?? []) {
      const pal = cg.palette ?? FIRE;
      const grow = Math.min(1, cg.ageS / 0.25);
      for (let i = 0; i < 3; i++) {
        const c = iso(cg.x, cg.y, cg.heightM + 0.35 + i * 0.45);
        const r = (0.6 - Math.abs(i - 1) * 0.12) * grow;
        const turn = t * (2 + i) * (i % 2 === 0 ? 1 : -1);
        g.ellipse(c.x, c.y, r, r * ISO_T).stroke({ width: 0.04, color: pal.bright, alpha: 0.7 });
        for (let n = 0; n < 4; n++) {
          const a0 = turn + (n * Math.PI) / 2;
          g.circle(c.x + Math.cos(a0) * r, c.y + Math.sin(a0) * r * ISO_T, 0.04).fill({ color: pal.core, alpha: 0.95 });
        }
      }
      const base = iso(cg.x, cg.y, cg.heightM);
      g.moveTo(base.x, base.y)
        .lineTo(base.x, base.y - 1.3 * grow)
        .stroke({ width: 0.02, color: pal.hot, alpha: 0.4 });
    }

    // Tornado Surge: a funnel of stacked, turning rings widening upward, with streaks flung off it.
    for (const cy of input.funnels ?? []) {
      const pal = cy.palette ?? FIRE;
      const grow = Math.min(1, cy.ageS / 0.25) * cy.size;
      const levels = 9;
      for (let i = 0; i < levels; i++) {
        const k = i / (levels - 1);
        const h = 0.1 + k * 2.3 * grow;
        const r = (0.18 + 0.62 * k) * grow;
        const c = iso(cy.x, cy.y, h);
        const turn = t * (9 - k * 3) + i * 0.8;
        vol.ring(c.x, c.y, r, ISO_T, 0.16 + 0.1 * k, pal, 0.55, (i * 0.13 + t * 0.7) % 1);
        vol.add(VOLUME.gas, c.x + Math.sin(t * 7 + i) * r * 0.3, c.y, r * 1.05, r * 0.6, pal, 0.4, i * 0.19);
        for (const off of [0, 2.1, 4.2]) {
          const a0 = turn + off;
          const x0 = c.x + Math.cos(a0) * r;
          const y0 = c.y + Math.sin(a0) * r * ISO_T;
          const x1 = c.x + Math.cos(a0 + 0.7) * r;
          const y1 = c.y + Math.sin(a0 + 0.7) * r * ISO_T;
          g.moveTo(x0, y0).lineTo(x1, y1).stroke({ width: 0.06, color: pal.core, alpha: 0.8, cap: 'round' });
        }
      }
      pool.add(VOLUME.gas, cy.x, cy.y, 0.95 * grow, 0.95 * grow, pal, 0.6, 0.2, 0, -t * 3);
    }

    // Wind Blade: two wing-blades sweep round him on the spot, each a fan of long feathers with a pale trailing arc.
    for (const w of input.whirls ?? []) {
      const pal = w.palette ?? FIRE;
      const spin = w.ageS * Math.PI * 2 * 3.2;
      const fade = Math.min(1, w.ageS / 0.12) * Math.min(1, (w.durationS - w.ageS) / 0.15 + 0.2);
      const rad = w.radiusM * 0.95;
      const mid = iso(w.x, w.y, 1.05);
      g.ellipse(mid.x, mid.y, rad, rad * ISO_T).stroke({ width: 0.04, color: pal.bright, alpha: 0.3 * fade });
      for (const base of [0, Math.PI]) {
        // The trailing arc behind each blade.
        for (let k = 0; k < 7; k++) {
          const a0 = spin + base - k * 0.16;
          const a1 = spin + base - (k + 1) * 0.16;
          g.moveTo(mid.x + Math.cos(a0) * rad, mid.y + Math.sin(a0) * rad * ISO_T)
            .lineTo(mid.x + Math.cos(a1) * rad, mid.y + Math.sin(a1) * rad * ISO_T)
            .stroke({ width: 0.2 * (1 - k / 7), color: pal.hot, alpha: 0.35 * (1 - k / 7) * fade, cap: 'round' });
        }
        // The wing itself: feathers fanning from the shoulder out to the rim.
        for (let k = 0; k < 6; k++) {
          const a = spin + base - k * 0.07;
          const reach = rad * (1 - 0.1 * k);
          const tipX = mid.x + Math.cos(a) * reach;
          const tipY = mid.y + Math.sin(a) * reach * ISO_T;
          const sx = mid.x + Math.cos(a) * 0.35;
          const sy = mid.y + Math.sin(a) * 0.35 * ISO_T;
          const nx = -Math.sin(a) * 0.1;
          const ny = Math.cos(a) * 0.1 * ISO_T;
          const pts = [
            sx + nx,
            sy + ny,
            (sx + tipX) / 2 + nx * 1.6,
            (sy + tipY) / 2 + ny * 1.6,
            tipX,
            tipY,
            (sx + tipX) / 2 - nx,
            (sy + tipY) / 2 - ny,
            sx - nx,
            sy - ny,
          ];
          g.poly(pts).fill({ color: k % 2 === 0 ? 0xf2f8ff : 0xcfe3f6, alpha: 0.95 * fade });
          g.poly(pts).stroke({ width: 0.014, color: 0x2f4157, alpha: 0.8 * fade });
        }
      }
    }

    if (input.magix) drawMagix(f, g, P, input.magix, t);
    if (input.hearts?.length) drawHearts(g, P, input.hearts, t);
    if (input.rift)
      drawRifts(
        {
          floor: f,
          solid: (at, bias = 0) => this.mineLayer(at, g, bias),
          energy: (at, bias = 0) => this.sortedLayer(at, bias),
          timeS: t,
          look: input.rift.look,
          hides: input.rift.hides,
        },
        input.rift.world,
      );
    this.solids.start();
    const on: SealLayers = {
      floor: f,
      pool,
      paint: g,
      rear,
      air: vol,
      solid: (id, at, size, lay, alpha) => this.solids.put(this.actorsLayer, id, at, size, lay, t, alpha),
    };
    if (input.seals?.length) drawSoulSeals(P, on, input.seals, t);
    const among = (at: { x: number; y: number }, bias = 0) => this.sortedLayer(at, bias);
    for (const tg of input.telegraphs)
      if (tg.def.look?.telegraph === 'jade')
        drawJadeWarning(on, tg, tg.radiusM, Math.min(1, tg.ageS / tg.durationS), t);
    if (input.wards?.length) drawWards(P, on, among, input.wards, t);
    if (this.jadeMarks.length) drawJadeMarks(P, on, among, this.jadeMarks, t);
    if (input.witch) drawWitch(P, on, input.witch, t);
    const standing: ShadeLayers = {
      floor: f,
      pool,
      air: g,
      strands: (at, bias = 0) => this.mineLayer(at, g, bias),
      mist: among,
    };
    for (const tg of input.telegraphs)
      if (tg.def.vfx === 'raja-paya') drawSwampRise(P, standing, tg, input.rooted ?? [], t);
    for (const s of this.sweeps) drawSwampSweep(P, standing, s, t);
    if (input.shades || this.shadeMarks.length) drawShades(P, standing, input.shades ?? NO_SHADES, this.shadeMarks, t);
    this.solids.end();
    if (input.stone) drawStone(f, g, P, input.stone, t, (at, bias = 0) => this.mineLayer(at, g, bias));
    if (input.crystalWalls)
      drawCrystalWalls(f, P, input.crystalWalls, t, (at, bias = 0) => this.mineLayer(at, g, bias));
    this.sheets.begin();
    this.wetFloor.begin();
    const actors = this.actorsLayer;
    if (input.sound) drawSound(f, g, vol, P, input.sound, t);
    if (input.water && actors)
      drawWater(
        f,
        P,
        input.water.world,
        t,
        {
          sheet: (cols, at, bias, rush, clear) => this.sheets.lay(actors, cols, at, bias, t, rush, clear),
          air: vol,
          pool,
          floor: this.wetFloor,
        },
        input.water.at,
        input.water.wards,
      );
    this.sheets.end();
    this.wetFloor.end(t);
    this.bison.start();
    this.snakes.start();
    wipe(this.inMouth);
    wipe(this.pages);
    if (input.ink)
      drawInk(
        f,
        g,
        P,
        input.ink.world,
        t,
        input.ink.at,
        this.scrolls(input.ink.world),
        (b) => this.bison.stand(b, t, this.actorsLayer),
        (s, prey) => this.snakes.stand(s, t, prey, this.actorsLayer),
      );
    this.bison.end();
    this.snakes.end();
    for (const m of this.inkMarks) {
      // What stands up from the floor is sorted among the fighters by where it stands: the far side of the ring behind them, the near side before them.
      const rows = new Map<number, Graphics>();
      drawInkMark(f, g, P, m, (x, y) => {
        const row = Math.round(P(x, y).y / INK_ROW_M);
        const layer = rows.get(row) ?? this.mineLayer({ x, y }, g);
        rows.set(row, layer);
        return layer;
      });
    }

    // Grenades: a shadow on the floor, then the olive body tumbling through its arc (or sitting, or stuck to someone),
    // with a light that blinks faster as the fuse runs down.
    for (const gr of input.grenades ?? []) this.grenade(f, g, gr, t);

    // Burning floor patches (Flame Dash trail).
    for (const z of input.zones) {
      const life = 1 - z.ageS / z.lifeS;
      const flick = 0.85 + 0.15 * Math.sin(t * 30 + z.x * 7);
      pool.add(VOLUME.cracks, z.x, z.y, z.radiusM * 1.35, z.radiusM * 1.35, FIRE, Math.min(1, life * 2), 0.3, life);
      pool.light(z.x, z.y, z.radiusM * 2.2 * flick, FIRE, 0.6 * life);
      const base = P(z.x, z.y);
      this.flame(base.x, base.y, z.radiusM * 0.95, (0.75 * life + 0.1) * flick, t + z.y);
    }

    drawGustCocoons(g, P, this.cocoons, t);
    this.spells.draw(f, g, P);
    for (const r of this.rings) {
      if (r.ageS < 0) continue;
      const k = r.ageS / r.lifeS;
      const rad = r.r0 + (r.r1 - r.r0) * (1 - (1 - k) * (1 - k));
      const wide = (0.1 + 0.07 * Math.sqrt(r.r1)) * (1 - k) + 0.03;
      const tones = tonesOf(r.colour);
      const alpha = Math.min(1, (1 - k) * 1.5);
      if (r.pal) {
        const c = r.z <= 0 ? r : P(r.x, r.y, r.z);
        drawShock(r.z <= 0 ? pool : vol, c.x, c.y, rad, r.z <= 0 ? 1 : ISO_T, wide, r.pal, alpha, r.x, t);
      } else if (r.z <= 0) pool.ring(r.x, r.y, rad, 1, wide * 1.3, tones, alpha, r.x);
      else {
        const c = P(r.x, r.y, r.z);
        vol.ring(c.x, c.y, rad, ISO_T, wide, tones, alpha, r.x);
      }
    }

    // A big landing: a wall of the element racing out over the floor and standing at the edge of the blast.
    for (const fr of this.flameRings) {
      pool.light(fr.x, fr.y, fr.r1 * 1.4, fr.pal, 0.6 * (1 - fr.ageS / fr.lifeS));
      drawWall(vol, rear, fr, t, P);
    }

    for (const c of input.riftCircles ?? []) drawRiftCircle(g, iso, c, t);
    for (const s of input.skyOrbs ?? []) {
      const sun = drawSkyOrb(f, g, iso, s, t);
      drawSun(vol, sun.x, sun.y, sun.r, s.palette, t);
    }

    // Fury auras: a pulsing glow on the floor under the fighter.
    for (const a of input.auras ?? []) {
      const pulse = 0.8 + 0.2 * Math.sin(t * 9);
      pool.light(a.x, a.y, 1.35 * pulse, a.palette, 0.7 * a.strength);
      f.circle(a.x, a.y, 0.95).stroke({ width: 0.05, color: a.palette.bright, alpha: 0.45 * a.strength * pulse });
    }

    // Charging casts: a core swelling in the palm, heat shimmer, and a glow on the floor for body charges.
    for (const c of input.charges ?? []) {
      const ch = c.look.charge!;
      const pal = c.look.palette;
      const k = c.progress * c.progress * (3 - 2 * c.progress);
      if (c.look.star) {
        drawFormingStar(g, P(c.hand.x, c.hand.y, c.hand.z), c.progress, t);
        continue;
      }
      if (c.look.spell) {
        this.spells.charge(f, g, P, c, t);
        continue;
      }
      if (c.body && !ch.crackle) {
        const pulse = 0.85 + 0.15 * Math.sin(t * 18);
        pool.light(c.x, c.y, 0.9 + 1.1 * k, pal, 0.8 * k * pulse);
        const base = P(c.x, c.y);
        this.flame(base.x, base.y, 0.45 * k + 0.1, 0.5 + 0.9 * k, t * 1.3 + c.x, pal, true);
      }
      if (ch.coreMaxM > 0) {
        const r = ch.coreMaxM * (0.25 + 0.75 * k) * (1 + 0.07 * Math.sin(t * 37));
        const h = P(c.hand.x, c.hand.y, c.hand.z);
        this.core(h.x, h.y, r, pal, t);
      }
      if (ch.crackle) {
        // Lightning drawn down from the sky to each raised hand, and short jagged arcs snapping about the hands, more and longer as the charge grows.
        const hs = c.hands ?? [c.hand];
        hs.forEach((hand, n) => {
          const h = P(hand.x, hand.y, hand.z);
          const seed = Math.floor(t * 22) * 7 + n * 131;
          this.bolt(
            g,
            { x: h.x + (n === 0 ? 0.1 : -0.1) * (1 - k), y: h.y - 1.9 },
            h,
            0.2 + 0.16 * k,
            seed,
            pal,
            0.35 + 0.5 * k,
            0.7,
          );
          const arcs = 2 + Math.round(4 * k);
          for (let i = 0; i < arcs; i++) {
            const a = hash01(seed * 3 + i * 17) * Math.PI * 2;
            const len = (0.14 + 0.3 * k) * (0.6 + hash01(seed + i * 5));
            this.bolt(
              g,
              h,
              { x: h.x + Math.cos(a) * len, y: h.y + Math.sin(a) * len },
              0.07,
              seed + i * 31,
              pal,
              0.5 + 0.4 * k,
              0.4,
            );
          }
        });
      }
    }

    // Beams: a thick layered stream (glow, hot body, bright flow, white-hot core) with flowing
    // flame edges and heat shimmer above it; it fades in on release and out at the end.
    for (const b of input.beams ?? []) {
      const d = b.def.delivery;
      if (d.type !== 'beam') continue;
      const pal = b.def.look?.palette ?? FIRE;
      if (b.def.look?.spell) {
        this.spells.beam(f, g, P, b, d, pal, t);
        continue;
      }
      if (b.def.look?.beamStyle === 'scream') {
        // A scream: rings of sound pouring out of his mouth, each wider and fainter than the last as it travels, with a shimmering
        // cone on the floor showing what the sound reaches.
        const amount = Math.min(1, b.ageS / 0.1, (d.durationS - b.ageS) / 0.25);
        const dx = b.to.x - b.from.x;
        const dy = b.to.y - b.from.y;
        const len = Math.hypot(dx, dy) || 1;
        const ang = Math.atan2(dy, dx);
        const half = Math.atan2(d.widthM / 2, len);
        f.poly([
          b.from.x,
          b.from.y,
          b.to.x + Math.cos(ang - Math.PI / 2) * d.widthM * 0.5,
          b.to.y + Math.sin(ang - Math.PI / 2) * d.widthM * 0.5,
          b.to.x + Math.cos(ang + Math.PI / 2) * d.widthM * 0.5,
          b.to.y + Math.sin(ang + Math.PI / 2) * d.widthM * 0.5,
        ]).fill({ color: pal.deep, alpha: 0.16 * amount });
        // Twenty rings in flight at once, each drawn as a doubled, wobbling arc that jitters sideways as it travels, so the sound
        // reads as a violent shake rather than a calm ripple. Every arc starts with its own moveTo: an arc continues the last path
        // point otherwise, which drew a stray line across the screen.
        const RINGS = 20;
        for (let i = 0; i < RINGS; i++) {
          const ph = (t * 2.6 + i / RINGS) % 1;
          const r = MOUTH_AHEAD_M + ph * (len - MOUTH_AHEAD_M);
          const spread = half * (0.3 + 1.1 * ph) + 0.1;
          const shake = Math.sin(t * 58 + i * 2.3) * 0.07 * (0.4 + ph);
          const rr = r + shake;
          const wid = 0.13 * (1 - ph * 0.45);
          const col = i % 2 === 0 ? pal.bright : pal.core;
          const alpha = (1 - ph * 0.75) * amount;
          for (const [k, w, a] of [
            [1, wid * 0.7, alpha * 0.3],
            [1.16, wid * 0.4, alpha * 0.18],
          ] as const) {
            const a0 = ang - spread + Math.sin(t * 41 + i) * 0.05;
            const a1 = ang + spread + Math.sin(t * 37 + i * 1.7) * 0.05;
            f.moveTo(b.from.x + Math.cos(a0) * rr * k, b.from.y + Math.sin(a0) * rr * k);
            arcPath(f, b.from.x, b.from.y, rr * k, a0, a1).stroke({ width: w, color: col, alpha: a, cap: 'round' });
          }
          const c = P(b.from.x + Math.cos(ang) * rr, b.from.y + Math.sin(ang) * rr, MOUTH_HEIGHT_M);
          const sa = Math.atan2(dy * ISO_T, dx);
          const gr = 0.1 + 0.8 * ph;
          g.moveTo(c.x + Math.cos(sa - 1.1) * gr, c.y + Math.sin(sa - 1.1) * gr);
          arcPath(g, c.x, c.y, gr, sa - 1.1, sa + 1.1).stroke({
            width: 0.09 * (1 - ph * 0.5),
            color: pal.core,
            alpha: (1 - ph) * 0.95 * amount,
            cap: 'round',
          });
        }
        // The burst at the mouth where the sound leaves, pulsing with the shake.
        const mouth = P(
          b.from.x + Math.cos(ang) * MOUTH_AHEAD_M,
          b.from.y + Math.sin(ang) * MOUTH_AHEAD_M,
          MOUTH_HEIGHT_M,
        );
        const pulse = 1 + 0.25 * Math.sin(t * 52);
        g.circle(mouth.x, mouth.y, 0.2 * pulse).fill({ color: pal.hot, alpha: 0.35 * amount });
        g.circle(mouth.x, mouth.y, 0.1 * pulse).fill({ color: pal.core, alpha: 0.8 * amount });
        continue;
      }
      if (b.def.look?.beamStyle === 'ink') {
        const amount = Math.max(0, Math.min(1, b.ageS / 0.1, (d.durationS - b.ageS) / 0.18));
        f.moveTo(b.from.x, b.from.y)
          .lineTo(b.to.x, b.to.y)
          .stroke({ width: d.widthM * 0.7 * amount, color: pal.deep, alpha: 0.28 * amount, cap: 'round' });
        const mouth = input.throatOf?.(b.casterId);
        const from =
          mouth?.from ?? P(b.from.x + b.dir.x * INK_MOUTH_AHEAD_M, b.from.y + b.dir.y * INK_MOUTH_AHEAD_M, INK_MOUTH_M);
        const lipM = mouth ? Math.hypot(mouth.lips.x - from.x, mouth.lips.y - from.y) : 0;
        drawInkBeam(g, this.overHead(mouth?.depth), from, lipM, P(b.to.x, b.to.y, 0.9), d.widthM * 0.62, amount, t);
        continue;
      }
      if (b.def.look?.beamStyle === 'lightning') {
        this.lightningBeam(f, g, b, d.widthM, Math.min(1, b.ageS / 0.08, (d.durationS - b.ageS) / 0.15), t);
        continue;
      }
      const amount = Math.min(1, b.ageS / 0.08, (d.durationS - b.ageS) / 0.15);
      const a0 = P(b.from.x, b.from.y, BEAM_HEIGHT_M);
      const a1 = P(b.to.x, b.to.y, BEAM_HEIGHT_M);
      const w = d.widthM * amount;
      f.moveTo(b.from.x, b.from.y)
        .lineTo(b.to.x, b.to.y)
        .stroke({ width: w * 1.6, color: pal.deep, alpha: 0.25 * amount, cap: 'round' });
      const reach = Math.hypot(a1.x - a0.x, a1.y - a0.y) || 1;
      // Light thrown along its length, on the floor and in the air.
      const lamps = Math.max(2, Math.ceil(reach / 1.1));
      for (let i = 0; i <= lamps; i++) {
        const u = i / lamps;
        pool.light(b.from.x + (b.to.x - b.from.x) * u, b.from.y + (b.to.y - b.from.y) * u, w * 3, pal, 0.4 * amount);
        this.shine(a0.x + (a1.x - a0.x) * u, a0.y + (a1.y - a0.y) * u, w * 2.6, pal.hot, 0.6 * amount);
      }
      drawJet(vol, a0.x, a0.y, a1.x, a1.y, w * 0.6, pal, amount, t, b.swallowed);
      const matter = matterOf(pal);
      if (matter === 'water') drawBurst(vol, a0.x, a0.y, w * 0.9, pal, (t * 3.3) % 1, 0.7);
      else if (matter === 'fire') {
        // It roars straight out of the palms: a flare of fire there, not a ball still being held.
        this.shine(a0.x, a0.y, w * 2.2, pal.hot, amount);
        drawBurst(vol, a0.x, a0.y, w * (0.72 + 0.08 * Math.sin(t * 37)), pal, 0.14 + 0.06 * Math.sin(t * 27), 0.7);
      } else this.core(a0.x, a0.y, w * 0.45, pal, t);
    }

    // Human Sickle Beyblade: a pale ring on the floor marking the cutting radius, the sickle out at the end of its arm, and a few fading ghosts of it
    // along its circle for the motion blur. Kept thin so Kamaw and whoever he is cutting stay readable.
    for (const bb of input.beyblades ?? []) {
      const power = 1 - bb.ending;
      f.ellipse(bb.x, bb.y, bb.radiusM, bb.radiusM).stroke({ width: 0.05, color: 0xd6f08a, alpha: 0.22 * power });
      const R = 1.15;
      const GHOSTS = 7;
      for (let k = GHOSTS; k >= 0; k--) {
        const th = bb.angle - k * 0.2;
        const a = 0.55 * (1 - k / (GHOSTS + 1)) * power;
        const c = P(bb.x + Math.cos(th) * R, bb.y + Math.sin(th) * R, bb.lift + 0.55);
        const t0 = P(bb.x + Math.cos(th - 0.1) * (R + 0.15), bb.y + Math.sin(th - 0.1) * (R + 0.15), bb.lift + 0.55);
        g.moveTo(t0.x, t0.y)
          .lineTo(c.x, c.y)
          .stroke({
            width: 0.09 * (1 - k / (GHOSTS + 2)),
            color: k === 0 ? 0xffffff : 0xcfe8a0,
            alpha: a,
            cap: 'round',
          });
      }
      const tipP = P(bb.x + Math.cos(bb.angle) * R, bb.y + Math.sin(bb.angle) * R, bb.lift + 0.55);
      const inP = P(bb.x + Math.cos(bb.angle) * 0.35, bb.y + Math.sin(bb.angle) * 0.35, bb.lift + 0.55);
      g.moveTo(inP.x, inP.y)
        .lineTo(tipP.x, tipP.y)
        .stroke({ width: 0.035, color: 0x14161c, alpha: 0.9 * power, cap: 'round' });
      g.circle(tipP.x, tipP.y, 0.05).fill({ color: 0xf4f6fa, alpha: power });
    }

    // Spectral chains: a line of interlocking links, alternately face-on and edge-on, glowing
    // violet with a pale core, swaying a little; a hook at the far end.
    for (const ch of input.chains ?? []) {
      if (ch.steel) {
        this.steelChain(g, ch.from, ch.to, ch.steel, t);
        continue;
      }
      const a0 = P(ch.from.x, ch.from.y, CHAIN_HEIGHT_M);
      const a1 = P(ch.to.x, ch.to.y, CHAIN_HEIGHT_M);
      const len = Math.hypot(a1.x - a0.x, a1.y - a0.y);
      if (len < 0.05) continue;
      const ux = (a1.x - a0.x) / len;
      const uy = (a1.y - a0.y) / len;
      g.moveTo(a0.x, a0.y).lineTo(a1.x, a1.y).stroke({ width: 0.16, color: ch.palette.hot, alpha: 0.25, cap: 'round' });
      const links = Math.max(2, Math.floor(len / 0.17));
      for (let i = 0; i < links; i++) {
        const u = (i + 0.5) / links;
        const sway = Math.sin(u * Math.PI) * Math.sin(t * 9 + u * 6) * 0.04;
        const cx = a0.x + (a1.x - a0.x) * u - uy * sway;
        const cy = a0.y + (a1.y - a0.y) * u + ux * sway;
        const face = i % 2 === 0;
        const hw = 0.1;
        const hh = face ? 0.055 : 0.018;
        // An oval link along the chain: outline in the deep shade, a bright body.
        const pts: number[] = [];
        for (let k = 0; k < 10; k++) {
          const a = (k / 10) * Math.PI * 2;
          const lx = Math.cos(a) * hw;
          const ly = Math.sin(a) * hh;
          pts.push(cx + ux * lx - uy * ly, cy + uy * lx + ux * ly);
        }
        g.poly(pts).stroke({ width: 0.04, color: ch.palette.deep, alpha: 0.9 });
        g.poly(pts).stroke({ width: 0.022, color: face ? ch.palette.bright : ch.palette.core, alpha: 0.95 });
      }
      g.circle(a1.x, a1.y, 0.09).fill({ color: ch.palette.bright, alpha: 0.5 });
      g.moveTo(a1.x - uy * 0.08, a1.y + ux * 0.08)
        .lineTo(a1.x + ux * 0.1, a1.y + uy * 0.1)
        .lineTo(a1.x + uy * 0.08, a1.y - ux * 0.08)
        .stroke({ width: 0.035, color: ch.palette.core, alpha: 1, cap: 'round', join: 'round' });
    }

    this.creatures.draw(f, g, t);

    for (const n of input.nets ?? []) {
      const x = n.x0 + (n.x1 - n.x0) * n.k;
      const y = n.y0 + (n.y1 - n.y0) * n.k;
      const arc = Math.sin(n.k * Math.PI) * 0.9;
      f.ellipse(x, y, 0.2 + 0.7 * n.k, 0.14 + 0.5 * n.k).fill({ color: 0x000000, alpha: 0.22 });
      const c = P(x, y, 1.2 + arc * 0.5 - n.k * 0.5);
      drawNet(g, c.x, c.y, 0.12, 0.85, n.k * 9, 0.01, Math.min(1, n.k * 1.6));
    }

    // Fireballs: glow, body, white-hot core and a fading trail; a shadow on the floor.
    for (const p of input.projectiles) {
      const look = p.def.look;
      if (drawPalm(P, on, among, p, t)) continue;
      if (cheerProjectile(g, P, p, t) || gearProjectile(this.vol, P, p, t) || gustProjectile(g, P, p, t)) continue;
      if (look?.flight) {
        this.magicProjectile(f, g, p, look, t);
        continue;
      }
      const radius = p.def.delivery.type === 'projectile' ? p.def.delivery.radiusM : 0.3;
      f.circle(p.x, p.y, radius * 0.8).fill({ color: 0x000000, alpha: 0.25 });
      const c = P(p.x, p.y, BOLT_HEIGHT_M);
      this.core(c.x, c.y, radius, FIRE, t, p.dir);
    }

    for (const p of input.projectiles) if (p.def.vfx === 'siege-protocol') this.trackShell(p);
    for (const w of this.shellWakes) drawShellWake(vol, w);

    // Contact flashes: a white-hot star that shrinks away in a few frames.
    for (const fl of this.flashes) {
      const k = fl.ageS / fl.lifeS;
      const r = fl.r * (1 - k * 0.5);
      const c = P(fl.x, fl.y, fl.z);
      this.shine(c.x, c.y, r * (fl.pal ? 1.8 : 2.4), fl.pal?.hot ?? fl.colour, (fl.pal ? 0.9 : 1.4) * (1 - k));
      const tones = tonesOf(fl.colour);
      if (fl.pal) {
        drawBurst(vol, c.x, c.y, Math.min(1.5, fl.r * 0.95), fl.pal, k, fl.x);
        continue;
      }
      for (let i = 0; i < 6; i++) {
        const a = fl.x * 7 + (i / 6) * Math.PI * 2;
        const [ux, uy] = [Math.cos(a), Math.sin(a)];
        const [near, far] = [r * (0.15 + k * 0.6), r * (1.1 + (i % 2) * 0.55 + k * 0.5)];
        vol.tube(
          c.x + ux * near,
          c.y + uy * near,
          c.x + ux * far,
          c.y + uy * far,
          r * 0.13,
          tones,
          1 - k,
          0,
          VOLUME.spark,
        );
      }
    }

    // Flames on burning fighters and furniture.
    for (const b of input.burning) {
      const z0 = b.baseM ?? 0;
      const base = P(b.x, b.y, z0);
      this.flame(base.x, base.y, b.widthM ?? 0.35, (b.heightM - z0) * 0.8, t + b.x * 3, FIRE, true);
    }

    for (const h of input.hearths ?? []) {
      const flick = 1 + 0.05 * Math.sin(t * 11 + h.x) + 0.05 * Math.sin(t * 17.7);
      pool.light(h.x, h.y, 3 * flick, FIRE, 0.34);
    }
    this.strikes(input.limbFlames ?? []);

    for (const p of this.particles) {
      if (!p.live) continue;
      const k = p.ageS / p.lifeS;
      const c = P(p.x, p.y, p.z);
      const seed = p.size * 97 + p.lifeS * 13;
      if (p.kind === 'spark') {
        // A streak of light along its motion, hottest at its head.
        const e = P(p.x - p.vx * 0.06, p.y - p.vy * 0.06, p.z - p.vz * 0.06);
        vol.tube(e.x, e.y, c.x, c.y, p.size * 1.5, tonesOf(p.colour), 1 - k * 0.7, seed, VOLUME.spark);
      } else if (p.kind === 'dust') {
        // Mostly lit puffs of dust, and among them real chips.
        if (seed % 1 < 0.35)
          vol.add(VOLUME.rock, c.x, c.y, p.size, p.size, tonesOf(p.colour), 1 - k * k, seed, 0, seed + k * 5);
        else
          vol.add(
            VOLUME.gas,
            c.x,
            c.y,
            p.size * (2 + k * 2),
            p.size * (2 + k * 2),
            tonesOf(p.colour),
            0.75 * (1 - k),
            seed,
            k * 0.6,
          );
      } else if (p.kind === 'smoke') {
        // A billow that swells, thins out from its edges and drifts apart.
        const r = p.size * (1.2 + k * 1.5);
        vol.add(VOLUME.gas, c.x, c.y, r, r, tonesOf(p.colour), 0.62 * (1 - k) * Math.min(1, k * 6), seed, k * 0.7);
      } else if (p.kind === 'rock') {
        const m = matterOf(p.pal);
        const kind = m === 'fire' ? VOLUME.magma : m === 'crystal' ? VOLUME.shard : VOLUME.rock;
        vol.add(kind, c.x, c.y, p.size, p.size, p.pal, Math.min(1, (1 - k) * 4), seed, 0.35 * (1 - k), seed + k * 7);
      } else if (p.kind === 'gather') {
        // Brightening as it nears the hand.
        vol.light(c.x, c.y, p.size * 2.4, p.pal, 0.4 * (0.4 + k));
        drawFleck(vol, c.x, c.y, p.size * (0.7 + k * 0.6), p.pal, 0.5 - 0.5 * k, seed);
      } else drawFleck(vol, c.x, c.y, p.size, p.pal, k, seed);
    }
    vol.end();
    pool.end();
    rear.end();
    this.sorted.forEach((layer, i) => {
      if (i < this.sortedUsed) layer.end();
      else layer.root.visible = false;
    });
  }

  /** Remembers where a cannon shell was fired from and how far it has flown, so its wake outlives it. */
  private trackShell(p: Projectile): void {
    const x0 = p.x - p.dir.x * p.travelledM;
    const y0 = p.y - p.dir.y * p.travelledM;
    const w = this.shellWakes.find((o) => o.ageS < 0.2 && Math.hypot(o.x0 - x0, o.y0 - y0) < 0.6);
    if (w) Object.assign(w, { x1: p.x, y1: p.y });
    else this.shellWakes.push({ x0, y0, x1: p.x, y1: p.y, ageS: 0 });
  }

  /** Remembers a pylon's laser when it lights, so that it can break up and leave the floor glowing after the pylon has finished with it. */
  private trackLaser(v: PylonView): void {
    if (this.lasers.some((l) => l.x === v.x && l.y === v.y && l.ageS < l.litS + 0.1)) return;
    const { x, y, endX, endY, widthM, litS } = v;
    this.lasers.push({ x, y, endX, endY, widthM, litS, fromM: lensM(v), ageS: 0 });
  }

  /** The element on a striking fist or foot, streaming back from the way it moves. */
  private strikes(limbs: readonly LimbFlames[]): void {
    const before = this.limbsWere;
    this.limbsWere = [];
    for (const lf of limbs) {
      const pal = lf.palette ?? FIRE;
      for (const p of lf.points) {
        const c = iso(p.x, p.y, p.z);
        this.limbsWere.push(c);
        if (lf.strength < 0.15) continue;
        // The nearest hand or foot of the last frame is this one a moment ago.
        let [dx, dy, near] = [0, 0, 0.6];
        for (const q of before) {
          const d = Math.hypot(c.x - q.x, c.y - q.y);
          if (d < near) [dx, dy, near] = [c.x - q.x, c.y - q.y, d];
        }
        drawStrike(this.vol, c.x, c.y, dx, dy, lf.palette ? lf.strength / 0.3 : lf.strength, pal, this.timeS);
      }
    }
  }

  /** A bank of gas over a spot: a churning pool on the floor and lit billows rolling through it, up to `highM` tall. */
  private billows(
    x: number,
    y: number,
    rad: number,
    tones: VolumeTones,
    alpha: number,
    highM: number,
    t: number,
  ): void {
    if (rad < 0.05) return;
    for (let i = 0; i < 5; i++) {
      const a = i * 2.4 + t * 0.12;
      const off = i === 0 ? 0 : rad * 0.42;
      const size = rad * (i === 0 ? 0.98 : 0.56);
      this.pool.add(VOLUME.gas, x + Math.cos(a) * off, y + Math.sin(a) * off, size, size, tones, alpha * 0.8, i * 0.21);
    }
    const n = Math.min(18, Math.round(5 + rad * rad * 1.1));
    for (let i = 0; i < n; i++) {
      const a = i * 2.399 + Math.sin(t * 0.25 + i) * 0.35;
      const out = rad * 0.88 * Math.sqrt((i + 0.5) / n);
      const up = highM * (0.12 + 0.6 * ((i * 0.618) % 1)) + 0.1 * Math.sin(t * 0.8 + i * 1.7);
      const c = iso(x + Math.cos(a) * out, y + Math.sin(a) * out, Math.max(0.08, up));
      const size = 0.34 + 0.3 * ((i * 0.37) % 1) + highM * 0.12;
      this.vol.add(VOLUME.gas, c.x, c.y, size * 1.25, size, tones, alpha * 0.72, i * 0.173);
    }
  }

  /** A ball of the element in a coat of its own light, flying along `dir` (on the floor) or held still. */
  private core(x: number, y: number, r: number, pal: Palette, t: number, dir?: { x: number; y: number }): void {
    this.shine(x, y, r * 3.4, pal.hot, 1);
    const [o, to] = [iso(0, 0, 0), dir ? iso(dir.x, dir.y, 0) : undefined];
    const len = to ? Math.hypot(to.x - o.x, to.y - o.y) || 1 : 1;
    drawCore(this.vol, x, y, r, pal, t, to ? (to.x - o.x) / len : 0, to ? (to.y - o.y) / len : 0);
  }

  /** Light spreading softly from (x, y), `r` metres out. */
  private shine(x: number, y: number, r: number, colour: number, k: number): void {
    if (graphicsDetail().lighting === 'low') return;
    this.vol.light(x, y, r, tonesOf(colour), 0.5 * k);
  }

  /** Geargrind's Auto Repair engine and its cable. */
  private drawEngine(f: Graphics, g: Graphics, en: NonNullable<AbilityVfxInput['engines']>[number], t: number): void {
    const pal = en.palette ?? FIRE;
    const dead = en.k <= 0;
    const hx = 0.46;
    const hy = 0.32;
    const hz = 0.8;
    const P = (dx: number, dy: number, z: number) => iso(en.x + dx, en.y + dy, z);
    const poly = (pts: { x: number; y: number }[], fill: number, edge = 0x14161a) => {
      const flat = pts.flatMap((p) => [p.x, p.y]);
      g.poly(flat).fill(fill);
      g.poly(flat).stroke({ width: 0.03, color: edge, alpha: 1 });
    };
    const shadow = P(0, 0, 0);
    g.ellipse(shadow.x, shadow.y, 0.8, 0.8 * ISO_T).fill({ color: 0x000000, alpha: 0.3 });
    // A low base plate, then the body: left face, right face and a top.
    poly(
      [
        P(-hx - 0.08, -hy - 0.08, 0),
        P(hx + 0.08, -hy - 0.08, 0),
        P(hx + 0.08, hy + 0.08, 0),
        P(-hx - 0.08, hy + 0.08, 0),
      ],
      0x2a2e35,
    );
    poly([P(-hx, hy, 0.08), P(hx, hy, 0.08), P(hx, hy, hz), P(-hx, hy, hz)], dead ? 0x2f333a : 0x434a56);
    poly([P(hx, -hy, 0.08), P(hx, hy, 0.08), P(hx, hy, hz), P(hx, -hy, hz)], dead ? 0x24272d : 0x363c46);
    poly([P(-hx, -hy, hz), P(hx, -hy, hz), P(hx, hy, hz), P(-hx, hy, hz)], dead ? 0x3a3f48 : 0x5a6270);
    // Hazard stripe along the front face and a row of bolts.
    for (let i = 0; i < 6; i++) {
      const x0 = -hx + (i / 6) * hx * 2;
      const x1 = x0 + (hx * 2) / 12;
      poly(
        [P(x0, hy, 0.12), P(x1, hy, 0.12), P(x1, hy, 0.2), P(x0, hy, 0.2)],
        i % 2 === 0 ? 0xd8c63a : 0x14161a,
        0x14161a,
      );
    }
    for (let i = 0; i < 4; i++) {
      const b = P(-hx + 0.1 + i * ((hx * 2 - 0.2) / 3), hy, hz - 0.07);
      g.circle(b.x, b.y, 0.025).fill(0xc9d1b0);
    }
    // Core window: a glowing slot that flickers while it works and goes dark when it is dead or cut.
    const live = !dead && !en.cut;
    const glow = live ? 0.65 + 0.35 * Math.sin(en.ageS * 11) : 0.12;
    poly([P(-hx * 0.7, hy, 0.32), P(-hx * 0.05, hy, 0.32), P(-hx * 0.05, hy, 0.62), P(-hx * 0.7, hy, 0.62)], 0x0c0d10);
    const w0 = P(-hx * 0.62, hy, 0.38);
    const w1 = P(-hx * 0.13, hy, 0.56);
    g.rect(w0.x, w1.y, w1.x - w0.x, w0.y - w1.y).fill({ color: live ? pal.bright : 0x6b4a3a, alpha: glow });
    g.circle((w0.x + w1.x) / 2, (w0.y + w1.y) / 2, 0.4).fill({ color: pal.hot, alpha: 0.18 * glow });
    // A cooling fan on the side face that spins while it runs.
    const fan = P(hx, 0, 0.42);
    g.ellipse(fan.x, fan.y, 0.14, 0.17).fill(0x0c0d10);
    const spin = live ? t * 30 : 0.4;
    for (let i = 0; i < 3; i++) {
      const a0 = spin + (i * Math.PI * 2) / 3;
      g.moveTo(fan.x, fan.y)
        .lineTo(fan.x + Math.cos(a0) * 0.12, fan.y + Math.sin(a0) * 0.15)
        .stroke({ width: 0.035, color: 0x9aa3b2, cap: 'round' });
    }
    // Exhaust stack with puffs of smoke, thicker when the engine is hurt.
    const stack = P(-hx * 0.55, -hy * 0.5, hz);
    g.rect(stack.x - 0.06, stack.y - 0.3, 0.12, 0.3).fill(0x2a2e35);
    g.rect(stack.x - 0.075, stack.y - 0.32, 0.15, 0.05).fill(0x14161a);
    if (!dead) {
      const puffs = en.k < 0.5 ? 4 : 2;
      for (let i = 0; i < puffs; i++) {
        const u = (t * 0.9 + i / puffs) % 1;
        g.circle(stack.x + Math.sin(t * 3 + i) * 0.05 + u * 0.1, stack.y - 0.34 - u * 0.7, 0.05 + 0.1 * u).fill({
          color: en.k < 0.5 ? 0x3c3c42 : 0x777780,
          alpha: 0.5 * (1 - u),
        });
      }
    }
    // Health bar over it.
    const top = P(0, 0, hz + 0.45);
    g.rect(top.x - 0.32, top.y, 0.64, 0.07).fill({ color: 0x000000, alpha: 0.65 });
    g.rect(top.x - 0.31, top.y + 0.01, 0.62 * Math.max(0, en.k), 0.05).fill(
      en.k > 0.5 ? 0x6bd36b : en.k > 0.25 ? 0xe8c24a : 0xe0503a,
    );
    // The cable: a thick dark sheath with a lighter core, a plug at the neck and a socket on the engine.
    const neck0 = iso(en.ownerX, en.ownerY, en.neckZ);
    const neck = { x: neck0.x + en.neckDx, y: neck0.y };
    const sock = P(-hx, 0, hz * 0.75);
    if (!en.cut) {
      const mid = { x: (neck.x + sock.x) / 2, y: Math.max(neck.y, sock.y) + 0.22 };
      g.moveTo(neck.x, neck.y)
        .quadraticCurveTo(mid.x, mid.y, sock.x, sock.y)
        .stroke({ width: 0.07, color: 0x0c0d10, cap: 'round' });
      g.moveTo(neck.x, neck.y)
        .quadraticCurveTo(mid.x, mid.y, sock.x, sock.y)
        .stroke({ width: 0.035, color: live ? pal.hot : 0x6b4a3a, alpha: 0.9, cap: 'round' });
      // Energy beads run along it toward him while it mends.
      if (live)
        for (let i = 0; i < 3; i++) {
          const u = 1 - ((t * 0.9 + i / 3) % 1);
          const bx = (1 - u) * (1 - u) * neck.x + 2 * (1 - u) * u * mid.x + u * u * sock.x;
          const by = (1 - u) * (1 - u) * neck.y + 2 * (1 - u) * u * mid.y + u * u * sock.y;
          g.circle(bx, by, 0.035).fill({ color: pal.core, alpha: 0.9 });
        }
      g.circle(neck.x, neck.y, 0.05).fill(0x9aa3b2);
      g.circle(sock.x, sock.y, 0.05).fill(0x9aa3b2);
    } else {
      g.moveTo(neck.x, neck.y)
        .quadraticCurveTo(neck.x, neck.y + 0.35, neck.x - 0.1, neck.y + 0.55)
        .stroke({ width: 0.06, color: 0x0c0d10, cap: 'round' });
      g.moveTo(sock.x, sock.y)
        .quadraticCurveTo(sock.x, sock.y + 0.3, sock.x + 0.12, sock.y + 0.5)
        .stroke({ width: 0.06, color: 0x0c0d10, cap: 'round' });
      if (Math.sin(t * 25) > 0) {
        g.circle(neck.x - 0.1, neck.y + 0.55, 0.06).fill({ color: pal.core, alpha: 0.95 });
        g.circle(sock.x + 0.12, sock.y + 0.5, 0.06).fill({ color: pal.core, alpha: 0.95 });
      }
    }
  }

  /**
   * One Mechanical Upgrade rocket: it climbs out of the launcher on a flame, then comes down steeply onto a spot marked with a closing crosshair,
   * which is the same circle the blast covers. `k` is the warning's progress (0..1).
   */
  private drawRocket(f: Graphics, g: Graphics, tg: Telegraph, input: AbilityVfxInput, k: number, t: number): void {
    const pal = tg.def.look?.palette ?? FIRE;
    const pulse = 0.7 + 0.3 * Math.sin(t * 20);
    // The ground marker: the blast circle, a closing inner ring, crosshair ticks and hazard dashes.
    f.circle(tg.x, tg.y, tg.radiusM).fill({ color: pal.deep, alpha: 0.16 + 0.14 * k });
    f.circle(tg.x, tg.y, tg.radiusM).stroke({ width: 0.06, color: pal.bright, alpha: pulse });
    f.circle(tg.x, tg.y, tg.radiusM * (1 - 0.85 * k)).stroke({ width: 0.04, color: pal.core, alpha: 0.8 });
    for (let i = 0; i < 4; i++) {
      const a0 = (i * Math.PI) / 2 + k * 1.2;
      f.moveTo(tg.x + Math.cos(a0) * tg.radiusM * 0.55, tg.y + Math.sin(a0) * tg.radiusM * 0.55)
        .lineTo(tg.x + Math.cos(a0) * tg.radiusM * 1.1, tg.y + Math.sin(a0) * tg.radiusM * 1.1)
        .stroke({ width: 0.05, color: pal.bright, alpha: 0.85 });
    }
    const launcher = (input.launchers ?? []).find((l) => l.casterId === tg.casterId);
    const split = 0.3;
    let pos: { x: number; y: number };
    let dirY: 1 | -1;
    if (k < split) {
      // Climbing out of the shoulder, straight up.
      const u = k / split;
      const rise = 0.4 + u * u * 6;
      const o = launcher ? iso(launcher.x, launcher.y, launcher.shoulderZ + rise) : iso(tg.x, tg.y, 6);
      pos = { x: o.x + (launcher ? launcher.side * 0.3 + launcher.dx : 0), y: o.y };
      dirY = -1;
      this.emitAt(launcher?.x ?? tg.x, launcher?.y ?? tg.y, (launcher?.shoulderZ ?? 1) + rise, 2, 0.3, 0.45, 0.12);
    } else {
      // Falling on the marker from high above.
      const u = (k - split) / (1 - split);
      const z = 0.35 + (1 - u * u) * 9;
      pos = iso(tg.x, tg.y, z);
      dirY = 1;
      this.emitAt(tg.x, tg.y, z + 0.4, 2, 0.3, 0.5, 0.13);
    }
    this.drawRocketBody(f, g, pos, dirY, pal, t, k < split ? k / split : 1);
  }

  /** The rocket itself: a shaded cylinder with banding, an ogive warhead, swept fins, a flared nozzle, a layered flame and a smoke ribbon behind. */
  private drawRocketBody(
    f: Graphics,
    g: Graphics,
    pos: { x: number; y: number },
    dir: 1 | -1,
    pal: Palette,
    t: number,
    speedK: number,
  ): void {
    const R = 0.1;
    // Local axis: u along the nose, v sideways.
    const P = (u: number, v: number) => ({ x: pos.x + v, y: pos.y + dir * u });
    const poly = (target: Graphics, pts: { x: number; y: number }[], fill: number, alpha = 1) =>
      target.poly(pts.flatMap((q) => [q.x, q.y])).fill({ color: fill, alpha });
    const flick = 0.85 + 0.15 * Math.sin(t * 50);
    // Smoke ribbon behind it, widening and fading.
    for (let i = 1; i <= 9; i++) {
      const back = i * 0.17;
      const q = P(-0.4 - back, Math.sin(t * 9 + i) * 0.03 * i);
      g.circle(q.x, q.y, 0.07 + i * 0.03).fill({ color: i < 3 ? 0x8a8f9a : 0x555a64, alpha: 0.42 * (1 - i / 10) });
    }
    // Flame: a wide hot glow, then orange, yellow and white-hot cores, longer and steadier as it speeds up.
    const len = (1.0 + 0.6 * speedK) * flick;
    g.circle(P(-0.6, 0).x, P(-0.6, 0).y, 0.2).fill({ color: pal.hot, alpha: 0.14 });
    poly(g, [P(-0.36, -R * 0.85), P(-0.36 - len, 0), P(-0.36, R * 0.85)], pal.deep, 0.75);
    poly(g, [P(-0.36, -R * 0.7), P(-0.36 - len * 0.78, 0), P(-0.36, R * 0.7)], pal.hot, 0.9);
    poly(g, [P(-0.36, -R * 0.5), P(-0.36 - len * 0.55, 0), P(-0.36, R * 0.5)], pal.bright, 0.95);
    poly(g, [P(-0.36, -R * 0.25), P(-0.36 - len * 0.3, 0), P(-0.36, R * 0.25)], pal.core, 1);
    // Rear fins (swept), behind the body so the cylinder overlaps their roots.
    for (const sd of [-1, 1]) {
      poly(g, [P(-0.1, sd * R), P(-0.38, sd * R * 2.5), P(-0.38, sd * R * 1.9), P(-0.3, sd * R)], 0x2f343d);
      g.poly(
        [P(-0.1, sd * R), P(-0.38, sd * R * 2.5), P(-0.38, sd * R * 1.9), P(-0.3, sd * R)].flatMap((q) => [q.x, q.y]),
      ).stroke({ width: 0.015, color: 0x14161a });
    }
    // Nozzle: a dark flared bell.
    poly(g, [P(-0.3, -R * 0.8), P(-0.42, -R * 1.15), P(-0.42, R * 1.15), P(-0.3, R * 0.8)], 0x1b1e24);
    poly(g, [P(-0.4, -R * 0.85), P(-0.42, -R * 1.15), P(-0.42, R * 1.15), P(-0.4, R * 0.85)], 0x6b4a3a);
    // Body: three shaded strips make it read as a round tube lit from one side.
    poly(g, [P(-0.32, -R), P(0.22, -R), P(0.22, -R * 0.3), P(-0.32, -R * 0.3)], 0x4a515e);
    poly(g, [P(-0.32, -R * 0.3), P(0.22, -R * 0.3), P(0.22, R * 0.35), P(-0.32, R * 0.35)], 0x7b8494);
    poly(g, [P(-0.32, R * 0.35), P(0.22, R * 0.35), P(0.22, R), P(-0.32, R)], 0x9aa3b2);
    poly(g, [P(-0.32, R * 0.5), P(0.22, R * 0.5), P(0.22, R * 0.62), P(-0.32, R * 0.62)], 0xdfe6f2, 0.7);
    // Painted bands and a hazard stripe.
    poly(g, [P(0.1, -R), P(0.15, -R), P(0.15, R), P(0.1, R)], pal.hot);
    poly(g, [P(-0.02, -R), P(0.02, -R), P(0.02, R), P(-0.02, R)], 0x14161a);
    // Warhead: an ogive of stacked slices, narrowing to the tip, shaded the same way.
    const slices = 7;
    for (let i = 0; i < slices; i++) {
      const u0 = 0.22 + (i / slices) * 0.4;
      const u1 = 0.22 + ((i + 1) / slices) * 0.4;
      const r0 = R * Math.sqrt(Math.max(0, 1 - ((u0 - 0.22) / 0.4) ** 2));
      const r1 = R * Math.sqrt(Math.max(0, 1 - ((u1 - 0.22) / 0.4) ** 2));
      poly(g, [P(u0, -r0), P(u1, -r1), P(u1, r1), P(u0, r0)], 0xc4462b);
      poly(g, [P(u0, r0 * 0.1), P(u1, r1 * 0.1), P(u1, r1), P(u0, r0)], 0xf0795a, 0.85);
    }
    g.circle(P(0.62, 0).x, P(0.62, 0).y, 0.018).fill(0xffe2d0);
    // Outline of the whole tube.
    g.poly([P(-0.32, -R), P(0.22, -R), P(0.22, R), P(-0.32, R)].flatMap((q) => [q.x, q.y])).stroke({
      width: 0.02,
      color: 0x14161a,
      alpha: 0.9,
    });
  }

  /**
   * A shoulder launcher: a bracket bolted to the shoulder, a thick shaded tube leaning outward with a hazard band and a ribbed grip, an open muzzle
   * showing a dark bore with a hot glow that rises as the next rocket nears, and heat shimmer. A wrecked one hangs dark and smokes.
   */
  private drawLauncher(
    f: Graphics,
    g: Graphics,
    ln: NonNullable<AbilityVfxInput['launchers']>[number],
    t: number,
  ): void {
    const pal = ln.palette ?? FIRE;
    const c0 = iso(ln.x, ln.y, ln.shoulderZ + 0.08);
    const c = { x: c0.x + ln.dx, y: c0.y };
    const lean = ln.side * 0.45 + ln.rot; // away from the body's up, turning with it
    const base = { x: c.x + Math.cos(ln.rot) * ln.side * 0.26, y: c.y + Math.sin(ln.rot) * ln.side * 0.26 };
    // Local: a along the tube (up), b across it.
    const P = (a: number, b: number) => ({
      x: base.x + Math.sin(lean) * a + Math.cos(lean) * b,
      y: base.y - Math.cos(lean) * a + Math.sin(lean) * b,
    });
    const flat = (pts: { x: number; y: number }[]) => pts.flatMap((q) => [q.x, q.y]);
    const wrecked = ln.k <= 0;
    const tubeLen = 0.38;
    const r = 0.095;
    // Bracket: a plate on the shoulder with two bolts and a strut to the tube.
    const plate = [
      P(-0.06, -0.15 * ln.side),
      P(-0.06, 0.15 * ln.side),
      P(0.06, 0.12 * ln.side),
      P(0.06, -0.12 * ln.side),
    ];
    g.poly(flat(plate)).fill(0x2a2e35);
    g.poly(flat(plate)).stroke({ width: 0.02, color: 0x0c0d10 });
    for (const b of [-0.09, 0.09]) g.circle(P(0, b).x, P(0, b).y, 0.018).fill(0xc9d1b0);
    if (wrecked) {
      const stub = [P(0, -r), P(0.18, -r * 0.7), P(0.14, r * 0.5), P(0, r)];
      g.poly(flat(stub)).fill(0x2d3138);
      for (let i = 0; i < 3; i++) {
        const u = (t * 0.7 + i / 3) % 1;
        g.circle(P(0.2 + u * 0.5, Math.sin(t * 4 + i) * 0.05).x, P(0.2 + u * 0.5, 0).y, 0.05 + 0.08 * u).fill({
          color: 0x3c3c42,
          alpha: 0.5 * (1 - u),
        });
      }
      return;
    }
    const tone = ln.k > 0.35 ? 1 : 0.7; // a battered launcher is duller
    const shade = (v: number) => {
      const ch = Math.round(v * tone);
      return (ch << 16) | (ch << 8) | Math.min(255, Math.round(ch * 1.08));
    };
    // The tube: three strips (dark, mid, highlight) so it reads round, then a specular line and the outline.
    g.poly(flat([P(0, -r), P(tubeLen, -r), P(tubeLen, -r * 0.3), P(0, -r * 0.3)])).fill(shade(0x40));
    g.poly(flat([P(0, -r * 0.3), P(tubeLen, -r * 0.3), P(tubeLen, r * 0.35), P(0, r * 0.35)])).fill(shade(0x6c));
    g.poly(flat([P(0, r * 0.35), P(tubeLen, r * 0.35), P(tubeLen, r), P(0, r)])).fill(shade(0x92));
    g.poly(flat([P(0.02, r * 0.55), P(tubeLen, r * 0.55), P(tubeLen, r * 0.68), P(0.02, r * 0.68)])).fill({
      color: 0xe6ecf6,
      alpha: 0.65,
    });
    // Hazard band and ribbed grip.
    for (let i = 0; i < 2; i++) {
      const a0 = 0.1 + i * 0.045;
      g.poly(flat([P(a0, -r), P(a0 + 0.022, -r), P(a0 + 0.022, r), P(a0, r)])).fill(i % 2 === 0 ? 0xd8c63a : 0x14161a);
    }
    for (let i = 0; i < 3; i++) {
      const a0 = 0.22 + i * 0.05;
      g.moveTo(P(a0, -r).x, P(a0, -r).y)
        .lineTo(P(a0, r).x, P(a0, r).y)
        .stroke({ width: 0.018, color: 0x14161a, alpha: 0.7 });
    }
    // Muzzle collar and the open bore: a lit, ringed ellipse with a dark mouth and a glow that builds with the charge.
    g.poly(
      flat([
        P(tubeLen - 0.02, -r * 1.2),
        P(tubeLen + 0.05, -r * 1.2),
        P(tubeLen + 0.05, r * 1.2),
        P(tubeLen - 0.02, r * 1.2),
      ]),
    ).fill(shade(0x2a));
    const mouth = P(tubeLen + 0.05, 0);
    g.ellipse(mouth.x, mouth.y, r * 1.15, r * 0.55).fill(0x0c0d10);
    const heat = 0.2 + 0.8 * ln.charge;
    g.ellipse(mouth.x, mouth.y, r * 0.8, r * 0.38).fill({ color: pal.hot, alpha: 0.35 + 0.55 * heat });
    g.ellipse(mouth.x, mouth.y, r * 0.4, r * 0.2).fill({ color: pal.core, alpha: 0.4 + 0.5 * heat });
    g.circle(mouth.x, mouth.y, 0.14 + 0.12 * ln.charge).fill({ color: pal.bright, alpha: 0.16 + 0.22 * ln.charge });
    // Status light on the side: green while healthy, amber then red as it is worn down.
    const light = ln.k > 0.6 ? 0x6bd36b : ln.k > 0.3 ? 0xe8c24a : 0xe0503a;
    g.circle(P(0.05, r * 0.2).x, P(0.05, r * 0.2).y, 0.02).fill({ color: light, alpha: 0.6 + 0.4 * Math.sin(t * 6) });
    g.poly(flat([P(0, -r), P(tubeLen, -r), P(tubeLen, r), P(0, r)])).stroke({
      width: 0.022,
      color: 0x0c0d10,
      alpha: 0.95,
    });
    // Heat shimmer above the bore as it charges.
    if (ln.charge > 0.6)
      g.circle(mouth.x + Math.sin(t * 20) * 0.02, mouth.y - 0.08 - ((t * 0.6) % 0.2), 0.04).fill({
        color: pal.bright,
        alpha: 0.35 * ln.charge,
      });
  }

  /**
   * A landmine on the floor (Chemical Trap): a flat olive disc with a dark rim, a raised pressure plate, three trigger
   * prongs and a blinking light (red while arming, a steady green pulse once live). The trigger ring is faint on the
   * floor so everyone, friend or foe, can see exactly where it will go off.
   */
  private landmine(f: Graphics, air: Graphics, c: Cloud, t: number): void {
    const m = c.mine;
    if (!m) return;
    const g = this.mineLayer(c, air);
    const live = m.dormantS >= c.armS;
    const pal = c.def.look?.palette ?? FIRE;
    const drop = Math.min(1, m.dormantS / 0.25);
    f.circle(c.x, c.y, 0.36).fill({ color: 0x000000, alpha: 0.3 * drop });
    if (m.magnet) {
      // A magnetic mine: a steel disc with an orange horseshoe magnet and field rings drawing inward while it is armed.
      f.circle(c.x, c.y, 0.32).fill(0x3a3f48);
      f.circle(c.x, c.y, 0.32).stroke({ width: 0.04, color: 0x0d0f12, alpha: 1 });
      arcPath(f, c.x, c.y, 0.18, Math.PI * 0.15, Math.PI * 0.85).stroke({ width: 0.07, color: pal.hot, alpha: 1 });
      arcPath(f, c.x, c.y, 0.18, Math.PI * 1.15, Math.PI * 1.85).stroke({ width: 0.07, color: 0xc9ced8, alpha: 1 });
      if (live)
        for (let i = 0; i < 3; i++) {
          const k = 1 - ((t * 0.7 + i / 3) % 1);
          f.circle(c.x, c.y, 0.4 + (m.magnet.radiusM - 0.4) * k).stroke({
            width: 0.02,
            color: pal.bright,
            alpha: 0.32 * (1 - k),
          });
        }
      const topM = iso(c.x, c.y, 0.08);
      const blinkM = live ? 0.55 + 0.45 * Math.sin(t * 5) : Math.sin(t * 14) > 0 ? 1 : 0.15;
      g.circle(topM.x, topM.y - 0.03, 0.07).fill({ color: live ? pal.bright : 0xff4a3a, alpha: blinkM });
      return;
    }
    f.circle(c.x, c.y, 0.32).fill(0x2f3822);
    f.circle(c.x, c.y, 0.32).stroke({ width: 0.04, color: 0x10160b, alpha: 1 });
    f.circle(c.x, c.y, 0.2).fill(0x56633a);
    f.circle(c.x, c.y, 0.2).stroke({ width: 0.025, color: 0x1c240f, alpha: 1 });
    // Hazard ticks around the rim.
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      f.moveTo(c.x + Math.cos(a) * 0.24, c.y + Math.sin(a) * 0.24)
        .lineTo(c.x + Math.cos(a) * 0.3, c.y + Math.sin(a) * 0.3)
        .stroke({ width: 0.03, color: i % 2 === 0 ? 0xd8c63a : 0x10160b, alpha: 1 });
    }
    if (live) f.circle(c.x, c.y, m.triggerRadiusM).stroke({ width: 0.025, color: pal.bright, alpha: 0.28 });
    // The raised plate and prongs stand a little above the floor; the light blinks on top.
    const top = iso(c.x, c.y, 0.07);
    g.ellipse(top.x, top.y, 0.15, 0.15 * ISO_T + 0.02).fill({ color: 0x6f7f4a, alpha: 1 });
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.5;
      const q = iso(c.x + Math.cos(a) * 0.13, c.y + Math.sin(a) * 0.13, 0.1);
      g.circle(q.x, q.y, 0.025).fill(0xc9d1b0);
    }
    const blink = live ? 0.55 + 0.45 * Math.sin(t * 5) : Math.sin(t * 14) > 0 ? 1 : 0.15;
    const light = live ? pal.bright : 0xff4a3a;
    g.circle(top.x, top.y - 0.03, 0.075).fill({ color: light, alpha: 0.28 * blink });
    g.circle(top.x, top.y - 0.03, 0.04).fill({ color: light, alpha: blink });
  }

  /** A grenade: shadow, body (tumbling in flight), pin ring and a fuse light that blinks faster as it runs down. */
  private grenade(f: Graphics, g: Graphics, gr: Grenade, t: number): void {
    const d = gr.def.delivery;
    if (d.type !== 'grenade') return;
    const r = 0.13;
    const lift = Math.max(0, gr.z);
    f.ellipse(gr.x, gr.y, r * (1.3 - Math.min(0.5, lift * 0.2)), r * 0.9).fill({ color: 0x000000, alpha: 0.28 });
    const c = iso(gr.x, gr.y, lift + r);
    const spin = gr.state === 'flying' ? t * 16 : 0;
    const rot = (x: number, y: number) => ({
      x: c.x + x * Math.cos(spin) - y * Math.sin(spin),
      y: c.y + x * Math.sin(spin) + y * Math.cos(spin),
    });
    const body = [rot(-r, -r * 0.8), rot(r, -r * 0.8), rot(r * 1.05, r * 0.9), rot(-r * 1.05, r * 0.9)].flatMap((q) => [
      q.x,
      q.y,
    ]);
    g.circle(c.x, c.y, r * 1.1).fill({ color: 0x4a5a30, alpha: 1 });
    g.poly(body).fill({ color: 0x4a5a30, alpha: 1 });
    g.circle(c.x, c.y, r * 1.1).stroke({ width: 0.02, color: 0x10160b, alpha: 1 });
    const cap = [
      rot(-r * 0.45, -r * 1.35),
      rot(r * 0.45, -r * 1.35),
      rot(r * 0.45, -r * 0.8),
      rot(-r * 0.45, -r * 0.8),
    ].flatMap((q) => [q.x, q.y]);
    g.poly(cap).fill(0x6d6f7a);
    if (gr.state === 'flying') return;
    const total = gr.state === 'stuck' ? d.stickFuseS : d.fuseS;
    const hurry = 1 - Math.max(0, gr.fuseLeftS) / total;
    const blink = Math.sin(t * (14 + hurry * 40)) > 0 ? 1 : 0.25;
    g.circle(c.x, c.y - r * 0.2, r * 0.9).fill({ color: 0xff4a2a, alpha: 0.3 * blink });
    g.circle(c.x, c.y - r * 0.2, r * 0.4).fill({ color: 0xff7a4a, alpha: blink });
    if (gr.state === 'stuck')
      g.circle(c.x, c.y, r * (1.6 + hurry)).stroke({ width: 0.02, color: 0xff4a2a, alpha: 0.6 * blink });
  }

  /** A thrown poison jar: a glass jar with glowing liquid and a metal lid, tumbling end over end, glowing green. */
  private flyingJar(g: Graphics, c: { x: number; y: number }, p: Projectile, pal: Palette, t: number): void {
    const spin = t * 14 + p.x * 3 + p.y * 2;
    const r = 0.17;
    const rot = (x: number, y: number) => ({
      x: c.x + x * Math.cos(spin) - y * Math.sin(spin),
      y: c.y + x * Math.sin(spin) + y * Math.cos(spin),
    });
    g.circle(c.x, c.y, r * 3.2).fill({ color: pal.bright, alpha: 0.18 });
    g.circle(c.x, c.y, r * 2.1).fill({ color: pal.hot, alpha: 0.25 });
    const body = [rot(-r, -r * 0.95), rot(r, -r * 0.95), rot(r, r * 0.95), rot(-r, r * 0.95)].flatMap((q) => [
      q.x,
      q.y,
    ]);
    g.poly(body).fill(0x14210c);
    const liquid = [
      rot(-r * 0.8, -r * 0.55),
      rot(r * 0.8, -r * 0.55),
      rot(r * 0.8, r * 0.8),
      rot(-r * 0.8, r * 0.8),
    ].flatMap((q) => [q.x, q.y]);
    g.poly(liquid).fill({ color: 0x5fe02a, alpha: 0.95 });
    const glint = [
      rot(-r * 0.55, -r * 0.4),
      rot(-r * 0.15, -r * 0.4),
      rot(-r * 0.15, r * 0.5),
      rot(-r * 0.55, r * 0.5),
    ].flatMap((q) => [q.x, q.y]);
    g.poly(glint).fill({ color: 0xc8ffa0, alpha: 0.8 });
    const lid = [
      rot(-r * 0.7, -r * 1.45),
      rot(r * 0.7, -r * 1.45),
      rot(r * 0.7, -r * 0.95),
      rot(-r * 0.7, -r * 0.95),
    ].flatMap((q) => [q.x, q.y]);
    g.poly(lid).fill(0x4b4d57);
    // A fading smear along the throw.
    p.trail.forEach((q, i) => {
      const k = (i + 1) / (p.trail.length + 1);
      const d = iso(q.x, q.y, BOLT_HEIGHT_M);
      g.circle(d.x, d.y, r * 0.8 * k).fill({ color: pal.hot, alpha: 0.3 * k });
    });
  }

  /** A magic projectile in flight: a shadow, a tapering tail of flame streaming behind, and the core. */
  /**
   * One jagged bolt between two screen points: a polyline that wanders sideways (more in the middle, none at the ends), drawn as a soft
   * glow, the bolt and a white-hot core. `seed` fixes the shape, so it holds still for a flicker frame and then snaps to a new one.
   */
  private bolt(
    g: Graphics,
    a: { x: number; y: number },
    b: { x: number; y: number },
    jag: number,
    seed: number,
    pal: Palette,
    alpha: number,
    thickness: number,
  ): { x: number; y: number }[] {
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len < 0.02) return [];
    const nx = -(b.y - a.y) / len;
    const ny = (b.x - a.x) / len;
    const steps = Math.max(3, Math.round(len / 0.16));
    const pts: { x: number; y: number }[] = [{ x: a.x, y: a.y }];
    for (let i = 1; i < steps; i++) {
      const u = i / steps;
      const off = (hash01(seed + i * 13) - 0.5) * 2 * jag * Math.sin(u * Math.PI) ** 0.6;
      pts.push({ x: a.x + (b.x - a.x) * u + nx * off, y: a.y + (b.y - a.y) * u + ny * off });
    }
    pts.push({ x: b.x, y: b.y });
    // The air round it lights up; the bolt itself is a string of round, white-hearted rods.
    g.moveTo(pts[0]!.x, pts[0]!.y);
    for (let i = 1; i < pts.length; i++) g.lineTo(pts[i]!.x, pts[i]!.y);
    g.stroke({ width: 0.15 * thickness, color: pal.hot, alpha: 0.2 * alpha, cap: 'round', join: 'round' });
    const wide = 0.045 * thickness;
    for (let i = 1; i < pts.length; i++) {
      const [q0, q1] = [pts[i - 1]!, pts[i]!];
      const l = Math.hypot(q1.x - q0.x, q1.y - q0.y) || 1;
      const [ox, oy] = [((q1.x - q0.x) / l) * wide * 0.6, ((q1.y - q0.y) / l) * wide * 0.6];
      this.vol.tube(q0.x - ox, q0.y - oy, q1.x + ox, q1.y + oy, wide, pal, alpha, 0, VOLUME.rod);
    }
    return pts;
  }

  /**
   * Voltar's Thunder Circuit: not a smooth stream but a violent discharge. A faint flickering corridor shows what it can hit; inside it a
   * jagged main bolt and a lesser twin snap to new shapes every few frames, branches fork off the main bolt, crackling arcs spit at the
   * far end, and a white flash burns at the hands.
   */
  private lightningBeam(f: Graphics, g: Graphics, b: Beam, widthM: number, amount: number, t: number): void {
    const pal = b.def.look?.palette ?? FIRE;
    const a0 = iso(b.from.x, b.from.y, BEAM_HEIGHT_M);
    const a1 = iso(b.to.x, b.to.y, BEAM_HEIGHT_M);
    const flick = Math.floor(t * 26);
    const flash = 0.6 + 0.4 * hash01(flick * 3.7);
    f.moveTo(b.from.x, b.from.y)
      .lineTo(b.to.x, b.to.y)
      .stroke({ width: widthM * amount, color: pal.deep, alpha: 0.14 * amount * flash, cap: 'round' });
    const len = Math.hypot(a1.x - a0.x, a1.y - a0.y) || 1;
    const jag = Math.min(0.55, 0.16 + len * 0.045) * widthM * 1.1;
    const main = this.bolt(g, a0, a1, jag, flick * 11 + 5, pal, amount, 1);
    this.bolt(g, a0, a1, jag * 1.3, flick * 17 + 91, pal, 0.55 * amount, 0.55);
    // Branches: forks off the main bolt, each a short jagged bolt that kinks off at an angle.
    for (let i = 1; i < main.length - 1; i++) {
      if (hash01(flick * 29 + i * 7) > 0.42) continue;
      const p = main[i]!;
      const side = hash01(flick * 5 + i) > 0.5 ? 1 : -1;
      const dir = Math.atan2(a1.y - a0.y, a1.x - a0.x) + side * (0.5 + hash01(flick + i * 3) * 0.7);
      const bl = (0.4 + hash01(flick * 2 + i * 9) * 0.9) * widthM * 1.4;
      const end = { x: p.x + Math.cos(dir) * bl, y: p.y + Math.sin(dir) * bl };
      const fork = this.bolt(g, p, end, bl * 0.35, flick * 31 + i * 101, pal, 0.8 * amount, 0.55);
      if (fork.length > 3 && hash01(flick + i * 11) > 0.6) {
        const q = fork[fork.length - 2]!;
        const d2 = dir + (hash01(flick * 9 + i) - 0.5) * 1.4;
        this.bolt(
          g,
          q,
          { x: q.x + Math.cos(d2) * bl * 0.5, y: q.y + Math.sin(d2) * bl * 0.5 },
          bl * 0.2,
          flick * 41 + i,
          pal,
          0.6 * amount,
          0.4,
        );
      }
    }
    // The ends: a flash at the hands and crackling arcs where it strikes.
    for (const [p, r] of [
      [a0, 0.34],
      [a1, 0.46],
    ] as const) {
      this.core(p.x, p.y, r * 0.42 * (0.7 + 0.5 * flash) * amount, pal, t);
      this.pool.light(p === a0 ? b.from.x : b.to.x, p === a0 ? b.from.y : b.to.y, 1.8 * flash, pal, 0.7 * amount);
    }
    for (let i = 0; i < 4; i++) {
      const ang = hash01(flick * 13 + i * 23) * Math.PI * 2;
      const al = 0.3 + 0.5 * hash01(flick + i);
      this.bolt(
        g,
        a1,
        { x: a1.x + Math.cos(ang) * 0.5, y: a1.y + Math.sin(ang) * 0.4 },
        0.12,
        flick * 53 + i * 7,
        pal,
        al * amount,
        0.5,
      );
    }
  }

  /**
   * Magix's line of tied scarves (Reaper Hook): separate pieces of fabric in his colours, knotted together, streaming from the cuff to a knife.
   * Taut it is a straight line; slack it flutters. While it is being gathered back (`reel` 0..1) the pieces bunch up and ruffle as the line
   * shortens, and fade into the sleeve over the last of it. The knife keeps its place at the end, its trail behind it.
   */
  private scarfLine(
    g: Graphics,
    a0: { x: number; y: number },
    a1: { x: number; y: number },
    len: number,
    st: { blade: 'spin' | 'hooked' | 'embedded'; reel?: number },
    t: number,
  ): void {
    const COLOURS = [0xb3263a, 0xf6f3ee, 0x6a2fb0, 0xe3b94a] as const;
    const INK = 0x1b1224;
    const ux = (a1.x - a0.x) / len;
    const uy = (a1.y - a0.y) / len;
    const nx = -uy;
    const ny = ux;
    const reel = st.reel ?? 0;
    const fade = reel > 0.7 ? 1 - (reel - 0.7) / 0.3 : 1;
    // It is pulled tight while the knife holds in the floor, however much of it is already back up his sleeve.
    const slack = st.blade === 'embedded' ? 0.012 : reel > 0 ? 0.06 + 0.1 * reel : st.blade === 'spin' ? 0.07 : 0.015;
    // The pieces are thin strips; as the line is drawn back into the sleeve (reeling in, or Magix being pulled along it) they get shorter and
    // gather, so the line visibly shrinks into the cuff rather than just ending sooner.
    const SECTION = 0.3 - 0.14 * Math.min(1, reel);
    const n = Math.max(2, Math.round(len / SECTION));
    const at = (u: number): { x: number; y: number } => {
      const wave = Math.sin(u * Math.PI) * Math.sin(t * 13 - u * 9) * slack * Math.min(1, len * 0.4);
      return { x: a0.x + (a1.x - a0.x) * u + nx * wave, y: a0.y + (a1.y - a0.y) * u + ny * wave };
    };
    const W = 0.036; // a thin strip of fabric
    for (let i = 0; i < n; i++) {
      const u0 = i / n;
      const u1 = (i + 1) / n;
      const p0 = at(u0);
      const p1 = at(u1);
      const mid = at((u0 + u1) / 2);
      const col = COLOURS[i % COLOURS.length]!;
      const flutter = 1 + 0.4 * Math.sin(t * 9 + i * 1.7) * (reel > 0 ? 1.5 : 1);
      const bx = mid.x + nx * W * flutter * Math.sin(t * 8 + i);
      const by = mid.y + ny * W * flutter * Math.sin(t * 8 + i);
      g.moveTo(p0.x, p0.y)
        .quadraticCurveTo(bx, by, p1.x, p1.y)
        .stroke({ width: W * 2 + 0.012, color: INK, alpha: 0.8 * fade, cap: 'butt' });
      g.moveTo(p0.x, p0.y)
        .quadraticCurveTo(bx, by, p1.x, p1.y)
        .stroke({ width: W * 2, color: col, alpha: fade, cap: 'butt' });
    }
    // The knots that tie one scarf to the next: a clear pale knot with a dark outline and two little tails, so every join can be seen.
    for (let i = 1; i < n; i++) {
      const p = at(i / n);
      const ang = Math.atan2(uy, ux) + Math.sin(t * 7 + i * 2.3) * 0.5;
      const cx = Math.cos(ang);
      const cy = Math.sin(ang);
      for (const sd of [-1, 1]) {
        g.moveTo(p.x, p.y)
          .lineTo(p.x + (cx * 0.5 - cy * sd * 0.7) * 0.07, p.y + (cy * 0.5 + cx * sd * 0.7) * 0.07)
          .stroke({ width: 0.02, color: INK, alpha: fade, cap: 'round' });
        g.moveTo(p.x, p.y)
          .lineTo(p.x + (cx * 0.5 - cy * sd * 0.7) * 0.07, p.y + (cy * 0.5 + cx * sd * 0.7) * 0.07)
          .stroke({ width: 0.011, color: COLOURS[i % COLOURS.length]!, alpha: fade, cap: 'round' });
      }
      g.circle(p.x, p.y, 0.05).fill({ color: 0xfff4c2, alpha: fade }).stroke({ width: 0.018, color: INK, alpha: fade });
    }
    // Being drawn into the sleeve: a small bundle of scarf ends fluttering at the cuff that grows as the line shortens.
    if (reel > 0) {
      const pieces = 2 + Math.round(4 * Math.min(1, reel));
      for (let k = 0; k < pieces; k++) {
        const ang = Math.atan2(uy, ux) + Math.PI + (k - pieces / 2) * 0.35 + Math.sin(t * 11 + k) * 0.2;
        const L = (0.12 + 0.1 * Math.min(1, reel)) * (0.7 + 0.3 * Math.sin(t * 9 + k * 2));
        const ex = a0.x + Math.cos(ang) * L;
        const ey = a0.y + Math.sin(ang) * L;
        g.moveTo(a0.x, a0.y)
          .lineTo(ex, ey)
          .stroke({ width: W * 2 + 0.012, color: INK, alpha: 0.8 * fade, cap: 'round' });
        g.moveTo(a0.x, a0.y)
          .lineTo(ex, ey)
          .stroke({ width: W * 2, color: COLOURS[k % COLOURS.length]!, alpha: fade, cap: 'round' });
      }
    }
    // The knife on the end: a short, bright blade with a dark grip, pointing the way the line runs (stuck in the floor when it has bitten).
    const tip = at(1);
    const ang = st.blade === 'embedded' ? Math.PI / 2 + 0.3 * Math.sign(ux || 1) * -1 : Math.atan2(uy, ux);
    const kx = Math.cos(ang);
    const ky = Math.sin(ang);
    if (st.blade === 'spin' && reel === 0) {
      // A glinting streak behind the knife in flight.
      for (let k = 1; k <= 4; k++) {
        const tp = { x: tip.x - ux * 0.16 * k, y: tip.y - uy * 0.16 * k };
        g.circle(tp.x, tp.y, 0.045 * (1 - k / 5)).fill({ color: 0xfff4c2, alpha: 0.6 * (1 - k / 5) });
      }
    }
    g.moveTo(tip.x - kx * 0.1, tip.y - ky * 0.1)
      .lineTo(tip.x, tip.y)
      .stroke({ width: 0.05, color: 0x15151c, alpha: fade, cap: 'round' });
    // Bitten into the floor, only the root of the blade shows.
    const wideAt = 0.3;
    const half = 0.05;
    const point = st.blade === 'embedded' ? wideAt : 0.42;
    g.poly([
      tip.x,
      tip.y,
      tip.x + kx * wideAt - ky * half,
      tip.y + ky * wideAt + kx * half,
      tip.x + kx * point,
      tip.y + ky * point,
      tip.x + kx * wideAt + ky * half,
      tip.y + ky * wideAt - kx * half,
    ])
      .fill({ color: 0xe8ecf4, alpha: fade })
      .stroke({ width: 0.012, color: 0x15151c, alpha: fade, join: 'round' });
  }

  /** Kamaw's chain in the world: steel links from his hand to the far end with a little sag, and the white sickle blade on it. */
  private steelChain(
    g: Graphics,
    from: { x: number; y: number },
    to: { x: number; y: number },
    st: { blade: 'spin' | 'hooked' | 'embedded'; toZ: number; fromZ?: number; scarf?: boolean; reel?: number },
    t: number,
  ): void {
    const a0 = iso(from.x, from.y, st.fromZ ?? 0.62);
    const a1 = iso(to.x, to.y, st.toZ);
    const len = Math.hypot(a1.x - a0.x, a1.y - a0.y);
    if (len < 0.05) return;
    if (st.scarf) {
      this.scarfLine(g, a0, a1, len, st, t);
      return;
    }
    const ux = (a1.x - a0.x) / len;
    const uy = (a1.y - a0.y) / len;
    const sag = Math.min(0.35, len * 0.08);
    const Q = (k: number) => ({
      x: a0.x + (a1.x - a0.x) * k,
      y: a0.y + (a1.y - a0.y) * k + Math.sin(k * Math.PI) * sag,
    });
    const links = Math.max(3, Math.floor(len / 0.07));
    for (let i = 0; i < links; i++) {
      const p = Q((i + 0.5) / links);
      const face = i % 2 === 0;
      const pts: number[] = [];
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        const lx = Math.cos(a) * 0.042;
        const ly = Math.sin(a) * (face ? 0.024 : 0.009);
        pts.push(p.x + ux * lx - uy * ly, p.y + uy * lx + ux * ly);
      }
      g.poly(pts)
        .stroke({ width: 0.02, color: 0x14161c })
        .stroke({ width: 0.011, color: face ? 0xb8bcc8 : 0x7a808e });
    }
    // The blade: spinning end over end while it flies, otherwise pointing on along the chain (hooked) or down into the floor (embedded).
    const ang = st.blade === 'spin' ? t * 16 : st.blade === 'embedded' ? Math.PI / 2 + 0.3 : Math.atan2(uy, ux);
    const bx = Math.cos(ang);
    const by = Math.sin(ang);
    drawKama(g, a1, { x: bx, y: by }, 1, 0.9, 0.016);
  }

  private magicProjectile(f: Graphics, g: Graphics, p: Projectile, look: MagicLook, t: number): void {
    const P = iso;
    const pal = look.palette;
    const radius = p.def.delivery.type === 'projectile' ? p.def.delivery.radiusM : 0.3;
    f.circle(p.x, p.y, radius * 0.9).fill({ color: 0x000000, alpha: 0.25 });
    // Energy lights the floor it passes over.
    if (!look.flight?.thrown && !look.flight?.bullet && !look.flight?.needle && !look.flight?.jar)
      this.pool.light(p.x, p.y, radius * 3.4, pal, 0.5);
    if (look.star) {
      drawFlyingStar(f, g, P, p, t);
      return;
    }
    if (look.spell) {
      this.spells.shot(f, g, P, p, look, t);
      return;
    }
    const bz = p.z ?? BOLT_HEIGHT_M;
    const c = P(p.x, p.y, bz);
    if (look.flight?.thrown) {
      // Kahrok's thrown weapons: the real tomahawk tumbling end over end (and turning back on its return), the real spear pointing the way it flies.
      const sc = 1;
      if (look.flight.thrown === 'tomahawk') drawTomahawk(g, c.x, c.y, t * 22 * (p.back ? -1 : 1), sc, 0.012);
      else if (look.flight.thrown === 'boomerang') drawBoomerang(g, c.x, c.y, t * 26, sc * 1.1, 0.012);
      else drawSpear(g, c.x, c.y, isoAngle(p.dir), sc, 0.012);
      return;
    }
    if (look.flight?.jar) {
      this.flyingJar(g, c, p, pal, t);
      return;
    }
    // Vesper's bats and Rawa's poison glob are drawn as living things (creature-vfx.ts); the hit
    // circle is still the projectile's own.
    if (look.flight?.bat) {
      if (radius > 0.6)
        drawBatSwarm(f, g, p, pal, bz, t, radius); // a Bat Tempest swarm: the whole hit circle is bats
      else drawBatBolt(g, p, pal, bz, t);
      return;
    }
    if (look.flight?.spore) {
      drawSporeBolt(g, p, pal, bz, t);
      return;
    }
    // Kamaw's thrown sickle is drawn on the end of its chain (see `steelChain`).
    if (look.flight?.sickle) return;
    // A tornado shot is drawn as its funnel (see `funnels`), not as a bolt.
    if (look.flight?.tornado) return;
    if (look.flight?.bullet) {
      // A bullet: a short, bright tracer pointing the way it flies, with a thin fading streak behind it (small, so a rampage reads as a hail of
      // bullets rather than glowing orbs).
      const L = look.flight.bullet;
      // The world direction as it appears on screen: the isometric view maps (x, y) to ((x - y), (x + y) / 2), not to (x, y / 2).
      const sx = p.dir.x - p.dir.y;
      const sy = (p.dir.x + p.dir.y) * ISO_T;
      const sl = Math.hypot(sx, sy) || 1;
      const ux = sx / sl;
      const uy = sy / sl;
      p.trail.forEach((q, i) => {
        const k = (i + 1) / (p.trail.length + 1);
        const tc = P(q.x, q.y, bz);
        g.circle(tc.x, tc.y, 0.012 * k).fill({ color: pal.bright, alpha: 0.5 * k });
      });
      g.moveTo(c.x - ux * L, c.y - uy * L)
        .lineTo(c.x, c.y)
        .stroke({ width: 0.03, color: pal.hot, alpha: 0.55, cap: 'round' });
      g.moveTo(c.x - ux * L * 0.55, c.y - uy * L * 0.55)
        .lineTo(c.x, c.y)
        .stroke({ width: 0.016, color: pal.core, alpha: 1, cap: 'round' });
      g.circle(c.x, c.y, 0.02).fill({ color: 0xffffff, alpha: 1 });
      return;
    }
    if (look.flight?.needle) {
      drawNeedle(g, c, p.dir, look.flight.needle, pal);
      return;
    }
    if (look.flight?.wand) {
      // Wand of Misfortune: a glittering violet bolt with a sparkling, twisting trail of little stars and a gold core.
      p.trail.forEach((q, i) => {
        const k = (i + 1) / (p.trail.length + 1);
        const tc = P(q.x + Math.sin(t * 20 + i) * 0.05, q.y + Math.cos(t * 17 + i) * 0.05, BOLT_HEIGHT_M);
        this.vol.add(VOLUME.orb, tc.x, tc.y, 0.06 * k, 0.06 * k, pal, 0.8 * k, i * 0.3);
      });
      this.core(c.x, c.y, 0.11, pal, t, p.dir);
      return;
    }
    if (look.flight?.shard) {
      // A crystal shard: a long sharp diamond pointing the way it flies, a pale core streak, a glinting trail behind it.
      const ang = isoAngle(p.dir);
      p.trail.forEach((q, i) => {
        const k = (i + 1) / (p.trail.length + 1);
        const tc = P(q.x, q.y, BOLT_HEIGHT_M);
        this.vol.add(VOLUME.shard, tc.x, tc.y, 0.03 * k, 0.11 * k, pal, 0.6 * k, i * 0.3, 0, ang + Math.PI / 2 + i);
      });
      this.shine(c.x, c.y, 0.6, pal.hot, 0.8);
      const turn = 0.8 + 0.2 * Math.sin(t * 30 + p.x * 7);
      this.vol.add(VOLUME.shard, c.x, c.y, 0.11 * turn, 0.32, pal, 1, p.def.id.length * 0.13, 0, ang + Math.PI / 2);
      return;
    }
    if (look.flight?.wave || look.flight?.crescent) {
      // A sonic boom: three nested crescents of sound opening toward where it is going, with a bright leading edge.
      const ang = isoAngle(p.dir);
      if (look.flight.crescent) {
        // Chrono Slash: one wide, thin crescent of time cutting across the way it travels, gold on its edge and blue behind it,
        // with a second fainter one trailing and a bright point at each tip.
        for (let i = 2; i >= 0; i--) {
          const back = 0.25 + i * 0.32;
          const [cx, cy] = [c.x - Math.cos(ang) * back, c.y - Math.sin(ang) * back * ISO_T];
          drawCrescent(g, cx, cy, 1.05 - i * 0.12, ang, 1.25 - i * 0.15, 0.13 - i * 0.03, pal, 1 - i * 0.28);
        }
        return;
      }
      if (look.flight.screech) {
        // A screech: five thin, tight rings packed close and shivering, a piercing needle at the front.
        for (let i = 0; i < 5; i++) {
          const cx = c.x - Math.cos(ang) * i * 0.16;
          const cy = c.y - Math.sin(ang) * i * 0.16 * ISO_T;
          drawCrescent(g, cx, cy, 0.28 + i * 0.06 + 0.03 * Math.sin(t * 50 + i), ang, 0.8, 0.035, pal, 0.95 - i * 0.15);
        }
        g.moveTo(c.x - Math.cos(ang) * 0.3, c.y - Math.sin(ang) * 0.3 * ISO_T)
          .lineTo(c.x + Math.cos(ang) * 0.35, c.y + Math.sin(ang) * 0.35 * ISO_T)
          .stroke({ width: 0.05, color: pal.core, alpha: 1, cap: 'round' });
        return;
      }
      for (let i = 0; i < 3; i++) {
        const back = i * 0.32;
        const w = (0.55 + i * 0.22) * (1 + 0.06 * Math.sin(t * 26 + i));
        const cx = c.x - Math.cos(ang) * back;
        const cy = c.y - Math.sin(ang) * back * ISO_T;
        drawCrescent(g, cx, cy, w, ang, 1, 0.085 - i * 0.018, pal, 0.95 - i * 0.22);
      }
      this.vol.add(VOLUME.orb, c.x, c.y, 0.17, 0.17, pal, 1, 0.3);
      return;
    }
    if (look.flight?.debris) {
      // A flung object: a dark chunk with a violet edge, tumbling.
      this.shine(c.x, c.y, 0.55, pal.hot, 0.9);
      this.vol.add(
        VOLUME.rock,
        c.x,
        c.y,
        0.21,
        0.21,
        { deep: 0x1d1a26, hot: 0x59516e, core: pal.bright },
        1,
        0.41,
        0,
        t * 9,
      );
      return;
    }
    this.core(c.x, c.y, radius * (1.05 + 0.08 * Math.sin(t * 40)), pal, t, p.dir);
  }

  /** Clean tongues of fire standing on (x, y), up to `heightM` tall, lighting what is round their foot. */
  private flame(
    x: number,
    y: number,
    width: number,
    heightM: number,
    phase: number,
    pal: Palette = FIRE,
    /** Round someone standing there: only the outer tongues in front of them. */
    round = false,
  ): void {
    if (heightM <= 0.01 || width <= 0.005) return;
    this.shine(x, y - heightM * 0.3, Math.max(width, heightM * 0.6) * 1.7, pal.hot, 0.5);
    // One tall fire behind and two lower ones in front of it, each on its own beat.
    const beat = 0.92 + 0.08 * Math.sin(phase * 9);
    const seed = x * 0.17;
    (round ? this.rear : this.vol).flame(x, y + 0.02, width * 1.1, heightM * 1.35 * beat, pal, 1, seed);
    for (const side of [-1, 1])
      this.vol.flame(
        x + side * width * 0.6,
        y + 0.05,
        width * 0.55,
        heightM * (round ? 0.6 : 0.75) * (1.9 - beat),
        pal,
        1,
        seed + side * 0.31,
        side * 0.16,
      );
  }

  private limbsWere: { x: number; y: number }[] = [];

  private rand(): number {
    // Small LCG: visuals only (gameplay randomness is seeded separately).
    this.seed = (this.seed * 1664525 + 1013904223) >>> 0;
    return this.seed / 4294967296;
  }
}

/** A point on the quadratic curve a -> b -> c at progress `e` (one axis). */
function bez2(a: number, b: number, c: number, e: number): number {
  return (1 - e) * (1 - e) * a + 2 * (1 - e) * e * b + e * e * c;
}
