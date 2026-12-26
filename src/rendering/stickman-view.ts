import { Container, Graphics, type Matrix, type Renderer, type RenderTexture } from 'pixi.js';
import type { AbilityDef } from '../abilities/ability-def';
import type { BoneLengths, Point, Pose } from '../animation/skeleton';
import { solveSkeleton } from '../animation/skeleton';
import { hammerForm, secondHand, WRIST_REST_RAD } from '../animation/wield';
import type { BodyStyle, HeadStyle, HeldItem } from '../characters/schema';
import { bodyPalette, type SkinParts, skinFromParts } from '../data/skins/part-library';
import { type BeastDrawing, drawBeast, standBeast } from './beast-view';
import { BLOB_SHADOW, blobShadowSize } from './blob-shadow';
import { drawBodyNet } from './body-net';
import { castPoseShadow, drawPartVolume, type VolumePart } from './body-volume';
import { drawGnarledStaff } from './elder-parts';
import { BeastMesh } from './figure3d/beast-mesh';
import { beastModel } from './figure3d/cast-models';
import { FigureCast, FigureFists, FigureMesh, type PropMesh } from './figure3d/figure-mesh';
import { figureModel } from './figure3d/figure-model';
import { depthBeside, floorAt } from './figure3d/figure-pose';
import { easeHand, HAND_NUMBERS } from './figure3d/hand-pose';
import {
  angleOf,
  GRIP_CROSS_RAD,
  gripAngle,
  layAt,
  layBrush,
  layCane,
  layCannon,
  layGreatsword,
  layGun,
  layHammerArm,
  layKama,
  layKatana,
  layMonkeyStaff,
  layRepulsor,
  laySheathed,
  layStaff,
  layTowerShield,
  STAFF_AHEAD_M,
} from './figure3d/held-items';
import { PROPS, PropRack } from './figure3d/prop-rack';
import { drawRabbit } from './figure3d/rabbit-pose';
import { monkeyTail, type WildAct, wildParts } from './figure3d/wild-parts';
import { graphicsDetail } from './graphics-quality';
import { wipe } from './graphics-wipe';
import { type HammerState, hammerArm } from './hydraulic-arms';
import { bowBend, drawInkBow, drawInkBrush, drawInkDrips, drawInkSpear, drawInkSword } from './ink-props';
import { drawKama } from './kama-blade';
import { drawWand, drawWandGlint, WAND_LENGTH_M } from './magix-parts';
import { MagmaModel } from './magma-model';
import { oval, SHADOW } from './painted-light';
import type { Part, Shape } from './person-shapes';
import { drawPerson } from './person-view';
import { PREMIUM_SKINS, type PremiumDrawState, PremiumModel, type PremiumSkin, SUIT_CLOSES_AT } from './premium-model';
import { drawSaya, type SayaFrame, sayaFrame } from './saya';
import { drawSlashRibbon } from './slash-ribbon';
import {
  drawBoomerang,
  drawClub,
  drawHorn,
  drawHornSound,
  drawNet,
  drawSpear,
  drawSyringe,
  drawTomahawk,
  heldTomahawk,
  weaponLine,
} from './thrown-weapons';

/** A body style's skin with a custom fighter's parts and body colour laid over it (unchanged when it has neither: every built-in fighter). */
/** How far the torn edge of a legless body hangs above the floor, metres. */
const TORN_FLOOR_CLEARANCE_M = 0.02;
/**
 * How high the ankle joint stands above the floor, metres (owner, 20/12/2026: calves and ankles looked sunk into the floor; only the feet and the soles should touch it).
 * Every model draws its boot from the ankle down, so lifting the standing figure by the sole depth plants the sole on the floor line; leg lengths and poses are unchanged.
 */
const ANKLE_CLEARANCE_M = 0.06;
/** The pen line round a stickman, and the dark line round a solid animal, metres. */
const PEN_M = 0.024;
/** A finer pen for the old man and for bare bones, so that his beard and their ribs stay open. */
const FINE_PEN_M = 0.013;
const ANIMAL_OUTLINE_M = 0.021;

function customised(base: PremiumSkin, look: StickmanLook): PremiumSkin {
  if (!look.parts && look.skinColour === undefined && !look.featureless) return base;
  return {
    ...base,
    // A new fighter's head is plain and featureless like the roster's (owner, 10/12/2026): no eyes, no mask, no gas mask, whatever body it borrows.
    ...(look.featureless ? featurelessHead(base) : {}),
    ...(look.parts ? (skinFromParts(look.parts) as Partial<PremiumSkin>) : {}),
    ...(look.skinColour !== undefined ? { palette: { ...base.palette, ...bodyPalette(look.skinColour) } } : {}),
  };
}

/** The head fields of a skin with every facial feature taken away (a mask's slits, a gas mask). */
function featurelessHead(skin: PremiumSkin): Partial<PremiumSkin> {
  return { head: skin.head === 'stalker' || skin.head === 'gasmask' ? 'egg' : skin.head };
}

export interface StickmanLook {
  readonly limb: number;
  readonly limbBack: number;
  readonly outline: number;
  readonly limbWidthM: number;
  readonly outlineWidthM: number;
  /** Pants over the hips and legs (muscle bodies); absent = bare legs. */
  readonly pants?: number;
  /** Seam, core and vein glow of a redesigned fighter (admin fighter settings); absent = its skin's own. */
  readonly glow?: number;
  /** Skin parts a custom fighter wears over its body style (Stickman Builder). */
  readonly parts?: SkinParts;
  /** A custom fighter's own main body colour. */
  readonly skinColour?: number;
  /** A new fighter (Stickman Builder and Generator): the head is drawn plain, with no facial features. */
  readonly featureless?: boolean;
}

/**
 * Draws a jointed stickman (REQ-ANI-6) standing on the top-down floor: an
 * outlined figure lifted by its hop height over a ground shadow (REQ-VIS-9).
 * Origin = the point between the feet on the floor.
 */
/** Dodge looks (owner, 11/11/2026): the default quick dash, the optional roll, Inferno's flame. */
export interface DodgeLook {
  /** 0..1 progress of a ground roll. */
  roll?: number;
  /** The roll turns clockwise on screen whichever way he faces (Showstopper's cartwheel); left out, a dodge roll turns backwards. */
  clockwise?: boolean;
  /** 0..1 how far the body has turned to flame. */
  flame?: number;
  /** A quick dash: 0..1 strength and the screen direction of travel (speed lines trail behind). */
  dash?: { amount: number; dirX: number; dirY: number };
}

/** Muscle body colours (Braxon, formerly Rampage Buffer, owner 12/11/2026): a grey hide with a pale rim light. */
const BRUTE = {
  rage: 0xd8281a,
  rim: 0xd9dce4,
} as const;

/** Living-flame body colours (Inferno, owner 11/11/2026). */
const FLAME = { glow: 0xff5a14, ember: 0x6a1404, deep: 0xd8320c, core: 0xffd56a } as const;

/** How far Shroud's knife is cocked up from the forearm (radians). */
const KNIFE_TILT_RAD = (50 * Math.PI) / 180;
/** The katana's line is the lead forearm tilted this far up (counter-clockwise on screen), and its length, metres. */
const KATANA_TILT_RAD = (-40 * Math.PI) / 180;
const KATANA_LENGTH_M = 0.95;
/** Drawing the katana is a flick; putting it away is unhurried. Seconds for the whole motion. */
const KATANA_DRAW_S = 0.1;
const KATANA_SHEATHE_S = 0.5;
/** How far the hand pulls the sword out along the scabbard before swinging it clear, metres. */
const KATANA_PULL_M = 0.45;
/** The handle's length outside the scabbard, and how far to the near side of his middle the scabbard is worn, metres. */
const KATANA_HILT_M = 0.26;
const SAYA_NEAR_M = 0.14;
/** How much further Mimic's back is bent than the pose it is given, radians; and how long his stick is when swung, metres. */
const ELDER_LEAN_RAD = 0.14;
/** How far his shoulders round over and his hips tuck under them in the 3D figure, radians: a hunch, not a bow. */
const ELDER_STOOP_RAD = 0.3;
/** The shade a body gathers on the floor under itself, from the faint edge to the dark middle: size, darkness. */
const SOFT_SPOT = [
  [1.3, 0.05],
  [1.1, 0.06],
  [0.9, 0.07],
  [0.7, 0.08],
  [0.5, 0.09],
] as const;
/** The soles lie this far under the ankles the pose gives. */
const CANE_SOLE_M = 0.03;
const CANE_SWING_M = 0.85;

/** Inkmaster's brush: held across the body, the bristles up and forward (counter-clockwise on screen). */
/** From the leading hand on the brush to the wet tip, metres (`layBrush`). */
const BRUSH_TIP_M = 1.24;
const BRUSH_TILT_RAD = (-52 * Math.PI) / 180;

/**
 * How wide a turning body looks (1 = facing us, negative = turned the other way). It never goes thinner than 0.32 of its width, because a body has
 * depth: turned edge-on it is still a chest and shoulders, not a flat line (owner, 03/12/2026: spinning fighters looked flat).
 */
export function spinWidth(angle: number): number {
  if (angle === 0) return 1;
  const c = Math.cos(angle);
  const w = 0.32 + 0.68 * Math.abs(c);
  return c < 0 ? -w : w;
}

/** How high a somersault carries him at the top of its turn. */
const FLIP_RISE_M = 0.45;
/** The point `m` metres back from the end of a shaft toward its other end. */
const beyondTip = (tip: Point, far: Point, m: number): Point => {
  const k = m / (Math.hypot(far.x - tip.x, far.y - tip.y) || 1);
  return { x: tip.x + (far.x - tip.x) * k, y: tip.y + (far.y - tip.y) * k };
};
/** The staff's skull, in skull radii round the middle of its brow line (y down), drawn turned a little to the right. */
const SKULL: Record<
  'outline' | 'far' | 'near' | 'crown' | 'eyeFar' | 'eyeNear' | 'nose',
  readonly (readonly [number, number])[]
> = {
  outline: [
    [-1, -0.13],
    [-0.95, -0.47],
    [-0.78, -0.73],
    [-0.5, -0.89],
    [-0.16, -0.97],
    [0.16, -0.97],
    [0.48, -0.88],
    [0.74, -0.7],
    [0.91, -0.42],
    [0.99, -0.05],
    [0.96, 0.36],
    [1.02, 0.5],
    [0.97, 0.72],
    [0.82, 0.82],
    [0.63, 0.88],
    [0.61, 1.12],
    [0.52, 1.28],
    [0.32, 1.35],
    [0.1, 1.33],
    [-0.08, 1.24],
    [-0.17, 1.04],
    [-0.3, 0.96],
    [-0.52, 0.97],
    [-0.76, 0.93],
    [-0.87, 0.72],
    [-0.88, 0.5],
    [-0.97, 0.25],
  ],
  far: [
    [-0.97, -0.12],
    [-0.8, -0.62],
    [-0.78, 0.04],
    [-0.72, 0.5],
    [-0.86, 0.48],
  ],
  near: [
    [0.7, -0.66],
    [0.88, -0.41],
    [0.95, -0.05],
    [0.93, 0.36],
    [0.83, 0.12],
    [0.74, -0.3],
  ],
  crown: [
    [-0.24, -0.92],
    [0.2, -0.93],
    [0.62, -0.76],
    [0.52, -0.58],
    [0.32, -0.5],
    [0.08, -0.67],
  ],
  eyeFar: [
    [-0.63, 0.34],
    [-0.52, 0.27],
    [-0.27, 0.27],
    [-0.15, 0.36],
    [-0.11, 0.52],
    [-0.48, 0.61],
    [-0.62, 0.5],
  ],
  eyeNear: [
    [0.3, 0.32],
    [0.46, 0.15],
    [0.69, 0.1],
    [0.76, 0.2],
    [0.72, 0.36],
    [0.43, 0.46],
  ],
  nose: [
    [0.08, 0.72],
    [0.17, 0.53],
    [0.3, 0.71],
    [0.19, 0.69],
  ],
};
/** Which way the jaw lies from the middle of the skull above (radians). */
const SKULL_JAW = Math.atan2(1.02, 0.22);
/** The corners of a closed shape softened, each cut twice. */
function rounded(pts: readonly (readonly [number, number])[]): [number, number][] {
  let out = pts.map(([x, y]): [number, number] => [x, y]);
  for (let pass = 0; pass < 2; pass++)
    out = out.flatMap((p, i): [number, number][] => {
      const q = out[(i + 1) % out.length]!;
      return [0.25, 0.75].map((u) => [p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u]);
    });
  return out;
}

const GUNS_STILL = { near: 0, far: 0 } as const;

/** The presentation fields a mirrored figure copies (`mirrorFrom`). */
const MIRRORED = [
  'turn',
  'shoulderSpread',
  'heldSwing',
  'gunMg',
  'gunMgDir',
  'gunKind',
  'gunOne',
  'gunAim',
  'gunSpin',
  'gunFlash',
  'gale',
  'sickleOut',
  'chainShown',
  'chainWrap',
  'bowDraw',
  'stunned',
  'bound',
  'jar',
  'grenade',
  'batForm',
  'beast',
  'floorM',
  'blobShadow',
  'wingSpread',
  'plating',
  'upgrade',
  'weapon',
  'crystalArmour',
  'fireFists',
  'volt',
  'legTrap',
  'legTrapVines',
  'legTrapNet',
  'spearForm',
  'castItem',
  'handEmpty',
  'castCharge',
  'hammers',
  'weaponStrike',
  'shout',
  'focus',
  'spinAngle',
  'flip',
  'staff',
  'wingFlap',
  'eyeGlow',
  'motion',
  'sheathed',
  'drawT',
  'guard',
  'shieldFlare',
  'aura',
  'rage',
  'dark',
] as const satisfies readonly (keyof StickmanView)[];

/** A point of an arm as seen: metres beside the feet, and over the floor. */
export interface ArmPoint {
  readonly x: number;
  readonly z: number;
}

const HAMMERS_READY: HammerState = { blow: null, blows: 1, t: 0, at: { x: 1, y: -1 } };

/** Things held in both hands, and cast items that leave the hands free. */
const TWO_HANDED: ReadonlySet<string> = new Set(['staff', 'pistols', 'katana', 'brush', 'greatsword', 'tower-shields']);
/** Weapons with a long handle that either hand can leave. */
const POLES: ReadonlySet<string> = new Set(['staff', 'katana', 'brush', 'greatsword']);
const BARE_HANDED: ReadonlySet<string> = new Set(['hydraulics', 'repulsors', 'fingers', 'siegeCannon']);

export class StickmanView {
  private last: {
    s: ReturnType<typeof solveSkeleton>;
    facing: 1 | -1;
    heightM: number;
    rot: number;
    spinX: number;
  } | null = null;
  /** Drawn from a list of its own: a fighter changes every frame, and must not make the arena around it be put together again. */
  readonly root = new Container({ isRenderGroup: true });
  private readonly shadow = new Graphics();
  /** A coloured ring under the feet that tells sides apart (2 vs 2 only); null = none. */
  teamRing: { colour: number; strong: boolean } | null = null;
  /** Team marker over the head (owner, 18/12/2026): a small team-coloured chevron on every fighter, and a larger gold one for your own. */
  teamMarker: { colour: number; own: boolean } | null = null;
  /**
   * A soft glow around the whole body (a boss's red aura, a team's blue or red glow; owner, 17/12/2026). It sits behind the figure inside it, so it follows the
   * hop, the lean, the knockdown and every pose. Null = none.
   */
  aura: { colour: number; strength: number; fury?: number; outline?: boolean } | null = null;
  private readonly auraGlow = new Graphics();
  /** What is drawn in the glow and in the spot under the feet now, so neither is drawn again for nothing. */
  private auraDrawn = '';
  private spotDrawn: string | null = null;
  /** A katana wearer at rest: the sword is in its sheath. */
  sheathed = false;
  /** Where the sword is on its way: 1 in the scabbard, 0 out in both hands. It follows `sheathed` over a short draw or sheathing motion. */
  drawT = 0;
  private drawClockS: number | null = null;
  private saya: SayaFrame | null = null;
  /** How far the sword stands out of the scabbard while it is in it, metres. */
  private sayaPullM = 0;
  private auraT = 0;
  private readonly body = new Graphics();
  private readonly figure = new Container();
  /** The flame head (head style 'flame'): drawn additively so overlapping tongues glow. */
  private readonly fire = new Graphics();
  private readonly fireCore = new Graphics();
  /** Speed lines behind a quick dodge. */
  private readonly trail = new Graphics();
  /**
   * 0..1 how much of the body has burned away (death by fire): everything from the feet up to
   * this fraction of the figure's height is gone. 0 = whole.
   */
  burnAway = 0;
  private readonly burnMask = new Graphics();
  private readonly portalMask = new Graphics();
  /** 0..1 guarding (a faint shield in front); `shieldFlare` 0..1 flares it after a block (PRS-5). */
  guard = 0;
  shieldFlare = 0;
  /** 0..1 a fury buff is on (Rampage Mode): a muscle body's hide flushes red. */
  rage = 0;
  /** 0..1 how much of the body's colour darkness has taken (Zanei's clones). */
  shaded = 0;
  /** 0..1 how aged the body looks right now (Chronos's Age Acceleration): pale grey and drained. */
  aged = 0;
  /** 0..1 Blue Inferno is on: Inferno's body goes dark with blue flames (eased by the scene). */
  blueFire = 0;
  /**
   * 0..1 casting magic (Necro, owner 12/11/2026): the staff skull's eyes glow purple and violet
   * energy gathers at the hood, the staff and around the body.
   */
  magic = 0;
  /** 0..1 blinded (Soul Drain): a band of dark violet smoke wraps the head. */
  blind = 0;
  /** 0..1 cursed (Curse of Decay): green rot clings to the body and a weakened mark hangs overhead. */
  decay = 0;
  /**
   * Infection stacks (0 to 6; Gutrot's bites, zombie claws): ochre boils with dark red rims swell on the body and a row of ochre pips hangs over the head,
   * one per stack. Deliberately not green, so it never reads as poison (Vexoris) or decay (Necro).
   */
  infection = 0;
  /** 0..1 in the dark (Hunting Frenzy): black shadow pools over the eyes. */
  dark = 0;
  /**
   * How far the body is turned towards the camera, 0 (profile, in the arena) to 1 (sin of the turn
   * angle). The select screen turns every fighter about 35-40° (owner, 13/11/2026).
   */
  turn = 0;
  /** How much the shoulders spread with the turn (0 keeps the arms on the profile shoulder line). */
  shoulderSpread = 1;
  /** 0..1 how far a held staff follows the swinging arm (a staff strike) instead of standing upright. */
  heldSwing = 0;
  /** Gunsmith: 0..1 how far the machine gun is out (0 the pistols are in hand), and which way it is going (1 drawing it, -1 putting it away). */
  gunMg = 0;
  gunMgDir: 1 | -1 = 1;
  /** Which weapon the swap brings out: the machine gun, or the shotgun (Shotgun Blast, held in one hand). */
  gunKind: 'mg' | 'sg' = 'mg';
  /** Ricochet Shot and Quick Draw: seen from the side with one shooting arm; the other hand hangs empty at his side. */
  gunOne = false;
  /** Gunsmith: the on-screen angle his guns aim along while firing (in the figure's own facing; down positive), or null. */
  gunAim: number | null = null;
  /** Gunsmith: how far each pistol is turned round his trigger finger, radians. */
  gunSpin: { readonly near: number; readonly far: number } = GUNS_STILL;
  /** Wind tearing off a body that flies: the way it goes on the drawing (a unit vector, y down) and how hard, 0..1. */
  gale: { readonly x: number; readonly y: number; readonly k: number } | null = null;
  /** Gunsmith: how bright the fire at each pistol's muzzle is, 0..1. */
  gunFlash: { readonly near: number; readonly far: number } = GUNS_STILL;
  /** Kamaw: his chained sickle is out (thrown, embedded or hooked on someone); only the handle and the start of the chain stay in his hand. */
  sickleOut = false;
  /** Kamaw: show the long chain coiled beside him (the select screen). In battle it stays hidden until an ability throws the blade. */
  chainShown = false;
  /** Kamaw's ultimate: 0..1 how far his chain has wrapped round his body (it winds on over the wind-up and unwinds at the end). */
  chainWrap = 0;
  /** Where the chain leaves the sickle handle's ring, in skeleton space (set each draw). */
  private chainRing: Point | null = null;
  /** 0..1 how far the bow clone's bow is drawn (the string and arrow follow it). */
  bowDraw = 0;
  /** Stunned: stars circle the head (PRS-6). */
  stunned = false;
  /** Bound by the Ink Serpent: a pulsing ink seal hangs over the head until it lets go. */
  bound = false;
  private readonly status = new Graphics();
  /** The red ribbon behind a slashing knife (Rending Flurry), drawn above the body. */
  private readonly slashLayer = new Graphics();
  /**
   * Set while a slash combo is under way: which slash this is (0, 1, 2), whether it is the last, and its colours.
   * The ribbon keeps fading after it is cleared to null.
   */
  slash: { readonly index: number; readonly last: boolean; readonly colour: number; readonly edge: number } | null =
    null;
  private readonly slashTrail: { x: number; y: number; ix: number; iy: number; t: number; k: number; last: boolean }[] =
    [];
  /** The ribbon's own clock, advanced in game time so it follows slow motion and pauses with the fight. */
  private slashClockS = 0;
  /** Advance the slash ribbon's clock by one frame of game time. */
  tickSlash(dtS: number): void {
    this.slashClockS += dtS;
  }
  /**
   * Vexoris's heavy swing (owner, 20/11/2026): 0..1 how much of the poison jar is in his rear hand (0 = none: it is
   * drawn from his coat pocket as the wind-up goes on, and is gone at the smash).
   */
  jar = 0;
  /** 0..1 how much of a grenade is in the rear hand (Vexoris's Grenade wind-up). */
  grenade = 0;
  /** 1 while Vesper is a bat (Umbral Flight, or the bat dodge). */
  batForm = 0;
  /** Mimic reshaped, or reshaping: this body is drawn in place of the stickman (null otherwise). */
  beast: {
    readonly person: {
      readonly shape: Shape;
      readonly heading: number;
      readonly colour: number;
      readonly tints?: Partial<Record<Part, number>>;
      readonly alpha: number;
    } | null;
    readonly animal: BeastDrawing | null;
    readonly himself?: boolean;
    readonly shadow: number;
  } | null = null;
  /** Held across a crocodile's jaws: how high the waist is carried, how far the body is turned, and how long it looks from here (`k`: how much of that yet, 0 standing as they were). */
  bitten: { readonly k: number; readonly liftM: number; readonly angle: number; readonly length: number } | null = null;
  private readonly beastLayer = new Graphics();
  private readonly animalLayer = new Graphics();
  /** Riftwalker: a portal forming round his lead wrist (0..1), and the ripple of space he leaves as he dodges. */
  riftCharge = 0;
  riftRipple = 0;
  /** Riftwalker on the select screen: where in the loop (0..1) the little portal over his hand is; null elsewhere. */
  riftShowcase: number | null = null;
  /** Height of the surface the figure stands on (a platform or a desk top): the shadow lies on it, so a fighter standing there is not seen floating above its shadow. */
  floorM = 0;
  /** Parkour: draw the high-contrast jump shadow (`blob-shadow.ts`) while airborne, instead of the soft contact shadow. */
  blobShadow = false;
  /** How far the wings are spread (0 folded, 1 wide) and how hard they beat (winged skins). */
  wingSpread = 0.3;
  /** 0..1 how far the armour plates have extended (Overdrive). */
  plating = 0;
  /** 0..1 Mechanical Upgrade's extra armour (Geargrind). */
  upgrade = 0;
  /** A crystal weapon grown from his arms (Prismor), and how fully it has formed. */
  weapon: { kind: string; form: number } | null = null;
  /** 0..1 how fully the crystal armour covers him. */
  crystalArmour = 0;
  /** Berserker Awakening (Bohemeth): 0..1 how far the flames round all four fists have taken hold. */
  fireFists = 0;
  /** 0..1 how fully Overdrive electrifies the fighter (Voltar). */
  volt = 0;
  /** 0..1 how far crystal has grown round both legs (Crystal Prison). */
  legTrap = 0;
  /** The leg trap is swamp vines (Rawa's Belit Akar) rather than crystal. */
  legTrapVines = false;
  /** The trap is a hunter's rope net (Kahrok's Hunter's Net), thrown over the whole body. */
  legTrapNet = false;
  /** Shard Blade's two transformed strikes: the crystal piercing punch (`finale`) and the crystal hammer slam (`hammer`), and how far through (0..1). */
  /** Ink Spear: how far the brush has grown into a spear (0..1). */
  spearForm = 0;
  /** Where the body stands in the arena, metres (the scene sets it each frame): soft parts such as ponytails follow its acceleration. */
  readonly worldAt = { x: 0, y: 0 };
  /** An item drawn in the front hand only while an ability that names it is cast (Heartbreaker's bat); replaces what she normally holds. */
  castItem: NonNullable<AbilityDef['castItem']> | null = null;
  /** A small animal (Magix's rabbit): seconds since it was knocked out, or undefined while it is up. */
  animalFaintS: number | undefined;
  /** The weapon he just threw is still flying: the hand is drawn empty rather than with whatever he usually holds. */
  handEmpty = false;
  /** How far the cast has charged, 0..1 (Siege Protocol's cannon unfolds and glows as it builds). */
  castCharge = 0;
  /** Overdrive Protocol's hammer arms: which blow they are at. */
  hammers: HammerState = HAMMERS_READY;
  weaponStrike: { kind: 'finale' | 'hammer'; k: number } | null = null;
  /** The mouth is open in a shout (Reson's Sonic Boom, Resonance Break), with how wide. */
  shout: { kind: 'scream' | 'screech'; k: number } | null = null;
  /** 0..1 how strongly a Focus Stance glows along the blades (Kenshiro). */
  focus = 0;
  /** The body's turn about its own axis while spinning (Aerion's Wind Blade), radians; 0 = not spinning. */
  spinAngle = 0;
  /** Where the katana's blade tip and a point near the hand are this frame (the slash ribbon follows them). */
  private bladeTip: { tip: Point; inner: Point } | null = null;
  wingFlap = 0;
  /** 0..1 red glow in the eyes of a mask (Death Mark charged). */
  eyeGlow = 0;
  private slashColours = { colour: 0xe5242e, edge: 0xff9a9a };
  /** 0..1 how fast the fighter is moving: the flames stream back. */
  motion = 0;
  private readonly t0 = typeof performance === 'undefined' ? 0 : performance.now();
  /** Inferno's premium model (body style `magma`), drawn on the same rig. */
  private readonly magma: MagmaModel | null;
  /** The modelled body, when this look has one (TD-411); the flat drawing stands in until it has been fetched. */
  private solid: FigureMesh | null = null;
  /** The 3D body's own shadow on the floor. */
  private cast: FigureCast | null = null;
  /** Flat drawing behind the 3D body: ink pools, streaming ink, a tail. */
  private readonly under = new Graphics();
  /** Its fists again, drawn over the weapon they hold. */
  private fists: FigureFists | null = null;
  /** How large Dr. Pulse's striking fingers are drawn, against his limbs. */
  fingerSize = 0.86;
  /** What he holds as solid models, over the body and under the fists. */
  private readonly rack = new PropRack();
  /** Held things the body hides. */
  private readonly rackBehind = new PropRack();
  private readonly modelled: boolean;
  /** This frame is drawn in 3D: the flat drawings leave out the hands they used to draw round a weapon. */
  private in3d = false;
  /** The premium redesign for fighters with a skin (owner, 13/11/2026: replaces the old look). */
  private readonly premium: PremiumModel | null;
  /** A hugely heavy build keeps its form shading without joint discs (see `drawPartVolume`). */
  private readonly jointDiscs: boolean;

  private readonly head: HeadStyle;
  constructor(
    private readonly bones: BoneLengths,
    private readonly look: StickmanLook,
    headStyle: HeadStyle = 'round',
    private readonly bodyStyle: BodyStyle = 'solid',
    /** Drawn size (1 = standard; Rampage is 2): the shadow, trail and figure all scale about the feet. */
    private readonly size = 1,
    /** Held in the lead hand (Necro's staff, a skeleton's bone blade). */
    private readonly held: HeldItem | null = null,
  ) {
    this.head = look.featureless && headStyle === 'mask' ? 'round' : headStyle;
    this.root.label = 'stickman';
    this.magma = bodyStyle === 'magma' ? new MagmaModel() : null;
    // The premium look for every fighter with a skin (owner, 13/11/2026: the redesign replaces the old look).
    const baseSkin = PREMIUM_SKINS[bodyStyle];
    const skin = baseSkin && customised(baseSkin, look);
    // A body whose colours or worn parts were changed (Stickman Builder, admin settings) keeps the drawing that shows those changes.
    this.modelled = skin === baseSkin && look.glow === undefined;
    const glow = look.glow;
    this.jointDiscs = skin?.heavyBuild !== true;
    this.premium = skin
      ? new PremiumModel(
          glow === undefined
            ? skin
            : { ...skin, palette: { ...skin.palette, seam: glow, glow, lava: toward(glow, 0xffffff, 0.55) } },
        )
      : null;
    this.fire.blendMode = 'add';
    this.auraGlow.blendMode = 'add';
    this.figure.addChild(
      this.auraGlow,
      this.body,
      this.fire,
      this.fireCore,
      this.status,
      this.slashLayer,
      this.burnMask,
    );
    const scaled = new Container();
    scaled.scale.set(size);
    scaled.addChild(this.shadow, this.trail, this.figure, this.beastLayer, this.animalLayer);
    this.root.addChild(scaled);
    this.scaled = scaled;
    this.baseSize = size;
    this.attachModel();
  }

  /** Put the 3D body in, once it has been fetched. */
  private attachModel(): void {
    if (this.solid || !this.modelled) return;
    const model = figureModel(this.bodyStyle);
    if (!model) return;
    this.solid = new FigureMesh(model);
    this.fists = new FigureFists(this.solid);
    this.cast = new FigureCast(this.solid);
    this.scaled.addChildAt(this.cast, this.scaled.getChildIndex(this.shadow) + 1);
    const at = this.figure.getChildIndex(this.body);
    this.figure.addChildAt(this.rackBehind, at);
    this.figure.addChildAt(this.under, at + 1);
    this.figure.addChildAt(this.solid, at + 2);
    this.figure.addChildAt(this.fists, this.figure.getChildIndex(this.body) + 1);
    this.figure.addChildAt(this.rack, this.figure.getChildIndex(this.body) + 1);
    figureModel(PROPS);
  }

  /** Crystal Sovereign's armour is a body of its own, the same one with the suit on: he is in it from the moment the plates close round him. */
  private dressSolid(): void {
    const suit = this.premium?.suit;
    if (!suit || !this.solid) return;
    const worn = figureModel(suit); // asked for at once, so it is here before he needs it
    const own = figureModel(this.bodyStyle);
    const body = this.crystalArmour > SUIT_CLOSES_AT && worn ? worn : own;
    if (body) this.solid.wear(body);
  }

  /** Painting on a page: where the brush's tip belongs, in the figure's own metres (forward, down), and how far into painting he is (0 to 1). */
  painting: { readonly x: number; readonly y: number; readonly k: number } | null = null;

  /** Deep in the throat of a beast with open jaws and between its lips, among the other fighters; null for a head without them. */
  throat(): { readonly from: Point; readonly lips: Point } | null {
    const { solid, root } = this;
    if (!solid || !this.wild || !root.parent) return null;
    const at = (ahead: number, up: number): Point => root.parent!.toLocal(solid.onHead(ahead, up), solid);
    return { from: at(0.42, -0.5), lips: at(1.5, -1.05) };
  }

  /** The ink monster: what it is doing, for the parts of it no stickman has (`wild-parts.ts`). */
  wild: WildAct | null = null;

  /** The solid bodies of the animals this fighter has turned into, by kind. */
  private readonly animals = new Map<string, { readonly mesh: BeastMesh; readonly cast: FigureCast }>();

  /** Shows an animal as a solid body, `off` metres down from the floor line (up is negative); false when it has to be drawn flat. */
  private solidBeast(d: BeastDrawing, flash: number, off: number): boolean {
    const { shadow, lighting } = graphicsDetail();
    const model = figureModel(beastModel(d.kind));
    if (!model) return false;
    let a = this.animals.get(d.kind);
    if (!a) {
      const mesh = new BeastMesh(model);
      a = { mesh, cast: new FigureCast(mesh) };
      this.animals.set(d.kind, a);
      this.scaled.addChildAt(a.cast, this.scaled.getChildIndex(this.shadow) + 1);
      this.scaled.addChild(mesh);
    }
    const { mesh, cast } = a;
    mesh.stand({
      ...standBeast(d),
      heading: d.heading,
      lead: d.lead,
      t: this.clockS,
      flash: Math.min(1, flash) * 0.75,
      outlineM: ANIMAL_OUTLINE_M,
    });
    mesh.visible = true;
    mesh.alpha = d.alpha;
    mesh.y = off;
    cast.visible = shadow !== 'low';
    cast.placed.identity().translate(0, off);
    cast.layers = shadow === 'high' ? 3 : 2;
    cast.dark = 0.8 * d.alpha;
    return true;
  }

  /** The aura: three soft additive ellipses around the torso, breathing slowly. */
  private drawAura(): void {
    const g = this.auraGlow;
    const a = this.aura;
    if (!a) {
      wipe(g);
      this.auraDrawn = '';
      return;
    }
    this.auraT += 1 / 60;
    const b = this.bones;
    const height = b.thigh + b.shin + b.spine + b.neck + b.headRadius * 2;
    // fury (0..1, Berserker Awakening): the aura beats faster and wider, a darker red pulse throbs inside it and embers rise off it.
    const fury = a.fury ?? 0;
    const pulse = 1 + Math.sin(this.auraT * (3 + fury * 9)) * (0.06 + fury * 0.08);
    const cy = -height * 0.52;
    // The glow only breathes: drawn once, it is made larger and smaller about its middle. (A fury's embers do move, so that one is drawn afresh.)
    g.pivot.set(0, cy);
    g.position.set(0, cy);
    g.scale.set(pulse);
    const look = fury > 0 ? '' : `${a.colour} ${a.strength.toFixed(2)} ${a.outline} ${height}`;
    if (look !== '' && look === this.auraDrawn) return;
    this.auraDrawn = look;
    g.clear();
    if (a.outline) {
      // A boss (owner, 18/12/2026: "outline glow and a little red"): no filled cloud, only a faint rim hugging the body that breathes slowly.
      for (const [k, width, alpha] of [
        [1.0, 0.16, 0.05],
        [0.94, 0.09, 0.09],
        [0.9, 0.035, 0.2],
      ] as const)
        g.ellipse(0, cy, 0.5 * k, height * 0.58 * k).stroke({
          width,
          color: a.colour,
          alpha: alpha * a.strength,
        });
      return;
    }
    for (const [k, alpha] of [
      [1.15, 0.1],
      [0.9, 0.14],
      [0.65, 0.2],
    ] as const)
      g.ellipse(0, cy, 0.62 * k, height * 0.62 * k).fill({
        color: a.colour,
        alpha: alpha * a.strength,
      });
    if (fury <= 0) return;
    const throb = 0.5 + 0.5 * Math.sin(this.auraT * (5 + fury * 12));
    g.ellipse(0, cy, 0.5 * (0.8 + throb * 0.35), height * 0.5 * (0.8 + throb * 0.35)).fill({
      color: 0x5a0610,
      alpha: (0.18 + fury * 0.3) * throb,
    });
    const embers = 3 + Math.round(fury * 9);
    for (let i = 0; i < embers; i++) {
      const life = (this.auraT * (0.6 + fury * 0.8) + i / embers) % 1;
      const side = Math.sin(i * 12.9898) * 0.6;
      g.circle(side * (1 - life * 0.4), cy + height * 0.45 - life * height * 1.05, 0.035 + 0.03 * (1 - life)).fill({
        color: i % 2 ? 0xffa233 : 0xff3a1a,
        alpha: (1 - life) * 0.9,
      });
    }
  }

  /** How far a standing fighter hovers above the floor with this look (winged skins), metres. */
  /** A small animal instead of a stickman (Magix's rabbit). */
  get animal(): boolean {
    return this.premium?.animal !== undefined;
  }

  /** Made of light. */
  get spirit(): boolean {
    return this.premium?.spirit !== undefined;
  }

  /** A body of light: how strongly it burns under orders, and how much of it has taken shape from the ground up (0..1 each). */
  spiritPower = 0;
  spiritForm = 1;
  /**
   * The Monkey King's staff this frame: how long and thick it has grown, how far it has spun in his hand (radians), whether the rear hand is on it (0..1), which
   * end strikes, and the screen angle it is driven out along instead of the arm's own (`along`, by `alongK`).
   */
  staff = { reach: 1, girth: 1, spin: 0, grip: 1, butt: false, along: 0, alongK: 0 };
  /** Metres the Monkey King's staff reaches past his hand at its own length. */
  get staffM(): number {
    return STAFF_AHEAD_M * this.size;
  }
  /** Head over heels about his own middle, radians (0 upright). */
  flip = 0;
  /** How far the leading hand turns its weapon up from the forearm this frame. */
  private wrist = 0;

  get hoverM(): number {
    return this.premium?.hoverM ?? 0;
  }

  private readonly scaled: Container;
  private readonly baseSize: number;

  /**
   * Draw the whole figure this much bigger (a rage buff, owner 13/11/2026: 1.1). The whole figure
   * scales about its feet, so proportions and animations are untouched.
   */
  setGrowth(k: number): void {
    this.growth = k;
    this.scaled.scale.set(this.baseSize * k * this.stretchX, this.baseSize * k * this.stretchY);
  }

  private growth = 1;
  private liftM = 0;

  /**
   * The body's own extent for the wall fader (owner, 17/12/2026): half width and height in metres, and how far it is lifted off the floor. Effects (flames,
   * glows, trails, beams, a long weapon) are deliberately not part of it: they would make a wall fade for someone who is nowhere near behind it.
   */
  bodyExtentM(): { halfW: number; heightM: number; liftM: number } {
    const s = (this.scaled.scale.x + this.scaled.scale.y) / 2;
    return { halfW: 0.5 * s, heightM: 1.9 * s, liftM: this.liftM };
  }
  private stretchX = 1;
  private stretchY = 1;

  /**
   * Squash or stretch the whole figure about its feet (a finisher flattens, thins or jolts the loser), on top of `setGrowth`. 1, 1 is the normal shape; call with
   * 1, 1 to put it back.
   */
  setStretch(x: number, y: number): void {
    this.stretchX = x;
    this.stretchY = y;
    this.scaled.scale.set(this.baseSize * this.growth * x, this.baseSize * this.growth * y);
  }

  /**
   * A fixed moment for the render-only effects (flames, glows), for figures drawn frame by frame
   * ahead of time, such as the fighter-select strips; null follows the real clock.
   */
  clockOverrideS: number | null = null;

  /** Seconds since this view was made (render-only animation clock for the flame head). */
  private get clockS(): number {
    if (this.clockOverrideS !== null) return this.clockOverrideS;
    return typeof performance === 'undefined' ? 0 : (performance.now() - this.t0) / 1000;
  }

  /** Where the head was last drawn, in the rig's own metres. */
  get headAt(): { readonly x: number; readonly y: number } {
    return this.last?.s.head ?? { x: 0, y: 0 };
  }

  /** Where the hands and the head were last drawn, in the rig's own metres. */
  get handsAt(): { readonly near: Point; readonly far: Point; readonly head: Point } {
    const zero = { x: 0, y: 0 };
    const s = this.last?.s;
    return { near: s?.armFront[2] ?? zero, far: s?.armBack[2] ?? zero, head: this.headAt };
  }

  /** Both hands as last drawn: across the screen from the feet and up from the floor, metres. Null before the first drawing. */
  handTips(): { readonly near: { x: number; z: number }; readonly far: { x: number; z: number } } | null {
    const l = this.last;
    if (!l) return null;
    const [c, s] = [Math.cos(l.rot), Math.sin(l.rot)];
    const at = (h: Point) => {
      const x = h.x * l.facing * l.spinX * this.size;
      const y = h.y * this.size - l.heightM;
      return { x: x * c - y * s, z: -(x * s + y * c) };
    };
    return { near: at(l.s.armFront[2]), far: at(l.s.armBack[2]) };
  }

  /** Take on everything that decides how `source` looks this frame (the false images of an illusion mirror the real figure). */
  mirrorFrom(source: StickmanView): void {
    const to = this as unknown as Record<string, unknown>;
    for (const key of MIRRORED) to[key] = source[key];
    this.root.alpha = source.root.alpha;
  }

  /** How high the shoulders stand over the floor, in the rig's own metres. */
  get shoulderRiseM(): number {
    return this.bones.thigh + this.bones.shin + this.bones.spine + (this.premium?.heelM ?? 0);
  }

  /** The bone lengths this figure is built on. */
  get rigBones(): BoneLengths {
    return this.bones;
  }

  /** The front arm as drawn: shoulder, elbow and hand, metres beside the feet and over the floor; null before the first frame. */
  frontArm(): readonly [ArmPoint, ArmPoint, ArmPoint] | null {
    const arm = this.last?.s.armFront;
    if (!arm) return null;
    const at = (p: Point): ArmPoint => this.shownAt(p);
    return [at(arm[0]), at(arm[1]), at(arm[2])];
  }

  /**
   * @param facing 1 = right, -1 = left (the figure is mirrored)
   * @param heightM jump hop height; the figure lifts, the shadow stays and shrinks
   * @param tiltRad rotate the whole figure about its feet (knockdown: lying on the floor)
   * @param flash 0..1 hit flash: the whole figure blends to `flashColour` (a few frames on impact)
   */
  draw(
    pose: Pose,
    facing: 1 | -1,
    heightM: number,
    tiltRad = 0,
    flash = 0,
    flashColour = 0xffffff,
    dodge: DodgeLook = {},
  ): void {
    this.liftM = heightM;
    this.wrist = pose.wristFront ?? WRIST_REST_RAD;
    const bent = this.premium?.bent === true;
    const posed = bent ? { ...pose, lean: pose.lean - ELDER_LEAN_RAD } : pose;
    let solved =
      this.turn > 0
        ? turnSkeleton(solveSkeleton(posed, this.bones), this.bones, this.turn, this.shoulderSpread)
        : solveSkeleton(posed, this.bones);
    // An old neck: the head is carried forward and low, off the line of the back.
    if (bent)
      solved = {
        ...solved,
        neck: { x: solved.neck.x + 0.05, y: solved.neck.y + 0.03 },
        head: { x: solved.head.x + 0.13, y: solved.head.y + 0.055 },
      };
    // A katana is always held in both hands: the rear hand follows the lead hand onto the hilt.
    const s =
      this.held === 'katana'
        ? this.katanaPose(solved)
        : this.held === 'greatsword'
          ? this.gripHilt(solved, -(pose.wristFront ?? WRIST_REST_RAD), 0.24)
          : this.held === 'jade-staff'
            ? this.gripHilt(solved, -(pose.wristFront ?? WRIST_REST_RAD), 0.42, this.staff.grip)
            : this.held === 'brush'
              ? this.brushGrip(solved)
              : this.castItem === 'club'
                ? this.gripHilt(solved, 0, -0.24) // the great club is held in both hands: the rear hand sits further up the haft
                : this.crystalGrip(solved, pose);
    // While the figure spins its width follows the cosine of the turn (see `figure.scale.x` below); every point read back off it must shrink the same way, or a chain
    // or a hand effect hangs where the hand would be if it were not turning (Rawa's Pusaran Sabit chain came loose from his hand).
    this.last = {
      s,
      facing,
      heightM,
      rot: -facing * tiltRad,
      spinX: spinWidth(this.spinAngle),
    };
    const { limbWidthM: w, outlineWidthM: o } = this.look;
    const limb = toward(this.look.limb, flashColour, flash);
    const limbBack = toward(this.look.limbBack, flashColour, flash);
    const outline = toward(this.look.outline, flashColour, flash * 0.85);

    // A soft contact shadow, cast a little down-right (light from the top-left), shrinking with height.
    const shrink = 1 / (1 + (Math.max(0, heightM - this.floorM) / this.size) * 0.8);
    this.shadow.y = -this.floorM / this.size;
    const blob = this.blobShadow ? blobShadowSize((heightM - this.floorM) / this.size) : null;
    const { shadow: shadowLevel, lighting } = graphicsDetail();
    const cast3d = this.solid !== null && this.batForm < 0.5;
    const alone = this.beast !== null && this.beast.himself !== true;
    const posedShadow = !alone && !blob && shadowLevel !== 'low' && !cast3d && !this.premium?.animal;
    // The spot under the feet is the same from frame to frame while he is on the ground: it is only drawn again when it would look different.
    const spot = posedShadow
      ? null
      : `${shrink.toFixed(2)} ${blob?.rx.toFixed(2)} ${this.teamRing?.colour} ${this.teamRing?.strong} ${shadowLevel} ${alone}`;
    const freshSpot = spot === null || spot !== this.spotDrawn;
    this.spotDrawn = spot;
    if (freshSpot) this.shadow.clear();
    if (blob && freshSpot) {
      this.shadow
        .ellipse(0, 0.02, blob.rx * BLOB_SHADOW.ringGrow, blob.ry * BLOB_SHADOW.ringGrow)
        .fill({ color: 0x000000, alpha: BLOB_SHADOW.ringAlpha });
      this.shadow.ellipse(0, 0.02, blob.rx, blob.ry).fill({ color: 0x000000, alpha: BLOB_SHADOW.coreAlpha });
    }
    for (const [k, a] of blob || !freshSpot ? [] : SOFT_SPOT)
      this.shadow.ellipse(0.05, 0.03, 0.42 * shrink * k, 0.17 * shrink * k).fill({ color: SHADOW, alpha: a * shrink });
    // 2 vs 2 (owner, 30/11/2026): a small team ring on the floor, blue for your side and red for the opponents.
    if (this.teamRing && freshSpot) {
      const { colour, strong } = this.teamRing;
      this.shadow
        .ellipse(0, 0.02, 0.44 * shrink, 0.18 * shrink)
        .fill({ color: colour, alpha: 0.28 * shrink })
        .stroke({ color: colour, width: strong ? 0.07 : 0.055, alpha: (strong ? 0.95 : 0.8) * shrink });
    }

    wipe(this.beastLayer);
    this.shadow.scale.set(this.beast?.shadow ?? 1);
    wipe(this.animalLayer);
    for (const a of this.animals.values()) a.mesh.visible = a.cast.visible = false;
    this.figure.visible = !alone;
    if (this.beast) {
      this.trail.clear();
      const { person, animal } = this.beast;
      const off = -heightM / this.size;
      this.beastLayer.y = off;
      if (person)
        drawPerson(this.beastLayer, person.shape, person.heading, person.colour, flash, person.alpha, person.tints);
      this.animalLayer.y = off;
      if (animal && !this.solidBeast(animal, flash, off)) drawBeast(this.animalLayer, animal, flash);
      if (!this.beast.himself) return;
    }
    // The pose itself falls on the floor (2.5D): fainter the higher the figure is.
    if (posedShadow)
      castPoseShadow(
        this.shadow,
        s,
        facing,
        this.look.limbWidthM,
        Math.max(0, heightM - this.floorM) / this.size + ANKLE_CLEARANCE_M,
        (shadowLevel === 'high' ? 0.4 : 0.3) * shrink,
      );
    // High graphics: a tight dark contact shadow right under the feet, so the figure sits on the ground rather than hovering over a soft shadow.
    if (!blob && shadowLevel === 'high' && shrink > 0.05 && freshSpot)
      this.shadow
        .ellipse(0.05, 0.03, this.look.limbWidthM * 2.6, this.look.limbWidthM * 0.9)
        .fill({ color: SHADOW, alpha: 0.3 * shrink });
    this.drawAura();
    // A spin shows as the body turning edge-on and round again (the figure's width follows the cosine of the turn).
    this.figure.scale.x = facing * spinWidth(this.spinAngle);
    // The turning body has depth: a slight lean of the picture sideways as it comes round makes it read as a solid turning, not a card.
    this.figure.skew.x = this.spinAngle === 0 ? 0 : -facing * Math.sin(this.spinAngle) * 0.22;
    const roll = dodge.roll ?? 0;
    this.figure.scale.y = 1;
    if (this.bitten) {
      // Turned about the waist, where the teeth are.
      const { k, liftM, angle, length } = this.bitten;
      this.figure.pivot.set(s.pelvis.x, s.pelvis.y);
      this.figure.x = 0;
      this.figure.y = s.pelvis.y * (1 - k) - (liftM / this.size) * k;
      this.figure.rotation = angle * k;
      this.figure.scale.y = 1 + (length - 1) * k;
    } else if (this.flip !== 0) {
      this.figure.pivot.set(s.pelvis.x, s.pelvis.y);
      this.figure.x = s.pelvis.x * facing;
      this.figure.y = s.pelvis.y - heightM / this.size - Math.sin(this.flip / 2) * FLIP_RISE_M;
      this.figure.rotation = facing * this.flip;
    } else if (roll > 0) {
      // Dodge roll ON THE GROUND (owner, 11/11/2026: "rolling on the ground, not floating"): the
      // tucked ball turns a full circle backwards about its own centre, and is lowered every frame
      // so its lowest point (a foot, a knee, the head or a shoulder) always touches the floor.
      const rot = (dodge.clockwise ? 1 : -facing) * Math.PI * 2 * roll;
      const pts = [s.pelvis, s.chest, s.neck, s.head, ...s.armFront, ...s.armBack, ...s.legFront, ...s.legBack];
      const cx = pts.reduce((a, p) => a + p.x, 0) / pts.length;
      const cy = pts.reduce((a, p) => a + p.y, 0) / pts.length;
      const cos = Math.cos(rot);
      const sin = Math.sin(rot);
      let lowest = Number.NEGATIVE_INFINITY;
      for (const p of pts) {
        const lx = (p.x - cx) * facing; // mirrored by facing, then turned
        const ly = p.y - cy;
        const r = p === s.head ? this.bones.headRadius : this.look.limbWidthM / 2;
        lowest = Math.max(lowest, lx * sin + ly * cos + r);
      }
      this.figure.pivot.set(cx, cy);
      this.figure.x = cx * facing;
      this.figure.y = -lowest; // the floor is y = 0 at the fighter's feet
      this.figure.rotation = rot;
    } else {
      this.figure.x = 0;
      this.figure.pivot.set(0, 0);
      // A torn-in-half body (no legs) lies on the floor: the figure drops by the height its hips would have stood at, leaving the torn edge just above the ground.
      const dropM = this.premium?.torsoOnly ? -s.pelvis.y - TORN_FLOOR_CLEARANCE_M : 0;
      this.figure.y =
        -heightM / this.size - (this.premium?.heelM ?? 0) - (this.premium?.torsoOnly ? 0 : ANKLE_CLEARANCE_M) + dropM; // the hop height is real metres, not scaled with the body; heels raise the whole figure
      // Falling backwards, away from the facing direction.
      this.figure.rotation = -facing * tiltRad;
    }
    this.drawTrail(dodge.dash, outline);
    // Flame dodge: the body burns away into a streaking flame, then reforms.
    const flame = dodge.flame ?? 0;
    this.body.alpha = 1 - flame;

    // Burning away (death by fire): keep only the part of the figure above the burning edge.
    if (this.burnAway > 0) {
      const top = -(
        this.bones.spine +
        this.bones.neck +
        this.bones.thigh +
        this.bones.shin +
        this.bones.headRadius * 2 +
        (this.premium?.heelM ?? 0) +
        0.3
      );
      const edge = top * this.burnAway;
      this.burnMask
        .clear()
        .rect(-3, top - 0.5, 6, edge - (top - 0.5))
        .fill(0xffffff);
      this.figure.mask = this.burnMask;
    } else if (this.figure.mask) {
      this.figure.mask = null;
      this.burnMask.clear();
    }
    const g = wipe(this.body);
    wipe(this.fire);
    wipe(this.fireCore);
    this.fire.alpha = 1;
    this.fireCore.alpha = 1;
    const stroke = (pts: readonly Point[], color: number, width: number, alpha = 1): void => {
      const [first, ...rest] = pts;
      if (!first) return;
      g.moveTo(first.x, first.y);
      for (const p of rest) g.lineTo(p.x, p.y);
      g.stroke({ width, color, alpha, cap: 'round', join: 'round' });
    };
    const fiery = this.bodyStyle === 'flame';
    const t = this.clockS;
    // Styled figure (owner, 12/11/2026: "professionally designed, polished", after the reference
    // art): tapered limbs, thick at the shoulder and thigh and slim at the wrist and ankle, and a
    // V-shaped torso. Widths in limb widths, root to end.
    const ARM = [1.2, 0.92, 0.72] as const;
    const LEG = [1.4, 1.02, 0.78] as const;
    const TORSO = [1.55, 2.15, 0.85] as const;
    const limbs: [readonly Point[], number, readonly number[]][] = [
      [s.armBack, limbBack, ARM],
      [s.legBack, limbBack, LEG],
      [[s.pelvis, s.chest, s.neck], limb, TORSO],
      [s.legFront, limb, LEG],
      [s.armFront, limb, ARM],
    ];
    if (fiery) {
      // A living flame (owner, 11/11/2026): a soft glow around the whole body first.
      for (const [pts] of limbs) stroke(pts, FLAME.glow, w * 3.4, 0.16);
    }
    // Back limbs first (darker), then torso, front limbs, head.
    const muscled = this.bodyStyle === 'muscle';
    const robed = this.bodyStyle === 'robe';
    const bony = this.bodyStyle === 'bones' || this.bodyStyle === 'bones-brute';
    // Form shading is drawn part by part, right after each part, so nearer parts and garments drawn later cover it (no ghosting through the body).
    const boost = lighting === 'high' ? 1.5 : 1;
    const shade: ((part: VolumePart) => void) | undefined =
      !fiery && !bony && flame < 0.01 && lighting !== 'low'
        ? (part) => drawPartVolume(g, s, part, facing, w, this.bones.headRadius, boost, this.jointDiscs)
        : undefined;
    const drawPart = ([pts, rawColour, profile]: (typeof limbs)[number], i: number): void => {
      if (bony) {
        // A skeleton (owner, 12/11/2026): bare bones with knobbly joints and a ribcage.
        this.boneDetail(g, pts, w, rawColour, toward(rawColour, outline, 0.7), i);
        return;
      }
      // Rampage Mode flushes the hide red (owner, 12/11/2026).
      const colour = this.rage > 0 && muscled ? toward(rawColour, BRUTE.rage, this.rage * 0.3) : rawColour;
      const widths = profile.map((k) => k * w);
      if (!fiery) {
        // No black ink lines: each body's edge is a deep shade of its own colour.
        const edge = toward(colour, outline, 0.68);
        taper(
          g,
          pts,
          widths.map((x) => x + o * 2),
          edge,
        );
        taper(g, pts, widths, colour);
        if (muscled) this.muscleDetail(g, pts, w, colour, edge, i);
        else celShade(g, pts, widths, colour, i === 2);
        // Necro: skeletal armour on the chest, the robe falling over both legs, a bone pauldron.
        if (robed) this.robeDetail(g, s, w, colour, edge, i);
        // Shroud: a tattered black robe and ragged sleeves.
        if (this.bodyStyle === 'cloak') this.cloakDetail(g, s, w, colour, edge, i);
        return;
      }
      const edge = toward(FLAME.ember, flashColour, flash * 0.85);
      taper(
        g,
        pts,
        widths.map((x) => x + o * 1.6),
        edge,
      ); // ember-dark edges instead of a black outline
      taper(g, pts, widths, colour);
      celShade(g, pts, widths, colour, i === 2);
      this.charStreaks(g, pts, w, t + i * 1.7, edge);
      // A white-hot core that flickers along the limb.
      const pulse = 0.55 + 0.25 * Math.sin(t * 11 + i * 2.3) + 0.2 * Math.sin(t * 23 + i);
      taper(
        g,
        pts,
        widths.map((x) => x * 0.38),
        toward(FLAME.core, flashColour, flash),
        Math.min(1, pulse),
      );
    };
    // Braxon (owner, 12/11/2026: "fix the underlying model structure, joints and rigging"): both
    // thighs root into the pelvis, so for a muscle body both legs are drawn first and the torso's
    // pelvis (hips and seat, in the pants) sits over their roots as one connected structure. The
    // head sits on the body's centre line, behind the near arm, so it never pokes out in front of it.
    // Every stickman (owner, 12/11/2026: "all stickmans head sits centred on shoulders, behind the
    // near arm"): the head is drawn after the body and the far limbs but before the near arm, so the
    // near arm always passes in front of it. Muscle bodies also draw both legs before the torso.
    const drawHead = (): void => {
      if (flame > 0.01) {
        // Dodge: the body becomes a small, quick streak of flame at chest height (owner: smaller, no grey).
        this.flameHead(0, -0.75, 0.19 + 0.05 * flame, flash, 1.2 * flame, flame);
      } else if (this.head === 'flame') this.flameHead(s.head.x, s.head.y, this.bones.headRadius * 1.15, flash);
      else if (this.head === 'brute') this.bruteHead(g, s, limb, toward(limb, outline, 0.68), o);
      else if (this.head === 'hood') this.hoodHead(g, s, limb, toward(limb, outline, 0.68), o);
      else if (this.head === 'skull') this.skullHead(g, s, limb, toward(limb, outline, 0.7), o);
      else if (this.head === 'mask') this.maskHead(g, s, limb, toward(limb, outline, 0.68), o);
      else this.plainHead(g, s, limb, toward(limb, outline, 0.68), o);
    };
    this.attachModel();
    this.dressSolid();
    // As a bat he is another creature altogether, still drawn flat.
    const solid = this.batForm < 0.5 ? this.solid : null;
    this.in3d = solid !== null;
    if (this.solid) this.solid.visible = this.in3d;
    wipe(this.under);
    const spirit = this.premium?.spirit
      ? { look: this.premium.spirit, power: this.spiritPower, formed: this.spiritForm }
      : undefined;
    this.rack.begin({ t, facing, spirit, flash: spirit ? flash : 0, flashColour });
    this.rackBehind.begin({ t, facing, spirit, flash: spirit ? flash : 0, flashColour });
    if (this.gale) this.drawGale(s, this.gale);
    const crystals = (this.weapon?.form ?? 0) > 0.05;
    const grips = (this.held !== null && this.held !== 'needle-fingers') || crystals;
    const holding =
      (grips || (this.castItem !== null && !BARE_HANDED.has(this.castItem))) && !this.handEmpty && flame < 0.01;
    const hammer = this.weaponStrike?.kind === 'hammer' && hammerForm(this.weaponStrike.k) > 0.3;
    const archer = this.held === 'ink-bow';
    const bothHold =
      archer ||
      (this.held !== null && TWO_HANDED.has(this.held)) ||
      (this.held === 'jade-staff' && this.staff.grip > 0.5) ||
      (crystals && (this.weapon?.kind === 'longsword' || hammer));
    if (this.fists) {
      this.fists.visible = this.in3d && holding && this.held !== 'pompoms';
      // The near hand is in front of whatever he holds, in it or not (owner, 26/12/2026, of Necro's staff).
      this.fists.near = true;
      this.fists.far = bothHold;
    }
    if (this.cast) {
      this.cast.visible = this.in3d && shadowLevel !== 'low' && !blob;
      if (this.cast.visible) {
        this.figure.updateLocalTransform();
        this.cast.placed.copyFrom(this.figure.localTransform);
        this.cast.y = this.shadow.y;
        this.cast.placed.ty -= this.cast.y;
        this.cast.layers = shadowLevel === 'high' ? 3 : 2;
        this.cast.dark = (shadowLevel === 'high' ? 0.86 : 0.74) * shrink * (1 - flame) * this.figure.alpha;
        // Light throws hardly any shadow.
        if (this.premium?.spirit) this.cast.dark *= 0.45 * this.spiritForm;
      }
    }
    if (solid) {
      solid.alpha = 1 - flame;
      solid.pose(s, {
        t,
        facing,
        flash,
        flashColour,
        spirit,
        gait: this.premium?.animal ? this.motion : undefined,
        faintS: this.animalFaintS,
        motion: this.motion,
        stoop: this.premium?.bent ? ELDER_STOOP_RAD : 0,
        girth: this.premium?.girth ?? 0,
        jaw: Math.max(this.shout?.k ?? 0, this.premium?.jawRest ?? 0),
        ...(this.wild && wildParts(t, this.wild)),
        ...(this.premium?.monkeyTail && { tail: monkeyTail(t, this.motion) }),
        blue: this.blueFire,
        outlineM: this.premium?.bent || this.bodyStyle.startsWith('bones') ? FINE_PEN_M : PEN_M,
        hands: this.fingers(pose, t, holding && !archer, holding && bothHold),
        tint: this.bodyTint(muscled),
        wings: { spread: this.wingSpread, flap: this.wingFlap },
      });
      // What a move adds for a while (armour, crystal weapons, lightning, burning fists) goes on over the body.
      if (flame < 0.01)
        this.premium?.drawAdded(g, this.under, this.fire, s, this.premiumState(pose, facing, t, flash, flashColour, w));
      if (this.held === 'katana') this.drawWornSaya(g, s, o);
      if (flame > 0.01) drawHead();
    } else if (this.magma) {
      // Inferno's premium model: the whole body, head and fire details in one pass (it keeps the
      // head behind the near arm itself). A flame dodge still turns him into a streak of fire.
      this.magma.draw(g, this.fire, s, {
        facing,
        t,
        flash,
        flashColour,
        w,
        headRadius: this.bones.headRadius,
        motion: this.motion,
        blue: this.blueFire,
        detail: graphicsDetail().texture === 'high',
        shade,
      });
      if (flame > 0.01) drawHead();
    } else if (this.premium?.animal) {
      const { skin, skinShade, outline: line } = this.premium.palette;
      const lit = (c: number) => toward(c, flashColour, flash);
      drawRabbit(g, t, this.motion, lit(skin), lit(skinShade), lit(line), this.animalFaintS);
    } else if (this.premium) {
      this.premium.draw(g, this.fire, s, {
        ...this.premiumState(pose, facing, t, flash, flashColour, w),
        drawHead: () => {
          drawHead();
          shade?.('head');
        },
        beforeNearArm: this.held === 'katana' ? () => this.drawWornSaya(g, s, o) : undefined,
        shade,
      });
    } else {
      const shadeOf = (i: number): void => shade?.(i === 2 ? 'torso' : limbs[i]![0]);
      for (const i of muscled ? [0, 1, 3, 2] : [0, 1, 2, 3]) {
        drawPart(limbs[i]!, i);
        shadeOf(i);
      }
      if (flame <= 0.01) {
        drawHead();
        shade?.('head');
      }
      if (this.held === 'katana') this.drawWornSaya(g, s, o);
      drawPart(limbs[4]!, 4);
      shadeOf(4);
      if (flame > 0.01) drawHead();
    }
    if (fiery && flame < 0.5) this.bodyTongues(s, t, w);
    this.drawStatus(s, t);
    if (this.legTrap > 0.01) this.drawLegTrap(s, this.legTrap);
    if ((this.held || this.castItem) && !this.handEmpty && flame < 0.01) this.drawHeld(g, s, o);
    if (holding && this.solid) {
      const [near, far] = archer
        ? [null, this.rackBehind.handleAt(s.armBack[2])]
        : [this.rack.handleAt(s.armFront[2]), bothHold ? this.rack.handleAt(s.armBack[2]) : null];
      if (near !== null) this.solid.grasp(0, near);
      if (far !== null) this.solid.grasp(1, far);
      const pole = this.castItem === null && this.held !== null && POLES.has(this.held);
      this.letGo[0] = pole && near === null;
      this.letGo[1] = pole && far === null;
    }
    this.drawSlash(s, this.slashClockS);
    // Necro's violet magic belongs to the staff: other casters show their power through their VFX.
    if (this.magic > 0 && this.held === 'staff') this.drawMagic(s);
    if (this.blind > 0.01) this.drawBlind(s);
    if (this.decay > 0.01) this.drawDecay(s);
    if (this.infection > 0.01) this.drawInfection(s);
    if (this.dark > 0.01) this.drawDark(s);
  }

  private readonly handsNow = [new Float32Array(HAND_NUMBERS), new Float32Array(HAND_NUMBERS)] as const;
  private handsAtS: number | null = null;
  /** Whether each hand has left a two-handed weapon in the swing: it opens then instead of clutching at the air. */
  private readonly letGo: [boolean, boolean] = [false, false];

  /** Both hands' fingers for this frame, eased toward what the pose or the thing they hold asks for. A figure posed afresh is there at once. */
  private fingers(pose: Pose, t: number, near: boolean, far: boolean): readonly [Float32Array, Float32Array] {
    const since = this.handsAtS === null ? null : t - this.handsAtS;
    const dtS = since === null || since < 0 || since > 0.3 ? null : since;
    this.handsAtS = t;
    const fingersOnly = this.castItem === 'fingers';
    const grip = this.held === 'pistols' && this.castItem === null ? 'trigger' : 'grip';
    easeHand(
      this.handsNow[0],
      fingersOnly ? 'point' : near && !this.letGo[0] ? grip : (pose.handFront ?? 'loose'),
      dtS,
    );
    easeHand(
      this.handsNow[1],
      (far && !this.letGo[1]) || (near && this.held === 'pompoms') ? grip : (pose.handBack ?? 'loose'),
      dtS,
    );
    return this.handsNow;
  }

  /** The solid model of a held item for this frame, or null when it is to be drawn flat. */
  private readonly solidProp = (item: string, behind = false): PropMesh | null =>
    this.in3d ? (behind ? this.rackBehind : this.rack).take(item) : null;

  /** Everything about this moment that the premium drawing needs. */
  private premiumState(
    pose: Pose,
    facing: 1 | -1,
    t: number,
    flash: number,
    flashColour: number,
    w: number,
  ): PremiumDrawState {
    return {
      facing,
      t,
      flash,
      flashColour,
      w,
      headRadius: this.bones.headRadius,
      motion: this.motion,
      bodyAt: this.worldAt,
      liftM: this.liftM,
      tint: this.bodyTint(this.bodyStyle === 'muscle'),
      bodyWidthK: (1 + 0.6 * this.turn) * (this.gunOne ? 0.82 : 1),
      profile: this.gunOne,
      eyeGlow: this.eyeGlow,
      wingSpread: this.wingSpread,
      plating: this.plating,
      upgrade: this.upgrade,
      weapon: this.weapon,
      wrists: [pose.wristFront ?? WRIST_REST_RAD, pose.wristBack ?? WRIST_REST_RAD],
      weaponStrike: this.weaponStrike,
      crystalArmour: this.crystalArmour,
      fireFists: this.fireFists,
      volt: this.volt,
      solid: this.in3d ? this.solidProp : undefined,
      shout: this.shout,
      wingFlap: this.wingFlap,
      batForm: this.batForm,
      riftCharge: this.riftCharge,
      riftRipple: this.riftRipple,
      riftShowcase: this.riftShowcase,
    };
  }

  /** The colour the whole body leans to: grey with stolen years, red with rage. */
  private bodyTint(muscled: boolean): { colour: number; k: number } | undefined {
    if (this.shaded > 0) return { colour: 0x0f0b18, k: this.shaded };
    if (this.aged > 0) return { colour: 0xcfc8b0, k: this.aged * 0.55 };
    // The armour closes round him in a flash of light that dies away.
    if (this.crystalArmour > 0.02 && this.crystalArmour < 1) {
      const near = 1 - Math.abs(this.crystalArmour - SUIT_CLOSES_AT) / (1 - SUIT_CLOSES_AT);
      return { colour: 0xd8f0ff, k: 0.85 * Math.max(0, near) ** 1.5 };
    }
    if (this.rage > 0 && (muscled || this.bodyStyle === 'cheer'))
      return { colour: BRUTE.rage, k: this.rage * (muscled ? 0.3 : 0.26) };
    return undefined;
  }

  /** A grenade in the rear hand: an olive body with ridges, a steel cap and a pin ring. */
  private drawGrenade(g: Graphics, s: ReturnType<typeof solveSkeleton>): void {
    const [, elbow, hand] = s.armBack;
    const fx = hand.x - elbow.x;
    const fy = hand.y - elbow.y;
    const len = Math.hypot(fx, fy) || 1;
    const k = Math.min(1, this.grenade);
    const c = { x: hand.x + (fx / len) * 0.09, y: hand.y + (fy / len) * 0.09 };
    const r = 0.1 * (0.6 + 0.4 * k);
    g.circle(c.x, c.y, r * 1.1).fill(0x4a5a30);
    g.circle(c.x, c.y, r * 1.1).stroke({ width: 0.014, color: 0x10160b });
    g.moveTo(c.x - r, c.y)
      .lineTo(c.x + r, c.y)
      .stroke({ width: 0.01, color: 0x2c3820 });
    g.roundRect(c.x - r * 0.45, c.y - r * 1.5, r * 0.9, r * 0.6, r * 0.15).fill(0x6d6f7a);
    g.circle(c.x + r * 0.9, c.y - r * 1.3, r * 0.4).stroke({ width: 0.012, color: 0xc9d1b0 });
  }

  /** The poison jar in the rear hand: a small glass jar of glowing green liquid with a metal lid, the glow seen from afar. */
  private drawJar(g: Graphics, s: ReturnType<typeof solveSkeleton>): void {
    const [, elbow, hand] = s.armBack;
    const fx = hand.x - elbow.x;
    const fy = hand.y - elbow.y;
    const len = Math.hypot(fx, fy) || 1;
    // The jar sits in the fist, beyond the knuckles along the forearm.
    const k = Math.min(1, this.jar);
    const c = { x: hand.x + (fx / len) * 0.1, y: hand.y + (fy / len) * 0.1 };
    const r = 0.11 * (0.6 + 0.4 * k);
    g.circle(c.x, c.y, r * 2.4).fill({ color: 0x7dff3a, alpha: 0.16 * k });
    g.roundRect(c.x - r, c.y - r * 0.95, r * 2, r * 1.9, r * 0.55).fill(0x14210c);
    g.roundRect(c.x - r * 0.82, c.y - r * 0.8, r * 1.64, r * 1.6, r * 0.45).fill({ color: 0x5fe02a, alpha: 0.95 });
    g.roundRect(c.x - r * 0.5, c.y - r * 0.55, r * 0.7, r * 0.9, r * 0.3).fill({ color: 0xc8ffa0, alpha: 0.8 });
    g.roundRect(c.x - r * 0.7, c.y - r * 1.25, r * 1.4, r * 0.5, r * 0.15).fill(0x4b4d57);
    g.roundRect(c.x - r * 0.7, c.y - r * 1.25, r * 1.4, r * 0.5, r * 0.15).stroke({ width: 0.012, color: 0x14210c });
  }

  /**
   * The slash ribbon (Rending Flurry, owner 20/11/2026): while a slash runs, the blade's tip and a point near the
   * fist are recorded every frame; the ribbon between them follows the arm and fades in a fraction of a second.
   * Each slash is its own streak, and the last is wider, longer-lived and edged brighter.
   */
  private drawSlash(s: ReturnType<typeof solveSkeleton>, t: number): void {
    const g = wipe(this.slashLayer);
    if (this.jar > 0.01) this.drawJar(g, s);
    if (this.grenade > 0.01) this.drawGrenade(g, s);
    const sl = this.slash;
    if (sl) {
      this.slashColours = { colour: sl.colour, edge: sl.edge };
      const [, elbow, hand] = s.armFront;
      const fx = hand.x - elbow.x;
      const fy = hand.y - elbow.y;
      const len = Math.hypot(fx, fy) || 1;
      const c = Math.cos(KNIFE_TILT_RAD);
      const sn = Math.sin(KNIFE_TILT_RAD);
      // The blade points up from the fist, cocked as in drawKnife.
      const ux = (fx / len) * c + (fy / len) * sn;
      const uy = (-fx / len) * sn + (fy / len) * c;
      // A sword's ribbon follows the real blade (its tip and a point near the hands); a knife's uses its short blade.
      const tip = this.bladeTip ? this.bladeTip.tip : { x: hand.x + ux * 0.42, y: hand.y + uy * 0.42 };
      const inner = this.bladeTip ? this.bladeTip.inner : { x: hand.x + ux * 0.08, y: hand.y + uy * 0.08 };
      const prev = this.slashTrail[this.slashTrail.length - 1];
      if (!prev || Math.hypot(prev.x - tip.x, prev.y - tip.y) > 0.01 || prev.k !== sl.index)
        this.slashTrail.push({ x: tip.x, y: tip.y, ix: inner.x, iy: inner.y, t, k: sl.index, last: sl.last });
    }
    // Drop what has faded, and draw each slash that is left.
    const life = (p: { last: boolean }) => (p.last ? 0.45 : 0.3);
    while (this.slashTrail.length > 0 && t - this.slashTrail[0]!.t > life(this.slashTrail[0]!)) this.slashTrail.shift();
    const { colour, edge } = this.slashColours;
    for (let from = 0; from < this.slashTrail.length; ) {
      let to = from + 1;
      while (to < this.slashTrail.length && this.slashTrail[to]!.k === this.slashTrail[from]!.k) to++;
      const cut = this.slashTrail.slice(from, to);
      from = to;
      const newest = cut[cut.length - 1]!;
      const fade = Math.max(0, 1 - (t - newest.t) / life(newest));
      drawSlashRibbon(g, cut, fade, newest.last ? 1 : 0.8, { colour, edge, ink: 0x140406 });
    }
  }

  /**
   * Curse of Decay (owner, 12/11/2026): a sickly green film along the limbs, flecks of rot that
   * lift off the body and drip down, and two falling green chevrons over the head (weaker blows,
   * weaker guard) so the debuff reads at a glance.
   */
  private drawDecay(s: ReturnType<typeof solveSkeleton>): void {
    const g = this.status;
    const a = this.decay;
    const t = this.clockS;
    const r = this.bones.headRadius;
    for (const pts of [s.armBack, s.legBack, [s.pelvis, s.chest, s.neck], s.legFront, s.armFront]) {
      const [first, ...rest] = pts;
      if (!first) continue;
      g.moveTo(first.x, first.y);
      for (const p of rest) g.lineTo(p.x, p.y);
      g.stroke({ width: 0.09, color: 0x7fb03a, alpha: 0.28 * a, cap: 'round', join: 'round' });
    }
    const top = s.head.y - r;
    const bottom = Math.max(s.legFront.at(-1)?.y ?? 0, s.legBack.at(-1)?.y ?? 0);
    for (let i = 0; i < 9; i++) {
      const k = (t * 0.55 + i / 9) % 1; // each fleck drifts up and fades
      const x = Math.sin(i * 2.4 + t * 0.8) * 0.28;
      const y = bottom + (top - bottom) * (0.15 + k * 0.95);
      g.circle(x, y, 0.025 + 0.02 * (1 - k)).fill({ color: i % 3 ? 0x9cd04a : 0x2c3a14, alpha: 0.8 * a * (1 - k) });
    }
    // Drips falling from the body.
    for (let i = 0; i < 3; i++) {
      const k = (t * 1.3 + i / 3) % 1;
      const x = (i - 1) * 0.16;
      const y = s.pelvis.y + (bottom - s.pelvis.y) * k;
      g.ellipse(x, y, 0.022, 0.04).fill({ color: 0x6f9a2e, alpha: 0.7 * a * (1 - k * 0.7) });
    }
    // Weakened: two green chevrons pointing down, bobbing above the head.
    const cy = s.head.y - r * 2.1 + Math.sin(t * 4) * r * 0.12;
    for (const off of [0, r * 0.5]) {
      const y = cy + off;
      g.moveTo(s.head.x - r * 0.55, y - r * 0.25)
        .lineTo(s.head.x, y + r * 0.2)
        .lineTo(s.head.x + r * 0.55, y - r * 0.25)
        .stroke({ width: r * 0.32, color: 0x1a2410, alpha: 0.9 * a, cap: 'round', join: 'round' });
      g.moveTo(s.head.x - r * 0.55, y - r * 0.25)
        .lineTo(s.head.x, y + r * 0.2)
        .lineTo(s.head.x + r * 0.55, y - r * 0.25)
        .stroke({ width: r * 0.18, color: 0xa8d84c, alpha: a, cap: 'round', join: 'round' });
    }
  }

  /** Infection (see `infection`): one swollen ochre boil per stack along the body and limbs, pulsing, and one pip per stack over the head. */
  private drawInfection(s: ReturnType<typeof solveSkeleton>): void {
    const g = this.status;
    const stacks = Math.round(this.infection);
    const t = this.clockS;
    const r = this.bones.headRadius;
    const spots = [s.chest, s.pelvis, s.armFront[1], s.legFront[1], s.armBack[1], s.legBack[1]];
    for (let i = 0; i < Math.min(stacks, spots.length); i++) {
      const p = spots[i];
      if (!p) continue;
      const pulse = 1 + 0.18 * Math.sin(t * 5 + i * 1.7);
      const rad = 0.045 * pulse;
      g.circle(p.x, p.y, rad * 1.5).fill({ color: 0x5a1c14, alpha: 0.85 });
      g.circle(p.x, p.y, rad).fill({ color: 0xd9bf45, alpha: 0.95 });
      g.circle(p.x - rad * 0.3, p.y - rad * 0.3, rad * 0.35).fill({ color: 0xfff2a0, alpha: 0.9 });
    }
    const y = s.head.y - r * 1.9;
    for (let i = 0; i < 6; i++) {
      const x = s.head.x + (i - 2.5) * r * 0.42;
      if (i < stacks) {
        g.circle(x, y, r * 0.17).fill({ color: 0x5a1c14, alpha: 0.95 });
        g.circle(x, y, r * 0.11).fill({ color: 0xd9bf45, alpha: 1 });
      } else g.circle(x, y, r * 0.09).fill({ color: 0x1a1a14, alpha: 0.35 });
    }
  }

  /**
   * In the dark (owner, 12/11/2026, Hunting Frenzy): black shadow pools over the eyes and wisps
   * of it curl round the head, so Shroud's player can see the opponent cannot see.
   */
  private drawDark(s: ReturnType<typeof solveSkeleton>): void {
    const g = this.status;
    const a = this.dark;
    const t = this.clockS;
    const r = this.bones.headRadius;
    g.circle(s.head.x, s.head.y, r * 1.25).fill({ color: 0x050508, alpha: 0.35 * a });
    g.roundRect(s.head.x - r * 1.2, s.head.y - r * 0.4, r * 2.4, r * 0.75, r * 0.37).fill({
      color: 0x050508,
      alpha: 0.9 * a,
    });
    for (let i = 0; i < 4; i++) {
      const ang = t * 1.6 + (i * Math.PI) / 2;
      g.ellipse(s.head.x + Math.cos(ang) * r * 1.35, s.head.y + Math.sin(ang) * r * 0.7, r * 0.38, r * 0.16).fill({
        color: 0x0b0b12,
        alpha: 0.6 * a,
      });
    }
  }

  /** Bone and wood colours for Necro's armour and staff, and the souls' violet glow. */
  private static readonly DEATH = {
    bone: 0xe6dfcf,
    boneShade: 0xb3a994,
    wood: 0x3b2a1e,
    woodLit: 0x6a4e36,
    soul: 0xa970ff,
    soulCore: 0xf1e8ff,
    void: 0x07050a,
  } as const;

  /**
   * Necro's robe and skeletal armour (owner, 12/11/2026: "a unique hooded appearance ... skeletal
   * armour details"), drawn as the limbs go down: a ribcage plate of bone over the chest (torso),
   * the robe's skirt falling from the waist over both legs to the shins (after the lead leg, so the
   * legs move inside it), and a bone pauldron on the lead shoulder (with the lead arm).
   */
  private robeDetail(
    g: Graphics,
    s: ReturnType<typeof solveSkeleton>,
    w: number,
    colour: number,
    edge: number,
    part: number,
  ): void {
    const D = StickmanView.DEATH;
    const o = this.look.outlineWidthM;
    if (part === 2) {
      // Ribcage plate: curved bone bars across the chest, a sternum down the middle.
      const { pelvis, chest } = s;
      const at = (k: number, side: number) => ({
        x: pelvis.x + (chest.x - pelvis.x) * k + side,
        y: pelvis.y + (chest.y - pelvis.y) * k,
      });
      for (const k of [0.62, 0.74, 0.86]) {
        const a = at(k, -w * 0.75);
        const b = at(k - 0.04, w * 0.95);
        g.moveTo(a.x, a.y)
          .lineTo(b.x, b.y)
          .stroke({ width: w * 0.22 + o, color: edge, cap: 'round' });
        g.moveTo(a.x, a.y)
          .lineTo(b.x, b.y)
          .stroke({ width: w * 0.22, color: D.bone, cap: 'round' });
      }
      const top = at(0.92, w * 0.2);
      const bottom = at(0.55, w * 0.2);
      g.moveTo(top.x, top.y)
        .lineTo(bottom.x, bottom.y)
        .stroke({ width: w * 0.26, color: D.boneShade, cap: 'round' });
      return;
    }
    if (part === 3) {
      // The robe's skirt: from a sash at the waist out to just below both knees, swaying with them.
      const waist = s.pelvis;
      const kneeF = s.legFront[1];
      const kneeB = s.legBack[1];
      // To the ankles (owner, 12/11/2026: a silhouette that reads "powerful Necromancer" at once).
      const shinF = {
        x: kneeF.x + (s.legFront[2].x - kneeF.x) * 0.8,
        y: kneeF.y + (s.legFront[2].y - kneeF.y) * 0.8,
      };
      const shinB = { x: kneeB.x + (s.legBack[2].x - kneeB.x) * 0.8, y: kneeB.y + (s.legBack[2].y - kneeB.y) * 0.8 };
      const left = Math.min(shinF.x, shinB.x) - w * 0.9;
      const right = Math.max(shinF.x, shinB.x) + w * 0.9;
      const hem = Math.max(shinF.y, shinB.y);
      const poly = [
        waist.x - w * 1.1,
        waist.y - w * 0.4,
        waist.x + w * 1.1,
        waist.y - w * 0.4,
        right,
        hem - w * 0.3,
        (left + right) / 2 + w * 0.4,
        hem + w * 0.15,
        left,
        hem - w * 0.1,
      ];
      g.poly(poly).fill(edge);
      g.poly(poly.map((v, k) => (k % 2 === 0 ? v + (v > waist.x ? -o : o) : v - o * 0.5))).fill(colour);
      // Folds and a pale rim on the leading edge.
      for (const k of [0.3, 0.6]) {
        const x0 = waist.x - w * 0.6 + w * 1.2 * k;
        const x1 = left + (right - left) * k;
        g.moveTo(x0, waist.y)
          .lineTo(x1, hem - w * 0.2)
          .stroke({ width: o * 0.8, color: toward(colour, 0x000000, 0.35), alpha: 0.8 });
      }
      g.moveTo(waist.x + w * 1.05, waist.y)
        .lineTo(right - w * 0.05, hem - w * 0.35)
        .stroke({
          width: o * 0.9,
          color: toward(colour, 0xffffff, 0.35),
          alpha: 0.6,
        });
      // Sash with a small bone clasp.
      g.roundRect(waist.x - w * 1.15, waist.y - w * 0.55, w * 2.3, w * 0.5, w * 0.15).fill(
        toward(colour, 0x000000, 0.45),
      );
      g.circle(waist.x + w * 0.2, waist.y - w * 0.3, w * 0.28).fill(D.bone);
      return;
    }
    if (part === 4) {
      // Bone pauldron on the lead shoulder: three overlapping curved plates.
      const sh = s.armFront[0];
      for (const [dx, dy, r] of [
        [-w * 0.35, -w * 0.1, w * 1.05],
        [0, -w * 0.25, w * 0.9],
        [w * 0.35, -w * 0.35, w * 0.7],
      ] as const) {
        g.circle(sh.x + dx, sh.y + dy, r + o).fill(edge);
        g.circle(sh.x + dx, sh.y + dy, r).fill(D.bone);
        g.circle(sh.x + dx - r * 0.2, sh.y + dy - r * 0.25, r * 0.45).fill({ color: 0xffffff, alpha: 0.35 });
      }
    }
  }

  /**
   * A skeleton's bones (summoned warriors), in the roster's clean flat style (CHARACTER_STYLE_QA
   * S1–S5): slim tapered bones with rounded joints and two-tone cel shading; a torso of one clean
   * ribcage shape with two rib gaps, a short spine and a rounded pelvis. No knobs or scribbles.
   */
  private boneDetail(g: Graphics, pts: readonly Point[], w: number, colour: number, edge: number, part: number): void {
    const o = this.look.outlineWidthM;
    if (part !== 2) {
      const arm = part === 0 || part === 4;
      const widths = (arm ? [1.0, 0.8, 0.66] : [1.15, 0.9, 0.74]).map((k) => k * w);
      taper(
        g,
        pts,
        widths.map((x) => x + o * 2),
        edge,
      );
      taper(g, pts, widths, colour);
      celShade(g, pts, widths, colour, false);
      return;
    }
    const [pelvis, chest, neck] = pts;
    if (!pelvis || !chest || !neck) return;
    // Axis along the torso and its normal, so the shapes lean with it.
    const ax = chest.x - pelvis.x;
    const ay = chest.y - pelvis.y;
    const al = Math.hypot(ax, ay) || 1;
    const ux = ax / al;
    const uy = ay / al;
    const nx = -uy;
    const ny = ux;
    const at = (k: number, side: number) => ({
      x: pelvis.x + ax * k + nx * side,
      y: pelvis.y + ay * k + ny * side,
    });
    // Spine: a slim tapered column from the pelvis to the neck.
    const spine = [pelvis, chest, neck];
    const sw = [0.55, 0.5, 0.45].map((k) => k * w);
    taper(
      g,
      spine,
      sw.map((x) => x + o * 2),
      edge,
    );
    taper(g, spine, sw, colour);
    // Ribcage: one rounded shield shape, widest at the shoulders.
    const cage = [
      at(1.03, -w * 1.6),
      at(1.03, w * 1.6),
      at(0.76, w * 1.85),
      at(0.48, w * 1.3),
      at(0.4, 0),
      at(0.48, -w * 1.3),
      at(0.76, -w * 1.85),
    ].flatMap((p) => [p.x, p.y]);
    g.poly(cage).fill(edge);
    const inner = [
      at(1.005, -w * 1.6 + o),
      at(1.005, w * 1.6 - o),
      at(0.76, w * 1.85 - o),
      at(0.495, w * 1.3 - o),
      at(0.42, 0),
      at(0.495, -w * 1.3 + o),
      at(0.76, -w * 1.85 + o),
    ].flatMap((p) => [p.x, p.y]);
    g.poly(inner).fill(colour);
    // Two clean rib gaps (negative space) and a lit band down the front.
    for (const [k, half] of [
      [0.86, 1.25],
      [0.68, 1.1],
    ] as const) {
      const a = at(k, -w * half);
      const b = at(k, w * half);
      g.moveTo(a.x, a.y)
        .lineTo(b.x, b.y)
        .stroke({ width: w * 0.2, color: edge, cap: 'round' });
    }
    const l0 = at(0.96, w * 1.15);
    const l1 = at(0.56, w * 0.85);
    g.moveTo(l0.x, l0.y)
      .lineTo(l1.x, l1.y)
      .stroke({ width: w * 0.22, color: toward(colour, 0xffffff, 0.5), alpha: 0.55, cap: 'round' });
    // Pelvis: a rounded bowl.
    const pc = at(0.02, 0);
    g.ellipse(pc.x, pc.y, w * 1.5 + o, w * 0.62 + o).fill(edge);
    g.ellipse(pc.x, pc.y, w * 1.5, w * 0.62).fill(colour);
    g.ellipse(pc.x - w * 0.35, pc.y - w * 0.18, w * 0.55, w * 0.18).fill({
      color: toward(colour, 0xffffff, 0.5),
      alpha: 0.5,
    });
  }

  /**
   * Necro's hood: a deep cowl peaked at the back, falling to the shoulders, around a face that is
   * only darkness (no eyes, owner 12/11/2026).
   */
  private hoodHead(
    g: Graphics,
    s: ReturnType<typeof solveSkeleton>,
    colour: number,
    edge: number,
    o: number,
    rimColour: number = StickmanView.DEATH.soul,
  ): void {
    const r = this.bones.headRadius;
    const hx = s.head.x;
    const hy = s.head.y;
    const cowl = [
      hx - r * 1.25,
      hy + r * 1.25,
      hx - r * 1.2,
      hy - r * 0.4,
      hx - r * 0.85,
      hy - r * 1.2,
      hx - r * 0.55,
      hy - r * 1.42,
      hx - r * 0.05,
      hy - r * 1.4,
      hx + r * 0.65,
      hy - r * 1.05,
      hx + r * 1.15,
      hy - r * 0.15,
      hx + r * 1.0,
      hy + r * 1.1,
    ];
    g.poly(cowl).fill(edge);
    g.poly(cowl.map((v, k) => (k % 2 === 0 ? hx + (v - hx) * 0.9 : hy + (v - hy) * 0.9))).fill(colour);
    // The face opening: a dark hollow on the front, lit faintly violet at its rim.
    g.ellipse(hx + r * 0.42, hy + r * 0.05, r * 0.55, r * 0.75).fill(StickmanView.DEATH.void);
    g.ellipse(hx + r * 0.42, hy + r * 0.05, r * 0.55, r * 0.75).stroke({
      width: o * 0.8,
      color: rimColour,
      alpha: 0.35,
    });
    // Light along the top of the hood, shadow down its back.
    g.moveTo(hx - r * 0.7, hy - r * 1.1)
      .lineTo(hx - r * 0.1, hy - r * 1.28)
      .lineTo(hx + r * 0.55, hy - r * 0.95)
      .stroke({ width: r * 0.12, color: toward(colour, 0xffffff, 0.3), alpha: 0.6, cap: 'round', join: 'round' });
  }

  /**
   * Shroud's head (owner, 12/11/2026, an original masked slasher): a deep black hood around a long,
   * pale porcelain mask of our own design: elongated, smooth and slightly tilted, with one narrow
   * slanted eye slit and a thin, short mouth slit near its front edge. Lit from the top front, shaded
   * underneath, with a soft sheen. The hood's rim casts a shadow across its top.
   */
  private maskHead(g: Graphics, s: ReturnType<typeof solveSkeleton>, colour: number, edge: number, o: number): void {
    this.hoodHead(g, s, colour, edge, o, 0x55555f);
    const r = this.bones.headRadius * 1.12;
    const hx = s.head.x + r * 0.3;
    const hy = s.head.y + r * 0.1;
    const tilt = 0.22; // the mask leans forward a little: a menacing, downward stare
    const PORCELAIN = 0xf1eee7;
    const pts: number[] = [];
    for (let k = 0; k < 24; k++) {
      const a = (k / 24) * Math.PI * 2;
      // Longer below than above: a long chin.
      const ry = r * (Math.sin(a) > 0 ? 0.98 : 0.78);
      const x = Math.cos(a) * r * 0.5;
      const y = Math.sin(a) * ry;
      pts.push(hx + x * Math.cos(tilt) - y * Math.sin(tilt), hy + x * Math.sin(tilt) + y * Math.cos(tilt));
    }
    g.poly(pts).fill(0x8f8a80);
    g.poly(pts.map((v, k) => (k % 2 === 0 ? hx + (v - hx) * 0.92 : hy + (v - hy) * 0.94))).fill(PORCELAIN);
    // Shade along the back and under the chin; a sheen on the brow.
    g.ellipse(hx - r * 0.2, hy + r * 0.35, r * 0.2, r * 0.55).fill({ color: 0xbdb7ab, alpha: 0.55 });
    g.ellipse(hx + r * 0.1, hy - r * 0.45, r * 0.22, r * 0.12).fill({ color: 0xffffff, alpha: 0.7 });
    // Features: a narrow slanted eye slit and a short mouth slit, near the front edge.
    const INK = 0x101014;
    g.poly([
      hx + r * 0.02,
      hy - r * 0.24,
      hx + r * 0.36,
      hy - r * 0.12,
      hx + r * 0.32,
      hy - r * 0.05,
      hx + r * 0.0,
      hy - r * 0.15,
    ]).fill(INK);
    g.roundRect(hx + r * 0.16, hy + r * 0.34, r * 0.16, r * 0.07, r * 0.035).fill(INK);
    // The hood's rim shadows the top of the mask.
    g.moveTo(hx - r * 0.45, hy - r * 0.62)
      .lineTo(hx + r * 0.42, hy - r * 0.78)
      .stroke({ width: r * 0.16, color: colour, alpha: 0.85, cap: 'round' });
  }

  /**
   * Shroud's robe (owner, 12/11/2026): black and tattered. Over the legs a long skirt falls from the
   * waist to the shins and ends in ragged points; each forearm wears a wide, ragged sleeve; a pale
   * rim catches the leading edge so the dark shape still reads.
   */
  private cloakDetail(
    g: Graphics,
    s: ReturnType<typeof solveSkeleton>,
    w: number,
    colour: number,
    edge: number,
    part: number,
  ): void {
    const o = this.look.outlineWidthM;
    const rim = toward(colour, 0xffffff, 0.28);
    if (part === 3) {
      const waist = s.pelvis;
      const along = (a: Point, b: Point, k: number) => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k });
      const shinF = along(s.legFront[1], s.legFront[2], 0.55);
      const shinB = along(s.legBack[1], s.legBack[2], 0.55);
      const left = Math.min(shinF.x, shinB.x) - w * 1.2;
      const right = Math.max(shinF.x, shinB.x) + w * 1.2;
      const hem = Math.max(shinF.y, shinB.y);
      // Ragged hem: five uneven points.
      const poly = [waist.x - w * 1.2, waist.y - w * 0.5, waist.x + w * 1.2, waist.y - w * 0.5, right, hem - w * 0.6];
      const teeth = 5;
      for (let k = 0; k <= teeth; k++) {
        const x = right - ((right - left) * k) / teeth;
        const deep = k % 2 === 0 ? w * 0.9 : -w * 0.1 + (k === 3 ? w * 0.5 : 0);
        poly.push(x, hem + deep);
      }
      poly.push(left, hem - w * 0.5);
      g.poly(poly).fill(edge);
      g.poly(poly.map((v, k) => (k % 2 === 0 ? waist.x + (v - waist.x) * 0.95 : waist.y + (v - waist.y) * 0.97))).fill(
        colour,
      );
      // Folds, and the lit leading edge.
      for (const k of [0.35, 0.68]) {
        g.moveTo(waist.x - w * 0.7 + w * 1.4 * k, waist.y)
          .lineTo(left + (right - left) * k, hem)
          .stroke({ width: o * 0.8, color: toward(colour, 0x000000, 0.5), alpha: 0.8 });
      }
      g.moveTo(waist.x + w * 1.15, waist.y - w * 0.4)
        .lineTo(right - w * 0.05, hem - w * 0.6)
        .stroke({ width: o * 0.9, color: rim, alpha: 0.5 });
      return;
    }
    if (part === 0 || part === 4) {
      // A wide, ragged sleeve from the elbow, flaring toward the wrist.
      const [, elbow, hand] = part === 4 ? s.armFront : s.armBack;
      const dx = hand.x - elbow.x;
      const dy = hand.y - elbow.y;
      const l = Math.hypot(dx, dy) || 1;
      const nx = -dy / l;
      const ny = dx / l;
      const at = (k: number, side: number) => ({ x: elbow.x + dx * k + nx * side, y: elbow.y + dy * k + ny * side });
      const p = [
        at(0, w * 0.8),
        at(0.82, w * 1.35),
        at(0.95, w * 0.6),
        at(0.78, w * 0.2),
        at(0.98, -w * 0.4),
        at(0.8, -w * 1.25),
        at(0, -w * 0.8),
      ];
      const flat = p.flatMap((q) => [q.x, q.y]);
      g.poly(flat).fill(edge);
      g.poly(flat.map((v, k) => (k % 2 === 0 ? elbow.x + (v - elbow.x) * 0.94 : elbow.y + (v - elbow.y) * 0.94))).fill(
        part === 4 ? colour : toward(colour, 0x000000, 0.25),
      );
      g.moveTo(at(0.05, w * 0.75).x, at(0.05, w * 0.75).y)
        .lineTo(at(0.78, w * 1.25).x, at(0.78, w * 1.25).y)
        .stroke({ width: o * 0.8, color: rim, alpha: part === 4 ? 0.5 : 0.25 });
    }
  }

  /**
   * Shroud's knife (owner, 12/11/2026): a black-gripped hunting knife held point-up at a diagonal
   * from the fist (owner, 13/11/2026): a polished steel blade with a bright cutting edge, a dark spine shade, a small steel
   * guard, and a red stain toward the tip.
   */
  /**
   * Puts the rear hand on the hilt behind the lead hand (a two-handed grip): the sword's line is the lead forearm's
   * direction tilted up a little, the rear hand sits 0.17 m back along it, and the rear arm bends to reach it.
   */
  private gripHilt(
    s: ReturnType<typeof solveSkeleton>,
    tiltRad = KATANA_TILT_RAD,
    gapM = 0.26,
    /** 0..1 how far the rear hand has come over to it. */
    k = 1,
  ): ReturnType<typeof solveSkeleton> {
    const [, e, h] = s.armFront;
    const fx = h.x - e.x;
    const fy = h.y - e.y;
    const len = Math.hypot(fx, fy) || 1;
    const c = Math.cos(tiltRad);
    const sn = Math.sin(tiltRad);
    const ux = (fx / len) * c - (fy / len) * sn;
    const uy = (fx / len) * sn + (fy / len) * c;
    const free = s.armBack[2];
    const [x, y] = [h.x - ux * gapM, h.y - uy * gapM];
    return {
      ...s,
      armBack: this.reachArm(s.armBack[0], { x: free.x + (x - free.x) * k, y: free.y + (y - free.y) * k }),
    } as ReturnType<typeof solveSkeleton>;
  }

  /** The great brush in both hands; while he paints, held so that its wet tip is on the page where the stroke is. */
  private brushGrip(s: ReturnType<typeof solveSkeleton>): ReturnType<typeof solveSkeleton> {
    const held = this.gripHilt(s, BRUSH_TILT_RAD, 0.3);
    const p = this.painting;
    if (!p) return held;
    const from = s.armFront[0];
    // The hands work low, in front of the chest, and the shaft runs up or down from there to the page.
    const heart = { x: from.x + 0.02, y: from.y + 0.16 };
    const [dx, dy] = [p.x - heart.x, p.y - heart.y];
    const d = Math.hypot(dx, dy) || 1;
    const [ux, uy] = [dx / d, dy / d];
    const out = Math.max(0.14, d - BRUSH_TIP_M);
    const near = this.reachArm(from, { x: heart.x + ux * out, y: heart.y + uy * out });
    // The arm may stop short: the shaft still points at the stroke.
    const h = near[2];
    const l = Math.hypot(p.x - h.x, p.y - h.y) || 1;
    const back = { x: h.x - ((p.x - h.x) / l) * 0.3, y: h.y - ((p.y - h.y) / l) * 0.3 };
    const mix = (a: Point, b: Point): Point => ({ x: a.x + (b.x - a.x) * p.k, y: a.y + (b.y - a.y) * p.k });
    return {
      ...s,
      armFront: this.reachArm(from, mix(held.armFront[2], h)),
      armBack: this.reachArm(s.armBack[0], mix(held.armBack[2], back)),
    } as ReturnType<typeof solveSkeleton>;
  }

  /** Prismor's longsword and hammer take both hands: the rear one closes on the haft behind the leading one. */
  private crystalGrip(s: ReturnType<typeof solveSkeleton>, pose: Pose): ReturnType<typeof solveSkeleton> {
    const w = this.weapon;
    if (!w) return s;
    const hammer = this.weaponStrike?.kind === 'hammer' ? hammerForm(this.weaponStrike.k) : 0;
    const grip = secondHand(w.kind, w.form, hammer);
    return grip ? this.gripHilt(s, -(pose.wristFront ?? WRIST_REST_RAD), grip.gapM, grip.k) : s;
  }

  /** The sword is in the hands only while they are free for it; otherwise it waits in the scabbard. */
  private get swordInHand(): boolean {
    return !this.handEmpty && this.castItem === null;
  }

  private stepDraw(): void {
    const now = this.clockS;
    const target = this.sheathed ? 1 : 0;
    if (this.drawClockS === null) this.drawT = target;
    else {
      const dt = Math.min(0.1, Math.max(0, now - this.drawClockS));
      this.drawT =
        target > this.drawT
          ? Math.min(target, this.drawT + dt / KATANA_SHEATHE_S)
          : Math.max(target, this.drawT - dt / KATANA_DRAW_S);
    }
    this.drawClockS = now;
  }

  /**
   * The arms for wherever the sword is. In the scabbard: the rear hand holds its mouth and the lead hand the handle. Drawing: the lead hand
   * first pulls straight out along the scabbard, then both move into the pose. Sheathing runs the same way backwards.
   */
  private katanaPose(solved: ReturnType<typeof solveSkeleton>): ReturnType<typeof solveSkeleton> {
    this.stepDraw();
    const saya = sayaFrame(solved.pelvis, solved.chest, KATANA_LENGTH_M);
    this.saya = saya;
    this.sayaPullM = 0;
    if (!this.swordInHand) return this.gripHilt(solved);
    const t = this.drawT;
    if (t <= 0) return this.gripHilt(solved);
    const along = (k: number) => ({ x: saya.mouth.x + saya.dir.x * k, y: saya.mouth.y + saya.dir.y * k });
    const onSaya = (pullM: number) =>
      ({
        ...solved,
        armFront: this.reachArm(solved.armFront[0], along(0.15 + pullM)),
        armBack: this.reachArm(solved.armBack[0], along(-0.03)),
      }) as ReturnType<typeof solveSkeleton>;
    if (t >= 0.5) {
      // Resting, the thumb now and then pushes the guard a little clear of the mouth.
      const click = t >= 1 ? Math.max(0, Math.sin(this.clockS * 1.4)) ** 24 * 0.04 : 0;
      this.sayaPullM = click + (1 - t) * 2 * KATANA_PULL_M;
      return onSaya(this.sayaPullM);
    }
    const u = 1 - t * 2;
    const from = onSaya(KATANA_PULL_M);
    const to = this.gripHilt(solved);
    const mix = (a: readonly Point[], b: readonly Point[]) =>
      a.map((p, i) => ({ x: p.x + (b[i]!.x - p.x) * u, y: p.y + (b[i]!.y - p.y) * u }));
    return {
      ...solved,
      armFront: mix(from.armFront, to.armFront),
      armBack: mix(from.armBack, to.armBack),
    } as unknown as ReturnType<typeof solveSkeleton>;
  }

  /** The scabbard on his hip, and the handle in it whenever the sword is not out in his hands. */
  private drawWornSaya(g: Graphics, s: ReturnType<typeof solveSkeleton>, o: number): void {
    const saya = this.saya;
    if (!saya) return;
    const worn = this.in3d && this.solid ? this.rack.take('saya', true) : null;
    if (worn && this.solid) {
      this.solid.worn = worn;
      const angle = Math.atan2(-saya.dir.y, -saya.dir.x);
      worn.lay({ ...saya.mouth, angle, roll: 0.3, depth: depthBeside(saya.mouth, SAYA_NEAR_M) });
    } else drawSaya(g, saya, KATANA_LENGTH_M, o, this.clockS);
    if (!this.swordInHand) this.drawHiltInSaya(g, saya, 0);
  }

  /** The arm from `shoulder` with its hand at `target` (or as near as it reaches), elbow down. */
  private reachArm(shoulder: { x: number; y: number }, target: { x: number; y: number }) {
    const l1 = this.bones.upperArm;
    const l2 = this.bones.foreArm;
    let dx = target.x - shoulder.x;
    let dy = target.y - shoulder.y;
    let d = Math.hypot(dx, dy);
    const reach = l1 + l2 - 0.002;
    if (d > reach) {
      dx *= reach / d;
      dy *= reach / d;
      d = reach;
    }
    const hand = { x: shoulder.x + dx, y: shoulder.y + dy };
    // The elbow: the point l1 from the shoulder and l2 from the hand, on the lower side of the line (elbow down).
    const a = (l1 * l1 - l2 * l2 + d * d) / (2 * Math.max(d, 1e-6));
    const hh = Math.sqrt(Math.max(0, l1 * l1 - a * a));
    const mx = shoulder.x + (dx / Math.max(d, 1e-6)) * a;
    const my = shoulder.y + (dy / Math.max(d, 1e-6)) * a;
    const nx = -dy / Math.max(d, 1e-6);
    const ny = dx / Math.max(d, 1e-6);
    const sign = ny > 0 ? 1 : -1; // pick the normal that points down the screen
    const elbow = { x: mx + nx * hh * sign, y: my + ny * hh * sign };
    return [shoulder, elbow, hand] as const;
  }

  /** The handle standing out of the scabbard, `pullM` metres of blade showing as it is drawn or put away. */
  private drawHiltInSaya(g: Graphics, saya: SayaFrame, pullM: number): void {
    const solid = this.solidProp('katana');
    if (solid) {
      laySheathed(solid, saya.mouth, Math.atan2(saya.dir.y, saya.dir.x), pullM, KATANA_HILT_M);
      return;
    }
    const at = (k: number) => ({ x: saya.mouth.x + saya.dir.x * k, y: saya.mouth.y + saya.dir.y * k });
    const stroke = (from: number, to: number, width: number, color: number) => {
      const a = at(from);
      const b = at(to);
      g.moveTo(a.x, a.y).lineTo(b.x, b.y).stroke({ width, color, cap: 'round' });
    };
    if (pullM > 0.001) stroke(0, pullM, 0.03, 0xdfe6ee);
    stroke(pullM, pullM + KATANA_HILT_M, 0.064, 0x0a0204);
    stroke(pullM, pullM + KATANA_HILT_M, 0.04, 0x3a0c14);
    for (let k = 0; k < 4; k++) stroke(pullM + 0.05 + k * 0.055, pullM + 0.07 + k * 0.055, 0.04, 0xb8202e);
    const guard = at(pullM);
    g.circle(guard.x, guard.y, 0.048).fill(0x1a0a0c);
    g.circle(guard.x, guard.y, 0.048).stroke({ width: 0.012, color: 0xc9a34a });
  }

  private drawFist(g: Graphics, p: Point): void {
    if (this.in3d) return;
    g.circle(p.x, p.y, 0.04).fill(0x1b1315);
    g.circle(p.x, p.y, 0.04).stroke({ width: 0.01, color: 0x0a0204 });
  }

  /** The sword this frame: in the scabbard, half way out, swinging clear, or in both hands. */
  private drawSword(g: Graphics, s: ReturnType<typeof solveSkeleton>, o: number): void {
    const saya = this.saya;
    if (!saya || this.drawT <= 0) {
      this.drawKatana(g, s, o);
      return;
    }
    this.bladeTip = null;
    if (this.drawT >= 0.5) {
      this.drawHiltInSaya(g, saya, this.sayaPullM);
      this.drawFist(g, s.armFront[2]);
      this.drawFist(g, s.armBack[2]);
      return;
    }
    // Swinging clear: the blade turns from the scabbard's line into the line of the hands and reaches its full length.
    const u = 1 - this.drawT * 2;
    const front = s.armFront[2];
    const rear = s.armBack[2];
    const inSaya = Math.atan2(-saya.dir.y, -saya.dir.x);
    const inHands = Math.atan2(front.y - rear.y, front.x - rear.x);
    // Always forward (under and out from the scabbard), never back over the shoulder.
    let sweep = Math.atan2(Math.sin(inHands - inSaya), Math.cos(inHands - inSaya));
    if (sweep > 0) sweep -= Math.PI * 2;
    const angle = inSaya + sweep * u;
    this.drawKatana(g, s, o, { angle, lengthM: 0.6 + (KATANA_LENGTH_M - 0.6) * u, hands: u });
    this.bladeTip = null;
  }

  /**
   * The katana (Kenshiro): one sword held in both hands. A dark wrapped hilt runs from behind the rear hand through the
   * lead hand, a round gold-rimmed guard sits just beyond it, and a long, slim, slightly curved blade carries on in the line of
   * the hands. A subtle crimson glow runs along the blade under Focus Stance.
   */
  private drawKatana(
    g: Graphics,
    s: ReturnType<typeof solveSkeleton>,
    o: number,
    /** While it is being drawn: the blade's own angle and length, and how far the rear hand has got to the hilt (0..1). */
    drawing?: { readonly angle: number; readonly lengthM: number; readonly hands: number },
  ): void {
    const [, e, front] = s.armFront;
    const rear = s.armBack[2];
    const fx = front.x - rear.x;
    const fy = front.y - rear.y;
    const fl = Math.hypot(fx, fy);
    // The sword's line: through both hands when they are apart, else along the lead forearm.
    const ax = fl > 0.03 ? fx / fl : front.x - e.x;
    const ay = fl > 0.03 ? fy / fl : front.y - e.y;
    const al = Math.hypot(ax, ay) || 1;
    const ux = drawing ? Math.cos(drawing.angle) : ax / al;
    const uy = drawing ? Math.sin(drawing.angle) : ay / al;
    const nx = -uy;
    const ny = ux;
    const len = drawing?.lengthM ?? KATANA_LENGTH_M;
    const at = (k: number, side: number) => ({ x: front.x + ux * k + nx * side, y: front.y + uy * k + ny * side });
    // Hilt: from just behind the rear hand through the lead hand.
    const k = drawing?.hands ?? 1;
    const short = { x: front.x - ux * 0.2, y: front.y - uy * 0.2 };
    const pommel = { x: short.x + (rear.x - ux * 0.05 - short.x) * k, y: short.y + (rear.y - uy * 0.05 - short.y) * k };
    this.bladeTip = { tip: at(len, len * 0.05), inner: at(0.12, 0) };
    const bow = len * 0.035;
    const solid = this.solidProp('katana');
    if (solid) {
      layKatana(solid, pommel, front, Math.atan2(uy, ux), len);
      if (this.focus > 0.01)
        this.fire
          .moveTo(at(0.08, 0.005).x, at(0.08, 0.005).y)
          .lineTo(at(len, bow * 1.4).x, at(len, bow * 1.4).y)
          .stroke({ width: 0.05, color: 0xff3a48, alpha: 0.28 * this.focus, cap: 'round' });
      return;
    }
    g.moveTo(pommel.x, pommel.y)
      .lineTo(at(0.03, 0).x, at(0.03, 0).y)
      .stroke({ width: 0.05 + o * 2, color: 0x0a0204, cap: 'round' });
    g.moveTo(pommel.x, pommel.y)
      .lineTo(at(0.03, 0).x, at(0.03, 0).y)
      .stroke({ width: 0.04, color: 0x3a0c14, cap: 'round' });
    for (let k = 0; k < 4; k++) {
      const t0 = k / 4;
      const px = pommel.x + (front.x + ux * 0.03 - pommel.x) * t0;
      const py = pommel.y + (front.y + uy * 0.03 - pommel.y) * t0;
      g.moveTo(px - nx * 0.022, py - ny * 0.022)
        .lineTo(px + ux * 0.02 + nx * 0.022, py + uy * 0.02 + ny * 0.022)
        .stroke({ width: 0.01, color: 0xb8202e, cap: 'round' });
    }
    const blade = [
      at(0.06, 0.022),
      at(len * 0.5, 0.02 + bow),
      at(len, bow * 1.4),
      at(len * 0.5, -0.012 + bow * 0.6),
      at(0.06, -0.016),
    ];
    const flat = blade.flatMap((q) => [q.x, q.y]);
    g.poly(flat).fill(0x2a2f38);
    g.poly(flat).stroke({ width: o * 1.5 + 0.006, color: 0x0a0204, join: 'round' });
    const edge = [
      at(0.07, 0.02),
      at(len * 0.5, 0.018 + bow),
      at(len * 0.98, bow * 1.4),
      at(len * 0.5, 0.004 + bow),
      at(0.07, 0.004),
    ];
    g.poly(edge.flatMap((q) => [q.x, q.y])).fill(0xdfe6ee);
    g.moveTo(at(0.08, 0.012).x, at(0.08, 0.012).y)
      .lineTo(at(len * 0.92, 0.012 + bow * 1.2).x, at(len * 0.92, 0.012 + bow * 1.2).y)
      .stroke({ width: 0.007, color: 0xffffff, alpha: 0.95, cap: 'round' });
    // The guard (tsuba).
    g.circle(at(0.05, 0).x, at(0.05, 0).y, 0.048).fill(0x1a0a0c);
    g.circle(at(0.05, 0).x, at(0.05, 0).y, 0.048).stroke({ width: 0.012, color: 0xc9a34a });
    // The rear fist on the hilt.
    this.drawFist(g, rear);
    if (this.focus > 0.01) {
      g.moveTo(at(0.08, 0.005).x, at(0.08, 0.005).y)
        .lineTo(at(len, bow * 1.4).x, at(len, bow * 1.4).y)
        .stroke({ width: 0.05, color: 0xff3a48, alpha: 0.28 * this.focus, cap: 'round' });
    }
  }

  private drawKnife(g: Graphics, hand: Point, fx: number, fy: number, o: number): void {
    // Owner, 13/11/2026: the blade points up diagonally, not straight along the forearm: the wrist
    // cocks it about 50 degrees upward (the figure faces +x; up is -y).
    const c = Math.cos(KNIFE_TILT_RAD);
    const sn = Math.sin(KNIFE_TILT_RAD);
    const ux = fx * c + fy * sn;
    const uy = -fx * sn + fy * c;
    const nx = -uy;
    const ny = ux;
    const at = (k: number, side: number) => ({ x: hand.x + ux * k + nx * side, y: hand.y + uy * k + ny * side });
    const solid = this.solidProp('knife');
    if (solid) {
      layAt(solid, hand, Math.atan2(uy, ux));
      return;
    }
    // Grip behind the fist, then the blade beyond it.
    g.moveTo(at(-0.1, 0).x, at(-0.1, 0).y)
      .lineTo(at(0.02, 0).x, at(0.02, 0).y)
      .stroke({ width: 0.045 + o * 2, color: 0x050506, cap: 'round' })
      .moveTo(at(-0.1, 0).x, at(-0.1, 0).y)
      .lineTo(at(0.02, 0).x, at(0.02, 0).y)
      .stroke({ width: 0.045, color: 0x1e1e24, cap: 'round' });
    const blade = [at(0.04, 0.026), at(0.2, 0.024), at(0.3, 0.004), at(0.2, -0.016), at(0.04, -0.02)];
    const flat = blade.flatMap((q) => [q.x, q.y]);
    g.poly(flat).fill(0x2c3038);
    g.poly(flat.map((v, k) => (k % 2 === 0 ? hand.x + (v - hand.x) * 0.97 : hand.y + (v - hand.y) * 0.97))).fill(
      0xc9d0da,
    );
    // Spine shade, bright edge, and the stain near the tip.
    g.moveTo(at(0.05, -0.008).x, at(0.05, -0.008).y)
      .lineTo(at(0.22, -0.008).x, at(0.22, -0.008).y)
      .stroke({ width: 0.012, color: 0x7d8696, alpha: 0.9, cap: 'round' });
    g.moveTo(at(0.05, 0.018).x, at(0.05, 0.018).y)
      .lineTo(at(0.24, 0.014).x, at(0.24, 0.014).y)
      .stroke({ width: 0.007, color: 0xffffff, alpha: 0.95, cap: 'round' });
    g.poly([at(0.21, 0.02), at(0.29, 0.005), at(0.21, -0.014), at(0.18, 0.004)].flatMap((q) => [q.x, q.y])).fill({
      color: 0xa3121b,
      alpha: 0.85,
    });
    // The guard.
    g.moveTo(at(0.035, 0.04).x, at(0.035, 0.04).y)
      .lineTo(at(0.035, -0.034).x, at(0.035, -0.034).y)
      .stroke({ width: 0.02, color: 0x8b93a1, cap: 'round' });
  }

  /** A skeleton's skull: one clean cranium-and-jaw silhouette, cel shaded (no eyes, owner 12/11/2026). */
  private skullHead(g: Graphics, s: ReturnType<typeof solveSkeleton>, colour: number, edge: number, o: number): void {
    skullShape(g, s.head.x, s.head.y, this.bones.headRadius, colour, edge, o, null);
  }

  /**
   * Necro's bone staff (owner, 12/11/2026), in the roster's clean style (CHARACTER_STYLE_QA S1–S7):
   * held in the rear (left) hand. At rest it stands upright and planted beside him as a support;
   * it rises with his hand (never hanging) and follows his arm in staff strikes. The premium staff
   * is drawn by `cursedStaff`: a thick knotted bone shaft crowned by a skull in purple flame.
   */
  /** Mimic's walking stick: planted on the floor under his hand, and swung along the arm when he strikes with it. */
  private drawCane(g: Graphics, s: ReturnType<typeof solveSkeleton>, o: number): void {
    const [, elbow, hand] = s.armFront;
    const floorY = Math.max(s.legFront[2].y, s.legBack[2].y);
    const k = Math.min(1, Math.max(0, this.heldSwing));
    const fl = Math.hypot(hand.x - elbow.x, hand.y - elbow.y) || 1;
    let ux = 0.1 * (1 - k) + ((hand.x - elbow.x) / fl) * k;
    let uy = 1 - k + ((hand.y - elbow.y) / fl) * k;
    const ul = Math.hypot(ux, uy) || 1;
    ux /= ul;
    uy /= ul;
    const rest = Math.min(1.15, Math.max(0.4, (floorY - hand.y) / Math.max(0.5, uy)));
    const length = rest * (1 - k) + CANE_SWING_M * k;
    const tip = { x: hand.x + ux * length, y: hand.y + uy * length };
    // Its foot stands nearer the viewer than his shoes, so the floor under it lies lower on the screen (owner, 26/12/2026: "on the ground").
    if (this.in3d) tip.y += (1 - k) * (floorAt(tip.x) - floorAt((s.legFront[2].x + s.legBack[2].x) / 2) + CANE_SOLE_M);
    // Leaning on it, his palm rests on top of the knob (owner, 25/12/2026); to strike, he takes it just below.
    const under = 0.075 * (1 - k) - 0.05 * k;
    const top = { x: hand.x + ux * under, y: hand.y + uy * under };
    const solid = this.solidProp('cane');
    if (solid) {
      layCane(solid, top, tip);
      return;
    }
    drawGnarledStaff(g, top, tip, o);
    if (!this.in3d) this.premium?.nearFist(g, this.fire, s);
  }

  private drawStaff(g: Graphics, s: ReturnType<typeof solveSkeleton>, o: number): void {
    const D = StickmanView.DEATH;
    const [, elbow, hand] = s.armBack;
    const fx = hand.x - elbow.x;
    const fy = hand.y - elbow.y;
    const fl = Math.hypot(fx, fy) || 1;
    const k = Math.min(1, Math.max(0, this.heldSwing));
    // Redesign (owner, 13/11/2026): held in his left hand at a natural slight diagonal,
    // the top leaning forward, not bolt upright.
    const tilt = this.premium ? 0.24 : 0;
    let ux = tilt * (1 - k) + (fx / fl) * k;
    let uy = -(1 - k) + (fy / fl) * k;
    const ul = Math.hypot(ux, uy) || 1;
    ux /= ul;
    uy /= ul;
    const LENGTH = 1.95;
    // Upright: the butt rests on the floor (y = 0) when the hand is low enough; otherwise it rises.
    // Redesign (owner, 13/11/2026): the staff slides down through his grip until its foot
    // hangs just clear of the floor (about 5 cm), never planted on it.
    const rest = this.premium
      ? Math.max(0, -hand.y - 0.05) / Math.max(0.2, Math.abs(uy))
      : Math.min(Math.max(0, -hand.y), 0.78);
    const below = rest * (1 - k) + 0.45 * k;
    const butt = { x: hand.x - ux * below, y: hand.y - uy * below };
    const top = { x: butt.x + ux * LENGTH, y: butt.y + uy * LENGTH };
    if (this.premium) {
      this.cursedStaff(g, butt, top, ux, uy, LENGTH, o);
      if (this.in3d) return;
      // The left hand closes round the shaft: a gloved fist drawn over it, knuckles across.
      const nx = -uy;
      const ny = ux;
      const r = 0.058;
      g.ellipse(hand.x, hand.y, r * 1.25 + o, r + o).fill(0x050308);
      g.ellipse(hand.x, hand.y, r * 1.25, r).fill(0x1d1426);
      g.ellipse(hand.x - r * 0.3, hand.y - r * 0.35, r * 0.6, r * 0.4).fill({ color: 0x3a2a4f, alpha: 0.7 });
      for (const d of [-0.025, 0, 0.025]) {
        g.moveTo(hand.x + ux * d + nx * r * 0.9, hand.y + uy * d + ny * r * 0.9)
          .lineTo(hand.x + ux * d + nx * r * 0.4, hand.y + uy * d + ny * r * 0.4)
          .stroke({ width: 0.008, color: 0x050308, alpha: 0.8, cap: 'round' });
      }
      this.fire.circle(hand.x, hand.y, r * 1.8).fill({ color: 0x5a1f9a, alpha: 0.1 });
      return;
    }
    const edge = 0x6f6656;
    // The shaft: one smooth bone, slim at the foot and thicker under the skull, cel shaded.
    const shaft = [butt, top];
    const widths = [0.04, 0.06];
    taper(
      g,
      shaft,
      widths.map((x) => x + o * 2),
      edge,
    );
    taper(g, shaft, widths, D.bone);
    celShade(g, shaft, widths, D.bone, false);
    // Two violet cloth wraps at the grip.
    const nx = -uy;
    const ny = ux;
    for (const d of [-0.12, 0.12]) {
      const c = { x: hand.x + ux * d, y: hand.y + uy * d };
      const h = 0.04;
      g.poly([
        c.x + nx * 0.045 - ux * h,
        c.y + ny * 0.045 - uy * h,
        c.x + nx * 0.045 + ux * h,
        c.y + ny * 0.045 + uy * h,
        c.x - nx * 0.045 + ux * h,
        c.y - ny * 0.045 + uy * h,
        c.x - nx * 0.045 - ux * h,
        c.y - ny * 0.045 - uy * h,
      ]).fill(0x4a3a63);
    }
    // Two curved bone prongs cradling the skull: clean tapered crescents.
    const head = { x: top.x + ux * 0.1, y: top.y + uy * 0.1 };
    for (const side of [-1, 1]) {
      const p0 = { x: top.x + nx * side * 0.02, y: top.y + ny * side * 0.02 };
      const p1 = { x: top.x + ux * 0.08 + nx * side * 0.13, y: top.y + uy * 0.08 + ny * side * 0.13 };
      const p2 = { x: top.x + ux * 0.22 + nx * side * 0.1, y: top.y + uy * 0.22 + ny * side * 0.1 };
      const prong = [p0, p1, p2];
      const pw = [0.035, 0.028, 0.012];
      taper(
        g,
        prong,
        pw.map((x) => x + o * 2),
        edge,
      );
      taper(g, prong, pw, D.bone);
    }
    // The skull (its sockets glow while he casts).
    const m = this.magic;
    skullShape(g, head.x, head.y, 0.085, D.bone, edge, o, m);
    if (m > 0.05) {
      this.fire.circle(head.x, head.y, 0.22).fill({ color: D.soul, alpha: 0.18 * m });
      for (const ex of [0.02, 0.05]) {
        this.fire.circle(head.x + ex, head.y - 0.008, 0.045).fill({ color: D.soul, alpha: 0.55 * m });
      }
    }
  }

  /**
   * Necro's staff (owner reference, 20/12/2026: "recreate and fix it even the staff"): a tall, thick shaft of dark knotted bone, gnarled with
   * bulging knots and a twisting groove, bound once in violet cloth at the grip, crowned by a large horned skull cradled in bone claws and
   * wreathed in purple flame that always burns and flares while he works magic. The sockets glow violet at rest and blaze in magic.
   */
  private cursedStaff(g: Graphics, butt: Point, top: Point, ux: number, uy: number, LENGTH: number, o: number): void {
    const bone = 0x4a3c3e;
    const boneLit = 0x7a6a66;
    const boneShade = 0x241a1e;
    const edge = 0x07040a;
    const violet = 0x9b4dff;
    const pale = 0xe2c8ff;
    const m = this.magic;
    const t = this.clockS;
    const pulse = 0.8 + 0.2 * Math.sin(t * 5);
    const nx = -uy;
    const ny = ux;
    const at = (k: number, side = 0): Point => ({
      x: butt.x + ux * LENGTH * k + nx * side,
      y: butt.y + uy * LENGTH * k + ny * side,
    });
    // Small, its chin resting on the very tip of the shaft, in the middle of the claws.
    const r = 0.125;
    const head = { x: top.x + ux * r * 0.95, y: top.y + uy * r * 0.95 };
    // Its jaw points straight down the shaft, however the staff is held (owner, 26/12/2026).
    const tilt = Math.atan2(-uy, -ux) - SKULL_JAW;
    const flare = 0.85 + 0.35 * m;
    const solid = this.solidProp('staff');
    if (solid) {
      // The flames stand behind the skull, their front licks and embers over it.
      this.skullFlames(g, head, r, flare, 1);
      for (let i = 0; i < 6; i++)
        oval(this.fire, head.x, head.y - r * 0.6, r * (2.7 - i * 0.3)).fill({
          color: violet,
          alpha: (0.025 + 0.045 * m) * pulse,
        });
      layStaff(solid, butt, Math.atan2(uy, ux));
      this.auraSkull(this.status, head, r, tilt);
      this.skullFront(head, r, flare);
      return;
    }
    // The shaft: a thick, crooked bone, slimmer at the foot and swelling under the head.
    const bend = [0, 0.014, -0.016, 0.012, -0.01, 0];
    const ks = [0, 0.2, 0.42, 0.63, 0.82, 1];
    const shaft = ks.map((k, i) => at(k, bend[i]!));
    const widths = [0.05, 0.058, 0.062, 0.064, 0.07, 0.08];
    const KNOTS = [
      [0.2, 0.012, 1],
      [0.42, -0.014, 1.15],
      [0.63, 0.014, 1.05],
      [0.82, -0.012, 1.2],
    ] as const;
    for (const [k, side, size] of KNOTS) {
      const c = at(k, side);
      g.ellipse(c.x, c.y, 0.026 * size * 1.5 + o, 0.026 * size * 1.5 + o).fill(edge);
    }
    taper(
      g,
      shaft,
      widths.map((x) => x + o * 2),
      edge,
    );
    for (const [k, side, size] of KNOTS) {
      const c = at(k, side);
      g.ellipse(c.x, c.y, 0.026 * size * 1.5, 0.026 * size * 1.5).fill(bone);
    }
    taper(g, shaft, widths, bone);
    celShade(g, shaft, widths, bone, false);
    // A twisting groove winding up the shaft, and a lit ridge on the side toward the light.
    const groove: number[] = [];
    for (let i = 0; i <= 28; i++) {
      const k = 0.04 + (i / 28) * 0.9;
      const p = at(k, Math.sin(k * 26) * 0.018 + bend[Math.min(5, Math.round(k * 5))]! * 0.5);
      groove.push(p.x, p.y);
    }
    g.moveTo(groove[0]!, groove[1]!);
    for (let i = 2; i < groove.length; i += 2) g.lineTo(groove[i]!, groove[i + 1]!);
    g.stroke({ width: 0.009, color: boneShade, alpha: 0.85, cap: 'round', join: 'round' });
    const ridgeA = at(0.06, 0.014);
    const ridgeB = at(0.94, 0.02);
    g.moveTo(ridgeA.x, ridgeA.y)
      .lineTo(ridgeB.x, ridgeB.y)
      .stroke({ width: 0.008, color: boneLit, alpha: 0.5, cap: 'round' });
    // Bulging knots: swellings of the bone itself (drawn into the shaft's silhouette), each with a lit crown and a shaded underside.
    for (const [k, side, size] of KNOTS) {
      const c = at(k, side);
      const r = 0.026 * size;
      g.ellipse(c.x - r * 0.3, c.y - r * 0.35, r * 0.7, r * 0.38).fill({ color: boneLit, alpha: 0.55 });
      g.ellipse(c.x + r * 0.3, c.y + r * 0.35, r * 0.7, r * 0.3).fill({ color: boneShade, alpha: 0.6 });
    }
    // Violet runes notched into the upper shaft: dim at rest, glowing in magic.
    for (let i = 0; i < 4; i++) {
      const c = at(0.54 + i * 0.055);
      const w = i % 2 ? 0.016 : -0.016;
      g.moveTo(c.x - nx * w - ux * 0.012, c.y - ny * w - uy * 0.012)
        .lineTo(c.x + nx * w + ux * 0.012, c.y + ny * w + uy * 0.012)
        .stroke({ width: 0.008, color: violet, alpha: 0.5 + 0.4 * m, cap: 'round' });
      if (m > 0.05) this.fire.circle(c.x, c.y, 0.026).fill({ color: violet, alpha: 0.35 * m * pulse });
    }
    // One violet cloth binding at the grip, with a short trailing tie.
    {
      const c = at(0.5);
      const h = 0.04;
      const half = 0.046;
      g.poly([
        c.x + nx * half - ux * h,
        c.y + ny * half - uy * h,
        c.x + nx * half + ux * h,
        c.y + ny * half + uy * h,
        c.x - nx * half + ux * h,
        c.y - ny * half + uy * h,
        c.x - nx * half - ux * h,
        c.y - ny * half - uy * h,
      ])
        .fill(0x2e1546)
        .stroke({ width: o, color: edge, join: 'round' });
      for (const d of [-0.018, 0.018]) {
        g.moveTo(c.x + nx * half + ux * d, c.y + ny * half + uy * d)
          .lineTo(c.x - nx * half + ux * d, c.y - ny * half + uy * d)
          .stroke({ width: 0.006, color: 0x5a2f86, alpha: 0.9 });
      }
      const sway = Math.sin(t * 3) * 0.02;
      g.moveTo(c.x - nx * half, c.y - ny * half)
        .quadraticCurveTo(
          c.x - nx * 0.09 - ux * 0.05 + sway,
          c.y - ny * 0.09 - uy * 0.05,
          c.x - nx * 0.08 - ux * 0.14 + sway,
          c.y - ny * 0.08 - uy * 0.14,
        )
        .stroke({ width: 0.018, color: 0x2e1546, cap: 'round' });
    }
    // The flames behind the skull: deep purple tongues rising from round it, a brighter core inside each.
    this.skullFlames(g, head, r, flare, 1);
    // Bone claws curling up from the shaft's head to cradle the skull.
    for (const side of [-1, -0.45, 0.45, 1]) {
      const p0 = { x: top.x + nx * side * 0.03, y: top.y + ny * side * 0.03 };
      const p1 = { x: top.x + ux * 0.06 + nx * side * 0.13, y: top.y + uy * 0.06 + ny * side * 0.13 };
      const p2 = {
        x: top.x + ux * (0.15 + 0.07 * Math.abs(side)) + nx * side * 0.16,
        y: top.y + uy * (0.15 + 0.07 * Math.abs(side)) + ny * side * 0.16,
      };
      const claw = [p0, p1, p2];
      const tw = [0.032, 0.022, 0.005];
      taper(
        g,
        claw,
        tw.map((x) => x + o * 2),
        edge,
      );
      taper(g, claw, tw, Math.abs(side) > 0.6 ? boneShade : bone);
    }
    this.auraSkull(g, head, r, tilt);
    this.skullFront(head, r, flare);
  }

  /**
   * The skull on the staff (owner, 26/12/2026: "exactly like an aura skeleton ... like a holograph, not flat but just a little round"): dark violet light one can
   * nearly see through, a burning rim, lit sockets, nose and teeth. It is turned a little to where he faces and sways, its face sliding across its own ball.
   */
  private auraSkull(g: Graphics, head: Point, r: number, tilt: number): void {
    // (Each step is applied after the last: to the origin, turned, and back.)
    g.save().translateTransform(-head.x, -head.y).rotateTransform(tilt).translateTransform(head.x, head.y);
    const t = this.clockS;
    const turn = Math.sin(t * 1.3) * 0.045;
    const k = r * 1.08;
    /** `deep`: how far toward the viewer a point of the face lies; the nearer, the further it slides. */
    const at = (pts: readonly (readonly [number, number])[], deep = 0): number[] =>
      pts.flatMap(([x, y]) => [head.x + (x + turn * deep) * k, head.y + (y - 0.3) * k]);
    const rim = at(rounded(SKULL.outline));
    g.poly(rim).stroke({ width: k * 0.34, color: 0x8a2bf0, alpha: 0.22, join: 'round' });
    g.poly(rim).stroke({ width: k * 0.2, color: 0xb45cff, alpha: 0.35, join: 'round' });
    g.poly(rim).fill({ color: 0x1d0c52, alpha: 0.86 });
    // The ball of the skull: lighter toward the lit side, dark round the face.
    for (let i = 0; i < 6; i++)
      oval(
        g,
        head.x + k * (0.12 + i * 0.05),
        head.y - k * (0.5 + i * 0.045),
        k * (0.82 - i * 0.11),
        k * (0.62 - i * 0.085),
      ).fill({
        color: 0x6a35e0,
        alpha: 0.085,
      });
    for (let i = 0; i < 5; i++)
      oval(
        g,
        head.x + k * (0.06 + turn),
        head.y + k * (0.3 + i * 0.03),
        k * (0.86 - i * 0.12),
        k * (0.6 - i * 0.07),
      ).fill({
        color: 0x0b0322,
        alpha: 0.16,
      });
    g.poly(at(SKULL.far, 0.3)).fill({ color: 0x5b2bd0, alpha: 0.6 });
    g.poly(at(SKULL.crown, 0.5)).fill({ color: 0xa04cf0, alpha: 0.8 });
    g.poly(at(SKULL.near, 0.3)).fill({ color: 0xc874ff, alpha: 0.85 });
    // One short row of teeth, dark between them, on a small chin.
    g.poly(
      at(
        rounded([
          [-0.13, 0.9],
          [0.6, 0.88],
          [0.57, 1.13],
          [0.3, 1.17],
          [-0.04, 1.13],
        ]),
        0.9,
      ),
    ).fill({ color: 0x4b2478, alpha: 0.8 });
    for (const x of [-0.09, 0.045, 0.18, 0.315, 0.45])
      g.poly(
        at(
          rounded([
            [x, 0.93],
            [x + 0.105, 0.93],
            [x + 0.095, 1.1],
            [x + 0.015, 1.1],
          ]),
          0.9,
        ),
      ).fill(0xf0a4ff);
    const lit = 0.86 + 0.14 * Math.sin(t * 4);
    for (const part of [SKULL.eyeFar, SKULL.eyeNear, SKULL.nose]) {
      const p = at(rounded(part), 1);
      g.poly(p).stroke({ width: k * 0.13, color: 0xb04cff, alpha: 0.4 * lit, join: 'round' });
      g.poly(p).fill(0xe58cff);
    }
    for (const [x, y, rx] of [
      [-0.37, 0.43, 0.15],
      [0.55, 0.27, 0.13],
    ] as const)
      oval(g, head.x + (x + turn) * k, head.y + (y - 0.3) * k, rx * k, rx * 0.62 * k).fill({
        color: 0xffe2ff,
        alpha: 0.85 * lit,
      });
    g.poly(rim).stroke({ width: k * 0.055, color: 0xf0b4ff, join: 'round' });
    g.restore();
  }

  /** Small front licks of flame over the staff skull's crown, and embers rising off it. */
  private skullFront(head: Point, r: number, flare: number): void {
    const t = this.clockS;
    this.skullFlames(this.fire, head, r, flare, 0.55);
    for (let i = 0; i < 4; i++) {
      const ph = (t * 0.7 + i / 4) % 1;
      const ex = head.x + Math.sin(ph * 6 + i * 2) * r * 0.5;
      const ey = head.y - r * 1.4 - ph * r * 2.6 * flare;
      oval(this.fire, ex, ey, r * (0.1 * (1 - ph) + 0.03)).fill({
        color: i % 2 ? 0xe2c8ff : 0x9b4dff,
        alpha: 0.8 * (1 - ph),
      });
    }
  }

  /**
   * Purple flame round the staff's skull: five tongues rising upward from round the cranium that sway and flicker, each layered deep to bright.
   * `scale` 1 draws the full flame behind the skull; a smaller scale on the glow layer gives softer licks in front of it.
   */
  private skullFlames(g: Graphics, head: Point, r: number, flare: number, scale: number): void {
    const t = this.clockS;
    const front = scale < 1;
    const layers = front
      ? ([[0x9b4dff, 0.22, 0.6]] as const)
      : ([
          [0x4a12a8, 0.5, 1],
          [0x8a2bf0, 0.62, 0.8],
          [0xc05cff, 0.8, 0.56],
          [0xffc4ff, 0.9, 0.3],
        ] as const);
    for (const [colour, alpha, k] of layers) {
      // The body of the fire: a rounded mass the skull sits in.
      if (!front) oval(g, head.x, head.y - r * 0.2 * k, r * 1.42 * k, r * 1.4 * k).fill({ color: colour, alpha });
      for (const [dx, h, w, ph] of [
        [-1.25, 1.6, 0.4, 0.4],
        [-0.7, 2.3, 0.5, 1.7],
        [0.0, 2.8, 0.58, 3.1],
        [0.66, 2.2, 0.48, 4.4],
        [1.2, 1.5, 0.38, 5.6],
      ] as const) {
        const sway = Math.sin(t * 6.5 + ph) * r * 0.25;
        const flick = (1 + 0.18 * Math.sin(t * 11 + ph * 2)) * flare * scale;
        const bw = w * r * k;
        const bx = head.x + dx * r * (front ? 0.6 : 0.85) * k;
        // The front licks start along the crown, so no hard line cuts across the bone.
        const by = head.y - r * (front ? 0.98 - 0.22 * dx * dx : 0.2);
        const tip = { x: bx + sway * 1.8 - r * 0.2, y: by - h * r * flick * (0.55 + 0.45 * k) };
        // Full, rounded sides that pinch to a curling tip. Points, not curves: at the scale of a skull a curve comes out as a few straight cuts.
        const side = (sgn: number): number[][] =>
          Array.from({ length: 13 }, (_, i) => {
            const u = i / 12;
            const half = bw * (sgn < 0 ? 1.12 : 1.02) * Math.cos((Math.PI / 2) * u ** 1.25) ** 0.85;
            const curl = Math.sin(u * 5 + t * 5 + ph) * r * 0.1 * u;
            return [bx + (tip.x - bx) * u * u + curl + sgn * half, by + (tip.y - by) * u];
          });
        const foot = Array.from({ length: 7 }, (_, i) => {
          const u = (i + 1) / 8;
          return [bx + bw * (1 - 2 * u), by + Math.sin(Math.PI * u) * bw * (front ? 0.25 : 0.8)];
        });
        g.poly([...side(-1), ...side(1).reverse(), ...foot].flat()).fill({ color: colour, alpha });
      }
    }
  }

  /**
   * Blinded (owner, 12/11/2026, Soul Drain): a clean band of dark violet smoke wrapped round the
   * head where the eyes would be, with two soft wisps trailing off the back.
   */
  private drawBlind(s: ReturnType<typeof solveSkeleton>): void {
    const g = this.status;
    const r = this.bones.headRadius;
    const a = this.blind;
    const t = this.clockS;
    const y = s.head.y - r * 0.05;
    g.roundRect(s.head.x - r * 1.15, y - r * 0.32, r * 2.3, r * 0.64, r * 0.32).fill({
      color: 0x1a0d26,
      alpha: 0.85 * a,
    });
    g.roundRect(s.head.x - r * 1.1, y - r * 0.3, r * 2.2, r * 0.18, r * 0.09).fill({
      color: 0x6a2bb0,
      alpha: 0.45 * a,
    });
    for (const [k, len] of [
      [0, 1],
      [1, 0.7],
    ] as const) {
      const sway = Math.sin(t * 3 + k * 1.7) * r * 0.25;
      g.ellipse(s.head.x - r * (1.35 + len * 0.45), y + r * (0.05 + k * 0.25) + sway, r * 0.42 * len, r * 0.16).fill({
        color: 0x1a0d26,
        alpha: 0.55 * a,
      });
    }
  }

  /**
   * Violet energy while he works magic (owner, 12/11/2026: "subtle purple magical energy around his
   * eyes, staff, and body during summoning"): a glow in the hood's face, a faint aura along the
   * body, and a few motes slowly circling him. Subtle, drawn additively.
   */
  private drawMagic(s: ReturnType<typeof solveSkeleton>): void {
    const m = this.magic;
    if (m < 0.03) return;
    const D = StickmanView.DEATH;
    // Mage of Death: cursed violet with pale violet motes (owner reference, 20/12/2026: all purple, no green).
    const soul = this.premium ? 0x5a1f9a : D.soul;
    const core = this.premium ? 0xc58bff : D.soulCore;
    const f = this.fire;
    const r = this.bones.headRadius;
    f.ellipse(s.head.x + r * 0.42, s.head.y, r * 0.65, r * 0.85).fill({ color: soul, alpha: 0.35 * m });
    for (const pts of [s.armBack, s.legBack, [s.pelvis, s.chest, s.neck], s.legFront, s.armFront]) {
      const [first, ...rest] = pts;
      if (!first) continue;
      f.moveTo(first.x, first.y);
      for (const p of rest) f.lineTo(p.x, p.y);
      f.stroke({ width: 0.3, color: soul, alpha: 0.07 * m, cap: 'round', join: 'round' });
    }
    const t = this.clockS;
    const cy = (s.chest.y + s.pelvis.y) / 2;
    for (let i = 0; i < 7; i++) {
      const a = t * 0.9 + (i * Math.PI * 2) / 7;
      const x = Math.cos(a) * 0.42;
      const y = cy + Math.sin(a * 1.3 + i) * 0.45;
      f.circle(x, y, 0.03 + 0.015 * Math.sin(t * 3 + i)).fill({
        color: i % 2 ? core : soul,
        alpha: (this.premium ? 0.55 : 0.7) * m,
      });
    }
  }

  /**
   * What the fighter holds in its lead hand, along the forearm: Necro's staff (dark wood, a bone
   * crown cradling a glowing soul crystal) or a skeleton's bone blade.
   */
  /** The angle a pistol points along: the forearm when the arm is raised, easing forward when it hangs down so a lowered gun still points ahead. */
  private gunAngle(el: Point, hd: Point): number {
    if (this.gunAim !== null) return this.gunAim;
    const a = Math.atan2(hd.y - el.y, hd.x - el.x);
    const down = Math.min(1, Math.max(0, (a - 0.7) / 0.7));
    return a + (0.45 - a) * down;
  }

  /**
   * One detailed pistol, gripped properly: the hand closes round the grip (the fingers wrap it, the thumb lies along the frame), so the
   * frame, slide and barrel sit above and ahead of the fist. `at` maps gun-local (along the barrel, down towards the grip) to the world.
   */
  private drawPistol(g: Graphics, hd: Point, ang: number, scale: number, o: number, alpha = 1): void {
    const solid = this.solidProp('pistol');
    if (solid) {
      layGun(solid, hd, ang, scale, -0.025, 0.105, alpha);
      return;
    }
    const ux2 = Math.cos(ang);
    const uy2 = Math.sin(ang);
    const nx = -uy2;
    const ny = ux2;
    const at = (along: number, side: number) => ({
      x: hd.x + (ux2 * (along + 0.025) + nx * (side - 0.105)) * scale,
      y: hd.y + (uy2 * (along + 0.025) + ny * (side - 0.105)) * scale,
    });
    const poly = (pts: Point[], fill: number, edge = 0x0a0a0e) =>
      g
        .poly(pts.flatMap((p) => [p.x, p.y]))
        .fill({ color: fill, alpha })
        .stroke({ width: 0.012 + o, color: edge, alpha, join: 'round' });
    const line = (a: Point, b: Point, width: number, color: number, cap: 'round' | 'butt' = 'round') =>
      g.moveTo(a.x, a.y).lineTo(b.x, b.y).stroke({ width, color, alpha, cap });
    // Grip: walnut with chequering (the fist covers most of it).
    poly([at(-0.07, 0.01), at(0.05, 0.01), at(0.02, 0.2), at(-0.1, 0.19)], 0x6b3f1c);
    line(at(-0.06, 0.05), at(0.0, 0.17), 0.006, 0x3a210e);
    // Trigger guard and trigger.
    g.moveTo(at(0.05, 0.02).x, at(0.05, 0.02).y)
      .quadraticCurveTo(at(0.1, 0.12).x, at(0.1, 0.12).y, at(0.16, 0.03).x, at(0.16, 0.03).y)
      .stroke({ width: 0.016, color: 0x2a2d36, alpha, cap: 'round' });
    line(at(0.1, 0.03), at(0.1, 0.075), 0.012, 0xb8bcc8);
    // Frame, then the slide with its lit top edge, serrations, ejection port and sights.
    poly([at(-0.08, -0.02), at(0.18, -0.02), at(0.18, 0.03), at(-0.08, 0.04)], 0x4a4e5a);
    poly([at(-0.1, -0.1), at(0.36, -0.1), at(0.36, -0.02), at(-0.1, -0.02)], 0x9aa0ae);
    line(at(-0.1, -0.1), at(0.36, -0.1), 0.012, 0xf2f4fa);
    for (let k = 0; k < 4; k++)
      line(at(-0.085 + k * 0.022, -0.095), at(-0.097 + k * 0.022, -0.03), 0.007, 0x2e323c, 'butt');
    poly([at(0.1, -0.09), at(0.2, -0.09), at(0.2, -0.05), at(0.1, -0.05)], 0x1a1c22);
    // Barrel, muzzle ring, sights and hammer.
    poly([at(0.36, -0.085), at(0.46, -0.085), at(0.46, -0.04), at(0.36, -0.04)], 0x2a2d36);
    g.circle(at(0.46, -0.0625).x, at(0.46, -0.0625).y, 0.02 * scale)
      .fill({ color: 0x08080a, alpha })
      .stroke({ width: 0.008, color: 0xc8ccd8, alpha });
    poly([at(0.33, -0.12), at(0.36, -0.12), at(0.36, -0.1), at(0.33, -0.1)], 0x0a0a0e);
    poly([at(-0.1, -0.13), at(-0.07, -0.13), at(-0.07, -0.1), at(-0.1, -0.1)], 0x0a0a0e);
    line(at(-0.1, -0.08), at(-0.14, -0.12), 0.014, 0x5a5f6c);
    // The hand: three fingers wrapped round the grip and the thumb along the frame.
    // One solid fist over the grip (no dark gaps or outlines across the back of the hand), soft lighter knuckle creases and the thumb.
    const fist = [at(-0.115, 0.03), at(0.045, 0.02), at(0.055, 0.1), at(0.03, 0.19), at(-0.1, 0.195), at(-0.125, 0.11)];
    g.poly(fist.flatMap((p) => [p.x, p.y]))
      .fill({ color: 0xe8c9a0, alpha })
      .stroke({ width: 0.008, color: 0xb08a5c, alpha, join: 'round' });
    for (let k = 1; k < 3; k++) line(at(-0.11 + k * 0.05, 0.04), at(-0.1 + k * 0.05, 0.08), 0.008, 0xffe4c0);
    line(at(-0.075, 0.025), at(0.05, 0.0), 0.028 * scale + 0.01, 0xe8c9a0);
  }

  /**
   * A flight through the air (Aerion's Sky Dive): streaks of wind off his limbs, and as it grows to a stoop a spear of pale light round him with a bright bow
   * at its point.
   */
  private drawGale(
    s: ReturnType<typeof solveSkeleton>,
    way: { readonly x: number; readonly y: number; readonly k: number },
  ): void {
    const t = this.clockS;
    const mid = { x: (s.chest.x + s.pelvis.x) / 2, y: (s.chest.y + s.pelvis.y) / 2 };
    /** `ahead` metres along the flight, `side` across it. */
    const at = (ahead: number, side: number): [number, number] => [
      mid.x + way.x * ahead - way.y * side,
      mid.y + way.y * ahead + way.x * side,
    ];
    const hard = Math.max(0, way.k - 0.5) * 2;
    if (hard > 0) {
      for (const [w, long, colour, alpha] of [
        [0.62, 2.9, 0x8fd0ff, 0.2],
        [0.45, 2.3, 0xbfe6ff, 0.24],
        [0.28, 1.7, 0xffffff, 0.26],
      ] as const) {
        const half = (sgn: number): [number, number][] =>
          Array.from({ length: 15 }, (_, i) => {
            const u = i / 14;
            const flutter = Math.sin(u * 9 - t * 26 + sgn) * 0.05 * u;
            return at(1.05 - u * (1.05 + long * hard), sgn * w * Math.sin(Math.PI * u ** 0.55) ** 0.8 + flutter);
          });
        this.under.poly([...half(-1), ...half(1).reverse()].flat()).fill({ color: colour, alpha: alpha * hard });
      }
      const bow = (r: number, thick: number): [number, number][] =>
        Array.from({ length: 13 }, (_, i) => {
          const a = (i / 12 - 0.5) * 2.3;
          return at(1.18 - (1 - Math.cos(a)) * r * 1.5 - thick * Math.cos(a / 1.15) ** 2, Math.sin(a) * r);
        });
      this.fire
        .poly([...bow(0.46, 0), ...bow(0.46, 0.09).reverse()].flat())
        .fill({ color: 0xe8f7ff, alpha: 0.75 * hard });
    }
    for (let i = 0; i < 9; i++) {
      const run = (t * 2.6 + i * 0.37) % 1;
      const side = (((i * 0.618) % 1) - 0.5) * 1.15;
      const from = 0.45 - run * 2.1;
      const long = (0.45 + 0.75 * way.k) * (0.6 + ((i * 0.41) % 1) * 0.7);
      const wide = 0.018 * Math.sin(Math.PI * run);
      this.under
        .poly([
          ...at(from, side),
          ...at(from - long * 0.35, side + wide),
          ...at(from - long, side),
          ...at(from - long * 0.35, side - wide),
        ])
        .fill({ color: 0xf2fbff, alpha: 0.85 * way.k });
    }
  }

  /** The fire at a pistol's muzzle: a long tongue ahead and short ones to the sides, white at the heart. */
  private muzzleFlash(hand: Point, ang: number, k: number): void {
    const [ux, uy] = [Math.cos(ang), Math.sin(ang)];
    const at = (along: number, side: number): number[] => [
      hand.x + ux * (0.27 + along * k) - uy * (side * k - 0.055),
      hand.y + uy * (0.27 + along * k) + ux * (side * k - 0.055),
    ];
    this.fire.circle(...(at(0.08, 0) as [number, number]), 0.2 * k).fill({ color: 0xffa030, alpha: 0.22 * k });
    for (const [colour, s] of [
      [0xff7a1a, 1],
      [0xffd257, 0.72],
      [0xfffbe0, 0.42],
    ] as const)
      this.fire
        .poly(
          [
            at(-0.02, 0),
            at(0.02, -0.12 * s),
            at(0.07, -0.035 * s),
            at(0.34 * s, 0),
            at(0.07, 0.035 * s),
            at(0.02, 0.12 * s),
          ].flat(),
        )
        .fill({ color: colour, alpha: 0.95 });
  }

  /**
   * Gunsmith's weapons and the swap between them. With the machine gun away (gunMg 0) both pistols are in the hands. Drawing it, the pistols
   * are dropped (they fall to the floor and fade there), the machine gun comes out from behind the back and is brought round into both hands.
   * Putting it away reverses it: the gun goes back over the shoulder and out of sight, and the pistols come up out of the holsters.
   */
  private drawPistols(g: Graphics, s: ReturnType<typeof solveSkeleton>, o: number): void {
    const t = this.gunMg;
    const dir = this.gunMgDir;
    const smooth = (a: number, b: number, x: number): number => {
      const k = Math.min(1, Math.max(0, (x - a) / (b - a)));
      return k * k * (3 - 2 * k);
    };
    const hands = [s.armBack, s.armFront]; // far gun first, so the near hand and gun sit over it
    if (t <= 0 || (dir < 0 && t < 0.3)) {
      // In hand, or rising out of the holsters on the way back.
      const q = t <= 0 ? 1 : smooth(0, 1, 1 - t / 0.3);
      hands.forEach((arm, n) => {
        const holster = { x: s.pelvis.x + (n === 1 ? 0.1 : -0.06), y: s.pelvis.y - 0.04 };
        const at = { x: holster.x + (arm[2].x - holster.x) * q, y: holster.y + (arm[2].y - holster.y) * q };
        // A one-gun draw (Quick Draw): the back hand keeps its pistol down at his side, pointing at the floor.
        // One-arm shots (Ricochet Shot, Quick Draw): the non-shooting hand hangs empty, straight down at his side.
        if (this.gunOne && n === 0) return;
        const hand = n === 1 ? 'near' : 'far';
        const ang = this.gunAngle(arm[1], arm[2]) - this.gunSpin[hand];
        this.drawPistol(g, at, ang, 0.68, o);
        if (this.gunFlash[hand] > 0) this.muzzleFlash(at, ang, this.gunFlash[hand]);
      });
    }
    if (dir > 0 && t > 0 && t < 0.42) {
      // The pistols fall from where they were let go: straight down with a little spin, then lie on the floor and fade.
      const k = t / 0.42;
      hands.forEach((arm, n) => {
        const x0 = s.pelvis.x + (n === 1 ? 0.3 : 0.16);
        const y0 = s.pelvis.y - 0.62;
        const fall = Math.min(1, k * k * 1.4);
        const y = y0 + (0.0 - y0) * fall - 0.04;
        const ang = this.gunAngle(arm[1], arm[2]) + fall * (n === 1 ? 1.6 : -1.4);
        const alpha = 1 - smooth(0.78, 1, k);
        if (alpha > 0.01) this.drawPistol(g, { x: x0 + fall * (n === 1 ? 0.12 : -0.1), y }, ang, 0.68, o, alpha);
      });
    }
    if (t > 0.3) {
      const alpha = smooth(0.3, 0.42, t);
      const held = smooth(0.5, 0.78, t);
      if (this.gunKind === 'sg') this.drawShotgun(g, s, o, alpha, held);
      else this.drawMachineGun(g, s, o, alpha, held);
    }
  }

  /**
   * The shotgun (Shotgun Blast): a stocked pump-action, held and fired in ONE hand (the front one) with the other arm hanging at his side.
   * Stowed it hangs slung across the back, as the machine gun does; the swap is the same (the pistols drop, this comes round into the hand).
   */
  private drawShotgun(g: Graphics, s: ReturnType<typeof solveSkeleton>, o: number, alpha: number, held: number): void {
    const hf = s.armFront[2];
    const ang = this.gunAim ?? this.gunAngle(s.armFront[1], hf);
    const stowAng = -2.1;
    const stow = { x: s.pelvis.x - 0.22, y: s.pelvis.y - 0.5 };
    const gripAng = ang * held + stowAng * (1 - held);
    const grip = { x: stow.x + (hf.x - stow.x) * held, y: stow.y + (hf.y - stow.y) * held };
    const S = 0.62;
    const solid = this.solidProp('shotgun');
    if (solid) {
      layGun(solid, grip, gripAng, S, 0.55, 0.1, alpha);
      return;
    }
    const ux = Math.cos(gripAng);
    const uy = Math.sin(gripAng);
    const nx = -uy;
    const ny = ux;
    // Local gun space: a along the barrel (the grip is at 0.55), side down towards the grip.
    const at = (a: number, sd: number): Point => ({
      x: grip.x + (ux * (a - 0.55) + nx * (sd - 0.1)) * S,
      y: grip.y + (uy * (a - 0.55) + ny * (sd - 0.1)) * S,
    });
    const poly = (pts: Point[], fill: number, edge = 0x08080c): void => {
      g.poly(pts.flatMap((p) => [p.x, p.y]))
        .fill({ color: fill, alpha })
        .stroke({ width: 0.012 + o, color: edge, alpha, join: 'round' });
    };
    const WOOD = 0x6a4224;
    const WOOD_LIT = 0x9a6a3c;
    const MET = 0x3a3e49;
    // The wooden stock, with a butt pad, and the wrist behind the receiver.
    poly(
      [at(-0.2, -0.04), at(0.3, -0.07), at(0.5, -0.05), at(0.5, 0.08), at(0.3, 0.1), at(-0.22, 0.2), at(-0.26, 0.04)],
      WOOD,
    );
    g.moveTo(at(-0.18, -0.01).x, at(-0.18, -0.01).y)
      .lineTo(at(0.4, -0.04).x, at(0.4, -0.04).y)
      .stroke({ width: 0.01, color: WOOD_LIT, alpha, cap: 'round' });
    poly([at(-0.27, 0.02), at(-0.22, 0.01), at(-0.24, 0.2), at(-0.29, 0.18)], 0x0c0c10);
    // The receiver, the loading port and the trigger guard.
    poly([at(0.5, -0.09), at(0.95, -0.09), at(0.95, 0.06), at(0.5, 0.06)], MET);
    g.moveTo(at(0.5, -0.09).x, at(0.5, -0.09).y)
      .lineTo(at(0.95, -0.09).x, at(0.95, -0.09).y)
      .stroke({ width: 0.012, color: 0x8a90a0, alpha, cap: 'round' });
    poly([at(0.62, -0.05), at(0.84, -0.05), at(0.84, 0.0), at(0.62, 0.0)], 0x16161c);
    g.moveTo(at(0.56, 0.06).x, at(0.56, 0.06).y)
      .quadraticCurveTo(at(0.6, 0.18).x, at(0.6, 0.18).y, at(0.7, 0.06).x, at(0.7, 0.06).y)
      .stroke({ width: 0.014, color: 0x16161c, alpha, cap: 'round' });
    // The barrel and the magazine tube under it, the wooden pump slide, the bead sight and a flared muzzle.
    poly([at(0.95, -0.075), at(1.78, -0.075), at(1.78, -0.01), at(0.95, -0.01)], 0x2e313b);
    poly([at(0.95, -0.005), at(1.7, -0.005), at(1.7, 0.04), at(0.95, 0.04)], 0x23252d);
    poly([at(1.02, 0.04), at(1.38, 0.04), at(1.38, 0.15), at(1.02, 0.15)], WOOD);
    g.moveTo(at(1.04, 0.07).x, at(1.04, 0.07).y)
      .lineTo(at(1.36, 0.07).x, at(1.36, 0.07).y)
      .stroke({ width: 0.008, color: WOOD_LIT, alpha, cap: 'round' });
    poly([at(1.74, -0.1), at(1.84, -0.1), at(1.84, 0.03), at(1.74, 0.03)], 0x50545f);
    g.circle(at(1.68, -0.1).x, at(1.68, -0.1).y, 0.014).fill({ color: 0xe0a830, alpha });
    // The one hand round the pistol grip behind the receiver (the other arm hangs at his side, out of this).
    if (held > 0.5) {
      const fist = at(0.55, 0.1);
      g.circle(fist.x, fist.y, 0.06).fill({ color: 0xe8c9a0, alpha }).stroke({ width: 0.008, color: 0xb08a5c, alpha });
    }
  }

  /** The machine gun, small and heavy: a stock, ribbed receiver, vented shroud, brake, curved magazine with brass tips, grips and a top rail. */
  private drawMachineGun(
    g: Graphics,
    s: ReturnType<typeof solveSkeleton>,
    o: number,
    alpha: number,
    held: number,
  ): void {
    const hb = s.armBack[2];
    const hf = s.armFront[2];
    // Held: along the line from the rear hand to the front hand. Stowed: slung diagonally behind the back.
    let ang = this.gunAim ?? Math.atan2(hf.y - hb.y, hf.x - hb.x);
    if (this.gunAim === null && Math.hypot(hf.x - hb.x, hf.y - hb.y) < 0.12) ang = this.gunAngle(s.armFront[1], hf);
    const stowAng = -2.1;
    const stow = { x: s.pelvis.x - 0.22, y: s.pelvis.y - 0.5 };
    const gripAng = ang * held + stowAng * (1 - held);
    const grip = { x: stow.x + (hb.x - stow.x) * held, y: stow.y + (hb.y - stow.y) * held };
    const S = 0.6;
    const solid = this.solidProp('machine-gun');
    if (solid) {
      layGun(solid, grip, gripAng, S, 0.2, 0.12, alpha);
      return;
    }
    const ux = Math.cos(gripAng);
    const uy = Math.sin(gripAng);
    const nx = -uy;
    const ny = ux;
    // Local gun space: a along the barrel (the rear grip is at 0.2), side down towards the grips.
    const at = (a: number, sd: number): Point => ({
      x: grip.x + (ux * (a - 0.2) + nx * (sd - 0.12)) * S,
      y: grip.y + (uy * (a - 0.2) + ny * (sd - 0.12)) * S,
    });
    const poly = (pts: Point[], fill: number, edge = 0x08080c): void => {
      g.poly(pts.flatMap((p) => [p.x, p.y]))
        .fill({ color: fill, alpha })
        .stroke({ width: 0.012 + o, color: edge, alpha, join: 'round' });
    };
    const line = (a: Point, b: Point, width: number, color: number): void => {
      g.moveTo(a.x, a.y).lineTo(b.x, b.y).stroke({ width, color, alpha, cap: 'round' });
    };
    const MET = 0x3a3e49;
    const LIT = 0x8a90a0;
    const DARK = 0x1b1d24;
    // Stock with a rubber butt pad, and the pistol grip.
    poly([at(-0.34, -0.07), at(0.02, -0.08), at(0.02, 0.05), at(-0.3, 0.08), at(-0.36, 0.0)], 0x2a2c34);
    poly([at(-0.37, -0.08), at(-0.33, -0.08), at(-0.31, 0.09), at(-0.36, 0.07)], 0x0c0c10);
    poly([at(0.1, 0.04), at(0.22, 0.04), at(0.18, 0.26), at(0.05, 0.25)], 0x16161c);
    // Magazine: a curved box under the receiver with the brass bullet tips showing.
    poly([at(0.27, 0.04), at(0.4, 0.04), at(0.44, 0.3), at(0.3, 0.32)], 0x23252d);
    for (let i = 0; i < 3; i++)
      g.circle(at(0.33 + i * 0.03, 0.05).x, at(0.33 + i * 0.03, 0.05).y, 0.012).fill({ color: 0xe0a830, alpha });
    // Receiver, with a lit top edge, ejection port and rear sight.
    poly([at(0.0, -0.1), at(0.6, -0.1), at(0.6, 0.05), at(0.0, 0.05)], MET);
    line(at(0.0, -0.1), at(0.6, -0.1), 0.012, LIT);
    poly([at(0.34, -0.06), at(0.5, -0.06), at(0.5, -0.01), at(0.34, -0.01)], DARK);
    poly([at(0.04, -0.15), at(0.2, -0.15), at(0.2, -0.1), at(0.04, -0.1)], DARK);
    poly([at(0.22, -0.13), at(0.4, -0.13), at(0.4, -0.1), at(0.22, -0.1)], 0x50545f);
    // Trigger guard and trigger.
    g.moveTo(at(0.22, 0.05).x, at(0.22, 0.05).y)
      .quadraticCurveTo(at(0.27, 0.15).x, at(0.27, 0.15).y, at(0.3, 0.05).x, at(0.3, 0.05).y)
      .stroke({ width: 0.014, color: DARK, alpha, cap: 'round' });
    // Vented barrel shroud, the barrel, the front sight and a slotted muzzle brake.
    poly([at(0.6, -0.085), at(0.98, -0.085), at(0.98, 0.0), at(0.6, 0.0)], 0x2e313b);
    for (let i = 0; i < 5; i++)
      g.circle(at(0.65 + i * 0.07, -0.042).x, at(0.65 + i * 0.07, -0.042).y, 0.013).fill({ color: 0x07070a, alpha });
    poly([at(0.98, -0.05), at(1.1, -0.05), at(1.1, -0.01), at(0.98, -0.01)], 0x1b1d24);
    poly([at(1.1, -0.075), at(1.18, -0.075), at(1.18, 0.015), at(1.1, 0.015)], 0x50545f);
    line(at(1.12, -0.06), at(1.12, 0.0), 0.007, 0x07070a);
    poly([at(0.9, -0.13), at(0.94, -0.13), at(0.94, -0.085), at(0.9, -0.085)], 0x0a0a0e);
    // The front grip, a short stub down from the shroud, and the hands: fingers on the pistol grip, the front hand round the foregrip.
    poly([at(0.7, 0.0), at(0.78, 0.0), at(0.77, 0.16), at(0.71, 0.16)], 0x16161c);
    if (held > 0.5) {
      for (let k = 0; k < 3; k++)
        line(at(0.11 + k * 0.035, 0.07), at(0.115 + k * 0.035, 0.22), 0.03 * S + 0.014, 0xe8c9a0);
      line({ x: hf.x, y: hf.y }, at(0.74, 0.1), 0.05 * S + 0.02, 0xe8c9a0);
    }
  }

  /**
   * Kamaw's weapon (owner, 26/11/2026): oversized chained "nunchucks". A stout handle in his fist, a long steel chain hanging from it in a
   * gravity curve (lying along the floor when he holds it low), and a curved white knife-sickle on the far end, swaying with him.
   */
  private drawChainSickle(g: Graphics, hand: Point, ux: number, uy: number, o: number): void {
    const t = this.clockS;
    const OUT = 0x14161c;
    // The handle: dark wood with a steel cap and the ring the chain hangs from.
    const h0 = { x: hand.x - ux * 0.09, y: hand.y - uy * 0.09 };
    const h1 = { x: hand.x + ux * 0.2, y: hand.y + uy * 0.2 };
    const solid = this.solidProp('sickle-handle');
    if (solid) layAt(solid, hand, Math.atan2(uy, ux));
    else {
      g.moveTo(h0.x, h0.y)
        .lineTo(h1.x, h1.y)
        .stroke({ width: 0.056 + o * 0.5, color: OUT, cap: 'round' });
      g.moveTo(h0.x, h0.y).lineTo(h1.x, h1.y).stroke({ width: 0.04, color: 0x4a3420, cap: 'round' });
      g.moveTo(h0.x + ux * 0.04, h0.y + uy * 0.04)
        .lineTo(h1.x - ux * 0.04, h1.y - uy * 0.04)
        .stroke({ width: 0.012, color: 0x7a5a38, cap: 'round' });
    }
    // A small, neat steel ring on the end of the handle; the chain's first link hangs from it.
    if (!this.chainShown) {
      // In battle the chain stays concealed and retracted: just the handle, and the medium crescent blade on its end, in his hand. While
      // the blade is out on its chain (an ability threw it) only the handle with its ring stays here.
      const c = { x: h1.x + ux * 0.022, y: h1.y + uy * 0.022 };
      this.chainRing = c;
      if (this.sickleOut) {
        g.circle(c.x, c.y, 0.016).stroke({ width: 0.016, color: OUT }).stroke({ width: 0.008, color: 0xc8ccd8 });
        return;
      }
      const base = { x: h1.x - ux * 0.17 * 1.15, y: h1.y - uy * 0.17 * 1.15 };
      const tipPt = this.kama(g, base, { x: ux, y: uy }, 1.15, 0.01 + o * 0.25, false);
      this.bladeTip = { tip: tipPt, inner: h1 };
      return;
    }
    const c0 = { x: h1.x + ux * 0.022, y: h1.y + uy * 0.022 };
    g.circle(c0.x, c0.y, 0.016).stroke({ width: 0.016, color: OUT }).stroke({ width: 0.008, color: 0xc8ccd8 });
    this.chainRing = c0;
    if (this.sickleOut) return; // the chain runs from this ring out to the thrown blade (drawn in the world)
    const L = 1.4; // a long chain: nunchucks, but much longer (owner, 26/11/2026)
    const sway = Math.sin(t * 1.9) * 0.05 + Math.sin(t * 3.1 + 1) * 0.02;
    const FLOOR = 0.035; // resting on the ground, a touch in front of his feet so nothing floats
    // The chain's path. Hanging from a raised hand it falls in a gravity curve; from a low hand it reaches the floor, lies in a neat round
    // coil (so the whole length fits beside him) and runs on to the kama lying behind him.
    const path: Point[] = [c0];
    let end: Point;
    if (c0.y > -0.45) {
      const foot = { x: c0.x - 0.05, y: FLOOR };
      for (let k = 1; k <= 4; k++)
        path.push({ x: c0.x + (foot.x - c0.x) * (k / 4), y: c0.y + (foot.y - c0.y) * (k / 4) });
      // Two turns of a coil seen at a slant: wider than tall, shrinking a little each turn.
      const cx = foot.x - 0.17;
      const turns = 1;
      const n = 26;
      for (let i = 0; i <= n; i++) {
        const k = i / n;
        const a = Math.PI * 2 * turns * k;
        const r = 0.15 - 0.03 * k;
        path.push({ x: cx + Math.cos(a) * r, y: FLOOR - Math.sin(a) * r * 0.4 });
      }
      end = { x: cx - 0.3 + sway * 0.2, y: FLOOR };
      const last = path[path.length - 1]!;
      for (let k = 1; k <= 6; k++)
        path.push({ x: last.x + (end.x - last.x) * (k / 6), y: last.y + (end.y - last.y) * (k / 6) });
    } else {
      end = { x: c0.x + sway, y: Math.min(FLOOR, c0.y + L * 0.9) };
      const mid = { x: (c0.x + end.x) / 2 + 0.06, y: (c0.y + end.y) / 2 };
      for (let k = 1; k <= 16; k++) {
        const u = k / 16;
        path.push({
          x: (1 - u) * (1 - u) * c0.x + 2 * (1 - u) * u * mid.x + u * u * end.x,
          y: (1 - u) * (1 - u) * c0.y + 2 * (1 - u) * u * mid.y + u * u * end.y,
        });
      }
    }
    // The links, evenly spaced along the path, alternately face-on and edge-on.
    const SP = 0.062;
    let carry = 0;
    let face = true;
    for (let i = 1; i < path.length; i++) {
      const p0 = path[i - 1]!;
      const p1 = path[i]!;
      const seg = Math.hypot(p1.x - p0.x, p1.y - p0.y);
      if (seg < 1e-6) continue;
      const ang = Math.atan2(p1.y - p0.y, p1.x - p0.x);
      for (let d = SP - carry; d <= seg; d += SP) {
        const p = { x: p0.x + ((p1.x - p0.x) * d) / seg, y: p0.y + ((p1.y - p0.y) * d) / seg };
        const pts: number[] = [];
        for (let k = 0; k < 8; k++) {
          const a = (k / 8) * Math.PI * 2;
          const lx = Math.cos(a) * 0.03;
          const ly = Math.sin(a) * (face ? 0.018 : 0.007);
          pts.push(p.x + lx * Math.cos(ang) - ly * Math.sin(ang), p.y + lx * Math.sin(ang) + ly * Math.cos(ang));
        }
        g.poly(pts)
          .stroke({ width: 0.012, color: OUT })
          .stroke({ width: 0.007, color: face ? 0xc8ccd8 : 0x8a909e });
        face = !face;
        carry = seg - d;
      }
      if (SP - carry > seg) carry += seg;
    }
    const e0 = path[path.length - 2] ?? c0;
    // The kama on the chain's end: its handle carries straight on from the last link.
    const tx = end.x - e0.x;
    const ty = end.y - e0.y;
    const tl = Math.hypot(tx, ty) || 1;
    let bx = tx / tl;
    let by = ty / tl;
    if (end.y > -0.06) {
      // Lying on the floor: the blade lies flat with its edge up.
      bx = -1; // lying back under him, clear of the frame's edge
      by = 0;
    }
    // The kama on the chain's end: the ring at the base of its dark handle, the crescent rising off it.
    const tipPt = this.kama(g, end, { x: bx, y: by }, 0.8, 0.01 + o * 0.25, true);
    this.bladeTip = { tip: tipPt, inner: end };
  }

  /** The crescent blade, with its own short `handle` when it hangs on the chain. Gives the tip. */
  private kama(g: Graphics, base: Point, dir: Point, size: number, line: number, handle: boolean): Point {
    const solid = this.solidProp('kama');
    if (!solid) return drawKama(g, base, dir, 1, size, line, handle);
    layKama(solid, base, Math.atan2(dir.y, dir.x), size, handle);
    return { x: base.x + (dir.x * 0.494 - dir.y * 0.21) * size, y: base.y + (dir.y * 0.494 + dir.x * 0.21) * size };
  }

  /**
   * The chain winding round his whole body (Human Sickle Beyblade): three overlapping spirals up the torso and round each thigh, the free end
   * travelling on as `chainWrap` grows (so the chain is seen going round him rather than appearing), and a few slack links leading from the
   * handle's ring to that end. Only the turns that face the viewer are drawn, which reads as the chain passing round the back.
   */
  private drawChainWrap(g: Graphics, s: ReturnType<typeof solveSkeleton>, hand: Point, o: number): void {
    const OUT = 0x14161c;
    const link = (x: number, y: number, ang: number, face: boolean, scale: number): void => {
      const pts: number[] = [];
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        const lx = Math.cos(a) * 0.03 * scale;
        const ly = Math.sin(a) * (face ? 0.018 : 0.008) * scale;
        pts.push(x + lx * Math.cos(ang) - ly * Math.sin(ang), y + lx * Math.sin(ang) + ly * Math.cos(ang));
      }
      g.poly(pts)
        .stroke({ width: 0.012 + o * 0.2, color: OUT })
        .stroke({ width: 0.007, color: face ? 0xc8ccd8 : 0x8a909e });
    };
    // A spiral along a limb: from `a` to `b`, `turns` turns, `layers` of them offset round it, the free end at `reach` (0..1).
    let tip: Point = hand;
    const spiral = (a: Point, b: Point, turns: number, radius: number, layer: number, reach: number): void => {
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len;
      const ny = dx / len;
      const steps = Math.round(34 * turns);
      let last: Point | null = null;
      for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        if (u > reach) break;
        const th = u * turns * Math.PI * 2 + layer * 2.1;
        if (Math.cos(th) < 0.05) continue;
        const off = Math.sin(th) * radius;
        const p = { x: a.x + dx * u + nx * off, y: a.y + dy * u + ny * off };
        const ang = last ? Math.atan2(p.y - last.y, p.x - last.x) : Math.atan2(dy, dx);
        link(p.x, p.y, ang, i % 2 === 0, 1);
        last = p;
      }
      if (last && reach < 1.001) tip = last;
    };
    const reach = Math.min(1, this.chainWrap * 1.15);
    for (let layer = 0; layer < 3; layer++) {
      // Each layer starts a little after the last, so the chain visibly travels up the body and round again.
      const r = Math.max(0, Math.min(1, reach * 1.5 - layer * 0.22));
      spiral(s.pelvis, s.chest, 5.5 + layer, 0.085 - layer * 0.006, layer, r);
    }
    const legReach = Math.max(0, Math.min(1, reach * 1.3 - 0.2));
    spiral(s.legFront[0], s.legFront[1], 3, 0.06, 0, legReach);
    spiral(s.legBack[0], s.legBack[1], 3, 0.06, 1, legReach);
    // The slack run from the handle's ring to the chain's free end, sagging a little.
    const ring = this.chainRing ?? hand;
    if (this.chainWrap < 0.995) {
      const n = Math.max(3, Math.round(Math.hypot(tip.x - ring.x, tip.y - ring.y) / 0.05));
      for (let i = 1; i < n; i++) {
        const u = i / n;
        link(
          ring.x + (tip.x - ring.x) * u,
          ring.y + (tip.y - ring.y) * u + Math.sin(u * Math.PI) * 0.06,
          Math.atan2(tip.y - ring.y, tip.x - ring.x),
          i % 2 === 0,
          1,
        );
      }
    }
  }

  /**
   * Dr. Puncture's poke hand (owner, 21/12/2026): on the near hand the index and middle finger are held out together, straight and parallel, pointing along the
   * forearm like a single needle, with the other three fingers curled into the palm and the thumb folded over them; the far hand is a loose, ready fist. The
   * fingertips glint very faintly (a pressure point being sought). Drawn over the plain round hand.
   */
  private drawNeedleFingers(g: Graphics, s: ReturnType<typeof solveSkeleton>, o: number): void {
    const [, elbow, hand] = s.armFront;
    const dx = hand.x - elbow.x;
    const dy = hand.y - elbow.y;
    const l = Math.hypot(dx, dy) || 1;
    const ux = dx / l;
    const uy = dy / l;
    if (this.in3d) {
      // The solid body has fingers of its own; only the glint at their tips is added.
      const tip = 0.13;
      this.fire
        .circle(hand.x + ux * tip, hand.y + uy * tip, 0.007)
        .fill({ color: 0x7fe0c8, alpha: 0.4 + 0.15 * Math.sin(this.clockS * 3.2) });
      return;
    }
    const nx = -uy;
    const ny = ux;
    const skin = 0xf1e7da;
    const edge = 0x1a2230;
    const limb = this.look.limbWidthM;
    // Proportioned to the stickman's own limb line: a palm about as wide as the forearm and fingers a little longer than it, so the hand stays compact.
    const palmR = limb * 0.62;
    const palmX = hand.x + ux * palmR * 0.6;
    const palmY = hand.y + uy * palmR * 0.6;
    const fingerW = limb * 0.34;
    const apart = fingerW * 0.62;
    const tips = [0, 1].map((i) => {
      const side = i === 0 ? -apart : apart;
      const len = limb * (i === 0 ? 1.15 : 1.3);
      // Rooted inside the palm so the fingers grow out of it with no joint.
      const bx = palmX + nx * side;
      const by = palmY + ny * side;
      return { bx, by, tx: bx + ux * (palmR + len), ty: by + uy * (palmR + len) };
    });
    for (const f of tips)
      g.moveTo(f.bx, f.by)
        .lineTo(f.tx, f.ty)
        .stroke({ width: fingerW + o, color: edge, cap: 'round' });
    g.circle(palmX, palmY, palmR + o * 0.5).fill(edge);
    g.circle(palmX, palmY, palmR).fill(skin);
    for (const f of tips) g.moveTo(f.bx, f.by).lineTo(f.tx, f.ty).stroke({ width: fingerW, color: skin, cap: 'round' });
    // Form shading, kept subtle: each finger has a soft shade down its far edge and a lit line along the near one, so the two read as separate rounded fingers; the palm has a shaded lower rim.
    for (const f of tips) {
      g.moveTo(f.bx - nx * fingerW * 0.26, f.by - ny * fingerW * 0.26)
        .lineTo(f.tx - nx * fingerW * 0.26, f.ty - ny * fingerW * 0.26)
        .stroke({ width: fingerW * 0.34, color: 0xb9a996, alpha: 0.55, cap: 'round' });
      g.moveTo(f.bx + nx * fingerW * 0.2, f.by + ny * fingerW * 0.2)
        .lineTo(f.tx + nx * fingerW * 0.2, f.ty + ny * fingerW * 0.2)
        .stroke({ width: fingerW * 0.16, color: 0xffffff, alpha: 0.55, cap: 'round' });
    }
    g.circle(palmX - nx * palmR * 0.3, palmY - ny * palmR * 0.3, palmR * 0.62).fill({ color: 0xb9a996, alpha: 0.28 });
    // The curled fingers and thumb: one small knuckle bump on the palm, not a protruding shape.
    g.circle(
      palmX - ux * palmR * 0.2 - nx * palmR * 0.45,
      palmY - uy * palmR * 0.2 - ny * palmR * 0.45,
      palmR * 0.38,
    ).fill(0xdccdbd);
    const glint = 0.5 + 0.5 * Math.sin(this.clockS * 3.2);
    const tip = tips[1]!;
    g.circle(tip.tx + ux * 0.01, tip.ty + uy * 0.01, 0.01 + 0.005 * glint).fill({
      color: 0x7fe0c8,
      alpha: 0.45 + 0.4 * glint,
    });
  }

  /**
   * Crazella's pompoms (owner, 11/12/2026): a fluffy pink pompom in each hand, a ball of short streamers that shakes with the beat and with every step.
   * They are bright and cheerful on purpose; the bat of Heartbreaker replaces them only for that swing.
   */
  private drawPompoms(g: Graphics, s: ReturnType<typeof solveSkeleton>, o: number): void {
    const shake = 0.012 + 0.03 * Math.min(1, this.motion);
    const pom = (c: Point, phase: number, hue: number, behind = false): void => {
      const solid = this.in3d ? (behind ? this.rackBehind : this.rack).take('pompom') : null;
      if (solid) {
        const shiver = (rate: number) => Math.sin(this.clockS * rate + phase * 5) * shake;
        solid.lay({
          x: c.x,
          y: c.y - 0.04,
          angle: phase + shiver(21) * 4,
          roll: shiver(17) * 4,
          yaw: phase,
          long: 1 + shiver(26),
          wide: 1 - shiver(26),
        });
        return;
      }
      const n = 16;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + phase;
        const jig = Math.sin(this.clockS * 21 + i * 1.7 + phase) * shake;
        const len = 0.17 + (0.05 * ((i * 5) % 3)) / 2 + jig;
        const x = c.x + Math.cos(a) * len;
        const y = c.y + Math.sin(a) * len - 0.04;
        g.moveTo(c.x, c.y - 0.04)
          .lineTo(x, y)
          .stroke({ width: 0.052 + o, color: 0x5a0f2e, cap: 'round' });
      }
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + phase;
        const jig = Math.sin(this.clockS * 21 + i * 1.7 + phase) * shake;
        const len = 0.17 + (0.05 * ((i * 5) % 3)) / 2 + jig;
        g.moveTo(c.x, c.y - 0.04)
          .lineTo(c.x + Math.cos(a) * len, c.y + Math.sin(a) * len - 0.04)
          .stroke({ width: 0.04, color: i % 2 === 0 ? hue : 0xffd0e2, cap: 'round' });
      }
      g.circle(c.x, c.y - 0.04, 0.05).fill(0xffeef5);
    };
    // The far hand held low is behind her: her waist and skirt hide the pompom in it (owner, 25/12/2026, of Sweet Kiss).
    const far = s.armBack[2];
    // Raised, it is behind her head and hair (owner, 26/12/2026).
    const overHead = far.y < s.head.y + this.bones.headRadius;
    pom(far, 0.4, 0xff3d8b, overHead || far.y > (s.chest.y + s.pelvis.y) / 2);
    pom(s.armFront[2], 0, 0xff6fa8);
  }

  /** The bat of Heartbreaker: a wooden bat gripped in the front hand, the barrel out along the forearm's line, with a pink grip tape. */
  private drawBat(g: Graphics, hand: Point, ux: number, uy: number, o: number): void {
    const solid = this.solidProp('bat');
    if (solid) {
      layAt(solid, hand, Math.atan2(uy, ux));
      return;
    }
    const tip = { x: hand.x + ux * 0.95, y: hand.y + uy * 0.95 };
    const grip = { x: hand.x - ux * 0.08, y: hand.y - uy * 0.08 };
    g.moveTo(grip.x, grip.y)
      .lineTo(tip.x, tip.y)
      .stroke({ width: 0.15 + o * 2, color: 0x3a1224, cap: 'round' });
    const mid = { x: hand.x + ux * 0.4, y: hand.y + uy * 0.4 };
    g.moveTo(grip.x, grip.y).lineTo(mid.x, mid.y).stroke({ width: 0.07, color: 0xe9c28a, cap: 'round' });
    g.moveTo(mid.x, mid.y).lineTo(tip.x, tip.y).stroke({ width: 0.13, color: 0xe9c28a, cap: 'round' });
    g.moveTo(grip.x, grip.y)
      .lineTo(hand.x + ux * 0.2, hand.y + uy * 0.2)
      .stroke({ width: 0.085, color: 0xff3d8b, cap: 'round' });
    // The nails (owner, 21/12/2026): a ring of rusty nails hammered through the barrel, points out on both sides, heads set in the wood.
    const px = -uy;
    const py = ux;
    for (let i = 0; i < 6; i++) {
      const k = 0.52 + i * 0.075;
      const bx = hand.x + ux * k;
      const by = hand.y + uy * k;
      const side = i % 2 === 0 ? 1 : -1;
      const len = 0.075;
      const nx = bx + px * side * (0.065 + len);
      const ny = by + py * side * (0.065 + len);
      g.moveTo(bx + px * side * 0.05, by + py * side * 0.05)
        .lineTo(nx, ny)
        .stroke({ width: 0.036 + o, color: 0x1c1410, cap: 'round' });
      g.moveTo(bx + px * side * 0.05, by + py * side * 0.05)
        .lineTo(nx, ny)
        .stroke({ width: 0.022, color: 0xb9b2a8, cap: 'round' });
      g.circle(bx, by, 0.022).fill(0x7a5a3a);
    }
  }

  /**
   * Siege Protocol: both forearms transform into laser cannons. The barrels lengthen past the hands and their armour plates swing open as the
   * charge builds, the coils light up, and the muzzles glow white. Drawn only while the cast lasts, so the arms are otherwise plain.
   */
  private drawSiegeCannon(g: Graphics, s: ReturnType<typeof solveSkeleton>, o: number): void {
    const k = Math.min(1, Math.max(0, this.castCharge));
    for (const arm of [s.armBack, s.armFront]) {
      const [, elbow, hand] = arm;
      const solid = this.solidProp('siege-cannon');
      if (solid) {
        const muzzle = layCannon(solid, elbow, hand, k);
        this.fire.circle(muzzle.x, muzzle.y, 0.05 + 0.13 * k).fill({ color: 0xff7a1a, alpha: 0.4 + 0.5 * k });
        this.fire.circle(muzzle.x, muzzle.y, 0.03 + 0.07 * k).fill({ color: 0xfff1d6, alpha: 0.5 + 0.5 * k });
        continue;
      }
      const dx = hand.x - elbow.x;
      const dy = hand.y - elbow.y;
      const l = Math.hypot(dx, dy) || 1;
      const ux = dx / l;
      const uy = dy / l;
      const px = -uy;
      const py = ux;
      const tip = { x: hand.x + ux * (0.35 + 0.7 * k), y: hand.y + uy * (0.35 + 0.7 * k) };
      const base = { x: elbow.x + ux * 0.04, y: elbow.y + uy * 0.04 };
      g.moveTo(base.x, base.y)
        .lineTo(tip.x, tip.y)
        .stroke({ width: 0.3 + o * 2, color: 0x15171b, cap: 'round' });
      g.moveTo(base.x, base.y).lineTo(tip.x, tip.y).stroke({ width: 0.23, color: 0x586070, cap: 'round' });
      // Armour plates: three pairs fold out of the forearm as the charge builds.
      for (let i = 0; i < 3; i++) {
        const at = 0.25 + i * 0.3;
        const bx = elbow.x + ux * at;
        const by = elbow.y + uy * at;
        const open = Math.min(1, Math.max(0, k * 1.4 - i * 0.18));
        for (const side of [-1, 1]) {
          const out = 0.08 + 0.3 * open;
          const ex = bx + px * side * out + ux * 0.1;
          const ey = by + py * side * out + uy * 0.1;
          g.moveTo(bx, by)
            .lineTo(ex, ey)
            .stroke({ width: 0.075 + o * 2, color: 0x15171b, cap: 'round' });
          g.moveTo(bx, by)
            .lineTo(ex, ey)
            .stroke({ width: 0.06, color: i % 2 ? 0xc9ced8 : 0x8a919d, cap: 'round' });
        }
      }
      for (let i = 0; i < 4; i++) {
        if (k < (i + 1) / 5) continue;
        g.circle(elbow.x + ux * (0.2 + i * 0.18), elbow.y + uy * (0.2 + i * 0.18), 0.05).fill({
          color: 0xffb455,
          alpha: 0.9,
        });
      }
      g.circle(tip.x, tip.y, 0.05 + 0.13 * k).fill({ color: 0xff7a1a, alpha: 0.4 + 0.5 * k });
      g.circle(tip.x, tip.y, 0.03 + 0.07 * k).fill({ color: 0xfff1d6, alpha: 0.5 + 0.5 * k });
    }
  }

  /** Overdrive Protocol: two hydraulic hammer arms out of the backpack. Both booms rise from behind it; the near forearm reaches over his shoulder. */
  private drawHammerArms(g: Graphics, s: ReturnType<typeof solveSkeleton>, o: number): void {
    const root = { x: s.chest.x - 0.2, y: s.chest.y + 0.04 };
    const k = Math.min(1, Math.max(0, this.castCharge));
    if (k < 0.03) return;
    for (const n of [1, 0] as const) {
      const arm = hammerArm(n, root, k, this.hammers, this.slashClockS);
      const { fist } = arm;
      const rear = this.solidProp('hydraulic-arm', true);
      const front = n === 1 ? rear : this.solidProp('hydraulic-arm');
      if (rear && front) layHammerArm(rear, front, arm, Math.min(1, k * 1.6) * (n === 1 ? 0.92 : 1));
      else {
        const line = (from: Point, to: Point, width: number, color: number) =>
          g.moveTo(from.x, from.y).lineTo(to.x, to.y).stroke({ width, color, cap: 'round' });
        for (const [a, b, w] of [
          [arm.root, arm.elbow, 0.14],
          [arm.elbow, fist, 0.1],
        ] as const) {
          line(a, b, w + o * 2, 0x15171b);
          line(a, b, w, 0x3a3f48);
        }
        g.circle(fist.x, fist.y, 0.19 + o).fill(0x15171b);
        g.circle(fist.x, fist.y, 0.19).fill(0x586070);
      }
    }
  }

  /** Repulsion Blaster: both forearms become short blue-white repulsor cannons, a glowing emitter ring at each palm. */
  private drawRepulsors(g: Graphics, s: ReturnType<typeof solveSkeleton>, o: number): void {
    const k = Math.min(1, Math.max(0, this.castCharge));
    for (const arm of [s.armBack, s.armFront]) {
      const [, elbow, hand] = arm;
      const solid = this.solidProp('repulsor');
      if (solid) {
        const palm = layRepulsor(solid, elbow, hand, k);
        this.fire.circle(palm.x, palm.y, 0.06 + 0.07 * k).fill({ color: 0xbff0ff, alpha: 0.3 + 0.4 * k });
        continue;
      }
      const dx = hand.x - elbow.x;
      const dy = hand.y - elbow.y;
      const l = Math.hypot(dx, dy) || 1;
      const ux = dx / l;
      const uy = dy / l;
      const tip = { x: hand.x + ux * 0.2 * k, y: hand.y + uy * 0.2 * k };
      const base = { x: elbow.x + ux * 0.12, y: elbow.y + uy * 0.12 };
      g.moveTo(base.x, base.y)
        .lineTo(tip.x, tip.y)
        .stroke({ width: 0.3 + o * 2, color: 0x15171b, cap: 'round' });
      g.moveTo(base.x, base.y).lineTo(tip.x, tip.y).stroke({ width: 0.24, color: 0x6c7686, cap: 'round' });
      g.moveTo(base.x, base.y)
        .lineTo(base.x + ux * 0.16, base.y + uy * 0.16)
        .stroke({ width: 0.2, color: 0xc9ced8, cap: 'round' });
      g.circle(tip.x, tip.y, 0.12).stroke({ width: 0.04, color: 0x7fd6ff, alpha: 0.5 + 0.5 * k });
      g.circle(tip.x, tip.y, 0.06 + 0.07 * k).fill({ color: 0xbff0ff, alpha: 0.5 + 0.5 * k });
    }
  }

  private drawHeld(g: Graphics, s: ReturnType<typeof solveSkeleton>, o: number): void {
    const [shoulder, elbow, hand] = s.armFront;
    const held = (kind: keyof typeof GRIP_CROSS_RAD) => gripAngle(shoulder, elbow, hand, GRIP_CROSS_RAD[kind]);
    const dx = hand.x - elbow.x;
    const dy = hand.y - elbow.y;
    const l = Math.hypot(dx, dy) || 1;
    const ux = dx / l;
    const uy = dy / l;
    const D = StickmanView.DEATH;
    if (this.castItem === 'bat') {
      this.drawBat(g, hand, ux, uy, o);
      return;
    }
    if (this.castItem === 'siegeCannon') {
      this.drawSiegeCannon(g, s, o);
      return;
    }
    if (this.castItem === 'hydraulics') {
      this.drawHammerArms(g, s, o);
      return;
    }
    if (this.castItem === 'repulsors') {
      this.drawRepulsors(g, s, o);
      return;
    }
    if (this.castItem === 'horn') {
      const solid = this.solidProp('horn');
      if (solid) {
        layAt(solid, hand, 0);
        drawHornSound(this.fire, hand.x, hand.y, this.castCharge);
        return;
      }
      drawHorn(g, hand.x, hand.y, o);
      drawHornSound(g, hand.x, hand.y, this.castCharge);
      if (!this.in3d) this.premium?.nearFist(g, this.fire, s);
      return;
    }
    if (this.castItem === 'club') {
      this.drawClub(g, s, o);
      return;
    }
    if (this.castItem === 'boomerang') {
      const solid = this.solidProp('boomerang');
      if (solid) {
        layAt(solid, hand, held('boomerang'));
        return;
      }
      drawBoomerang(g, hand.x, hand.y, held('boomerang'), 1, o);
      return;
    }
    if (this.castItem === 'tomahawk' || (this.castItem === null && this.held === 'tomahawk')) {
      this.drawTomahawkHeld(g, s, o);
      return;
    }
    if (this.castItem === 'spear') {
      this.drawSpearHeld(g, s, o);
      return;
    }
    if (this.castItem === 'fingers') {
      this.drawNeedleFingers(g, s, o);
      return;
    }
    if (this.castItem === 'syringe') {
      this.drawSyringeHeld(g, s, o);
      return;
    }
    if (this.castItem === 'net') {
      this.drawNetHeld(g, s, o);
      return;
    }
    if (this.held === 'pompoms') {
      this.drawPompoms(g, s, o);
      return;
    }
    if (this.held === 'needle-fingers') {
      this.drawNeedleFingers(g, s, o);
      return;
    }
    if (this.held === 'shield-sword') {
      // Skeletal Brute: a round bone-and-iron shield on the back arm (the sword is the grave blade below).
      const sh = s.armBack[2];
      const r = 0.2;
      const solid = this.solidProp('bone-shield');
      // Strapped along the forearm and turned a little, so its boss and rim stand out toward the blow.
      solid?.lay({ x: sh.x + ux * 0.06, y: sh.y + uy * 0.06, angle: 0, yaw: 0.8, roll: 0.12 });
      if (!solid) {
        g.circle(sh.x + ux * 0.06, sh.y + uy * 0.06, r + o).fill(0x16101f);
        g.circle(sh.x + ux * 0.06, sh.y + uy * 0.06, r).fill(0x4a3d66);
        g.circle(sh.x + ux * 0.06, sh.y + uy * 0.06, r * 0.72).fill(0x6a5a8c);
        g.circle(sh.x + ux * 0.06, sh.y + uy * 0.06, r * 0.22).fill(0xd9c8ff);
      }
    }
    if (this.held === 'pistols') {
      this.drawPistols(g, s, o);
      return;
    }
    if (this.held === 'sickle') {
      const a = held('sickle');
      this.drawChainSickle(g, hand, Math.cos(a), Math.sin(a), o);
      if (this.chainWrap > 0.01) this.drawChainWrap(g, s, hand, o);
      return;
    }
    if (this.held === 'greatsword') {
      const solid = this.solidProp('greatsword');
      if (!solid) return;
      const angle = Math.atan2(uy, ux) - this.wrist;
      const tip = layGreatsword(solid, hand, angle, this.spiritForm);
      this.bladeTip = { tip, inner: { x: hand.x + Math.cos(angle) * 0.4, y: hand.y + Math.sin(angle) * 0.4 } };
      return;
    }
    if (this.held === 'jade-staff') {
      const solid = this.solidProp('jade-staff');
      if (!solid) return;
      const { reach, girth, spin, butt, along, alongK } = this.staff;
      const own = Math.atan2(uy, ux) - this.wrist;
      const off = Math.atan2(Math.sin(along - own), Math.cos(along - own));
      const ends = layMonkeyStaff(solid, hand, own + off * alongK + spin, { reach, girth, form: this.spiritForm });
      const [tip, far] = butt ? [ends.butt, ends.tip] : [ends.tip, ends.butt];
      this.bladeTip = { tip, inner: beyondTip(tip, far, 0.34) };
      return;
    }
    // The shields hang on the two forearms.
    if (this.held === 'tower-shields') {
      const [, backElbow, backHand] = s.armBack;
      const far = this.solidProp('tower-shield', true);
      const near = this.solidProp('tower-shield');
      if (far) layTowerShield(far, backElbow, backHand, 0.75);
      if (near) layTowerShield(near, elbow, hand, 0.55);
      return;
    }
    if (this.held === 'cane') {
      this.drawCane(g, s, o);
      return;
    }
    if (this.held === 'staff') {
      this.drawStaff(g, s, o);
      return;
    }
    if (this.held === 'knife') {
      this.drawKnife(g, hand, ux, uy, o);
      return;
    }
    if (this.held === 'katana') {
      this.drawSword(g, s, o);
      return;
    }
    if (this.held === 'brush') {
      // Inkmaster's brush: held in both hands at the middle of the handle, a hand's width apart.
      const tip = this.in3d ? layBrush(this.rack, s.armBack[2], hand, this.clockS, this.spearForm) : null;
      if (tip) {
        this.bladeTip = { tip, inner: hand };
        drawInkDrips(g, tip, this.clockS);
        return;
      }
      this.bladeTip =
        this.spearForm > 0.02
          ? drawInkSpear(g, s.armBack[2], hand, o, this.clockS, this.spearForm)
          : drawInkBrush(g, s.armBack[2], hand, o, this.clockS, 1);
      return;
    }
    if (this.held === 'wand') {
      const solid = this.solidProp('wand');
      const a = held('wand');
      const [wx, wy] = [Math.cos(a), Math.sin(a)];
      const tip = solid
        ? { x: hand.x + wx * WAND_LENGTH_M, y: hand.y + wy * WAND_LENGTH_M }
        : drawWand(g, hand, wx, wy, o);
      if (solid) layAt(solid, hand, a);
      drawWandGlint(solid ? this.fire : g, tip, this.clockS);
      this.bladeTip = { tip, inner: hand };
      return;
    }
    if (this.held === 'ink-sword') {
      const solid = this.solidProp('ink-sword');
      if (solid) {
        const angle = held('blade');
        layAt(solid, hand, angle);
        this.bladeTip = {
          tip: { x: hand.x + Math.cos(angle) * 0.85, y: hand.y + Math.sin(angle) * 0.85 },
          inner: hand,
        };
        return;
      }
      this.bladeTip = drawInkSword(g, elbow, hand, o);
      return;
    }
    if (this.held === 'tribal-spear') {
      // Along the line of the two hands, held near level so it never swings off the back hand's side. Forward is always +x here: the figure itself
      // is mirrored by facing, so turning the angle round as well pointed the spear backwards (owner, 24/12/2026).
      const [, , back] = s.armBack;
      const a = Math.max(-0.35, Math.min(0.35, Math.atan2(hand.y - back.y, Math.abs(hand.x - back.x) + 1e-3)));
      const k = 1.4;
      const solid = this.solidProp('spear');
      if (solid) {
        layAt(solid, { x: hand.x + Math.cos(a) * 0.3 * k, y: hand.y + Math.sin(a) * 0.3 * k }, a, k);
        return;
      }
      drawSpear(g, hand.x + Math.cos(a) * 0.3 * k, hand.y + Math.sin(a) * 0.3 * k, a, k, o);
      return;
    }
    if (this.held === 'ink-bow') {
      // In the far hand, the near one on the string (`archer-poses.ts`): it leans with the arm at rest, and stands square to the arrow once that is on it.
      const [, bowElbow, grip] = s.armBack;
      const fore = Math.atan2(grip.y - bowElbow.y, grip.x - bowElbow.x);
      const nock = this.bowDraw > 0 ? hand : null;
      const rest = fore * 0.55;
      const angle = nock ? rest + (angleOf(nock, grip) - rest) * Math.min(1, this.bowDraw * 5) : rest;
      const { long, wide, middle } = bowBend(grip, angle, this.bowDraw);
      const solid = this.solidProp('ink-bow', true);
      solid?.lay({ ...middle, angle, long, wide, yaw: 0.25 });
      drawInkBow(g, grip, angle, o, this.bowDraw, nock, solid !== null);
      return;
    }
    // Grave blade: one clean tapered blade of dark violet obsidian with a pale cutting edge (it
    // stands out against the bones and carries Necro's colours), on a short rounded bone guard.
    const a = held('blade');
    const [bx, by] = [Math.cos(a), Math.sin(a)];
    const tip = { x: hand.x + bx * 0.62, y: hand.y + by * 0.62 };
    const solid = this.solidProp('grave-blade');
    if (solid) {
      layAt(solid, hand, a);
      this.bladeTip = { tip, inner: hand };
      return;
    }
    const blade = [hand, tip];
    const bw = [0.075, 0.012];
    const OBSIDIAN = 0x3a2d55;
    taper(
      g,
      blade,
      bw.map((x) => x + o * 2),
      0x16101f,
    );
    taper(g, blade, bw, OBSIDIAN);
    celShade(g, blade, bw, OBSIDIAN, false);
    g.moveTo(hand.x + bx * 0.05, hand.y + by * 0.05)
      .lineTo(tip.x - bx * 0.04, tip.y - by * 0.04)
      .stroke({ width: 0.012, color: 0xd9c8ff, alpha: 0.85, cap: 'round' });
    const gx = -by * 0.07;
    const gy = bx * 0.07;
    g.moveTo(hand.x + gx, hand.y + gy)
      .lineTo(hand.x - gx, hand.y - gy)
      .stroke({ width: 0.035 + o * 2, color: 0x6f6656, cap: 'round' })
      .moveTo(hand.x + gx, hand.y + gy)
      .lineTo(hand.x - gx, hand.y - gy)
      .stroke({ width: 0.035, color: D.boneShade, cap: 'round' });
  }

  /** Quick dodge speed lines: short streaks trailing opposite the dash, fading in and out with it. */
  private drawTrail(dash: DodgeLook['dash'], colour: number): void {
    const t = wipe(this.trail);
    if (!dash || dash.amount <= 0.01) return;
    const len = Math.hypot(dash.dirX, dash.dirY) || 1;
    const bx = -dash.dirX / len;
    const by = -dash.dirY / len;
    for (const [h, l, start] of [
      [0.45, 0.55, 0.2],
      [0.95, 0.8, 0.12],
      [1.35, 0.5, 0.22],
    ] as const) {
      const x0 = bx * start;
      const y0 = -h + by * start * 0.5;
      t.moveTo(x0, y0)
        .lineTo(x0 + bx * l * dash.amount, y0 + by * l * dash.amount * 0.5)
        .stroke({ width: 0.035, color: colour, alpha: 0.4 * dash.amount, cap: 'round' });
    }
  }

  /**
   * A living flame for a head (owner-approved mockup, TD-045): layered tongues (red, orange,
   * yellow) that flicker on their own rhythms and stream back as the fighter moves, a glowing
   * ball of fire with a deep-red rim at the neck, rising embers, and no eyes (owner, 12/11/2026).
   * Original procedural design; drawn in the figure's frame (it mirrors with the facing).
   */
  private flameHead(x: number, y: number, r: number, flash: number, lean?: number, alpha = 1): void {
    const t = this.clockS;
    // The figure is mirrored by facing, so "back" is always −x here; `lean` overrides (+ = forward).
    const back = lean ?? -this.motion;
    this.fire.alpha = alpha;
    this.fireCore.alpha = alpha;
    const f = this.fire;
    // Halo.
    for (let i = 0; i < 4; i++) f.circle(x, y, r * (3.2 - i * 0.55)).fill({ color: 0xff6a1a, alpha: 0.05 });
    const layers = [
      { n: 7, colour: 0xff3c14, alpha: 0.55, len: 2.2, w: 0.42 },
      { n: 6, colour: 0xff8c1e, alpha: 0.65, len: 1.8, w: 0.38 },
      { n: 5, colour: 0xffd95a, alpha: 0.75, len: 1.35, w: 0.34 },
    ];
    for (const L of layers) {
      for (let i = 0; i < L.n; i++) {
        const ang = Math.PI + ((i + 0.5) / L.n) * Math.PI;
        const bx = x + Math.cos(ang) * r * 0.8;
        const by = y + Math.sin(ang) * r * 0.55;
        const flick = Math.sin(t * 9 + i * 2.1 + L.len * 3) * 0.5 + Math.sin(t * 15.3 + i * 1.3) * 0.3;
        const up = (0.6 + 0.4 * Math.sin(ang - Math.PI)) * L.len;
        const tipX = bx + Math.cos(ang) * r * 0.35 + back * r * 1.2 + flick * r * 0.25;
        const tipY = y - r * (up + 0.3 + flick * 0.2);
        const bw = r * L.w;
        f.moveTo(bx, by + r * 0.35)
          .bezierCurveTo(bx - bw * 1.6, by + r * 0.2, tipX - bw * 0.5, tipY + r * 0.7, tipX, tipY)
          .bezierCurveTo(tipX + bw * 0.5, tipY + r * 0.7, bx + bw * 1.6, by + r * 0.2, bx, by + r * 0.35)
          .fill({ color: L.colour, alpha: L.alpha });
      }
    }
    // Embers drifting up and back.
    for (let i = 0; i < 6; i++) {
      const k = (t * 0.8 + i / 6) % 1;
      f.circle(
        x + Math.sin(i * 4 + t * 3) * r * 0.8 + back * k * r,
        y - r * (1 + k * 3),
        r * 0.09 * (1 - k * 0.6),
      ).fill({
        color: 0xffb03c,
        alpha: 1 - k,
      });
    }
    const c = this.fireCore;
    // The ball of fire: deep red at the rim where it meets the neck, orange, amber, then a
    // white-hot centre (owner, 11/11/2026: no grey or blue anywhere on the face).
    c.ellipse(x, y + r * 0.62, r * 0.66, r * 0.34).fill({ color: FLAME.deep, alpha: 0.85 });
    c.circle(x, y, r).fill({ color: 0xff8c1e, alpha: 0.95 });
    c.circle(x - r * 0.15, y - r * 0.12, r * 0.68).fill({ color: 0xffc94a, alpha: 0.95 });
    c.circle(x - r * 0.2, y - r * 0.2, r * 0.35).fill({ color: 0xfff6d2, alpha: 0.95 });
    // No eyes (owner, 12/11/2026: "remove the eyes for all stickmen"): a featureless ball of fire.
    if (flash > 0) c.circle(x, y, r).fill({ color: 0xffffff, alpha: flash * 0.6 });
  }

  /**
   * Defence and status marks (PRS-5, PRS-6), in the figure's frame (+x = in front):
   * - a curved shield of light in front of the chest while guarding, flaring bright when it
   *   absorbs a blow;
   * - three small stars circling the head while stunned.
   */
  /**
   * Crystal Prison v2: a crystal formation rises round each leg as a ring of faceted spikes with a hole in the middle that the
   * shin passes through. The spikes grow up from the floor with `form` (0..1), longest at the back, and are sized from this
   * fighter's own shin length and limb width. A dark rim and a pale lit rim mark the hole at the floor.
   */
  private drawLegTrap(s: ReturnType<typeof solveSkeleton>, form: number): void {
    const g = this.status;
    const w = this.look.limbWidthM;
    if (this.legTrapNet) {
      drawBodyNet(g, s, this.bones.headRadius, w, form);
      return;
    }
    if (this.legTrapVines) {
      this.drawLegVines(s, form);
      return;
    }
    const SPIKES = 8;
    for (const leg of [s.legBack, s.legFront]) {
      const knee = leg[1]!;
      const foot = leg[2]!;
      const dx = knee.x - foot.x;
      const dy = knee.y - foot.y;
      const len = Math.hypot(dx, dy) || 1;
      const ux = dx / len;
      const uy = dy / len;
      const R = w * 2.3; // the hole's radius: the leg passes through it
      // The floor base of the formation, with the hole cut through it.
      g.ellipse(foot.x, foot.y, R * 1.9, R * 0.8).fill({ color: 0x4aa8ff, alpha: 0.28 * form });
      g.ellipse(foot.x, foot.y, R * 1.15, R * 0.46).fill({ color: 0x0c0830, alpha: 0.7 * form });
      g.ellipse(foot.x, foot.y, R * 1.15, R * 0.46).stroke({ width: w * 0.14, color: 0xe9e2ff, alpha: 0.6 * form });
      for (let i = 0; i < SPIKES; i++) {
        const th = (i / SPIKES) * Math.PI * 2 + 0.3;
        const bx = foot.x + Math.cos(th) * R * 1.5;
        const by = foot.y + Math.sin(th) * R * 0.62;
        // Tallest at the back (negative sin), shorter at the front so the leg and its hole stay readable.
        const tall = 0.55 + 0.45 * (0.5 - 0.5 * Math.sin(th)) + 0.18 * Math.sin(i * 2.7);
        const h = len * (0.25 + 0.85 * form) * tall;
        const lean = Math.cos(th) * w * 0.5;
        const tipX = bx + ux * h + lean * 0.4;
        const tipY = by + uy * h;
        const half = w * (0.62 + 0.18 * Math.sin(i * 1.9));
        const px = -uy * half;
        const py = ux * half;
        const front = Math.sin(th) > 0;
        g.poly([bx - px, by - py, tipX, tipY, bx + px, by + py]).fill({
          color: front ? 0x8f7dff : 0x5a4fe0,
          alpha: 0.9,
        });
        // A lit facet and a dark edge give each spike its crystal look.
        g.poly([bx - px, by - py, tipX, tipY, bx, by]).fill({ color: 0xe9e2ff, alpha: front ? 0.38 : 0.2 });
        g.poly([bx - px, by - py, tipX, tipY, bx + px, by + py]).stroke({
          width: w * 0.12,
          color: 0x1b1450,
          alpha: 0.95,
          join: 'round',
        });
      }
    }
  }

  /**
   * Belit Akar: swamp vines climb out of the ground and spiral up each shin, thickening and tightening as `form` rises to 1. Each vine is a polyline
   * wound round the leg (a sine across the shin), dark green with a lighter lit edge and a few small leaves; a dark knot at the floor marks where they root.
   */
  /** The tomahawk in his hand, gripped upright (`heldTomahawk`), with the fist drawn again over the haft. */
  private drawTomahawkHeld(g: Graphics, s: ReturnType<typeof solveSkeleton>, o: number): void {
    const [, elbow, hand] = s.armFront;
    const at = heldTomahawk(elbow, hand, this.look.limbWidthM * 0.35);
    const solid = this.solidProp('tomahawk');
    if (solid) {
      layAt(solid, at, at.angle);
      return;
    }
    drawTomahawk(g, at.x, at.y, at.angle, 1, o);
    if (!this.in3d) this.premium?.nearFist(g, this.fire, s);
  }

  /** The spear in his hand: a long wooden shaft with a red-wrapped grip and a pointed stone head, carried along the forearm. */
  private drawSpearHeld(g: Graphics, s: ReturnType<typeof solveSkeleton>, o: number): void {
    const [shoulder, , hand] = s.armFront;
    // Held level and pointing at the target all through the throw; only the wind-up, with the hand drawn well back, lifts the point a little.
    const tilt = -0.24 * Math.max(0, Math.min(1, (shoulder.x - hand.x - 0.18) / 0.18));
    const at = { x: hand.x + Math.cos(tilt) * 0.22, y: hand.y + Math.sin(tilt) * 0.22 };
    const solid = this.solidProp('spear');
    if (solid) {
      layAt(solid, at, tilt);
      return;
    }
    drawSpear(g, at.x, at.y, tilt, 1, o);
    if (!this.in3d) this.premium?.nearFist(g, this.fire, s);
  }

  /** The syringe gripped in his fist, needle first along the forearm, as he draws it, holds it and drives it home. */
  private drawSyringeHeld(g: Graphics, s: ReturnType<typeof solveSkeleton>, o: number): void {
    const [, elbow, hand] = s.armFront;
    const l = Math.hypot(hand.x - elbow.x, hand.y - elbow.y) || 1;
    const ux = (hand.x - elbow.x) / l;
    const uy = (hand.y - elbow.y) / l;
    const at = { x: hand.x + ux * 0.08, y: hand.y + uy * 0.08 };
    const solid = this.solidProp('syringe');
    if (solid) layAt(solid, at, Math.atan2(uy, ux));
    else drawSyringe(g, at.x, at.y, Math.atan2(uy, ux), 1, o, 0.35);
  }

  /** The weighted net gathered in his hand before the throw: a bundle of rope mesh with stone weights hanging from it. */
  private drawNetHeld(g: Graphics, s: ReturnType<typeof solveSkeleton>, o: number): void {
    const [, , hand] = s.armFront;
    const solid = this.solidProp('net');
    if (solid) layAt(solid, { x: hand.x, y: hand.y - 0.03 }, Math.sin(this.clockS * 3) * 0.08, 1.2, 0);
    else drawNet(g, hand.x, hand.y - 0.03, 0.13, 0.2, 0, o);
  }

  /** Kahrok's club, gripped in the near hand. */
  private drawClub(g: Graphics, s: ReturnType<typeof solveSkeleton>, o: number): void {
    const [shoulder, elbow, hand] = s.armFront;
    const angle = gripAngle(shoulder, elbow, hand, GRIP_CROSS_RAD.club);
    const solid = this.solidProp('club');
    if (solid) layAt(solid, hand, angle);
    else drawClub(g, hand.x, hand.y, angle, weaponLine(o));
  }

  /** A rope net wrapped round both legs: criss-crossing cords with a knot at each crossing. */
  private drawLegVines(s: ReturnType<typeof solveSkeleton>, form: number): void {
    const g = this.status;
    const w = this.look.limbWidthM;
    const VINES = 3;
    for (const leg of [s.legBack, s.legFront]) {
      const knee = leg[1]!;
      const foot = leg[2]!;
      const dx = knee.x - foot.x;
      const dy = knee.y - foot.y;
      const len = Math.hypot(dx, dy) || 1;
      const ux = dx / len;
      const uy = dy / len;
      const nx = -uy;
      const ny = ux;
      g.ellipse(foot.x, foot.y, w * 3.4, w * 1.2).fill({ color: 0x142414, alpha: 0.55 * form });
      for (let v = 0; v < VINES; v++) {
        const phase = (v / VINES) * Math.PI * 2;
        const reach = len * 1.15 * form; // how far up the leg this vine has climbed
        const steps = 14;
        const pts: number[] = [];
        for (let i = 0; i <= steps; i++) {
          const k = i / steps;
          const along = reach * k;
          const wind = Math.sin(k * Math.PI * 3.2 + phase) * w * (1.35 - 0.35 * k);
          pts.push(foot.x + ux * along + nx * wind, foot.y + uy * along + ny * wind);
        }
        g.poly(pts, false).stroke({
          width: w * 0.62,
          color: 0x1c3a14,
          alpha: 0.95 * form,
          cap: 'round',
          join: 'round',
        });
        g.poly(pts, false).stroke({ width: w * 0.26, color: 0x7fb53a, alpha: 0.9 * form, cap: 'round', join: 'round' });
        // Leaves along the climb.
        for (let i = 3; i < steps; i += 4) {
          const lx = pts[i * 2]!;
          const ly = pts[i * 2 + 1]!;
          const side = (i + v) % 2 === 0 ? 1 : -1;
          g.ellipse(lx + nx * w * 0.7 * side, ly + ny * w * 0.7 * side, w * 0.5, w * 0.24).fill({
            color: 0x9bd04e,
            alpha: 0.9 * form,
          });
        }
      }
    }
  }

  private drawStatus(s: ReturnType<typeof solveSkeleton>, t: number): void {
    const g = this.status.clear();
    if (this.teamMarker) {
      const { colour, own } = this.teamMarker;
      const w = own ? 0.17 : 0.11;
      const x = s.head.x;
      const y = s.head.y - this.bones.headRadius - (own ? 0.2 : 0.14) + (own ? Math.sin(t * 4) * 0.02 : 0);
      g.poly([x - w, y - w * 1.1, x + w, y - w * 1.1, x, y])
        .fill({ color: colour, alpha: 0.95 })
        .stroke({ width: 0.03, color: 0x0b0f16, alpha: 0.9 });
    }
    const shield = Math.max(this.guard * 0.45, this.shieldFlare);
    if (shield > 0.01) {
      const cx = s.chest.x + 0.2;
      const cy = (s.chest.y + s.pelvis.y) / 2 - 0.1;
      const r = 0.55 + 0.1 * this.shieldFlare;
      const a0 = -1.05;
      const a1 = 1.05;
      g.moveTo(cx + Math.cos(a0) * r * 0.55, cy + Math.sin(a0) * r)
        .arc(cx, cy, r, a0, a1)
        .lineTo(cx + Math.cos(a1) * r * 0.55, cy + Math.sin(a1) * r)
        .arc(cx - r * 0.45, cy, r * 0.85, a1 * 0.9, a0 * 0.9, true)
        .closePath()
        .fill({ color: 0x7fd8ff, alpha: 0.18 * shield + 0.25 * this.shieldFlare })
        .stroke({ width: 0.035, color: 0xd8f4ff, alpha: 0.5 * shield + 0.5 * this.shieldFlare });
      if (this.shieldFlare > 0.05) {
        // Ripples spreading from where it took the blow.
        g.circle(cx + r * 0.75, cy, 0.12 + (1 - this.shieldFlare) * 0.35).stroke({
          width: 0.03,
          color: 0xffffff,
          alpha: this.shieldFlare,
        });
      }
    }
    if (this.bound) {
      // An ink seal: a black brushed disc with a pale cross-stroke, bobbing above the head so the restraint reads at a glance.
      const x = s.head.x;
      const y = s.head.y - this.bones.headRadius - 0.3 + Math.sin(t * 5) * 0.025;
      const r = 0.09 + Math.sin(t * 8) * 0.008;
      g.circle(x, y, r + 0.025).fill({ color: 0xf2eee3, alpha: 0.5 });
      g.circle(x, y, r).fill(0x050507);
      g.moveTo(x - r * 0.6, y - r * 0.6)
        .lineTo(x + r * 0.6, y + r * 0.6)
        .stroke({ width: 0.02, color: 0xf2eee3, cap: 'round' });
      g.moveTo(x + r * 0.6, y - r * 0.6)
        .lineTo(x - r * 0.6, y + r * 0.6)
        .stroke({ width: 0.02, color: 0xf2eee3, cap: 'round' });
    }
    if (this.stunned) {
      for (let i = 0; i < 3; i++) {
        const a = t * 4.5 + (i * Math.PI * 2) / 3;
        const x = s.head.x + Math.cos(a) * 0.24;
        const y = s.head.y - this.bones.headRadius - 0.12 + Math.sin(a) * 0.06;
        const k = 0.06;
        g.poly([
          x,
          y - k,
          x + k * 0.3,
          y - k * 0.3,
          x + k,
          y,
          x + k * 0.3,
          y + k * 0.3,
          x,
          y + k,
          x - k * 0.3,
          y + k * 0.3,
          x - k,
          y,
          x - k * 0.3,
          y - k * 0.3,
        ])
          .fill({ color: 0xffe066, alpha: 0.95 })
          .stroke({ width: 0.012, color: 0x7a5a00 });
      }
    }
  }

  /**
   * Muscle (Braxon, formerly Rampage Buffer, owner 12/11/2026: "heavily muscular … a much broader chest, massive
   * shoulders, thick arms, powerful legs and visibly defined muscles", grey, no gear). Over each
   * stroked limb: a V-shaped torso with a barrel chest, pecs, abs and a trapezius hump; capped
   * deltoids, bulging biceps and forearms and big fists; thick quads and calves. Every muscle is
   * outlined in the figure's own outline (the Stickman Arena line style), shaded underneath and
   * caught by a pale rim light on top. `part`: 0 rear arm, 1 rear leg, 2 torso, 3 lead leg, 4 lead arm.
   */
  private muscleDetail(
    g: Graphics,
    pts: readonly Point[],
    w: number,
    colour: number,
    outline: number,
    part: number,
  ): void {
    const lit = toward(colour, 0xffffff, 0.22);
    const shade = toward(colour, 0x000000, 0.32);
    const rim = toward(BRUTE.rim, colour, 0.35);
    const o = this.look.outlineWidthM;
    // A stroke along p→q between fractions k0..k1, shifted sideways by `off` (+ = the limb's front).
    const seg = (p: Point, q: Point, width: number, c: number, alpha = 1, k0 = 0, k1 = 1, off = 0) => {
      const dx = q.x - p.x;
      const dy = q.y - p.y;
      const l = Math.hypot(dx, dy) || 1;
      const nx = (-dy / l) * off;
      const ny = (dx / l) * off;
      g.moveTo(p.x + dx * k0 + nx, p.y + dy * k0 + ny)
        .lineTo(p.x + dx * k1 + nx, p.y + dy * k1 + ny)
        .stroke({ width, color: c, alpha, cap: 'round' });
    };
    // Muscle masses are drawn in two passes, all outlines then all fills, so the masses of one limb
    // merge into a single smooth silhouette instead of a stack of outlined lumps.
    type Mass =
      | { p: Point; q: Point; width: number; k0: number; k1: number; off: number; c: number }
      | (Point & { r: number; c: number });
    const masses: Mass[] = [];
    const mass = (p: Point, q: Point, width: number, k0: number, k1: number, off = 0, c = colour) =>
      masses.push({ p, q, width, k0, k1, off, c });
    const ball = (x: number, y: number, r: number, c = colour) => masses.push({ x, y, r, c });
    const paint = (): void => {
      for (const pass of [0, 1] as const) {
        for (const m of masses) {
          if ('r' in m) {
            g.circle(m.x, m.y, m.r + (pass ? 0 : o)).fill(pass ? m.c : outline);
          } else seg(m.p, m.q, m.width + (pass ? 0 : o * 2), pass ? m.c : outline, 1, m.k0, m.k1, m.off);
        }
      }
    };
    const at = (p: Point, q: Point, k: number, off = 0): Point => {
      const dx = q.x - p.x;
      const dy = q.y - p.y;
      const l = Math.hypot(dx, dy) || 1;
      return { x: p.x + dx * k + (-dy / l) * off, y: p.y + dy * k + (dx / l) * off };
    };
    const line = (a: Point, b: Point, width: number, c: number, alpha = 1) =>
      g.moveTo(a.x, a.y).lineTo(b.x, b.y).stroke({ width, color: c, alpha, cap: 'round' });
    if (part === 2) {
      const [pelvis, chest, neck] = pts;
      if (!pelvis || !chest || !neck) return;
      // A bodybuilder's V-taper (owner, 12/11/2026): a tight waist flaring into a barrel chest far
      // wider than it, a trapezius hump and a thick neck, all one shape; pants over the hips.
      const pants = this.look.pants;
      // The pelvis: a solid block of hips and seat that both thighs root into (drawn over their
      // tops), flowing up through a thick, tapered waist (no pinch) into the barrel chest.
      ball(pelvis.x, pelvis.y, w * 1.25, pants ?? colour);
      mass(pelvis, chest, w * 2.55, 0.0, 0.36, 0, pants ?? colour);
      mass(pelvis, chest, w * 2.45, 0.32, 0.6, w * 0.05);
      mass(pelvis, chest, w * 3.5, 0.55, 1.0, w * 0.1);
      mass(chest, neck, w * 1.9, 0, 0.7);
      paint();
      // (The pants' own edge marks the waist: no belt or seam line.)
      // Muscle definition is shaded, not drawn (owner, 12/11/2026: "the abs look like they're drawn
      // and not real"): soft light on each muscle's bulge and soft shadow in the grooves, with no
      // hard lines. Pecs: a lit slab with a soft shadow under it.
      seg(pelvis, chest, w * 1.25, lit, 0.4, 0.76, 0.95, w * 1.05);
      seg(pelvis, chest, w * 0.5, shade, 0.4, 0.665, 0.69, w * 1.05);
      // Abs (above the waistband): a soft centre groove, then three pairs of rounded, lit blocks.
      seg(pelvis, chest, w * 0.2, shade, 0.35, 0.42, 0.64, w * 0.85);
      for (const [k0, k1] of [
        [0.425, 0.46],
        [0.5, 0.535],
        [0.575, 0.61],
      ] as const) {
        seg(pelvis, chest, w * 0.42, lit, 0.3, k0, k1, w * 0.5);
        seg(pelvis, chest, w * 0.42, lit, 0.3, k0, k1, w * 1.2);
        seg(pelvis, chest, w * 0.16, shade, 0.22, k1 + 0.012, k1 + 0.016, w * 0.85); // soft groove below
      }
      // Lats' shadow down the back; a pale rim light across the shoulders.
      seg(pelvis, chest, w * 0.45, shade, 0.5, 0.15, 0.85, -w * 1.2);
      seg(pelvis, chest, w * 0.22, rim, 0.7, 0.62, 0.97, -w * 1.55);
      return;
    }
    const [root, mid, end] = pts;
    if (!root || !mid || !end) return;
    const arm = part === 0 || part === 4;
    if (arm) {
      // Massive capped deltoid, biceps and triceps bulging into the elbow, a forearm widest near the
      // elbow, and a big fist.
      ball(root.x, root.y, w * 1.4);
      mass(root, mid, w * 1.95, 0.12, 0.62, w * 0.2);
      mass(root, mid, w * 1.45, 0.5, 0.95);
      mass(mid, end, w * 1.65, 0.06, 0.5);
      mass(mid, end, w * 1.25, 0.45, 0.85);
      ball(end.x, end.y, w * 0.95, toward(colour, 0x000000, 0.1));
      paint();
      g.moveTo(root.x + Math.cos(Math.PI * 1.05) * w * 1.15, root.y + Math.sin(Math.PI * 1.05) * w * 1.15)
        .arc(root.x, root.y, w * 1.15, Math.PI * 1.05, Math.PI * 1.6)
        .stroke({ width: w * 0.22, color: rim, alpha: 0.7 });
      seg(root, mid, w * 0.32, lit, 0.6, 0.22, 0.58, w * 0.75); // biceps highlight
      line(at(root, mid, 0.62, w * 0.2), at(root, mid, 0.5, w * 1.2), o * 0.6, shade, 0.9); // biceps edge
      seg(mid, end, w * 0.26, rim, 0.55, 0.12, 0.7, -w * 0.6);
      line({ x: end.x - w * 0.55, y: end.y - w * 0.12 }, { x: end.x + w * 0.55, y: end.y - w * 0.02 }, o * 0.6, shade);
      return;
    }
    // Legs: thick quads and hamstrings, a hard knee, a heavy calf and a broad foot; in loose fighting
    // pants (owner, 12/11/2026) when the fighter has them, ending just above the foot.
    const pants = this.look.pants;
    const cloth = pants ?? colour;
    mass(root, mid, w * 1.8, 0.0, 0.6, w * 0.1, cloth);
    mass(root, mid, w * 1.5, 0.5, 1.0, 0, cloth);
    mass(mid, end, w * 1.45, 0.0, 0.55, -w * 0.1, cloth);
    mass(mid, end, w * 1.2, 0.5, pants !== undefined ? 0.78 : 0.88, 0, cloth);
    paint();
    g.ellipse(end.x + w * 0.45, end.y, w * 1.05, w * 0.5)
      .fill(toward(colour, 0x000000, 0.18))
      .stroke({ width: o, color: outline });
    if (pants !== undefined) {
      const clothLit = toward(pants, 0xffffff, 0.16);
      const fold = toward(pants, 0x000000, 0.4);
      seg(root, mid, w * 0.32, clothLit, 0.6, 0.12, 0.62, w * 0.75);
      line(at(root, mid, 0.3, w * 0.5), at(root, mid, 0.55, -w * 0.2), o * 0.5, fold, 0.9); // folds
      line(at(mid, end, 0.25, w * 0.4), at(mid, end, 0.45, -w * 0.3), o * 0.5, fold, 0.9);
      line(at(mid, end, 0.05, -w * 0.5), at(mid, end, 0.05, w * 0.6), o * 0.5, fold, 0.7); // behind the knee
    } else {
      seg(root, mid, w * 0.38, lit, 0.55, 0.14, 0.62, w * 0.85);
      line(at(root, mid, 0.25, w * 0.15), at(root, mid, 0.72, w * 0.35), o * 0.55, shade, 0.9); // quad split
      seg(mid, end, w * 0.3, shade, 0.5, 0.15, 0.55, w * 0.55);
    }
  }

  /**
   * The plain round head (training dummy, base stickman), styled like the reference art (owner,
   * 12/11/2026): flat colour with a lit crescent toward the light, a shadowed underside, an edge in a
   * deep shade of its own colour, and no eyes (owner, 12/11/2026).
   */
  private plainHead(g: Graphics, s: ReturnType<typeof solveSkeleton>, colour: number, edge: number, o: number): void {
    const r = this.bones.headRadius;
    const hx = s.head.x;
    const hy = s.head.y;
    g.circle(hx, hy, r + o).fill(edge);
    g.circle(hx, hy, r).fill(colour);
    // Shadow on the lower back of the skull, light on the upper front (light from up-left on screen).
    g.circle(hx - r * 0.18, hy + r * 0.2, r * 0.82).fill({ color: toward(colour, 0x000000, 0.25), alpha: 0.45 });
    g.circle(hx + r * 0.05, hy - r * 0.08, r * 0.78).fill(colour);
    g.ellipse(hx - r * 0.25, hy - r * 0.42, r * 0.38, r * 0.22).fill({
      color: toward(colour, 0xffffff, 0.45),
      alpha: 0.6,
    });
    // No eyes (owner, 12/11/2026): a clean, featureless head.
  }

  /**
   * A plain round stickman head (Braxon, owner 12/11/2026: "a simple round human stickman head"),
   * shaded with a pale rim and a shadowed jaw. No eyes (owner, 12/11/2026: "remove the eyes for all
   * stickmen"). Drawn in the figure's frame (+x = forward).
   */
  private bruteHead(
    g: Graphics,
    s: ReturnType<typeof solveSkeleton>,
    colour: number,
    outline: number,
    o: number,
  ): void {
    const r = this.bones.headRadius;
    const hx = s.head.x;
    const hy = s.head.y;
    const skin = this.rage > 0 ? toward(colour, BRUTE.rage, this.rage * 0.3) : colour;
    g.circle(hx, hy, r)
      .fill(skin)
      .stroke({ width: o * 1.4, color: outline });
    // Pale rim light on the back of the skull, a shadow under the jaw.
    // (Each arc starts with its own moveTo, or Pixi joins it to the last point drawn with a line.)
    // The shading turns with the head, so a forward tilt reads as looking ahead, never up.
    const tilt = Math.atan2(s.head.x - s.neck.x, s.neck.y - s.head.y);
    const arcAt = (rr: number, a0: number, a1: number) =>
      g.moveTo(hx + Math.cos(a0 + tilt) * rr, hy + Math.sin(a0 + tilt) * rr).arc(hx, hy, rr, a0 + tilt, a1 + tilt);
    arcAt(r * 0.82, Math.PI * 1.05, Math.PI * 1.55).stroke({ width: r * 0.14, color: BRUTE.rim, alpha: 0.55 });
    arcAt(r * 0.8, Math.PI * 0.2, Math.PI * 0.75).stroke({
      width: r * 0.16,
      color: toward(skin, 0x000000, 0.3),
      alpha: 0.6,
    });
    // No eyes or brow (owner, 12/11/2026): a featureless head.
  }

  /** Charred streaks: short dark flecks drifting along a limb, so the fire has darker detail. */
  private charStreaks(g: Graphics, pts: readonly Point[], w: number, phase: number, colour: number): void {
    for (let i = 0; i + 1 < pts.length; i++) {
      const a = pts[i]!;
      const b = pts[i + 1]!;
      for (let k = 0; k < 2; k++) {
        const u = (phase * 0.35 + k * 0.5 + i * 0.27) % 1;
        const u2 = Math.min(1, u + 0.16);
        const off = (k === 0 ? 1 : -1) * w * 0.22;
        const nx = -(b.y - a.y);
        const ny = b.x - a.x;
        const nl = Math.hypot(nx, ny) || 1;
        g.moveTo(a.x + (b.x - a.x) * u + (nx / nl) * off, a.y + (b.y - a.y) * u + (ny / nl) * off)
          .lineTo(a.x + (b.x - a.x) * u2 + (nx / nl) * off, a.y + (b.y - a.y) * u2 + (ny / nl) * off)
          .stroke({ width: w * 0.22, color: colour, alpha: 0.55 * Math.sin(Math.PI * u), cap: 'round' });
      }
    }
  }

  /**
   * Flame tongues licking up from the shoulders, elbows, hips, knees and back (Inferno's
   * living-flame body): small layered teardrops (red, orange, yellow) that flicker on their own
   * rhythms and stream back as he moves. Drawn additively with the head's flames.
   */
  private bodyTongues(s: ReturnType<typeof solveSkeleton>, t: number, w: number): void {
    const f = this.fire;
    const back = -this.motion;
    const spots: [Point, number][] = [
      [s.neck, 1.15],
      [s.chest, 1],
      [{ x: (s.chest.x + s.pelvis.x) / 2, y: (s.chest.y + s.pelvis.y) / 2 }, 0.9],
      [s.pelvis, 0.85],
      [s.armFront[1], 0.8],
      [s.armBack[1], 0.7],
      [s.legFront[1], 0.75],
      [s.legBack[1], 0.65],
      [s.armFront[2], 0.7],
    ];
    spots.forEach(([p, scale], i) => {
      const flick = 0.6 + 0.4 * Math.abs(Math.sin(t * (7 + i) + i * 1.9));
      const h = 0.24 * scale * flick;
      for (const [colour, k, a] of [
        [FLAME.deep, 1, 0.55],
        [0xff8c1e, 0.72, 0.65],
        [0xffd95a, 0.45, 0.75],
      ] as const) {
        const hw = w * 0.85 * scale * k;
        const tipX = p.x + (back * 0.6 + Math.sin(t * 13 + i) * 0.25) * h;
        const tipY = p.y - h * k * 1.2;
        // A teardrop: rounded base, bulging sides, a swaying tip.
        f.moveTo(p.x - hw, p.y)
          .bezierCurveTo(p.x - hw * 1.3, p.y - h * k * 0.35, p.x - hw * 0.3, p.y - h * k * 0.7, tipX, tipY)
          .bezierCurveTo(p.x + hw * 0.35, p.y - h * k * 0.65, p.x + hw * 1.3, p.y - h * k * 0.3, p.x + hw, p.y)
          .quadraticCurveTo(p.x, p.y + hw * 0.6, p.x - hw, p.y)
          .closePath()
          .fill({ color: colour, alpha: a });
      }
    });
  }

  /**
   * Where the fists and feet were last drawn: floor position (x, y) relative to the
   * fighter's feet, plus height z (for effects that follow the limbs, TD-039).
   */
  /** Where the chain leaves Kamaw's handle, as a limb tip (x across the screen, z height), or null. */
  chainTip(): { x: number; y: number; z: number } | null {
    const l = this.last;
    if (l && this.held !== 'sickle') {
      // No sickle in hand (Magix's scarf hook): the line comes out of the cuff of the arm that swings it.
      const h = l.s.armFront[2];
      const c = Math.cos(l.rot);
      const sn = Math.sin(l.rot);
      const lx = h.x * l.facing * l.spinX * this.size;
      const ly = h.y * this.size - l.heightM;
      return { x: lx * c - ly * sn, y: 0, z: -(lx * sn + ly * c) };
    }
    const r = this.chainRing;
    if (!l || !r || this.held !== 'sickle') return null;
    const c = Math.cos(l.rot);
    const sn = Math.sin(l.rot);
    const lx = r.x * l.facing * l.spinX * this.size;
    const ly = r.y * this.size - l.heightM;
    return { x: lx * c - ly * sn, y: 0, z: -(lx * sn + ly * c) };
  }

  /**
   * Points along the figure exactly as it was last drawn (every bone and the head), in the coordinates of the layer that holds `root` (the same space as
   * `root.position`). The wall fader tests these, not a box round the figure, so a wall only fades when it really covers the drawn body (owner, 18/12/2026).
   * The figure's own transform (facing, spin, tilt, hop, growth, stretch) is applied by Pixi itself, so the points always match the picture.
   */
  bodyPoints(): { x: number; y: number }[] {
    const l = this.last;
    if (!l || !this.figure.visible) return [];
    const s = l.s;
    const local: Point[] = [];
    const STEP = 0.06; // rig metres between samples along a bone
    const bone = (a: Point, b: Point): void => {
      const n = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.y - a.y) / STEP));
      for (let i = 0; i <= n; i++) local.push({ x: a.x + ((b.x - a.x) * i) / n, y: a.y + ((b.y - a.y) * i) / n });
    };
    bone(s.pelvis, s.chest);
    bone(s.chest, s.neck);
    for (const limb of [s.armFront, s.armBack, s.legFront, s.legBack, s.armFront2, s.armBack2]) {
      if (!limb) continue;
      bone(limb[0], limb[1]);
      bone(limb[1], limb[2]);
    }
    // The head is a filled disc: its centre and a ring inside its edge.
    const r = this.bones.headRadius * 0.7;
    local.push(s.head);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      local.push({ x: s.head.x + Math.cos(a) * r, y: s.head.y + Math.sin(a) * r });
    }
    const space = this.root.parent;
    if (space) return local.map((p) => space.toLocal(p, this.figure));
    const at = this.root.position;
    return local.map((p) => {
      const q = this.root.toLocal(p, this.figure);
      return { x: q.x + at.x, y: q.y + at.y };
    });
  }

  limbTips(): { fists: { x: number; y: number; z: number }[]; feet: { x: number; y: number; z: number }[] } {
    const l = this.last;
    if (!l) return { fists: [], feet: [] };
    const at = (p: Point) => ({ y: 0, ...this.shownAt(p) });
    return {
      fists: [at(l.s.armFront[2]), at(l.s.armBack[2])],
      feet: [at(l.s.legFront[2]), at(l.s.legBack[2])],
    };
  }

  /** Where a point of the solved skeleton is seen: metres beside his feet and over the floor. */
  private shownAt(p: Point): ArmPoint {
    const l = this.last;
    if (!l) return { x: 0, z: 0 };
    const k = this.size;
    const lx = p.x * l.facing * l.spinX * k;
    const ly = p.y * k - l.heightM;
    const [c, sn] = [Math.cos(l.rot), Math.sin(l.rot)];
    return { x: lx * c - ly * sn, z: -(lx * sn + ly * c) };
  }

  /** Paint the figure alone, as it stands now, without its shadow: `at` puts its feet and sets its size. */
  paintInto(renderer: Renderer, target: RenderTexture, at: Matrix): void {
    const { figure, scaled } = this;
    scaled.updateLocalTransform();
    figure.updateLocalTransform();
    const transform = at.clone().append(scaled.localTransform).append(figure.localTransform);
    renderer.render({ container: figure, target, clear: true, clearColor: [0, 0, 0, 0], transform });
  }

  /** Show only this box round his feet (a body part way through a portal); null shows all of him. */
  portalClip(box: { minX: number; maxX: number; minY: number; maxY: number } | null): void {
    if (!box) {
      if (this.root.mask) {
        this.root.mask = null;
        this.portalMask.clear().removeFromParent();
      }
      return;
    }
    if (!this.portalMask.parent) this.root.addChild(this.portalMask);
    this.portalMask
      .clear()
      .rect(box.minX, box.minY, Math.max(0.001, box.maxX - box.minX), box.maxY - box.minY)
      .fill(0xffffff);
    this.root.mask = this.portalMask;
  }

  destroy(): void {
    this.root.destroy({ children: true });
  }
}

/** Blend a colour toward a target colour by k (0..1). */
function toward(colour: number, target: number, k: number): number {
  if (k <= 0) return colour;
  const t = Math.min(1, k);
  const ch = (shift: number): number => {
    const c = (colour >> shift) & 0xff;
    const g = (target >> shift) & 0xff;
    return Math.round(c + (g - c) * t);
  };
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}

/**
 * A tapered limb: each segment a quad from its start width to its end width, with round joints, so
 * a limb narrows smoothly from shoulder to wrist (styled figures, owner 12/11/2026).
 */
function taper(g: Graphics, pts: readonly Point[], widths: readonly number[], colour: number, alpha = 1): void {
  for (let i = 0; i + 1 < pts.length; i++) {
    const p = pts[i]!;
    const q = pts[i + 1]!;
    const a = (widths[i] ?? widths[widths.length - 1]!) / 2;
    const b = (widths[i + 1] ?? widths[widths.length - 1]!) / 2;
    const dx = q.x - p.x;
    const dy = q.y - p.y;
    const l = Math.hypot(dx, dy) || 1;
    const nx = -dy / l;
    const ny = dx / l;
    g.poly([
      p.x + nx * a,
      p.y + ny * a,
      q.x + nx * b,
      q.y + ny * b,
      q.x - nx * b,
      q.y - ny * b,
      p.x - nx * a,
      p.y - ny * a,
    ]);
  }
  for (const [i, p] of pts.entries()) g.circle(p.x, p.y, (widths[i] ?? widths[widths.length - 1]!) / 2);
  g.fill({ color: colour, alpha });
}

/**
 * Cel shading on a tapered limb, in the flat, two-tone look of the reference art: a lit band on the
 * side facing the light (up and to the left on screen), a shadow band on the far side and, on the
 * torso, a thin pale rim of back-light.
 */
function celShade(g: Graphics, pts: readonly Point[], widths: readonly number[], colour: number, torso: boolean): void {
  const lit = toward(colour, 0xffffff, 0.3);
  const dark = toward(colour, 0x000000, 0.28);
  for (let i = 0; i + 1 < pts.length; i++) {
    const p = pts[i]!;
    const q = pts[i + 1]!;
    const a = (widths[i] ?? 0) / 2;
    const b = (widths[i + 1] ?? 0) / 2;
    const dx = q.x - p.x;
    const dy = q.y - p.y;
    const l = Math.hypot(dx, dy) || 1;
    let nx = -dy / l;
    let ny = dx / l;
    // Point the normal toward the light (up-left on screen; +y is down).
    if (nx * -0.6 + ny * -0.8 < 0) {
      nx = -nx;
      ny = -ny;
    }
    const band = (from: number, to: number, side: number, c: number, alpha: number) =>
      g
        .poly([
          p.x + nx * a * from * side,
          p.y + ny * a * from * side,
          q.x + nx * b * from * side,
          q.y + ny * b * from * side,
          q.x + nx * b * to * side,
          q.y + ny * b * to * side,
          p.x + nx * a * to * side,
          p.y + ny * a * to * side,
        ])
        .fill({ color: c, alpha });
    band(0.15, 0.85, 1, lit, 0.45);
    band(0.35, 0.95, -1, dark, 0.4);
    if (torso) band(0.82, 0.97, -1, toward(colour, 0xffffff, 0.55), 0.35);
  }
}

/**
 * A clean skull silhouette (skeleton warriors' heads, the top of Necro's staff): a round cranium
 * merged with a slightly narrower jaw toward the front, one edge around both, two-tone shading and
 * a single mouth line. `sockets` = null draws no eye sockets (stickmen have no eyes); a number
 * 0..1 draws two sockets that glow violet by that much (the staff skull while casting).
 */
function skullShape(
  g: Graphics,
  x: number,
  y: number,
  r: number,
  bone: number,
  edge: number,
  o: number,
  sockets: number | null,
): void {
  const jaw = { x: x + r * 0.2, y: y + r * 0.55, w: r * 1.1, h: r * 0.62 };
  // Edge first, around the merged shape, then the fill.
  g.circle(x, y, r + o).fill(edge);
  g.roundRect(jaw.x - jaw.w / 2 - o, jaw.y - jaw.h / 2 - o, jaw.w + o * 2, jaw.h + o * 2, r * 0.28).fill(edge);
  g.circle(x, y, r).fill(bone);
  g.roundRect(jaw.x - jaw.w / 2, jaw.y - jaw.h / 2, jaw.w, jaw.h, r * 0.24).fill(bone);
  // Shadow under the cranium's back, a lit cap toward the light.
  g.ellipse(x - r * 0.25, y + r * 0.35, r * 0.6, r * 0.35).fill({ color: toward(bone, 0x000000, 0.25), alpha: 0.4 });
  g.ellipse(x - r * 0.2, y - r * 0.45, r * 0.5, r * 0.25).fill({ color: 0xffffff, alpha: 0.45 });
  // One clean mouth line across the jaw.
  g.moveTo(jaw.x - jaw.w * 0.3, jaw.y + jaw.h * 0.05)
    .lineTo(jaw.x + jaw.w * 0.4, jaw.y + jaw.h * 0.05)
    .stroke({ width: o * 0.8, color: edge, cap: 'round' });
  if (sockets !== null) {
    const glow = Math.min(1, Math.max(0, sockets));
    const c = toward(0x1a0826, 0xc89cff, glow);
    for (const ex of [0.15, 0.55]) g.ellipse(x + r * ex, y - r * 0.05, r * 0.2, r * 0.24).fill(c);
  }
}

/**
 * A body turned towards the camera (select screen, owner 13/11/2026): seen a little from the front,
 * the shoulders and hips spread apart across the screen, the near side (front arm and leg) back and
 * the far side forward, each limb moving whole with its shoulder or hip. `k` is the sine of the
 * turn. The arena keeps the profile (k = 0).
 */
export function turnSkeleton(
  s: ReturnType<typeof solveSkeleton>,
  bones: { readonly spine: number },
  k: number,
  shoulderSpread = 1,
): ReturnType<typeof solveSkeleton> {
  const shoulder = bones.spine * 0.3 * k * shoulderSpread;
  const hip = bones.spine * 0.18 * k;
  const shift = (limb: readonly { x: number; y: number }[], dx: number) =>
    limb.map((p) => ({ x: p.x + dx, y: p.y })) as [Point, Point, Point];
  return {
    ...s,
    armFront: shift(s.armFront, -shoulder),
    armBack: shift(s.armBack, shoulder),
    legFront: shift(s.legFront, -hip),
    legBack: shift(s.legBack, hip),
  };
}
