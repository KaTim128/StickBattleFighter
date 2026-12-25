import type { Graphics } from 'pixi.js';
import type { Point, solveSkeleton } from '../animation/skeleton';
import { arcPath } from './arc-path';
import {
  drawElderHead,
  drawElderLeg,
  drawElderRobe,
  drawElderSleeve,
  type ElderClothes,
  type ElderDraw,
} from './elder-parts';
import type { PropMesh } from './figure3d/figure-mesh';
import { angleOf, HELD_ROLL_RAD, layAt } from './figure3d/held-items';
import { footFrame } from './foot-frame';
import { drawInkBack, drawInkPool, drawInkSurface } from './ink-creature';
import {
  drawBeastClaws,
  drawBeastHead,
  drawBeastMane,
  drawBeastTail,
  drawCloneHead,
  drawInkmasterHead,
} from './ink-parts';
import {
  drawMageCloakBack,
  drawMageHands,
  drawMageHood,
  drawMageRobeFront,
  type MageDraw,
  type MageRobe,
} from './mage-parts';
import { drawMagixHead } from './magix-parts';
import {
  drawRiftArm,
  drawRiftAura,
  drawRiftHead,
  drawRiftJacket,
  drawRiftLeg,
  type RiftPartsState,
} from './rift-parts';
import { SecondaryMotion } from './secondary-motion';
import { shadedBall } from './shaded-ball';

/**
 * Premium fighter models (owner, 13/11/2026: approved on Inferno, then "the same styling for
 * everything"; reference images 2 and 3). One painter, drawn on the same jointed rig as every
 * fighter, so every existing animation, attack, ability, dodge, reaction and KO drives it unchanged;
 * each fighter's look is a SKIN (palette, build and gear), chosen by its body style:
 * - anatomy: deltoid caps, biceps and forearm masses, chest, a narrow waist, quads and
 *   calves (scaled by the skin's `muscle`); head, neck, trapezius, shoulders and pelvis are one body;
 * - materials: skin or fabric painted in three tones with a rim light and thick dark outlines;
 *   armour, cuffs, wraps, belts, trunks or long trousers, boots or bare feet;
 * - garments: a robe or a tattered cloak falling from the waist over both legs;
 * - element details: glowing seams, a chest core, pulsing veins and glowing fists (fire skins), a
 *   bone ribcage plate and pauldron (death skins), a flame crest for hair.
 * Light comes from the top-left of the screen whichever way the fighter faces.
 */

export type Skel = ReturnType<typeof solveSkeleton>;

export interface PremiumPalette {
  readonly outline: number;
  readonly skin: number;
  readonly skinLit: number;
  readonly skinShade: number;
  readonly skinBack: number;
  readonly rim: number;
  readonly armour: number;
  readonly armourLit: number;
  readonly armourEdge: number;
  /** Glow colours (null: no glowing seams, veins or core). */
  readonly seam: number | null;
  readonly lava: number | null;
  readonly glow: number | null;
  /** Hands, if not skin (gloves, bone). */
  readonly hand?: number;
}

/** Stacey's heel height, metres. Her bones (`data/characters/crazella/character.json`) are shorter by exactly this much in total. */
export const STACEY_HEEL_M = 0.09;

export interface PremiumSkin {
  readonly palette: PremiumPalette;
  /** Width multiplier over the rig's limb line. */
  readonly bulk: number;
  /** 0 = smooth (fabric, mannequin), 1 = athletic, more = brute. */
  readonly muscle: number;
  readonly gear: {
    readonly shoulder: 'guard' | 'bone' | 'none';
    readonly bracers: boolean;
    /** Lower-body clothing: short trunks, full trousers, or nothing. */
    readonly legs: 'trunks' | 'trousers' | 'none';
    readonly kneeGuards: boolean;
    readonly shinGuards: boolean;
    readonly feet: 'boots' | 'bare';
    readonly belt: boolean;
    /** Bone ribcage plate on the chest. */
    readonly ribcage?: boolean;
    /** Ball joints at the shoulders, elbows and knees (a mannequin). */
    readonly joints?: boolean;
  };
  readonly fire: { readonly core: boolean; readonly veins: boolean; readonly fists: boolean };
  /** Cloth trousers in their own colours, torn at the knees and the hems (Brock); replaces the armour-coloured plates of `gear.legs: 'trousers'`. */
  readonly pants?: { readonly cloth: number; readonly lit: number; readonly edge: number };
  /**
   * Aquaris's tai chi robe (owner, 16/12/2026, from his reference sheet): a long white open robe with a raised collar, wide flared sleeves, a dark-blue sash,
   * a dark-blue front panel, light-blue stripes and a wave swirl on the hem. Replaces `garment`.
   */
  readonly robe?: {
    readonly cloth: readonly [number, number, number];
    readonly trim: number;
    readonly panel: number;
    readonly sash: number;
    readonly sashEdge: number;
  };
  /** A long garment from the waist over both legs: a robe, or a cloak with a tattered hem. */
  readonly garment?: {
    readonly hem: 'robe' | 'tattered' | 'coat';
    readonly trim?: number;
    /** The cloth's own colours (base, lit, shade); default: the skin's. */
    readonly cloth?: readonly [number, number, number];
  };
  /**
   * The sculpted head (drawn here): a flame crest, a bald brawler, a hood with glowing eyes, a hood
   * and white mask, a mannequin egg; or 'own' (the view draws its head style).
   */
  readonly head: 'crest' | 'brute' | 'cowl' | 'mask' | 'egg' | 'gasmask' | 'own';
  /** A light panel slanting across the chest (owner, 13/11/2026, Titan: grey body, white chest). */
  readonly chestPanel?: number;
  /** Riftwalker's outfit and streaked head (rift-parts.ts). */
  readonly riftSuit?: boolean;
  /** A round ball at the pelvis, like the mannequin joints (Titan). */
  readonly pelvisBall?: boolean;
  /**
   * A hugely heavy build (Gutrot, owner 10/12/2026): the head is drawn after the arms so a shoulder or fist never hides it, over a broad hunched shoulder mass
   * and a heavier trunk. The head itself stays plain and featureless like every fighter's.
   */
  readonly heavyBuild?: boolean;
  /** No legs at all (Half Dead): the body ends in a torn, ragged stump at the hips. */
  readonly noLegs?: boolean;
  /**
   * Gutrot's slimed look (owner, 10/12/2026, from the reference sheet): camouflage blotches of `patch` over the dark body
   * and a slime cap with drips on the head (`drip`). The head stays featureless.
   */
  readonly slimed?: { readonly patch: number; readonly drip: number };
  /**
   * A cheerleader's outfit (Crazella, owner 11/12/2026): a crop top, a pleated skirt, two high ponytails tied with ribbons, and a soft chest. The ponytails
   * and the chest follow the body with a spring (`SECONDARY_MOTION`, an admin setting); the head stays plain and featureless like every fighter's.
   */
  readonly cheer?: {
    readonly top: number;
    readonly topShade: number;
    readonly skirt: number;
    readonly skirtShade: number;
    readonly trim: number;
    readonly hair: number;
    readonly hairShade: number;
    readonly ribbon: number;
  };
  /**
   * Heel height in the rig's metres (Stacey's stiletto, owner 13/12/2026): the figure stands this much higher on her heels, and her bones are shorter by the same
   * amount, so her standing height from the floor to the top of her head is exactly what it was without heels.
   */
  readonly heelM?: number;
  /** One glowing eye on the round head (Titan's reference: a white slanted eye). */
  readonly eye?: number;
  /**
   * A huge sagging belly (Gutrot, owner 10/12/2026): `size` scales it, `exposed` is the raw muscle showing where the skin has split, `torn` the dark
   * rips across it.
   */
  readonly belly?: { readonly size: number; readonly exposed: number; readonly torn: number };
  /**
   * A long cape from the shoulders, black outside with a red lining that shows along its trailing edge and hem, and a high stand-up collar behind the
   * head (Vesper, owner 02/12/2026: a formal vampire, not Aerion's wings).
   */
  readonly cape?: { readonly cloth: number; readonly shade: number; readonly lining: number; readonly collar: boolean };
  /**
   * Necro's death cloak (owner reference, 20/12/2026): a wide cape from the shoulders behind him, deep purple with a darker inside and a glowing
   * violet edge, ending in a torn hem that stirs as he moves; a glowing brooch closes it at the throat and a buckled belt crosses the robe.
   */
  readonly deathCloak?: { readonly cloth: number; readonly inside: number; readonly glow: number };
  /** Mimic as himself: an old man's robe, trousers, sandals, brows and beard (elder-parts.ts). */
  readonly elder?: ElderClothes;
  /** The Sorcerer's flowing cloak, gilt fronts and hood (mage-parts.ts). */
  readonly mageRobe?: MageRobe;
  /** Messy kelp-like hair: long wavy green strands round the head that sway with movement (Rawa). */
  readonly hair?: { readonly colour: number; readonly shade: number; readonly strands: number };
  /** Layered feathered wings from the shoulder blades (Aerion). */
  readonly wings?: {
    readonly feather: number;
    readonly featherShade: number;
    readonly edge: number;
    readonly glow: number;
  };
  /** A samurai helmet over the head: a bowl and brow, a neck guard, and crescent horns (Kenshiro). */
  readonly helm?: { readonly armour: number; readonly trim: number };
  /** Waist cloth: two flaps of cloth from the belt to the thighs, with a trimmed hem (Kenshiro). */
  readonly tassets?: { readonly cloth: number; readonly shade: number; readonly trim: number };
  /** A circular structure floating behind the upper body, turning slowly (Psion). */
  readonly halo?: { readonly ring: number; readonly glow: number };
  /** Geometric fragments orbiting the body (Psion). */
  readonly fragments?: { readonly colour: number; readonly glow: number };
  /** One glowing eye on the head (profile view shows one), in this colour (Psion). */
  readonly psyEye?: number;
  /** A soft psychic glow round both hands (Psion). */
  readonly handGlow?: number;
  /** A compact tool backpack with an antenna and a status light behind the shoulders (Geargrind). */
  readonly backpack?: { readonly shell: number; readonly trim: number; readonly light: number };
  /** The near arm is a machine: steel segments, a piston, bolts and an orange stripe (Geargrind). */
  readonly machineArm?: { readonly steel: number; readonly stripe: number };
  /** A circular resonance device on each forearm (Reson): a steel ring with a pulsing cyan core and wave rings. */
  readonly gauntlets?: { readonly steel: number; readonly ring: number };
  /** Geometric sound-amplification gear: hexagonal emitter plates on the shoulders and wave arcs on the chest (Reson). */
  readonly soundGear?: { readonly plate: number; readonly glow: number };
  /** A bronze clock face behind the shoulders with turning hands and a ticking second hand (Chronos). */
  readonly clockDisc?: { readonly bronze: number; readonly cyan: number };
  /** A temporal device on the near forearm: a bronze dial with cyan hands and a glowing crystal (Chronos). */
  readonly dial?: { readonly bronze: number; readonly cyan: number };
  /** Inkmaster and his ink creatures: the master's head dressing, a clone's faceless head, or the beast's dragon head, tail, mane and claws. */
  readonly ink?: 'master' | 'clone' | 'beast';
  /** Magix's top hat, bow tie and moustache. */
  readonly magic?: 'magician';
  /** Not a stickman at all: a small animal on its own legs. */
  readonly animal?: 'rabbit';
  /** A second, lower pair of arms (the rig's `lowerArms` gives them their shoulders). */
  readonly fourArms?: boolean;
  /**
   * A surgeon's face covering (Dr. Puncture, owner 21/12/2026): a pale surgical mask over the nose and mouth with ear straps, and a round head mirror on a band
   * across the forehead. The head stays plain and featureless otherwise.
   */
  readonly surgeon?: {
    readonly mask: number;
    readonly maskShade: number;
    readonly mirror: number;
    readonly band: number;
  };
  /** Round glasses on the face (Gunsmith). */
  readonly glasses?: { readonly frame: number; readonly lens: number };
  /** Leather holsters with pistol grips on both hips (Gunsmith). */
  readonly holsters?: { readonly leather: number; readonly metal: number };
  /** Lightning that flickers round the hands and feet all the time, and in forks when he moves or is electrified (Voltar). */
  readonly storm?: { readonly bolt: number; readonly fork: number };
  /** The torso is cloth of this colour instead of skin (a suit top: Vesper). */
  readonly torsoCloth?: number;
  /** A tribal hunter's dress (Kahrok): a red headband with a feather headdress, a feather mantle over the shoulders and a patterned loincloth. */
  readonly tribal?: {
    readonly band: number;
    readonly feathers: readonly [number, number, number];
    readonly mantle: number;
    readonly mantleShade: number;
    readonly cloth: number;
    readonly clothTrim: number;
    /** A young warrior: a band with three feathers and no feather mantle. */
    readonly junior?: boolean;
  };
  /** A crystal crown of sharp points on the head (Prismor). */
  readonly crown?: { readonly body: number; readonly glow: number };
  /** Hovers this far above the floor when standing (render only; Aerion), metres. */
  readonly hoverM?: number;
  /**
   * Years of punishment drawn over the body (Goliath): rust patches and darker rust at the joints, dents, scratches and cracks on the chest,
   * shoulders, forearms, fists and knees. Fixed marks: they do not move or flicker.
   */
  readonly wear?: { readonly rust: number; readonly rustDark: number; readonly scratch: number; readonly dent: number };
}

/** Fire (the approved Inferno look). */
export const MAGMA: PremiumPalette = {
  outline: 0x2a0c04,
  skin: 0xe2692c,
  skinLit: 0xffa057,
  skinShade: 0xa8381a,
  skinBack: 0xb9471f,
  rim: 0xffd27a,
  armour: 0x2b2524,
  armourLit: 0x5a504c,
  armourEdge: 0x0d0a0a,
  seam: 0xffa230,
  lava: 0xffe27a,
  glow: 0xff6a1a,
};

/**
 * The fighter redesign (owner, 13/11/2026: "recreate the look" of Inferno for the others; approved
 * and made the default the same day). Every fighter gets Inferno's full treatment (the
 * painted three-tone body, the armour set with glowing seams, element core, veins and glowing
 * hands), themed to the fighter. Keyed by body style (no character names in shared code).
 */
/** Where along the spine (0 = hips, 1 = shoulders) a torn-in-half body ends, and the uneven teeth of that tear: [across the body from -1 to 1, how far down it bites]. */
const TORN_EDGE_K = 0.3;
const TORN_TEETH: readonly (readonly [number, number])[] = [
  [-1, 0.02],
  [-0.78, 0.15],
  [-0.62, 0.04],
  [-0.38, 0.24],
  [-0.18, 0.07],
  [0.02, 0.19],
  [0.2, 0.0],
  [0.4, 0.22],
  [0.58, 0.06],
  [0.8, 0.17],
  [1, 0.03],
];

// Kahrok (owner, 21/12/2026): a broad, weathered hunter. Sun-tanned skin, leather wraps and a leather loin belt, a feathered leather guard on each shoulder
// (no bone pauldron: its ribbed cap read as a stack of rings at the throat, owner 21/12/2026), bare broad feet.
const HUNTER: PremiumSkin = {
  palette: {
    outline: 0x3a2412,
    skin: 0xa9703f,
    skinLit: 0xc98f58,
    skinShade: 0x7b4b27,
    skinBack: 0x935c33,
    rim: 0xffe6c0,
    armour: 0x6b4a2a,
    armourLit: 0x8f6a40,
    armourEdge: 0x2a170c,
    seam: null,
    lava: null,
    glow: null,
    hand: 0xa9703f,
  },
  bulk: 1.28,
  muscle: 0.9,
  gear: {
    shoulder: 'none',
    bracers: false,
    legs: 'trunks',
    kneeGuards: false,
    shinGuards: false,
    feet: 'boots',
    belt: true,
  },
  fire: { core: false, veins: false, fists: false },
  head: 'own',
  tribal: {
    band: 0xc4281f,
    feathers: [0xb3261c, 0xf1e6d0, 0xc9a06a],
    mantle: 0xe6cfa0,
    mantleShade: 0xa88650,
    cloth: 0xe6cfa0,
    clothTrim: 0xb3261c,
  },
};

/** Kahrok's young spear warriors wear his dress, leaner, with fewer feathers (owner, 23/12/2026: "their outfit theme should be like Kahrok's fit"). */
function tribesman(
  hunter: PremiumSkin,
  band: number,
  feathers: readonly [number, number, number],
  clothTrim: number,
): PremiumSkin {
  return {
    ...hunter,
    bulk: 1.02,
    muscle: 0.6,
    tribal: { ...hunter.tribal!, band, feathers, clothTrim, junior: true },
  };
}

export const PREMIUM_SKINS: Readonly<Record<string, PremiumSkin>> = {
  // Titan (owner, 13/11/2026: "recreate Titan exactly like the image"): a dark grey mannequin
  // brawler with thick black outlines. Big ball shoulders, ball knees and a ball at the pelvis, a
  // V-shaped torso with a white panel slanting across the chest, plated shins,
  // grey boots; a round shaded head with one white eye.
  muscle: {
    palette: {
      outline: 0x0a0b0d,
      skin: 0x5d626b,
      skinLit: 0x868b95,
      skinShade: 0x3a3e46,
      skinBack: 0x4a4f57,
      rim: 0xc9ced8,
      armour: 0x5d626b,
      armourLit: 0x8a8f99,
      armourEdge: 0x0a0b0d,
      seam: null,
      lava: null,
      glow: null,
    },
    // Slimmer than first drawn (owner, 25/11/2026: "cut Titan's wideness"): the chest and arms were wider than the body under them.
    bulk: 1.5,
    muscle: 1.3,
    gear: {
      shoulder: 'none',
      bracers: false,
      legs: 'none',
      kneeGuards: false,
      shinGuards: true,
      feet: 'boots',
      belt: false,
      joints: true,
    },
    fire: { core: false, veins: false, fists: false },
    head: 'brute',
    chestPanel: 0xe9ebef,
    pelvisBall: true,
    eye: 0xffffff,
  },
  // Gutrot (owner, 10/12/2026): an extremely large, bloated undead; decaying grey-green skin (greyer than Rawa's swamp green), a massive belly with the raw
  // muscle showing through, broad shoulders, thick limbs and torn trousers. A plain featureless head like every fighter's (owner, 10/12/2026, later).
  rotten: {
    palette: {
      outline: 0x151a14,
      skin: 0x434d41,
      skinLit: 0x5f6c5a,
      skinShade: 0x232a24,
      skinBack: 0x2c342d,
      rim: 0x9fb092,
      armour: 0x3c4036,
      armourLit: 0x5d6354,
      armourEdge: 0x10130e,
      hand: 0x373d36,
      seam: null,
      lava: null,
      glow: null,
    },
    bulk: 1.4,
    muscle: 1.6,
    gear: {
      shoulder: 'none',
      bracers: false,
      legs: 'trousers',
      kneeGuards: false,
      shinGuards: false,
      feet: 'boots',
      belt: false,
    },
    fire: { core: false, veins: false, fists: false },
    head: 'brute',
    belly: { size: 0.92, exposed: 0xa34a48, torn: 0x2a1c1a },
    heavyBuild: true,
    slimed: { patch: 0x9aa892, drip: 0xa7b89a },
  },
  // Brock (owner, 10/12/2026): a medium earthbender in stone-plate armour: rough grey-brown plates on the shoulders, forearms, shins and knees over a dusty skin, with
  // cracks worn into the stone. A plain featureless head like every fighter's.
  stone: {
    palette: {
      outline: 0x1d1a16,
      skin: 0x8a7f70,
      skinLit: 0xb3a692,
      skinShade: 0x574e43,
      skinBack: 0x6a6054,
      rim: 0xe0cfa8,
      armour: 0x7d7467,
      armourLit: 0xa89c88,
      armourEdge: 0x2c2822,
      seam: 0xd9b36a,
      lava: null,
      glow: 0xd9b36a,
    },
    bulk: 1.3,
    muscle: 1.2,
    gear: {
      shoulder: 'guard',
      bracers: true,
      legs: 'trousers',
      kneeGuards: true,
      shinGuards: false,
      feet: 'boots',
      belt: false,
    },
    fire: { core: false, veins: false, fists: false },
    pants: { cloth: 0x5b4a3a, lit: 0x86705a, edge: 0x1d1a16 },
    head: 'brute',
    wear: { rust: 0x6a6054, rustDark: 0x3e372f, scratch: 0x2c2822, dent: 0x574e43 },
  },
  // Crazella (owner, 11/12/2026): a medium-weight cheerleader: a pink crop top, a pleated pink skirt with white trim, white shoes, and two high ponytails with
  // ribbons. Slim and light on her feet; a plain featureless head like every fighter's.
  cheer: {
    palette: {
      outline: 0x3a1224,
      skin: 0xf2c4a8,
      skinLit: 0xffdcc4,
      skinShade: 0xc98f78,
      skinBack: 0xdca78e,
      rim: 0xfff0e4,
      armour: 0xffffff,
      armourLit: 0xffffff,
      armourEdge: 0xd8c4cf,
      seam: null,
      lava: null,
      glow: null,
    },
    bulk: 0.98,
    muscle: 0.8,
    gear: {
      shoulder: 'none',
      bracers: false,
      legs: 'trunks',
      kneeGuards: false,
      shinGuards: false,
      feet: 'boots',
      belt: false,
    },
    fire: { core: false, veins: false, fists: false },
    head: 'own',
    heelM: STACEY_HEEL_M,
    cheer: {
      top: 0xff4f93,
      topShade: 0xc2306b,
      skirt: 0xff6fa8,
      skirtShade: 0xd9487f,
      trim: 0xffffff,
      hair: 0xffc24a,
      hairShade: 0xd99a2a,
      ribbon: 0xff2f7a,
    },
  },
  // Dr. Puncture (owner, 21/12/2026): a precise, unsettling acupuncturist. A long clean white lab coat over dark clinical trousers, a pale surgical mask with a head
  // mirror, thin sleek limbs and pale hands.
  doctor: {
    palette: {
      outline: 0x1a2230,
      skin: 0xeadfd2,
      skinLit: 0xfaf3ea,
      skinShade: 0xb9ab9b,
      skinBack: 0xcfc2b2,
      rim: 0xf4f9ff,
      armour: 0x2b3342,
      armourLit: 0x434d62,
      armourEdge: 0x141a26,
      seam: null,
      lava: null,
      glow: 0x7fe0c8,
      hand: 0xf1e7da,
    },
    bulk: 0.9,
    muscle: 0.2,
    gear: {
      shoulder: 'none',
      bracers: false,
      legs: 'trousers',
      kneeGuards: false,
      shinGuards: false,
      feet: 'boots',
      belt: false,
    },
    fire: { core: false, veins: false, fists: false },
    head: 'own',
    garment: { hem: 'coat', trim: 0x9ad6c8, cloth: [0xf4f6f8, 0xffffff, 0xc3cad4] },
    surgeon: { mask: 0xdff1f0, maskShade: 0xa9c9c8, mirror: 0xdde6ee, band: 0x2b3342 },
  },
  hunter: HUNTER,
  tribesman: tribesman(HUNTER, 0xc4281f, [0xb3261c, 0xf1e6d0, 0xc9a06a], 0xb3261c),
  'tribesman-ochre': tribesman(HUNTER, 0xd08a1e, [0xd08a1e, 0x3f6f73, 0xf1e6d0], 0x3f6f73),
  // The runner of the zombie horde (owner 10/12/2026): a lean blue zombie with a bare plain head (no robe, so it never reads as Necro).
  ghoul: {
    palette: {
      outline: 0x0c1220,
      skin: 0x4a6aa3,
      skinLit: 0x7898d2,
      skinShade: 0x283e63,
      skinBack: 0x35507f,
      rim: 0xb2c9f2,
      armour: 0x22335a,
      armourLit: 0x435d92,
      armourEdge: 0x0a0f1c,
      seam: null,
      lava: null,
      glow: null,
    },
    bulk: 1.05,
    muscle: 0.5,
    gear: {
      shoulder: 'none',
      bracers: false,
      legs: 'trousers',
      kneeGuards: false,
      shinGuards: false,
      feet: 'bare',
      belt: false,
    },
    fire: { core: false, veins: false, fists: false },
    head: 'own',
  },
  // The shambling dead of the horde (owner, 10/12/2026): grey-green, thin, torn trousers, plain featureless head.
  shambler: {
    palette: {
      outline: 0x151a14,
      skin: 0x5d6a58,
      skinLit: 0x7f8f78,
      skinShade: 0x2f372b,
      skinBack: 0x3b4538,
      rim: 0xaabb9c,
      armour: 0x3f4338,
      armourLit: 0x5f6556,
      armourEdge: 0x10130e,
      seam: null,
      lava: null,
      glow: null,
    },
    bulk: 1.05,
    muscle: 0.8,
    gear: {
      shoulder: 'none',
      bracers: false,
      legs: 'trousers',
      kneeGuards: false,
      shinGuards: false,
      feet: 'bare',
      belt: false,
    },
    fire: { core: false, veins: false, fists: false },
    head: 'brute',
  },
  // Half Dead (owner, 11/12/2026): the same grey-green dead, but only the upper body, ending in a torn, ragged stump; no legs at all.
  halfDead: {
    palette: {
      outline: 0x151a14,
      skin: 0x5d6a58,
      skinLit: 0x7f8f78,
      skinShade: 0x2f372b,
      skinBack: 0x3b4538,
      rim: 0xaabb9c,
      armour: 0x3f4338,
      armourLit: 0x5f6556,
      armourEdge: 0x10130e,
      seam: null,
      lava: null,
      glow: null,
    },
    bulk: 1.05,
    muscle: 0.8,
    gear: {
      shoulder: 'none',
      bracers: false,
      legs: 'trousers',
      kneeGuards: false,
      shinGuards: false,
      feet: 'bare',
      belt: false,
    },
    fire: { core: false, veins: false, fists: false },
    head: 'brute',
    noLegs: true,
  },
  // Death mage: a deep-black hooded robe with a torn hem, a wide purple death cloak and an empty hood.
  robe: {
    // Mage of Death (owner reference, 20/12/2026): a deep-black hooded robe lit only by violet rim light, a wide purple cloak with a torn,
    // glowing hem, a brooch at the throat and a belt; no glowing core or veins, and no green.
    palette: {
      outline: 0x050308,
      skin: 0x1d1426,
      skinLit: 0x3a2a4f,
      skinShade: 0x0c0812,
      skinBack: 0x150e1c,
      rim: 0xa66bff,
      armour: 0x16101d,
      armourLit: 0x352845,
      armourEdge: 0x050308,
      seam: 0x7b3fc4,
      lava: 0xd6b4ff,
      glow: 0x5a1f9a,
    },
    bulk: 1.35,
    muscle: 0,
    gear: {
      shoulder: 'none',
      bracers: true,
      legs: 'none',
      kneeGuards: false,
      shinGuards: false,
      feet: 'boots',
      belt: true,
    },
    fire: { core: false, veins: false, fists: false },
    garment: { hem: 'tattered', trim: 0x8a3fe0, cloth: [0x140b1c, 0x2d1a3d, 0x07040b] },
    deathCloak: { cloth: 0x4a2278, inside: 0x12081c, glow: 0xa66bff },
    head: 'cowl',
  },
  // Sorcerer (owner, 24/12/2026, from his reference): a midnight-blue hooded cloak and long torn robe edged in gold, a teal stone at the throat, gilt
  // bracers and soft light in his hands. The hood stays an empty dark: the head is featureless.
  sorcerer: {
    palette: {
      outline: 0x04060f,
      skin: 0x141a33,
      skinLit: 0x2a3766,
      skinShade: 0x090d1c,
      skinBack: 0x0f1429,
      rim: 0x8cc8ff,
      armour: 0x0d1430,
      armourLit: 0x24345e,
      armourEdge: 0x040716,
      seam: 0xd9ac4a,
      lava: null,
      glow: 0x2ee6d6,
    },
    bulk: 1.15,
    muscle: 0,
    gear: {
      shoulder: 'none',
      bracers: true,
      legs: 'none',
      kneeGuards: false,
      shinGuards: false,
      feet: 'boots',
      belt: true,
    },
    fire: { core: false, veins: false, fists: false },
    garment: { hem: 'tattered', trim: 0xd9ac4a, cloth: [0x111a3c, 0x233463, 0x070b1c] },
    mageRobe: { cloth: 0x16214c, inside: 0x03040b, trim: 0xd9ac4a, sash: 0x6e1f4e, gem: 0x2ee6d6 },
    handGlow: 0x7fd8ff,
    head: 'own',
  },
  // Mimic (owner, 25/12/2026, from his reference picture): a bald, bent old man in a white robe and wide purple trousers.
  elder: {
    palette: {
      outline: 0x0f0c0c,
      skin: 0xcdb294,
      skinLit: 0xe6cfb2,
      skinShade: 0x9c8268,
      skinBack: 0xa88e74,
      rim: 0xf3e3cb,
      armour: 0x46315a,
      armourLit: 0x6a4f84,
      armourEdge: 0x1b1226,
      seam: null,
      lava: null,
      glow: null,
    },
    bulk: 0.82,
    muscle: 0,
    gear: {
      shoulder: 'none',
      bracers: false,
      legs: 'none',
      kneeGuards: false,
      shinGuards: false,
      feet: 'bare',
      belt: false,
    },
    fire: { core: false, veins: false, fists: false },
    elder: {
      robe: 0xe4e8ea,
      robeShade: 0xa9afb6,
      trousers: 0x46315a,
      trousersShade: 0x241730,
      trousersLit: 0x6a4f84,
      sash: 0x271a36,
      hair: 0xf6f4ee,
      hairShade: 0xcfccc6,
      gold: 0xd2a537,
      sock: 0xdcdcd2,
      sandal: 0x6d5f2c,
      strap: 0x2b2b42,
    },
    head: 'own',
  },
  // Masked stalker: a black bodysuit with a crimson rim light, black leather armour with crimson
  // seams and veins, a tattered black cloak from the belt, and the white mask under a hood.
  cloak: {
    palette: {
      outline: 0x050507,
      skin: 0x2d2d35,
      skinLit: 0x585862,
      skinShade: 0x15151a,
      skinBack: 0x212128,
      rim: 0xff6b6b,
      armour: 0x1c1616,
      armourLit: 0x433434,
      armourEdge: 0x050303,
      seam: 0xe5242e,
      lava: 0xff9a9a,
      glow: 0xb3101a,
      hand: 0x17171c,
    },
    bulk: 1.35,
    muscle: 0.75,
    gear: {
      shoulder: 'guard',
      bracers: true,
      legs: 'none',
      kneeGuards: true,
      shinGuards: true,
      feet: 'boots',
      belt: true,
    },
    fire: { core: false, veins: true, fists: false },
    garment: { hem: 'tattered', trim: 0x8c1018 },
    head: 'mask',
  },
  // Chemical-warfare soldier (Vexoris, 19/11/2026, spec B1): a worn olive jacket and trousers, dark
  // leather straps and pouches, gloves and boots, toxic-green glowing details, and a gas mask for a face.
  soldier: {
    palette: {
      outline: 0x0b0e07,
      skin: 0x4a5330,
      skinLit: 0x76824a,
      skinShade: 0x2c3319,
      skinBack: 0x39422a,
      rim: 0xb8f06a,
      armour: 0x2e2a1f,
      armourLit: 0x5a523b,
      armourEdge: 0x0e0c07,
      seam: 0x7dff3a,
      lava: 0xd5ff9a,
      glow: 0x4fd81c,
      hand: 0x231f15,
    },
    bulk: 1.3,
    muscle: 0.7,
    gear: {
      shoulder: 'guard',
      bracers: true,
      legs: 'trousers',
      kneeGuards: true,
      shinGuards: false,
      feet: 'boots',
      belt: true,
    },
    fire: { core: false, veins: true, fists: false },
    // The long dark green coat to the shins (owner, 20/11/2026), trimmed in a dull toxic green.
    garment: { hem: 'coat', trim: 0x4a7a22, cloth: [0x233a1e, 0x3e5c32, 0x101a0d] },
    head: 'gasmask',
  },
  // Aerion (master plan section 4): an elegant silver and white winged warrior in streamlined plate with pale blue
  // light, and layered feathered wings from the shoulder blades. Light and tall; he never quite touches the ground.
  winged: {
    palette: {
      outline: 0x26323f,
      skin: 0xdbe4ee,
      skinLit: 0xffffff,
      skinShade: 0xa9b8c9,
      skinBack: 0xb7c5d6,
      rim: 0xd4eeff,
      armour: 0xeef3f9,
      armourLit: 0xffffff,
      armourEdge: 0x3a4a5c,
      seam: 0x8fc4f4,
      lava: 0xd4eeff,
      glow: 0x8fc4f4,
      hand: 0xe2eaf3,
    },
    bulk: 1.15,
    muscle: 0.3,
    gear: {
      shoulder: 'guard',
      bracers: true,
      legs: 'trousers',
      kneeGuards: true,
      shinGuards: true,
      feet: 'boots',
      belt: true,
    },
    fire: { core: false, veins: true, fists: false },
    head: 'own',
    wings: { feather: 0xf2f8ff, featherShade: 0xb8cce2, edge: 0x2f4157, glow: 0x8fc4f4 },
    hoverM: 0.14,
  },
  // Kenshiro (master plan section 4): dark red and black lacquered armour, black pauldrons, a waist cloth of crimson,
  // a horned kabuto, lean and balanced. Two katana are drawn by the view.
  samurai: {
    palette: {
      outline: 0x120406,
      skin: 0x8a1c28,
      skinLit: 0xc03244,
      skinShade: 0x4c0c14,
      skinBack: 0x5e1019,
      rim: 0xff7a84,
      armour: 0x1b1315,
      armourLit: 0x4b3b3e,
      armourEdge: 0x090405,
      seam: 0xd02438,
      lava: 0xff8a92,
      glow: 0xd02438,
      hand: 0x1b1315,
    },
    bulk: 1.2,
    muscle: 0.55,
    gear: {
      shoulder: 'guard',
      bracers: true,
      legs: 'trousers',
      kneeGuards: true,
      shinGuards: true,
      feet: 'boots',
      belt: true,
    },
    fire: { core: false, veins: false, fists: false },
    head: 'own',
    helm: { armour: 0x1b1315, trim: 0xc9a34a },
    tassets: { cloth: 0x9c1d2c, shade: 0x5a0f18, trim: 0xc9a34a },
  },
  // Psion (master plan section 4): a slim dark purple psychic warrior, one glowing violet eye, psychic light round the hands, geometric
  // fragments orbiting his body and a turning ring behind his shoulders. Not Necro: no hood, no bones, no robe, no death.
  psychic: {
    palette: {
      outline: 0x0d0618,
      skin: 0x3d2468,
      skinLit: 0x6a45a8,
      skinShade: 0x24133f,
      skinBack: 0x2e1a52,
      rim: 0xc7a1ff,
      armour: 0x1f1236,
      armourLit: 0x4c3380,
      armourEdge: 0x0a0414,
      seam: 0x9a66ff,
      lava: 0xe4d2ff,
      glow: 0x8a4fe0,
      hand: 0x3d2468,
    },
    bulk: 1.05,
    muscle: 0.2,
    gear: {
      shoulder: 'none',
      bracers: true,
      legs: 'trousers',
      kneeGuards: false,
      shinGuards: false,
      feet: 'bare',
      belt: false,
    },
    fire: { core: false, veins: true, fists: false },
    head: 'own',
    halo: { ring: 0xc7a1ff, glow: 0x8a4fe0 },
    fragments: { colour: 0xb88cff, glow: 0x8a4fe0 },
    psyEye: 0xe4d2ff,
    handGlow: 0xc7a1ff,
    hoverM: 0.3,
  },
  // Geargrind (master plan section 4): a dark steel and orange combat engineer. One arm is a machine, a tool backpack rides on his
  // back, and plates extend from it on command. Compact and a little broad, bolts and hydraulics rather than a generic robot.
  mechanic: {
    palette: {
      outline: 0x0d0f12,
      skin: 0x3a3f48,
      skinLit: 0x68707d,
      skinShade: 0x22262c,
      skinBack: 0x2c3036,
      rim: 0xffb455,
      armour: 0x2f343c,
      armourLit: 0x5d6572,
      armourEdge: 0x0b0c0f,
      seam: 0xff7a1a,
      lava: 0xffd9a0,
      glow: 0xff7a1a,
      hand: 0x3a3f48,
    },
    bulk: 1.2,
    muscle: 0.5,
    gear: {
      shoulder: 'guard',
      bracers: true,
      legs: 'trousers',
      kneeGuards: true,
      shinGuards: true,
      feet: 'boots',
      belt: true,
      joints: true,
    },
    fire: { core: false, veins: false, fists: false },
    head: 'own',
    backpack: { shell: 0x3a3f48, trim: 0xff7a1a, light: 0xffb455 },
    machineArm: { steel: 0x586070, stripe: 0xff7a1a },
  },
  // Voltar (owner, 26/11/2026, after the lightning reference): a pale white-blue stickman edged in glowing cyan lines, bare and fast, in a long black
  // tattered cloak, with no face at all. Cyan and white lightning flickers round the hands and feet, with the odd yellow fork.
  storm: {
    palette: {
      outline: 0x1a2230,
      skin: 0xf4f0d8,
      skinLit: 0xfffdf2,
      skinShade: 0xc2b97e,
      skinBack: 0xdcd4a8,
      rim: 0xfff9d8,
      armour: 0x14243a,
      armourLit: 0x2a4768,
      armourEdge: 0x0a1a2e,
      seam: 0x2ee6ff,
      lava: 0xfffbd0,
      glow: 0x2ee6ff,
      hand: 0xf4f0d8,
    },
    bulk: 0.92,
    muscle: 0.2,
    gear: {
      shoulder: 'none',
      bracers: false,
      legs: 'none',
      kneeGuards: false,
      shinGuards: false,
      feet: 'bare',
      belt: false,
    },
    fire: { core: false, veins: true, fists: false },
    head: 'own',
    garment: { hem: 'tattered', trim: 0x2ee6ff, cloth: [0x0d0d14, 0x23232e, 0x050508] },
    storm: { bolt: 0x8ff8ff, fork: 0xfff07a },
  },
  // Vesper (02/12/2026): an all-black formal vampire (owner reference): a black tailcoat and waistcoat with a white lace cravat and red gem, white cuffs, a long black cape lined in red with a jagged hem, and a tall pointed red-lined collar; boots trimmed in red.
  vampire: {
    palette: {
      outline: 0x050306,
      skin: 0xf2f2f6,
      skinLit: 0xffffff,
      skinShade: 0xc2c4d2,
      skinBack: 0xdcdce6,
      rim: 0xff6070,
      armour: 0x0c0a10,
      armourLit: 0x2a2230,
      armourEdge: 0xb3121c,
      seam: 0xd1263a,
      lava: 0xff9aa5,
      glow: 0xd1263a,
      hand: 0xf2f2f6,
    },
    bulk: 0.95,
    muscle: 0.25,
    gear: {
      shoulder: 'none',
      bracers: false,
      legs: 'trousers',
      kneeGuards: false,
      shinGuards: false,
      feet: 'boots',
      belt: true,
    },
    fire: { core: false, veins: false, fists: false },
    head: 'own',
    garment: { hem: 'coat', trim: 0xd1263a, cloth: [0x1a1018, 0x3a2632, 0x0a0508] },
    cape: { cloth: 0x0b0709, shade: 0x040203, lining: 0xa8101c, collar: true },
    torsoCloth: 0x14101a,
  },
  // Rawa (02/12/2026, owner spec 6.2): a swamp Silat fighter with long drooping kelp-like green hair, moss and grass clothing: a tattered grass-and-moss wrap over
  // a short jerkin, bare wrapped forearms and feet; muted greyish-green swamp skin (owner redesign, 02/12/2026: not bright green, not plain grey). His curved sabit is held by the view.
  kelp: {
    palette: {
      outline: 0x16200c,
      skin: 0x7a8a68,
      skinLit: 0xa3b08e,
      skinShade: 0x535f47,
      skinBack: 0x68775a,
      rim: 0xc9ec7a,
      armour: 0x3a5a22,
      armourLit: 0x5f8a36,
      armourEdge: 0x16200c,
      seam: 0x8fd04a,
      lava: 0xe0ff9a,
      glow: 0x8fd04a,
      hand: 0x7a8a68,
    },
    bulk: 0.98,
    muscle: 0.45,
    gear: {
      shoulder: 'none',
      bracers: true,
      legs: 'trousers',
      kneeGuards: false,
      shinGuards: false,
      feet: 'bare',
      belt: true,
    },
    fire: { core: false, veins: false, fists: false },
    head: 'own',
    garment: { hem: 'tattered', trim: 0x8fd04a, cloth: [0x4a6e2a, 0x6f9a3e, 0x24361a] },
    hair: { colour: 0x56803c, shade: 0x2e4a2a, strands: 11 },
  },
  // Gunsmith (owner, 26/11/2026): a stylish gunslinger: tan skin, a long dark brown coat with a gold hem, leather holsters on both hips, boots, and
  // clearly visible round glasses.
  gunslinger: {
    palette: {
      outline: 0x120a04,
      // The tuxedo covers every limb: the body colours are the black cloth; only the hands and head stay skin.
      skin: 0x15151b,
      skinLit: 0x34343f,
      skinShade: 0x08080b,
      skinBack: 0x0e0e12,
      rim: 0xf0f0f8,
      armour: 0x14141a,
      armourLit: 0x2e2e3a,
      armourEdge: 0x07070a,
      seam: null,
      lava: null,
      glow: 0xffb347,
      hand: 0xe8c9a0,
    },
    bulk: 0.98,
    muscle: 0.3,
    gear: {
      shoulder: 'none',
      bracers: false,
      legs: 'trousers',
      kneeGuards: false,
      shinGuards: false,
      feet: 'boots',
      belt: true,
    },
    fire: { core: false, veins: false, fists: false },
    head: 'own',
    // A black tuxedo jacket over a white shirt, satin lapels and a hat.
    garment: { hem: 'coat', trim: 0xe8e8f0, cloth: [0x14141a, 0x2e2e3a, 0x07070a] },
    chestPanel: 0xf6f3ee,
    glasses: { frame: 0x050507, lens: 0x07080c },
    holsters: { leather: 0x4a2c14, metal: 0x8a8f9a },
  },
  // Reson (master plan section 4): a dark charcoal stickman with glowing cyan soundwave patterns, a resonance device on each
  // forearm and geometric amplification plates on the shoulders. Not Geargrind: no backpack, no machine arm, no orange.
  sonic: {
    palette: {
      outline: 0x1c1004,
      skin: 0xc98a14,
      skinLit: 0xffd45a,
      skinShade: 0x7a4d08,
      skinBack: 0xa06f10,
      rim: 0xfff0b0,
      armour: 0x3a2406,
      armourLit: 0x6b4a14,
      armourEdge: 0x1c1004,
      seam: 0x19c4e0,
      lava: 0xeafcff,
      glow: 0x19c4e0,
      hand: 0xc98a14,
    },
    bulk: 1.1,
    muscle: 0.4,
    gear: {
      shoulder: 'none',
      bracers: false,
      legs: 'trousers',
      kneeGuards: false,
      shinGuards: true,
      feet: 'boots',
      belt: true,
    },
    fire: { core: false, veins: true, fists: false },
    head: 'own',
    gauntlets: { steel: 0x4a3512, ring: 0x19c4e0 },
    soundGear: { plate: 0x3a2406, glow: 0x7ae8ff },
  },
  // Chronos (master plan section 4): dark silver with bronze details and cyan temporal energy; a clock face behind the shoulders, a
  // dial device on one forearm, bronze clockwork fragments drifting round him. Not Geargrind: no backpack, no machine arm.
  temporal: {
    palette: {
      outline: 0x10151a,
      skin: 0x5b6672,
      skinLit: 0x93a0ad,
      skinShade: 0x38414b,
      skinBack: 0x46505b,
      rim: 0x8defff,
      armour: 0x3d4650,
      armourLit: 0x7a8794,
      armourEdge: 0x10151a,
      seam: 0xb98a4a,
      lava: 0xf0fdff,
      glow: 0x19b8d6,
      hand: 0x5b6672,
    },
    bulk: 1.0,
    muscle: 0.25,
    gear: {
      shoulder: 'none',
      bracers: true,
      legs: 'trousers',
      kneeGuards: false,
      shinGuards: false,
      feet: 'boots',
      belt: true,
    },
    fire: { core: false, veins: true, fists: false },
    head: 'own',
    clockDisc: { bronze: 0xb98a4a, cyan: 0x19b8d6 },
    dial: { bronze: 0xb98a4a, cyan: 0x8defff },
    fragments: { colour: 0xb98a4a, glow: 0x19b8d6 },
  },
  // Prismor (owner 21/11/2026): a crystal weapon specialist in translucent purple and blue, with one oversized crystalline arm and a
  // crown of sharp points. No ice, no snow: faceted, glassy, internal light. Not Frostweld.
  crystal: {
    palette: {
      outline: 0x120d38,
      skin: 0x5a4bbf,
      skinLit: 0x9f8cff,
      skinShade: 0x2f2680,
      skinBack: 0x453a9c,
      rim: 0xc9bfff,
      armour: 0x453a9c,
      armourLit: 0x8f86ff,
      armourEdge: 0x120d38,
      seam: 0x4aa8ff,
      lava: 0xe9e2ff,
      glow: 0x7b5cff,
      hand: 0x5a4bbf,
    },
    bulk: 1.2,
    muscle: 0.7,
    gear: {
      shoulder: 'none',
      bracers: false,
      legs: 'trousers',
      kneeGuards: true,
      shinGuards: true,
      feet: 'boots',
      belt: true,
      joints: true,
    },
    fire: { core: false, veins: true, fists: false },
    head: 'own',
    crown: { body: 0x9f8cff, glow: 0x4aa8ff },
  },
  // Inkmaster (new fighter): a calligrapher in black ink: charcoal skin with pale rim light, a long dark robe with cream trim, a topknot.
  ink: {
    palette: {
      outline: 0x030304,
      skin: 0x1c1c22,
      skinLit: 0x3a3a46,
      skinShade: 0x0b0b0f,
      skinBack: 0x121217,
      rim: 0xf2eee3,
      armour: 0x15151b,
      armourLit: 0x32323d,
      armourEdge: 0x030304,
      seam: 0xf2eee3,
      lava: null,
      glow: 0xf2eee3,
    },
    bulk: 1.3,
    muscle: 0.2,
    gear: {
      shoulder: 'none',
      bracers: true,
      legs: 'none',
      kneeGuards: false,
      shinGuards: false,
      feet: 'boots',
      belt: true,
    },
    fire: { core: false, veins: false, fists: false },
    garment: { hem: 'robe', trim: 0xf2eee3, cloth: [0x15151b, 0x2e2e38, 0x070709] },
    head: 'own',
    ink: 'master',
  },
  // An ink clone: the same black ink with no robe and no face, rising from a pool.
  inkclone: {
    palette: {
      outline: 0x020203,
      skin: 0x121217,
      skinLit: 0x30303a,
      skinShade: 0x060608,
      skinBack: 0x0c0c10,
      rim: 0xd9d4c6,
      armour: 0x0c0c10,
      armourLit: 0x2a2a33,
      armourEdge: 0x020203,
      seam: null,
      lava: null,
      glow: 0x6d6d78,
    },
    bulk: 1.15,
    muscle: 0.3,
    gear: {
      shoulder: 'none',
      bracers: false,
      legs: 'trousers',
      kneeGuards: false,
      shinGuards: false,
      feet: 'bare',
      belt: false,
    },
    fire: { core: false, veins: false, fists: false },
    head: 'own',
    ink: 'clone',
  },
  // The ink monster: a huge, muscular beast of wet black ink with a dragon's head, great horns, white eyes, claws and a long tail.
  inkbeast: {
    palette: {
      outline: 0x010102,
      skin: 0x0d0d11,
      skinLit: 0x2c2c37,
      skinShade: 0x040406,
      skinBack: 0x09090c,
      rim: 0xcfcabb,
      armour: 0x0a0a0e,
      armourLit: 0x26262f,
      armourEdge: 0x010102,
      seam: null,
      lava: null,
      glow: 0xffffff,
    },
    bulk: 2.0,
    muscle: 1.0,
    gear: {
      shoulder: 'none',
      bracers: false,
      legs: 'trousers',
      kneeGuards: false,
      shinGuards: false,
      feet: 'bare',
      belt: false,
    },
    fire: { core: false, veins: false, fists: false },
    head: 'own',
    ink: 'beast',
  },
  // Magix: the master illusionist. A black tailcoat over a white shirt, red bow tie and band on a tall top hat.
  magix: {
    palette: {
      outline: 0x050507,
      skin: 0x1a1a22,
      skinLit: 0x3a3a48,
      skinShade: 0x0b0b10,
      skinBack: 0x121218,
      rim: 0xf6f3ee,
      armour: 0x15151c,
      armourLit: 0x34343f,
      armourEdge: 0x050507,
      seam: 0xb3263a,
      lava: null,
      glow: 0xe3b94a,
    },
    bulk: 1.15,
    muscle: 0.1,
    gear: {
      shoulder: 'none',
      bracers: false,
      legs: 'trousers',
      kneeGuards: false,
      shinGuards: false,
      feet: 'boots',
      belt: true,
    },
    fire: { core: false, veins: false, fists: false },
    garment: { hem: 'coat', trim: 0xb3263a, cloth: [0x15151c, 0x2f2f3b, 0x08080c] },
    chestPanel: 0xf6f3ee,
    head: 'own',
    magic: 'magician',
  },
  // The rabbit from the hat: small, white, long-eared.
  rabbit: {
    palette: {
      outline: 0x3a3340,
      skin: 0xf6f3ee,
      skinLit: 0xffffff,
      skinShade: 0xcfc9d4,
      skinBack: 0xe3dfe8,
      rim: 0xffffff,
      armour: 0xf6f3ee,
      armourLit: 0xffffff,
      armourEdge: 0x3a3340,
      seam: null,
      lava: null,
      glow: 0xf2a6b6,
    },
    bulk: 1.5,
    muscle: 0,
    gear: {
      shoulder: 'none',
      bracers: false,
      legs: 'none',
      kneeGuards: false,
      shinGuards: false,
      feet: 'bare',
      belt: false,
    },
    fire: { core: false, veins: false, fists: false },
    head: 'own',
    animal: 'rabbit',
  },
  // Bohemeth: a dark reddish-brown four-armed brute: Titan's heavy build a little lighter and shorter, a bald
  // brow, iron bracers, dark trousers and a second pair of arms below the first.
  bohemeth: {
    palette: {
      outline: 0x1c0c08,
      skin: 0x7a3a28,
      skinLit: 0xa8573a,
      skinShade: 0x4a2218,
      skinBack: 0x5e2c1e,
      rim: 0xe8a070,
      armour: 0x4a4048,
      armourLit: 0x8a808a,
      armourEdge: 0x1c1418,
      seam: null,
      lava: null,
      glow: null,
    },
    bulk: 1.38,
    muscle: 1.0,
    gear: {
      shoulder: 'none',
      bracers: true,
      legs: 'trousers',
      kneeGuards: false,
      shinGuards: false,
      feet: 'boots',
      belt: true,
    },
    fire: { core: false, veins: false, fists: false },
    head: 'brute',
    fourArms: true,
  },
  // Weathered bronze (an old, battered training mannequin grown huge): dark bronze shell with copper and rust, dented guards, ball joints,
  // an egg head with no face. Titan's broad V torso and bulk, the mannequin's identity.
  weathered: {
    palette: {
      outline: 0x1d120a,
      skin: 0x8c5e2e,
      skinLit: 0xc08a4a,
      skinShade: 0x5a3a1c,
      skinBack: 0x6e4724,
      rim: 0xe6c288,
      armour: 0x4a3220,
      armourLit: 0x7a5232,
      armourEdge: 0x140c06,
      seam: null,
      lava: null,
      glow: null,
    },
    bulk: 0.9,
    muscle: 0.7,
    gear: {
      shoulder: 'guard',
      bracers: true,
      legs: 'none',
      kneeGuards: true,
      shinGuards: true,
      feet: 'bare',
      belt: true,
      joints: true,
    },
    fire: { core: false, veins: false, fists: false },
    head: 'egg',
    wear: { rust: 0x8b3f1c, rustDark: 0x3a1a0a, scratch: 0xe9c98f, dent: 0x2c1809 },
  },
  // Aquaris (owner, 16/12/2026): a normal stickman body in dark blue with cyan highlights (the water is effects round him, never his body).
  tide: {
    palette: {
      outline: 0x06182e,
      skin: 0x1f5cc4,
      skinLit: 0x4a92f0,
      skinShade: 0x143f8c,
      skinBack: 0x174a9e,
      rim: 0x7fe8ff,
      armour: 0x1d4f9c,
      armourLit: 0x3f8fe0,
      armourEdge: 0x06182e,
      seam: null,
      lava: null,
      glow: null,
    },
    bulk: 1,
    muscle: 0.85,
    gear: {
      shoulder: 'none',
      bracers: false,
      legs: 'none',
      kneeGuards: false,
      shinGuards: false,
      feet: 'bare',
      belt: false,
    },
    fire: { core: false, veins: false, fists: false },
    robe: {
      cloth: [0xffffff, 0xf4f9ff, 0xbcd0ee],
      trim: 0x8cc8ff,
      panel: 0x2c5bc6,
      sash: 0x24509f,
      sashEdge: 0x10285e,
    },
    head: 'own',
  },
  // Training mannequin: a pale shell, ball joints, grey guards with hazard-yellow seams.
  // Riftwalker (TD-383, owner's reference sheet): a black figure; the suit, rings, collar and cyan streak are drawn over it (`riftSuit`).
  rift: {
    palette: {
      outline: 0x05070d,
      skin: 0x121826,
      skinLit: 0x3a4a66,
      skinShade: 0x090d16,
      skinBack: 0x0d121d,
      rim: 0x1478ff,
      armour: 0x121826,
      armourLit: 0x3a4a66,
      armourEdge: 0x05070d,
      seam: 0x12f0ff,
      lava: 0xbfe8ff,
      glow: 0x12f0ff,
    },
    // Brock's thickness and build exactly (owner, 23/12/2026).
    bulk: 1.3,
    muscle: 1.2,
    gear: {
      shoulder: 'none',
      bracers: false,
      legs: 'none',
      kneeGuards: false,
      shinGuards: false,
      feet: 'boots',
      belt: false,
      joints: false,
    },
    fire: { core: false, veins: false, fists: false },
    head: 'own',
    riftSuit: true,
  },
  solid: {
    palette: {
      outline: 0x2e333d,
      skin: 0xc9ced8,
      skinLit: 0xf1f3f7,
      skinShade: 0x8c93a1,
      skinBack: 0xa7adba,
      rim: 0xffffff,
      armour: 0x5d6472,
      armourLit: 0x8f97a6,
      armourEdge: 0x232730,
      seam: 0xffc83a,
      lava: 0xfff0b0,
      glow: 0xffb000,
    },
    bulk: 1.35,
    muscle: 0.5,
    gear: {
      shoulder: 'guard',
      bracers: true,
      legs: 'none',
      kneeGuards: true,
      shinGuards: false,
      feet: 'bare',
      belt: true,
      joints: true,
    },
    fire: { core: false, veins: false, fists: false },
    head: 'egg',
  },
};

export interface PremiumDrawState {
  /** 1 = facing right (the figure is mirrored in x by its container). */
  readonly facing: 1 | -1;
  /** Render clock, seconds (pulses and flicker). */
  readonly t: number;
  /** 0..1 hit flash toward `flashColour`. */
  readonly flash: number;
  readonly flashColour: number;
  /** The rig's limb width, metres. */
  readonly w: number;
  readonly headRadius: number;
  /** 0..1 how fast it moves (a flame crest streams back). */
  readonly motion: number;
  /** 0..1 red glow in a mask's eyes (Shroud's charged Death Mark). */
  readonly eyeGlow?: number;
  /** A temporary tint over the whole body (a fury buff flushing red), 0..1. */
  readonly tint?: { readonly colour: number; readonly k: number };
  /** Draws the fighter's own head style (skins with `head: 'own'`), after the body, before the near arm. */
  readonly drawHead?: () => void;
  /** Something worn on the body (a scabbard on the hip): drawn after the body and the far limbs, under the near arm. */
  readonly beforeNearArm?: () => void;
  readonly riftCharge?: number;
  readonly riftRipple?: number;
  readonly riftShowcase?: number | null;
  /** Called right after each body part is drawn, so its form shading is covered by every part and garment drawn after it (no shading ghosting through the body). */
  readonly shade?: (part: readonly Point[] | 'torso' | 'head') => void;
  /** Gives a solid model of a thing a move puts in his hands, when the body itself is solid. */
  readonly solid?: (item: string) => PropMesh | null;
  /** 0..1 how far the wings are spread (0 folded against the back); winged skins only. */
  readonly wingSpread?: number;
  /** 0..1 how hard the wings beat (momentum, flight). */
  readonly wingFlap?: number;
  /** 1 while Vesper is a bat (Umbral Flight, or the bat dodge): the whole figure is drawn as a bat instead. */
  readonly batForm?: number;
  /** 0..1 how far the armour plates have extended and locked (Overdrive); 0 = folded away. */
  readonly plating?: number;
  /** 0..1 Mechanical Upgrade (Geargrind): heavy glowing trim, shoulder launcher mounts and a chest reactor on top of the plates. */
  readonly upgrade?: number;
  /** A crystal weapon grown from his arms (Prismor): which one, and how fully formed (0..1). */
  readonly weapon?: { readonly kind: string; readonly form: number } | null;
  /** Shard Blade's crystal piercing punch (`finale`) or crystal hammer slam (`hammer`), and how far through it (0..1). */
  readonly weaponStrike?: { readonly kind: 'finale' | 'hammer'; readonly k: number } | null;
  /** 0..1 how fully the crystal armour has grown over his body (Prismor's Crystal Sovereign). */
  readonly crystalArmour?: number;
  readonly fireFists?: number;
  /** 0..1 how fully Overdrive electrifies him (Voltar). */
  readonly volt?: number;
  /** The mouth is open in a roar or a thin screech (Reson), with how wide (0..1). */
  readonly shout?: { readonly kind: 'scream' | 'screech'; readonly k: number } | null;
  /**
   * The body turned towards the camera (select screen, owner 13/11/2026): the torso and garment
   * are drawn this much wider, as the chest is seen more from the front. 1 = profile.
   */
  readonly bodyWidthK?: number;
  /** Where the body stands in the arena, metres: the soft parts (ponytails, chest) follow how it accelerates. */
  readonly bodyAt?: { readonly x: number; readonly y: number };
  /** Hop height in metres, so a jump can jolt the soft parts. */
  readonly liftM?: number;
  /** Seen purely from the side (a one-armed gunslinger shot): the front-facing chest panel (the white shirt) is not drawn. */
  readonly profile?: boolean;
}

const toward = (colour: number, target: number, k: number): number => {
  if (k <= 0) return colour;
  const kk = Math.min(1, k);
  const ch = (c: number, s: number) => (c >> s) & 0xff;
  const mix = (s: number) => Math.round(ch(colour, s) + (ch(target, s) - ch(colour, s)) * kk);
  return (mix(16) << 16) | (mix(8) << 8) | mix(0);
};

const lerp = (p: Point, q: Point, k: number): Point => ({ x: p.x + (q.x - p.x) * k, y: p.y + (q.y - p.y) * k });

/** Unit direction and normal of p→q. */
function frame(p: Point, q: Point): { ux: number; uy: number; nx: number; ny: number; l: number } {
  const dx = q.x - p.x;
  const dy = q.y - p.y;
  const l = Math.hypot(dx, dy) || 1e-6;
  return { ux: dx / l, uy: dy / l, nx: -dy / l, ny: dx / l, l };
}

/** A filled tapered capsule p→q with end radii ra, rb. */
function capsule(g: Graphics, p: Point, q: Point, ra: number, rb: number, colour: number, alpha = 1): void {
  const { nx, ny } = frame(p, q);
  g.poly([
    p.x + nx * ra,
    p.y + ny * ra,
    q.x + nx * rb,
    q.y + ny * rb,
    q.x - nx * rb,
    q.y - ny * rb,
    p.x - nx * ra,
    p.y - ny * ra,
  ])
    .circle(p.x, p.y, ra)
    .circle(q.x, q.y, rb)
    .fill({ color: colour, alpha });
}

/** A tapered band p→q with flat ends (shorts legs, bracers, guards). */
function sleeveQuad(g: Graphics, p: Point, q: Point, ra: number, rb: number, colour: number, alpha = 1): void {
  const { nx, ny } = frame(p, q);
  g.poly([
    p.x + nx * ra,
    p.y + ny * ra,
    q.x + nx * rb,
    q.y + ny * rb,
    q.x - nx * rb,
    q.y - ny * rb,
    p.x - nx * ra,
    p.y - ny * ra,
  ]).fill({
    color: colour,
    alpha,
  });
}

/** An oval centred at c, its long axis along (ux, uy), half-lengths a (along) and b (across). */
/** The mask's lean (its oval axes): a little forward, so the face tips down. */
const MASK_TILT = 0.34;
/** The widest build whose outline grows with its bulk: broader fighters keep this outline so every outline looks the same. */
const OUTLINE_BULK_CAP = 1.15;

/** An irregular rot patch (Gutrot): a blob with an uneven edge instead of a clean oval, so skin damage never reads as a circle. Same arguments as `oval`. */
function blotch(g: Graphics, c: Point, ux: number, uy: number, a: number, b: number, colour: number, alpha = 1): void {
  const pts: number[] = [];
  const n = 10;
  for (let i = 0; i < n; i++) {
    const th = (i / n) * Math.PI * 2;
    const k = 0.72 + 0.28 * Math.abs(Math.sin(i * 2.7 + a * 40));
    const ca = Math.cos(th) * a * k;
    const sb = Math.sin(th) * b * k;
    pts.push(c.x + ux * ca - uy * sb, c.y + uy * ca + ux * sb);
  }
  g.poly(pts).fill({ color: colour, alpha });
}

function oval(g: Graphics, c: Point, ux: number, uy: number, a: number, b: number, colour: number, alpha = 1): void {
  const pts: number[] = [];
  for (let i = 0; i < 18; i++) {
    const th = (i / 18) * Math.PI * 2;
    const ca = Math.cos(th) * a;
    const sb = Math.sin(th) * b;
    pts.push(c.x + ux * ca - uy * sb, c.y + uy * ca + ux * sb);
  }
  g.poly(pts).fill({ color: colour, alpha });
}

/** A band along p→q on one side of the axis, between fractions `from`..`to` of the radius. */
function band(
  g: Graphics,
  p: Point,
  q: Point,
  ra: number,
  rb: number,
  side: number,
  from: number,
  to: number,
  colour: number,
  alpha: number,
): void {
  const { nx, ny } = frame(p, q);
  const s = side;
  g.poly([
    p.x + nx * ra * from * s,
    p.y + ny * ra * from * s,
    q.x + nx * rb * from * s,
    q.y + ny * rb * from * s,
    q.x + nx * rb * to * s,
    q.y + ny * rb * to * s,
    p.x + nx * ra * to * s,
    p.y + ny * ra * to * s,
  ]).fill({ color: colour, alpha });
}

export class PremiumModel {
  private readonly P: PremiumPalette;

  constructor(private readonly skin: PremiumSkin) {
    this.P = skin.palette;
  }

  /** Local light direction (toward the light): up and to the screen's left whichever way he faces. */
  private lx = -0.55;
  /** Outline width unit: the model width, but a broad build keeps the thin outline of the rest of the roster. */
  private ow = 0;
  private ly = -0.83;
  private st!: PremiumDrawState;
  /** Spring state of the soft parts (a cheerleader's ponytails and chest); advanced once per drawn frame. */
  private readonly soft = new SecondaryMotion();

  /**
   * Draw the whole body. `g` is the body layer (normal blending), `fire` the additive glow layer.
   * Order: far arm and leg, torso, near leg, head, near arm (the head sits behind the near arm).
   */

  private begin(st: PremiumDrawState): void {
    // The model's width unit is the rig's thin limb line times the skin's build.
    this.st = { ...st, w: st.w * this.skin.bulk };
    // A broad build is wider, but its outline stays as thin as the rest of the roster's (owner, 12/12/2026).
    this.ow = st.w * Math.min(this.skin.bulk, OUTLINE_BULK_CAP);
    this.lx = -0.55 * st.facing;
    this.ly = -0.83;
  }

  /** Only what a move or a power adds to the body for a while, drawn over a 3D body (TD-411). */
  drawAdded(g: Graphics, under: Graphics, fire: Graphics, s: Skel, st: PremiumDrawState): void {
    this.begin(st);
    const { ink } = this.skin;
    if (ink === 'beast' || ink === 'clone') {
      // Wet ink pools at the feet. A clone also streams and drips; the beast's spines, tail and hide are part of its solid body.
      drawInkPool(under, s, this.inkState(), ink === 'beast' ? 1.6 : 1);
      if (ink === 'clone') {
        drawInkBack(under, s, this.inkState(), false);
        drawInkSurface(g, fire, s, this.inkState(), false);
      }
    }
    if (this.skin.riftSuit) drawRiftAura(fire, s, this.riftState());
    if (st.shout && this.skin.ink !== 'beast') this.shoutMouth(g, fire, s);
    this.powers(g, fire, s);
    if (this.skin.handGlow !== undefined) this.handGlow(fire, s);
  }

  private powers(g: Graphics, fire: Graphics, s: Skel): void {
    if ((this.st.crystalArmour ?? 0) > 0.02) this.crystalArmourOverlay(g, fire, s);
    if ((this.st.fireFists ?? 0) > 0.02) this.fistFlames(g, fire, s);
    if (this.skin.storm) this.stormSparks(g, fire, s);
    const wp = this.st.weapon;
    if (wp?.kind === 'fists') this.crystalFists(g, fire, s, wp.form);
    else if (wp?.kind === 'blades') this.shardBlades(g, fire, s, wp.form);
    else if (wp?.kind === 'longsword') this.crystalLongsword(g, fire, s, wp.form);
    if ((this.st.plating ?? 0) > 0.02) this.platingOverlay(g, fire, s);
  }

  draw(g: Graphics, fire: Graphics, s: Skel, st: PremiumDrawState): void {
    this.begin(st);
    if (this.skin.cheer && st.bodyAt) this.soft.update(st.t, st.bodyAt.x, st.bodyAt.y, st.liftM ?? 0);
    if ((st.batForm ?? 0) > 0.5 && this.skin.cape) {
      this.batShape(g, s);
      return;
    }
    if (this.skin.riftSuit) drawRiftAura(fire, s, this.riftState());
    if (this.skin.halo) this.halo(g, fire, s);
    if (this.skin.backpack) this.backpack(g, fire, s);
    if (this.skin.clockDisc) this.clockDisc(g, fire, s);
    if (this.skin.fragments) this.fragments(g, fire, s, false);
    if (this.skin.cape) this.cape(g, s);
    if (this.skin.deathCloak) this.deathCloakBack(g, s);
    if (this.skin.mageRobe) drawMageCloakBack(g, s, this.mageState(this.skin.mageRobe));
    if (this.skin.wings) this.wings(g, fire, s);
    const creature = this.skin.ink === 'beast' || this.skin.ink === 'clone';
    if (creature) {
      drawInkPool(g, s, this.inkState(), this.skin.ink === 'beast' ? 1.6 : 1);
      drawInkBack(g, s, this.inkState(), this.skin.ink === 'beast');
    }
    if (this.skin.ink === 'beast') drawBeastTail(g, fire, s, this.inkState());
    this.arm(g, fire, s.armBack, true);
    if (this.skin.riftSuit) drawRiftArm(g, fire, s.armBack, true, this.riftState());
    st.shade?.(s.armBack);
    if (s.armBack2) {
      this.arm(g, fire, s.armBack2, true);
      st.shade?.(s.armBack2);
    }
    if (this.skin.gauntlets) this.gauntlet(g, fire, s.armBack, true);
    const coated = this.skin.garment?.hem === 'coat';
    // An open coat wraps the legs: its back tail and lining first (behind both legs), the front panels and belt last.
    if (coated) this.coatBack(g, s);
    this.leg(g, fire, s.legBack, true);
    if (this.skin.riftSuit) drawRiftLeg(g, s.legBack, true, this.riftState());
    st.shade?.(s.legBack);
    if (coated) {
      this.leg(g, fire, s.legFront, false);
      st.shade?.(s.legFront);
      this.torso(g, fire, s);
      st.shade?.('torso');
      this.coatFront(g, s);
    } else if (this.skin.robe) {
      this.leg(g, fire, s.legFront, false);
      st.shade?.(s.legFront);
      this.robeSkirt(g, s);
      this.torso(g, fire, s);
      st.shade?.('torso');
      this.robeBody(g, s);
    } else if (this.skin.garment) {
      // A long garment hangs over both legs, under the torso.
      this.leg(g, fire, s.legFront, false);
      st.shade?.(s.legFront);
      this.garment(g, s);
      this.torso(g, fire, s);
      st.shade?.('torso');
      if (this.skin.deathCloak) this.deathCloakFront(g, fire, s);
      if (this.skin.mageRobe) drawMageRobeFront(g, fire, s, this.mageState(this.skin.mageRobe));
    } else if (this.skin.elder) {
      this.leg(g, fire, s.legFront, false);
      this.torso(g, fire, s);
    } else {
      this.torso(g, fire, s);
      st.shade?.('torso');
      this.leg(g, fire, s.legFront, false);
      if (this.skin.riftSuit) {
        drawRiftLeg(g, s.legFront, false, this.riftState());
        drawRiftJacket(g, s, this.riftState());
      }
      st.shade?.(s.legFront);
      if (this.skin.tassets) this.tassets(g, s);
      if (this.skin.cheer) this.cheerOutfit(g, s);
      if (this.skin.tribal) this.loincloth(g, s);
      if (this.skin.tribal && !this.skin.tribal.junior) this.mantle(g, s);
    }
    const hs = this.skin.head;
    // A heavy build's head is drawn after the arms so a shoulder or fist never hides it.
    const lateHead = this.skin.heavyBuild === true;
    if (!lateHead && (hs === 'crest' || hs === 'brute')) this.head(g, fire, s, hs);
    else if (hs === 'cowl' || hs === 'mask') this.hooded(g, fire, s, hs);
    else if (hs === 'egg') this.egg(g, s);
    else if (hs === 'gasmask') this.gasMask(g, fire, s);
    else {
      if (this.skin.cheer) this.ponytail(g, s, true);
      this.neck(g, s);
      if (this.skin.robe) this.robeCollar(g, s);
      st.drawHead?.();
      if (this.skin.riftSuit) drawRiftHead(g, fire, s, this.riftState());
      if (this.skin.cheer) this.ponytail(g, s, false);
      if (this.skin.helm) this.helm(g, s);
      if (this.skin.hair) this.kelpHair(g, s);
      if (this.skin.psyEye !== undefined) this.psyEye(g, fire, s);
      if (this.skin.crown) this.crown(g, fire, s);
      if (this.skin.tribal) this.headdress(g, s);
      if (this.skin.ink === 'master') drawInkmasterHead(g, s, this.inkState());
      if (this.skin.mageRobe) drawMageHood(g, s, this.mageState(this.skin.mageRobe));
      if (this.skin.elder) drawElderHead(g, s, this.elderState(this.skin.elder));
      if (this.skin.magic === 'magician') drawMagixHead(g, s, this.inkState());
      if (this.skin.ink === 'clone') drawCloneHead(g, fire, s, this.inkState());
      if (this.skin.ink === 'beast') {
        drawBeastMane(g, s, this.inkState());
        drawBeastHead(g, fire, s, this.inkState(), this.st.shout?.k ?? 0);
      }
      if (this.st.shout) this.shoutMouth(g, fire, s);
    }
    if (s.armFront2) {
      this.arm(g, fire, s.armFront2, false);
      st.shade?.(s.armFront2);
    }
    st.beforeNearArm?.();
    this.arm(g, fire, s.armFront, false);
    if (this.skin.riftSuit) drawRiftArm(g, fire, s.armFront, false, this.riftState());
    st.shade?.(s.armFront);
    if (lateHead) this.head(g, fire, s, 'brute');
    if (this.skin.slimed) this.slimeCap(g, s);
    if (this.skin.cape) this.formalDress(g, s);
    if (this.skin.gauntlets) this.gauntlet(g, fire, s.armFront, false);
    if (this.skin.ink === 'beast') {
      drawBeastClaws(g, s.armFront[1], s.armFront[2], 1.1);
      drawBeastClaws(g, s.armBack[1], s.armBack[2], 1.1);
    }
    if (creature) drawInkSurface(g, fire, s, this.inkState(), this.skin.ink === 'beast');
    if (this.skin.dial) this.dial(g, fire, s.armFront);
    if (this.skin.soundGear) this.soundGear(g, fire, s);
    if (this.skin.machineArm) this.machineArm(g, fire, s.armFront);
    if (this.skin.holsters) this.holsters(g, s);
    if (this.skin.glasses) this.glasses(g, s);
    if (this.skin.surgeon) this.surgeonFace(g, s);
    this.powers(g, fire, s);
    if (this.skin.wear) this.weathering(g, s);
    if (this.skin.handGlow !== undefined) this.handGlow(fire, s);
    if (this.skin.fragments) this.fragments(g, fire, s, true);
  }

  /**
   * The marks of a hard life (see `PremiumSkin.wear`): rust patches with a darker rim, dents (a shadow crescent with a lit lip), long scratches,
   * hairline cracks, rusted joints and chipped knuckles. All placed at fixed fractions of the limbs and spine, so they ride the body.
   */
  private weathering(g: Graphics, s: Skel): void {
    const wear = this.skin.wear;
    if (!wear) return;
    const w = this.st.w;
    const mix = (a: Point, b: Point, k: number): Point => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k });
    const dx = s.chest.x - s.pelvis.x;
    const dy = s.chest.y - s.pelvis.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    // A point on the torso: `k` up the spine from the pelvis, `off` sideways in widths.
    const torso = (k: number, off: number): Point => {
      const c = mix(s.pelvis, s.chest, k);
      return { x: c.x + nx * off * w, y: c.y + ny * off * w };
    };
    // Rust is a ragged, stretched blotch (never a circle): a jagged outline whose radii come from a fixed per-patch pattern, so it
    // does not shimmer from frame to frame, with a smaller lighter core and a short streak running downhill.
    let patchNo = 0;
    const patch = (c: Point, rx: number, ry: number, rot: number, alpha = 0.78): void => {
      const n = patchNo++;
      const cos = Math.cos(rot);
      const sin = Math.sin(rot);
      const blot = (scale: number, colour: number, a: number): void => {
        const pts: number[] = [];
        const sides = 9;
        for (let i = 0; i < sides; i++) {
          const ang = (i / sides) * Math.PI * 2;
          const jag = 0.55 + 0.45 * Math.abs((Math.sin(n * 12.9898 + i * 78.233 + 1.7) * 43758.5453) % 1);
          const px = Math.cos(ang) * rx * w * scale * jag * 0.8;
          const py = Math.sin(ang) * ry * w * scale * jag * 0.55;
          pts.push(c.x + px * cos - py * sin, c.y + px * sin + py * cos);
        }
        g.poly(pts).fill({ color: colour, alpha: a });
      };
      blot(1.2, this.c(wear.rustDark), alpha * 0.6);
      blot(0.9, this.c(wear.rust), alpha * 0.85);
      line(
        { x: c.x, y: c.y + ry * w * 0.3 },
        { x: c.x + rx * w * 0.1, y: c.y + ry * w * 1.1 },
        wear.rust,
        0.05,
        alpha * 0.6,
      );
    };
    const line = (p: Point, q: Point, colour: number, width: number, alpha: number): void => {
      g.moveTo(p.x, p.y)
        .lineTo(q.x, q.y)
        .stroke({ width: width * w, color: this.c(colour), alpha, cap: 'round' });
    };
    const dent = (c: Point, r: number, rot: number): void => {
      const a = rot - 1.1;
      const b = rot + 1.1;
      g.moveTo(c.x + Math.cos(a) * r * w, c.y + Math.sin(a) * r * w)
        .arc(c.x, c.y, r * w, a, b)
        .stroke({ width: 0.2 * w, color: this.c(wear.dent), alpha: 0.85, cap: 'round' });
      g.moveTo(c.x + Math.cos(a + Math.PI) * r * w * 0.8, c.y + Math.sin(a + Math.PI) * r * w * 0.8)
        .arc(c.x, c.y, r * w * 0.8, a + Math.PI, b + Math.PI)
        .stroke({ width: 0.09 * w, color: this.c(wear.scratch), alpha: 0.55, cap: 'round' });
    };
    const crack = (from: Point, steps: readonly [number, number][]): void => {
      let p = from;
      for (const [ax, ay] of steps) {
        const q = { x: p.x + ax * w, y: p.y + ay * w };
        line(p, q, wear.dent, 0.07, 0.9);
        p = q;
      }
    };
    // Chest: two rust patches, a dent, three long scratches and a hairline crack from the shoulder.
    patch(torso(0.62, -0.45), 0.5, 0.34, 0.5);
    patch(torso(0.4, 0.5), 0.42, 0.3, -0.4, 0.7);
    patch(torso(0.82, 0.2), 0.3, 0.22, 0.2, 0.6);
    dent(torso(0.55, 0.3), 0.4, -0.6);
    for (let i = 0; i < 3; i++)
      line(torso(0.5 + i * 0.1, -0.7 + i * 0.12), torso(0.76 + i * 0.1, -0.2 + i * 0.12), wear.scratch, 0.045, 0.6);
    crack(torso(0.9, 0.65), [
      [-0.2, 0.3],
      [0.12, 0.22],
      [-0.18, 0.34],
      [0.1, 0.2],
    ]);
    // Belt and waist: rust along the belt line.
    patch(torso(0.16, -0.2), 0.45, 0.16, 0.05, 0.55);
    // The head: a rust streak, a scratch and a crack across the shell.
    const h = s.head;
    const r = this.st.headRadius;
    oval(g, { x: h.x + r * 0.45, y: h.y + r * 0.2 }, 1, 0, r * 0.3, r * 0.18, this.c(wear.rust), 0.7);
    line({ x: h.x - r * 0.5, y: h.y - r * 0.35 }, { x: h.x + r * 0.2, y: h.y - r * 0.05 }, wear.scratch, 0.04, 0.6);
    crack({ x: h.x + r * 0.1, y: h.y - r * 0.8 }, [
      [0.05, 0.28],
      [-0.1, 0.22],
    ]);
    // Arms (near arm strong, far arm fainter): rusted shoulder, a dented and cracked forearm, rusted elbow and chipped knuckles.
    for (const [arm, k] of [
      [s.armFront, 1],
      [s.armBack, 0.7],
    ] as const) {
      const [sh, el, hand] = [arm[0]!, arm[1]!, arm[2]!];
      patch(mix(sh, el, 0.3), 0.36, 0.28, 0.8, 0.75 * k);
      patch(el, 0.22, 0.22, 0, 0.7 * k);
      patch(mix(el, hand, 0.72), 0.36, 0.26, 0.2, 0.8 * k);
      dent(mix(el, hand, 0.4), 0.26, 1.2);
      line(mix(el, hand, 0.15), mix(el, hand, 0.85), wear.scratch, 0.04, 0.55 * k);
      crack(mix(el, hand, 0.55), [
        [0.1, 0.2],
        [-0.12, 0.18],
      ]);
      for (let i = 0; i < 3; i++)
        oval(
          g,
          { x: hand.x + (i - 1) * w * 0.16, y: hand.y - w * 0.1 },
          1,
          0,
          w * 0.06,
          w * 0.05,
          this.c(wear.scratch),
          0.8 * k,
        );
    }
    // Legs: rusted knees (ball joints) and shins, a scratch down each.
    for (const [leg, k] of [
      [s.legFront, 1],
      [s.legBack, 0.7],
    ] as const) {
      const [hip, knee, ankle] = [leg[0]!, leg[1]!, leg[2]!];
      patch(mix(hip, knee, 0.5), 0.34, 0.26, 1.3, 0.65 * k);
      patch(knee, 0.26, 0.26, 0, 0.75 * k);
      patch(mix(knee, ankle, 0.55), 0.3, 0.22, 1.4, 0.7 * k);
      line(mix(knee, ankle, 0.2), mix(knee, ankle, 0.8), wear.scratch, 0.04, 0.5 * k);
    }
  }

  private riftState(): RiftPartsState {
    const { t, w, headRadius, riftCharge = 0, riftRipple = 0, riftShowcase = null } = this.st;
    return {
      t,
      w,
      headRadius,
      charge: riftCharge,
      ripple: riftRipple,
      showcase: riftShowcase,
      c: (colour) => this.c(colour),
    };
  }

  private inkState(): { t: number; w: number; headRadius: number; facing: 1 | -1 } {
    return { t: this.st.t, w: this.st.w, headRadius: this.st.headRadius, facing: this.st.facing };
  }

  /** The ring behind the shoulders: two turning rings with tick marks and a core glow, always facing us. */
  private halo(g: Graphics, fire: Graphics, s: Skel): void {
    const h = this.skin.halo;
    if (!h) return;
    const { t, w } = this.st;
    const cx = s.chest.x - 0.1;
    const cy = s.chest.y - 0.08;
    const r = 0.48;
    fire.circle(cx, cy, r * 1.15).fill({ color: h.glow, alpha: 0.12 });
    g.circle(cx, cy, r).stroke({ width: w * 0.2, color: this.c(h.ring), alpha: 0.9 });
    g.circle(cx, cy, r * 0.82).stroke({ width: w * 0.12, color: this.c(h.glow), alpha: 0.8 });
    fire.circle(cx, cy, r).stroke({ width: w * 0.35, color: h.glow, alpha: 0.3 });
    // Tick marks turning on the outer ring, and three segments turning the other way on the inner one.
    for (let i = 0; i < 12; i++) {
      const a = t * 0.5 + (i * Math.PI) / 6;
      g.moveTo(cx + Math.cos(a) * r * 0.92, cy + Math.sin(a) * r * 0.92)
        .lineTo(cx + Math.cos(a) * r * 1.08, cy + Math.sin(a) * r * 1.08)
        .stroke({ width: w * 0.1, color: this.c(h.ring), alpha: 0.9 });
    }
    for (let i = 0; i < 3; i++) {
      const a = -t * 0.8 + (i * Math.PI * 2) / 3;
      const pts: number[] = [];
      for (let k = 0; k <= 6; k++)
        pts.push(cx + Math.cos(a + k * 0.12) * r * 0.62, cy + Math.sin(a + k * 0.12) * r * 0.62);
      g.poly(pts, false).stroke({ width: w * 0.16, color: this.c(h.glow), alpha: 0.9 });
    }
  }

  /** The clock face behind him: a bronze rim with twelve marks, an hour and a minute hand turning slowly, a quick second hand. */
  private clockDisc(g: Graphics, fire: Graphics, s: Skel): void {
    const cd = this.skin.clockDisc;
    if (!cd) return;
    const { t, w } = this.st;
    const cx = s.chest.x - 0.14;
    const cy = s.chest.y - 0.05;
    const r = 0.46;
    fire.circle(cx, cy, r * 1.15).fill({ color: cd.cyan, alpha: 0.1 });
    g.circle(cx, cy, r + this.ow * 0.15).fill(this.c(this.P.outline));
    g.circle(cx, cy, r).fill({ color: this.c(cd.bronze), alpha: 0.28 });
    g.circle(cx, cy, r).stroke({ width: w * 0.2, color: this.c(cd.bronze), alpha: 0.9 });
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6;
      const r0 = r * (i % 3 === 0 ? 0.74 : 0.84);
      g.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0)
        .lineTo(cx + Math.cos(a) * r * 0.96, cy + Math.sin(a) * r * 0.96)
        .stroke({ width: w * (i % 3 === 0 ? 0.16 : 0.1), color: this.c(cd.bronze), alpha: 0.9 });
    }
    const hand = (a: number, len: number, wd: number, colour: number) =>
      g
        .moveTo(cx, cy)
        .lineTo(cx + Math.cos(a - Math.PI / 2) * r * len, cy + Math.sin(a - Math.PI / 2) * r * len)
        .stroke({ width: w * wd, color: colour, alpha: 0.95, cap: 'round' });
    hand(t * 0.05, 0.5, 0.17, this.c(cd.bronze));
    hand(t * 0.6, 0.72, 0.12, this.c(cd.bronze));
    hand(Math.round(t * 1) * 0.6, 0.8, 0.07, cd.cyan);
    g.circle(cx, cy, w * 0.2).fill(cd.cyan);
  }

  /** The temporal device: a dial on the forearm, bronze rim, cyan hands, a crystal that pulses. */
  private dial(g: Graphics, fire: Graphics, pts: readonly Point[]): void {
    const d = this.skin.dial;
    if (!d) return;
    const [, el, hand] = pts as [Point, Point, Point];
    const { w, t } = this.st;
    const c = lerp(el, hand, 0.5);
    const r = w * 1.15;
    const out = this.c(this.P.outline);
    g.circle(c.x, c.y, r + w * 0.2).fill(out);
    g.circle(c.x, c.y, r).fill(this.c(d.bronze));
    g.circle(c.x, c.y, r * 0.78).fill(0x0c1a1f);
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6;
      g.moveTo(c.x + Math.cos(a) * r * 0.62, c.y + Math.sin(a) * r * 0.62)
        .lineTo(c.x + Math.cos(a) * r * 0.74, c.y + Math.sin(a) * r * 0.74)
        .stroke({ width: w * 0.06, color: d.cyan, alpha: 0.8 });
    }
    const a1 = t * 0.9;
    const a2 = Math.round(t * 2) * 0.5;
    g.moveTo(c.x, c.y)
      .lineTo(c.x + Math.cos(a1) * r * 0.62, c.y + Math.sin(a1) * r * 0.62)
      .stroke({ width: w * 0.1, color: d.cyan, cap: 'round' });
    g.moveTo(c.x, c.y)
      .lineTo(c.x + Math.cos(a2) * r * 0.4, c.y + Math.sin(a2) * r * 0.4)
      .stroke({ width: w * 0.1, color: this.c(d.bronze), cap: 'round' });
    g.circle(c.x, c.y, w * 0.13).fill(0xf0fdff);
    fire.circle(c.x, c.y, r * (1.3 + 0.3 * Math.sin(t * 4))).fill({ color: d.cyan, alpha: 0.2 });
  }

  /** A resonance device on the forearm: a dark steel ring round the arm, a cyan core pulsing, and wave rings spreading off it. */
  private gauntlet(g: Graphics, fire: Graphics, pts: readonly Point[], far: boolean): void {
    const gt = this.skin.gauntlets;
    if (!gt) return;
    const [, el, hand] = pts as [Point, Point, Point];
    const { w, t } = this.st;
    const out = this.c(this.P.outline);
    const c = lerp(el, hand, 0.52);
    const r = w * 0.95;
    const pulse = 0.5 + 0.5 * Math.sin(t * 6 + (far ? 1.2 : 0));
    g.circle(c.x, c.y, r + w * 0.2).fill(out);
    g.circle(c.x, c.y, r).fill(this.c(gt.steel));
    g.circle(c.x, c.y, r * 0.66).fill(out);
    g.circle(c.x, c.y, r * 0.5).fill({ color: gt.ring, alpha: 0.5 + 0.5 * pulse });
    fire.circle(c.x, c.y, r * (1.4 + 0.5 * pulse)).fill({ color: gt.ring, alpha: far ? 0.1 : 0.16 });
    fire
      .circle(c.x, c.y, r * (1.5 + 0.9 * ((t * 1.6) % 1)))
      .stroke({ width: w * 0.12, color: gt.ring, alpha: 0.5 * (1 - ((t * 1.6) % 1)) });
  }

  /** Geometric sound gear: hexagonal emitter plates on the shoulders and cyan wave arcs across the chest. */
  private soundGear(g: Graphics, fire: Graphics, s: Skel): void {
    const sg = this.skin.soundGear;
    if (!sg) return;
    const { w, t } = this.st;
    const out = this.c(this.P.outline);
    const hex = (x: number, y: number, r: number, colour: number) =>
      g
        .poly(
          Array.from({ length: 6 }, (_, n) => [
            x + Math.cos((n * Math.PI) / 3) * r,
            y + Math.sin((n * Math.PI) / 3) * r,
          ]).flat(),
        )
        .fill(colour);
    for (const sh of [s.armFront[0]!, s.armBack[0]!]) {
      hex(sh.x, sh.y - w * 0.3, w * 0.95, out);
      hex(sh.x, sh.y - w * 0.3, w * 0.75, this.c(sg.plate));
      hex(sh.x, sh.y - w * 0.3, w * 0.35, sg.glow);
    }
    const cx = s.chest.x + 0.02;
    const cy = s.chest.y + 0.03;
    for (let i = 0; i < 3; i++) {
      const ph = (t * 1.2 + i / 3) % 1;
      arcPath(fire, cx, cy, 0.05 + ph * 0.16, -0.9, 0.9).stroke({
        width: w * 0.1,
        color: sg.glow,
        alpha: 0.7 * (1 - ph),
      });
    }
  }

  /** An open mouth on the face side of the head: a wide dark oval for a roar, a small tight one for a screech, with rings of sound leaving it. */
  private shoutMouth(g: Graphics, fire: Graphics, s: Skel): void {
    const sh = this.st.shout;
    if (!sh) return;
    const { headRadius: r, w, t } = this.st;
    const open = sh.k * (0.7 + 0.3 * Math.sin(t * (sh.kind === 'scream' ? 22 : 40)));
    const mx = s.head.x + r * 0.62;
    const my = s.head.y + r * 0.34;
    const wide = sh.kind === 'scream' ? 0.5 : 0.22;
    const tall = sh.kind === 'scream' ? 0.62 : 0.3;
    g.ellipse(mx, my, r * wide * (0.6 + open * 0.4), r * tall * (0.4 + open * 0.6)).fill(0x04080a);
    g.ellipse(mx, my, r * wide * (0.6 + open * 0.4), r * tall * (0.4 + open * 0.6)).stroke({
      width: w * 0.1,
      color: this.c(this.P.rim),
      alpha: 0.9,
    });
    for (let i = 0; i < 2; i++) {
      const ph = (t * (sh.kind === 'scream' ? 2.2 : 3.4) + i * 0.5) % 1;
      arcPath(fire, mx, my, r * (0.5 + ph * 1.4), -0.7, 0.7).stroke({
        width: w * 0.12,
        color: this.P.glow ?? 0x19c4e0,
        alpha: sh.k * 0.7 * (1 - ph),
      });
    }
  }

  /** One faceted crystal piece: a translucent purple-blue body, a lit facet, a dark edge and a pale inner highlight. */
  private crystal(g: Graphics, fire: Graphics, pts: readonly Point[], body: number, glow: number, alpha = 0.82): void {
    const flat = pts.flatMap((p) => [p.x, p.y]);
    const { w } = this.st;
    g.poly(flat).fill({ color: body, alpha });
    // The lit facet: the first half of the points, lighter.
    const half = pts.slice(0, Math.max(3, Math.ceil(pts.length / 2)));
    const c = pts.reduce((a, p) => ({ x: a.x + p.x / pts.length, y: a.y + p.y / pts.length }), { x: 0, y: 0 });
    g.poly([c.x, c.y, ...half.flatMap((p) => [p.x, p.y])]).fill({ color: 0xe9e2ff, alpha: 0.28 });
    g.poly(flat).stroke({ width: w * 0.12, color: 0x1b1450, alpha: 0.95, join: 'round' });
    fire.poly(flat).fill({ color: glow, alpha: 0.12 });
  }

  /**
   * A crystal blade grown from `at` along `ang`: `len` long when full, `wid` wide. A dark silhouette, a lit face and a shaded face
   * meeting on a pale spine, small barbs along the edges, a bright inner seam, and a glowing tip while it is still growing.
   */
  private crystalBlade(
    g: Graphics,
    fire: Graphics,
    at: Point,
    ang: number,
    len: number,
    wid: number,
    form: number,
    /** Lay the blade as part of this solid thing instead of a blade of its own. */
    part?: PropMesh,
  ): void {
    const L = len * form;
    if (L < 0.03) return;
    const solid = part ?? this.st.solid?.('crystal-blade');
    const { w, t } = this.st;
    const ux = Math.cos(ang);
    const uy = Math.sin(ang);
    const q = (a: number, b: number): Point => ({ x: at.x + ux * a - uy * b, y: at.y + uy * a + ux * b });
    const flat = (pts: Point[]) => pts.flatMap((p) => [p.x, p.y]);
    const growing = (): void => {
      // The growing tip glows while the blade is still forming.
      if (form < 0.98)
        fire
          .circle(q(L, 0).x, q(L, 0).y, wid * (0.7 + (1 - form)))
          .fill({ color: 0x9fd8ff, alpha: 0.5 * (1 - form) + 0.1 });
    };
    if (solid) {
      solid.lay({ ...at, angle: ang, long: L, wide: wid, roll: HELD_ROLL_RAD });
      growing();
      return;
    }
    const outline = [
      q(0, -wid * 0.5),
      q(L * 0.12, -wid * 0.66),
      q(L * 0.55, -wid * 0.5),
      q(L * 0.9, -wid * 0.16),
      q(L, 0),
      q(L * 0.9, wid * 0.16),
      q(L * 0.55, wid * 0.5),
      q(L * 0.12, wid * 0.66),
      q(0, wid * 0.5),
    ];
    g.poly(flat(outline)).fill({ color: 0x120d38, alpha: 0.95 });
    const spine = [q(0.01, 0), q(L * 0.12, 0), q(L * 0.55, 0), q(L * 0.9, 0), q(L, 0)];
    // The lit face (upper) and the shaded face (lower).
    g.poly(
      flat([
        q(0.01, -wid * 0.44),
        q(L * 0.12, -wid * 0.6),
        q(L * 0.55, -wid * 0.45),
        q(L * 0.9, -wid * 0.13),
        q(L * 0.98, 0),
        ...spine.slice().reverse(),
      ]),
    ).fill({ color: 0x9f8cff, alpha: 0.95 });
    g.poly(
      flat([
        q(0.01, wid * 0.44),
        q(L * 0.12, wid * 0.6),
        q(L * 0.55, wid * 0.45),
        q(L * 0.9, wid * 0.13),
        q(L * 0.98, 0),
        ...spine.slice().reverse(),
      ]),
    ).fill({ color: 0x4338c9, alpha: 0.95 });
    // A paler band down the lit face and a blue glow in the shade, so it reads as a thick, translucent crystal.
    g.poly(
      flat([
        q(L * 0.1, -wid * 0.3),
        q(L * 0.6, -wid * 0.28),
        q(L * 0.88, -wid * 0.08),
        q(L * 0.6, -wid * 0.06),
        q(L * 0.1, -wid * 0.08),
      ]),
    ).fill({ color: 0xe9e2ff, alpha: 0.4 });
    g.moveTo(spine[0]!.x, spine[0]!.y)
      .lineTo(q(L * 0.97, 0).x, q(L * 0.97, 0).y)
      .stroke({ width: w * 0.09, color: 0xe9e2ff, alpha: 0.85 });
    g.poly(flat(outline)).stroke({ width: w * 0.1, color: 0x120d38, alpha: 0.9, join: 'round' });
    // Barbs: small crystal teeth along both edges, longer toward the base.
    for (const [a, side] of [
      [0.3, -1],
      [0.5, 1],
      [0.7, -1],
    ] as const) {
      const base = q(L * a, side * wid * 0.45);
      const tip = q(L * (a + 0.07), side * wid * (0.45 + 0.34 * (1 - a)));
      const back = q(L * (a - 0.05), side * wid * 0.4);
      g.poly([base.x, base.y, tip.x, tip.y, back.x, back.y]).fill({ color: 0xb9b0ff, alpha: 0.9 * form });
    }
    fire.poly(flat(outline)).fill({ color: 0x4aa8ff, alpha: 0.14 + 0.05 * Math.sin(t * 4) });
    growing();
  }

  /** The direction a forearm points, radians. */
  private armAngle(pts: readonly Point[]): number {
    const [, el, hand] = pts as [Point, Point, Point];
    return Math.atan2(hand.y - el.y, hand.x - el.x);
  }

  /**
   * Crystal fists (Crystal Arsenal): each fist wears a faceted crystal knuckle plate with four sharp spikes pointing out past
   * the knuckles along its forearm. They grow in over the first moments and hold while they last.
   */
  private crystalFists(g: Graphics, fire: Graphics, s: Skel, form: number): void {
    const hands: [Point, number][] = [
      [s.armFront[2]!, this.armAngle(s.armFront)],
      [s.armBack[2]!, this.armAngle(s.armBack)],
    ];
    for (const [hand, ang] of hands) {
      const solid = this.st.solid?.('crystal-knuckles');
      if (solid) {
        layAt(solid, hand, ang, form);
        continue;
      }
      const ux = Math.cos(ang);
      const uy = Math.sin(ang);
      const nx = -uy;
      const ny = ux;
      const q = (a: number, b: number): Point => ({
        x: hand.x + ux * a * form + nx * b * form,
        y: hand.y + uy * a * form + ny * b * form,
      });
      // The knuckle plate: a dark edge, a violet body and a lit upper facet.
      this.crystal(
        g,
        fire,
        [q(-0.06, -0.14), q(0.06, -0.16), q(0.12, -0.08), q(0.13, 0.07), q(0.06, 0.15), q(-0.06, 0.13)],
        0x6f64ff,
        0x4aa8ff,
        0.95,
      );
      this.crystal(g, fire, [q(0.02, -0.15), q(0.12, -0.08), q(0.1, -0.01)], 0xb9b0ff, 0xe9e2ff, 0.9);
      // Four sharp knuckle spikes, longest in the middle.
      for (const [b, len] of [
        [-0.12, 0.34],
        [-0.04, 0.42],
        [0.04, 0.42],
        [0.12, 0.34],
      ] as const) {
        this.crystal(g, fire, [q(0.08, b - 0.03), q(0.08 + len, b * 0.3), q(0.08, b + 0.03)], 0x9f8cff, 0x4aa8ff, 0.95);
      }
    }
  }

  /**
   * Shard Blade (PR1-PR3): a crystal sword grows from each hand along the forearm. On the fifth hit the front sword fuses into a long
   * crystal piercing punch, and on the heavy both swords merge into one massive crystal hammer (head at the far end of the shaft).
   */
  private shardBlades(g: Graphics, fire: Graphics, s: Skel, form: number): void {
    const strike = this.st.weaponStrike;
    const front = s.armFront[2]!;
    const back = s.armBack[2]!;
    const fa = this.armAngle(s.armFront);
    const ba = this.armAngle(s.armBack);
    if (strike?.kind === 'hammer') {
      // The shaft grows from the front hand, the head swells at its end as the blow comes down.
      const grow = Math.min(1, 0.4 + strike.k * 1.6);
      this.crystalBlade(g, fire, front, fa, 1.25 * grow, 0.16, form);
      const L = 1.25 * grow * form;
      const ux = Math.cos(fa);
      const uy = Math.sin(fa);
      const hx = front.x + ux * L;
      const hy = front.y + uy * L;
      const q = (a: number, b: number): Point => ({ x: hx + ux * a - uy * b, y: hy + uy * a + ux * b });
      const sz = form * grow;
      const head = this.st.solid?.('crystal-hammer');
      if (head) {
        layAt(head, { x: hx, y: hy }, fa, sz);
        this.crystalBlade(g, fire, back, ba, 0.45, 0.12, form * 0.6);
        return;
      }
      this.crystal(
        g,
        fire,
        [
          q(-0.1 * sz, -0.42 * sz),
          q(0.5 * sz, -0.34 * sz),
          q(0.62 * sz, 0),
          q(0.5 * sz, 0.34 * sz),
          q(-0.1 * sz, 0.42 * sz),
        ],
        0x6f64ff,
        0x4aa8ff,
        0.96,
      );
      this.crystal(
        g,
        fire,
        [q(0, -0.4 * sz), q(0.5 * sz, -0.32 * sz), q(0.48 * sz, -0.05 * sz), q(0, -0.1 * sz)],
        0xb9b0ff,
        0xe9e2ff,
        0.92,
      );
      this.crystalBlade(g, fire, back, ba, 0.45, 0.12, form * 0.6);
      return;
    }
    if (strike?.kind === 'finale') {
      // The forearm turns into a long, narrow crystal that pierces forward; the back sword stays.
      this.crystalBlade(g, fire, front, fa, 1.5, 0.13, Math.min(1, 0.5 + strike.k * 1.2) * form);
      this.crystalBlade(g, fire, back, ba, 0.9, 0.18, form);
      return;
    }
    this.crystalBlade(g, fire, back, ba, 0.9, 0.18, form);
    this.crystalBlade(g, fire, front, fa, 0.95, 0.18, form);
  }

  /**
   * Crystal Longsword (Sovereign): one long two-handed crystal blade gripped in both fists. The blade runs from the front hand along the
   * average line of the two forearms (both hands are always on the same hilt, so it follows every swing, spin and sweep), with a crossguard
   * over the front hand and a pommel behind the back hand. Longer, broader and darker at the edge than a dual sword, so it reads as the heavier weapon.
   */
  private crystalLongsword(g: Graphics, fire: Graphics, s: Skel, form: number): void {
    const front = s.armFront[2]!;
    const back = s.armBack[2]!;
    const fa = this.armAngle(s.armFront);
    const ba = this.armAngle(s.armBack);
    // Circular mean of the two forearm directions.
    const ang = Math.atan2(Math.sin(fa) + Math.sin(ba), Math.cos(fa) + Math.cos(ba));
    const ux = Math.cos(ang);
    const uy = Math.sin(ang);
    const { w } = this.st;
    const k = Math.max(0, Math.min(1, form));
    // The hilt: from the pommel behind the back hand to the guard at the front hand.
    const pommel = { x: back.x - ux * 0.16 * k, y: back.y - uy * 0.16 * k };
    const solid = this.st.solid?.('crystal-longsword');
    if (solid && k > 0.02) {
      const guard = { x: front.x + ux * 0.07 * k, y: front.y + uy * 0.07 * k };
      const hilt = Math.hypot(guard.x - pommel.x, guard.y - pommel.y);
      solid
        .lay({ ...pommel, angle: angleOf(pommel, guard), long: hilt, roll: HELD_ROLL_RAD }, 1)
        .lay({ ...guard, angle: ang, long: k, wide: k, roll: HELD_ROLL_RAD }, 2);
      this.crystalBlade(g, fire, guard, ang, 1.7, 0.27, k, solid);
      return;
    }
    g.moveTo(pommel.x, pommel.y)
      .lineTo(front.x, front.y)
      .stroke({ width: w * 0.2, color: 0x3a2fa8, alpha: 0.95, cap: 'round' });
    g.circle(pommel.x, pommel.y, w * 0.34 * k).fill({ color: 0x6f64ff, alpha: 0.95 });
    g.circle(pommel.x, pommel.y, w * 0.34 * k).stroke({ width: w * 0.08, color: 0x120d38, alpha: 0.9 });
    // The crossguard: a short crystal bar across the blade just past the front hand.
    const gx = front.x + ux * 0.07 * k;
    const gy = front.y + uy * 0.07 * k;
    g.moveTo(gx - -uy * 0.2 * k, gy - ux * 0.2 * k)
      .lineTo(gx + -uy * 0.2 * k, gy + ux * 0.2 * k)
      .stroke({ width: w * 0.3, color: 0x120d38, alpha: 0.95, cap: 'round' });
    g.moveTo(gx - -uy * 0.17 * k, gy - ux * 0.17 * k)
      .lineTo(gx + -uy * 0.17 * k, gy + ux * 0.17 * k)
      .stroke({ width: w * 0.16, color: 0xb9b0ff, alpha: 0.95, cap: 'round' });
    this.crystalBlade(g, fire, { x: gx, y: gy }, ang, 1.7, 0.27, k);
    g.circle(front.x, front.y, w * 0.55).fill({ color: 0x4338c9, alpha: 0.95 });
    g.circle(back.x, back.y, w * 0.55).fill({ color: 0x4338c9, alpha: 0.95 });
  }

  /**
   * The Crystal Sovereign suit (owner 22/11/2026): one fitted set of polished crystal armour. A chest plate with banded lames and
   * a glowing core seam, shoulder guards joined to it, sculpted forearm guards, thigh, knee and shin armour with boots, and a
   * crystal helm; all built from the body's own joints so it moves with every animation. `k` builds it in stages: a gathering
   * glow, the plates sliding in from outside, then the seams lighting with a burst.
   */
  private crystalArmourOverlay(g: Graphics, fire: Graphics, s: Skel): void {
    const k = Math.min(1, this.st.crystalArmour ?? 0);
    const { w, t, headRadius: hr } = this.st;
    const stage = (a: number, b: number) => Math.max(0, Math.min(1, (k - a) / (b - a)));
    const plates = stage(0.25, 0.7);
    const seams = stage(0.65, 1);
    const flat = (pts: Point[]) => pts.flatMap((p) => [p.x, p.y]);
    const OUT = 0x120d38;
    const BODY = 0x6f64ff;
    const LIT = 0xb9b0ff;
    const DARK = 0x3a2fa8;
    const GLOW = 0x4aa8ff;
    const c = lerp(s.chest, s.pelvis, 0.5);
    // Plates slide in from outside as they form.
    const away = (p: Point, d = 0.5): Point => ({
      x: p.x + (p.x - c.x) * (1 - plates) * d,
      y: p.y + (p.y - c.y) * (1 - plates) * d,
    });
    const alpha = Math.min(1, 0.15 + plates * 1.1);
    // One plated piece: a dark edge, a body, and a lit upper facet.
    const plate = (pts: Point[], tone: number = BODY): void => {
      const a = pts.map((p) => away(p));
      g.poly(flat(a)).fill({ color: OUT, alpha });
      const inner = a.map((p) => ({ x: p.x + (c.x - p.x) * 0.06, y: p.y + (c.y - p.y) * 0.06 }));
      g.poly(flat(inner)).fill({ color: tone, alpha: alpha * 0.95 });
      const half = inner.slice(0, Math.max(3, Math.ceil(inner.length / 2)));
      g.poly(flat(half)).fill({ color: LIT, alpha: alpha * 0.32 });
      g.poly(flat(a)).stroke({ width: w * 0.1, color: OUT, alpha, join: 'round' });
      if (seams > 0) g.poly(flat(inner)).stroke({ width: w * 0.04, color: GLOW, alpha: 0.7 * seams, join: 'round' });
    };
    // A band of crystal armour along a limb segment: a sleeve with a glowing edge.
    const band = (a: Point, b: Point, ra: number, rb: number, tone: number = BODY): void => {
      const pa = away(a);
      const pb = away(b);
      sleeveQuad(g, pa, pb, ra * 1.12, rb * 1.12, OUT, alpha);
      sleeveQuad(g, pa, pb, ra, rb, tone, alpha * 0.95);
      const f = frame(pa, pb);
      sleeveQuad(g, pa, pb, ra * 0.35, rb * 0.35, LIT, alpha * 0.4);
      if (seams > 0) {
        g.moveTo(pa.x + f.nx * ra, pa.y + f.ny * ra)
          .lineTo(pb.x + f.nx * rb, pb.y + f.ny * rb)
          .stroke({ width: w * 0.05, color: GLOW, alpha: 0.75 * seams });
      }
    };
    // A gathering glow while it is still forming.
    if (plates < 1)
      fire.ellipse(c.x, c.y, 0.5, 0.85).fill({ color: GLOW, alpha: 0.28 * (1 - plates) * Math.min(1, k * 4) });
    const arm = (pts: readonly Point[]): void => {
      const [sh, el, hand] = pts as [Point, Point, Point];
      band(lerp(sh, el, 0.1), lerp(sh, el, 0.9), w * 0.85, w * 0.8, DARK);
      plate([
        { x: el.x - w * 0.9, y: el.y - w * 0.6 },
        { x: el.x + w * 0.9, y: el.y - w * 0.6 },
        { x: el.x + w * 0.8, y: el.y + w * 0.8 },
        { x: el.x - w * 0.8, y: el.y + w * 0.8 },
      ]);
      band(lerp(el, hand, 0.08), lerp(el, hand, 0.95), w * 1.15, w * 0.9);
    };
    const leg = (pts: readonly Point[]): void => {
      const [hip, knee, foot] = pts as [Point, Point, Point];
      band(lerp(hip, knee, 0.05), lerp(hip, knee, 0.95), w * 1.25, w * 1.05);
      plate(
        [
          { x: knee.x - w * 1.1, y: knee.y - w * 0.7 },
          { x: knee.x + w * 1.15, y: knee.y - w * 0.4 },
          { x: knee.x + w * 0.9, y: knee.y + w * 0.9 },
          { x: knee.x - w * 0.9, y: knee.y + w * 0.8 },
        ],
        LIT,
      );
      band(lerp(knee, foot, 0.05), lerp(knee, foot, 0.92), w * 1.05, w * 0.9, DARK);
      // The boot: a sloped plate over the foot, toe forward.
      plate([
        { x: foot.x - w * 0.9, y: foot.y - w * 1.4 },
        { x: foot.x + w * 0.8, y: foot.y - w * 1.3 },
        { x: foot.x + w * 2.3, y: foot.y + w * 0.4 },
        { x: foot.x - w * 0.9, y: foot.y + w * 0.5 },
      ]);
    };
    leg(s.legBack);
    arm(s.armBack);
    // The chest plate: shoulders to waist in banded lames, with a glowing core seam and a gem at the sternum.
    const shF = s.armFront[0]!;
    const shB = s.armBack[0]!;
    const waist = { x: s.pelvis.x, y: s.pelvis.y - 0.04 };
    const half = Math.max(w * 1.7, Math.hypot(shF.x - shB.x, shF.y - shB.y) * 0.62);
    const topL = { x: s.chest.x - half * 0.95, y: s.chest.y - w * 0.4 };
    const topR = { x: s.chest.x + half * 0.95, y: s.chest.y - w * 0.4 };
    plate([
      topL,
      topR,
      { x: waist.x + half * 0.7, y: waist.y - 0.18 },
      { x: waist.x + half * 0.5, y: waist.y },
      { x: waist.x - half * 0.5, y: waist.y },
      { x: waist.x - half * 0.7, y: waist.y - 0.18 },
    ]);
    for (const u of [0.38, 0.68]) {
      const y = s.chest.y + (waist.y - s.chest.y) * u;
      const x = s.chest.x + (waist.x - s.chest.x) * u;
      const hw = half * (0.95 - 0.35 * u);
      g.moveTo(x - hw, y)
        .lineTo(x + hw, y)
        .stroke({ width: w * 0.08, color: OUT, alpha });
      if (seams > 0)
        g.moveTo(x - hw, y + w * 0.06)
          .lineTo(x + hw, y + w * 0.06)
          .stroke({ width: w * 0.035, color: GLOW, alpha: 0.6 * seams });
    }
    if (seams > 0) {
      g.moveTo(s.chest.x, s.chest.y - w * 0.2)
        .lineTo(waist.x, waist.y)
        .stroke({ width: w * 0.07, color: GLOW, alpha: 0.85 * seams });
      const gem = { x: s.chest.x, y: s.chest.y + (waist.y - s.chest.y) * 0.22 };
      g.poly(
        flat([
          { x: gem.x, y: gem.y - w * 0.8 },
          { x: gem.x + w * 0.6, y: gem.y },
          { x: gem.x, y: gem.y + w * 0.8 },
          { x: gem.x - w * 0.6, y: gem.y },
        ]),
      ).fill({ color: 0xe9e2ff, alpha: seams });
      fire.circle(gem.x, gem.y, w * (1.6 + 0.4 * Math.sin(t * 5))).fill({ color: GLOW, alpha: 0.3 * seams });
    }
    // A fauld (waist skirt) of two plates over the hips, joining chest and legs into one suit.
    plate(
      [
        { x: waist.x - half * 0.55, y: waist.y - 0.02 },
        { x: waist.x + half * 0.55, y: waist.y - 0.02 },
        { x: waist.x + half * 0.7, y: waist.y + w * 1.5 },
        { x: waist.x, y: waist.y + w * 2.2 },
        { x: waist.x - half * 0.7, y: waist.y + w * 1.5 },
      ],
      DARK,
    );
    leg(s.legFront);
    // Pauldrons: layered shoulder guards sitting on the cuirass edge, each with a ridge.
    for (const sh of [shB, shF]) {
      plate(
        [
          { x: sh.x - w * 1.5, y: sh.y - w * 0.4 },
          { x: sh.x - w * 0.4, y: sh.y - w * 1.7 },
          { x: sh.x + w * 1.3, y: sh.y - w * 1.3 },
          { x: sh.x + w * 1.7, y: sh.y + w * 0.5 },
          { x: sh.x, y: sh.y + w * 0.9 },
        ],
        LIT,
      );
      plate([
        { x: sh.x - w * 1.3, y: sh.y + w * 0.4 },
        { x: sh.x + w * 1.5, y: sh.y + w * 0.5 },
        { x: sh.x + w * 1.1, y: sh.y + w * 1.7 },
        { x: sh.x - w * 0.9, y: sh.y + w * 1.5 },
      ]);
    }
    arm(s.armFront);
    // The helm: a dome over the head with a brow ridge, a neck guard and a crest fin; the face stays open to the eyes.
    if (plates > 0.4) {
      const hd = s.head;
      const r = hr;
      plate(
        [
          { x: hd.x - r * 1.08, y: hd.y + r * 0.1 },
          { x: hd.x - r * 0.85, y: hd.y - r * 0.8 },
          { x: hd.x, y: hd.y - r * 1.2 },
          { x: hd.x + r * 0.85, y: hd.y - r * 0.8 },
          { x: hd.x + r * 1.08, y: hd.y - r * 0.1 },
          { x: hd.x + r * 0.4, y: hd.y - r * 0.32 },
          { x: hd.x - r * 0.4, y: hd.y - r * 0.28 },
        ],
        BODY,
      );
      plate(
        [
          { x: hd.x - r * 1.05, y: hd.y + r * 0.05 },
          { x: hd.x - r * 0.5, y: hd.y + r * 0.3 },
          { x: hd.x - r * 0.7, y: hd.y + r * 1.05 },
          { x: hd.x - r * 1.2, y: hd.y + r * 0.7 },
        ],
        DARK,
      );
      plate(
        [
          { x: hd.x - r * 0.18, y: hd.y - r * 1.15 },
          { x: hd.x + r * 0.12, y: hd.y - r * 1.85 },
          { x: hd.x + r * 0.5, y: hd.y - r * 1.1 },
        ],
        LIT,
      );
    }
    // The burst as it completes: a ring of light through the whole suit.
    if (k > 0.6 && k < 0.95) {
      const b = (k - 0.6) / 0.35;
      fire.circle(c.x, c.y, 0.3 + b * 1.4).stroke({ width: 0.12 * (1 - b), color: 0xe9e2ff, alpha: 0.8 * (1 - b) });
    }
  }

  /**
   * Berserker Awakening: a flame round each of the four fists: a hot white-yellow core, an orange body licking upward and leaning back from the way
   * the hand is moving, a red outer lick, and a few embers that rise off it. Grows from nothing as the fire takes hold.
   */
  /** Gunsmith's holsters: a leather pouch at each hip with a pistol grip sticking out. */
  private holsters(g: Graphics, s: Skel): void {
    const h = this.skin.holsters;
    if (!h) return;
    const { w } = this.st;
    const ink = this.c(this.P.outline);
    // A neat, small holster on each hip (owner, 26/11/2026): a tapered leather pouch tipped slightly back, a belt loop, a stitched seam,
    // and a small pistol grip with its hammer showing at the top.
    for (const k of [-1, 1]) {
      const x = s.pelvis.x + k * w * 0.9 * 0.45;
      const y = s.pelvis.y + 0.04;
      const tilt = -0.18;
      const P = (dx: number, dy: number) => [
        x + dx * Math.cos(tilt) - dy * Math.sin(tilt),
        y + dx * Math.sin(tilt) + dy * Math.cos(tilt),
      ];
      g.poly([...P(-0.045, 0), ...P(0.045, 0), ...P(0.032, 0.16), ...P(0.0, 0.18), ...P(-0.032, 0.16)])
        .fill(this.c(h.leather))
        .stroke({ width: w * 0.06, color: ink, join: 'round' });
      g.moveTo(...(P(-0.026, 0.02) as [number, number]))
        .lineTo(...(P(-0.018, 0.15) as [number, number]))
        .stroke({ width: 0.006, color: 0xc89a5a, alpha: 0.8 });
      g.poly([...P(-0.05, -0.02), ...P(0.05, -0.02), ...P(0.05, 0.012), ...P(-0.05, 0.012)])
        .fill(0x2a1a0c)
        .stroke({ width: w * 0.04, color: ink });
      // The pistol inside: just the walnut grip and the steel hammer above the pouch's lip.
      g.poly([...P(-0.03, -0.075), ...P(0.008, -0.08), ...P(0.018, -0.015), ...P(-0.02, -0.012)])
        .fill(0x6b3f1c)
        .stroke({ width: w * 0.04, color: ink, join: 'round' });
      g.poly([...P(0.008, -0.08), ...P(0.03, -0.07), ...P(0.03, -0.02), ...P(0.018, -0.015)])
        .fill(this.c(h.metal))
        .stroke({ width: w * 0.035, color: ink });
    }
  }

  /** Dr. Puncture's surgical mask and head mirror: the mask covers the lower face from the nose to the chin with a strap to the ear; the mirror sits on a band. */
  private surgeonFace(g: Graphics, s: Skel): void {
    const sg = this.skin.surgeon;
    if (!sg) return;
    const r = this.st.headRadius;
    const h = s.head;
    // Strap to the ear, then the mask: a pale pad from the nose bridge down over the mouth to the chin, with two soft pleats.
    g.moveTo(h.x + r * 0.2, h.y + r * 0.22)
      .lineTo(h.x - r * 0.78, h.y + r * 0.1)
      .stroke({ width: r * 0.08, color: this.c(sg.maskShade) });
    g.poly([
      h.x + r * 0.96,
      h.y + r * 0.04,
      h.x + r * 0.5,
      h.y + r * 0.0,
      h.x + r * 0.08,
      h.y + r * 0.2,
      h.x + r * 0.08,
      h.y + r * 0.62,
      h.x + r * 0.52,
      h.y + r * 0.94,
      h.x + r * 0.86,
      h.y + r * 0.52,
    ])
      .fill(this.c(sg.mask))
      .stroke({ width: r * 0.07, color: this.c(sg.maskShade), join: 'round' });
    for (const k of [0.32, 0.56]) {
      g.moveTo(h.x + r * 0.14, h.y + r * k)
        .lineTo(h.x + r * 0.84, h.y + r * (k - 0.02))
        .stroke({ width: r * 0.035, color: this.c(sg.maskShade), alpha: 0.8, cap: 'round' });
    }
    // Head band and the round mirror on the forehead.
    g.moveTo(h.x - r * 0.9, h.y - r * 0.42)
      .lineTo(h.x + r * 0.92, h.y - r * 0.5)
      .stroke({ width: r * 0.12, color: this.c(sg.band), cap: 'round' });
    g.circle(h.x + r * 0.5, h.y - r * 0.5, r * 0.26)
      .fill(this.c(sg.mirror))
      .stroke({ width: r * 0.06, color: this.c(sg.band) });
    g.circle(h.x + r * 0.5, h.y - r * 0.5, r * 0.07).fill(this.c(sg.band));
  }

  /** Gunsmith's glasses: two rectangular lenses, spaced apart, with a bridge and an arm back to the ear, clearly visible on the face. */
  private glasses(g: Graphics, s: Skel): void {
    const gl = this.skin.glasses;
    if (!gl) return;
    const r = this.st.headRadius;
    const h = s.head;
    const lens = [
      { x: h.x + r * 0.66, y: h.y - r * 0.02 },
      { x: h.x + r * 0.08, y: h.y - r * 0.02 },
    ];
    g.moveTo(lens[1]!.x - r * 0.2, lens[1]!.y)
      .lineTo(h.x - r * 0.8, h.y - r * 0.06)
      .stroke({ width: r * 0.12, color: this.c(gl.frame) });
    g.moveTo(lens[0]!.x - r * 0.2, lens[0]!.y)
      .lineTo(lens[1]!.x + r * 0.2, lens[1]!.y)
      .stroke({ width: r * 0.1, color: this.c(gl.frame) });
    for (const l of lens) {
      // Dark, cool shades: near-black lenses with a thick black frame and a thin cold glint across each.
      g.roundRect(l.x - r * 0.2, l.y - r * 0.15, r * 0.4, r * 0.3, r * 0.04)
        .fill({ color: this.c(gl.lens), alpha: 1 })
        .stroke({ width: r * 0.12, color: this.c(gl.frame), join: 'miter' });
      g.moveTo(l.x - r * 0.14, l.y - r * 0.08)
        .lineTo(l.x + r * 0.02, l.y - r * 0.12)
        .stroke({ width: r * 0.05, color: 0x7fb8ff, alpha: 0.75, cap: 'round' });
    }
  }

  /**
   * Voltar's lightning: short jagged bolts always flickering off both hands and both feet (cyan with a white core, now and then a yellow
   * fork), more and longer with how fast he moves and when Overdrive electrifies him. Kept thin so the body stays readable.
   */
  private stormSparks(g: Graphics, fire: Graphics, s: Skel): void {
    const st = this.skin.storm;
    if (!st) return;
    const { t, w } = this.st;
    const k = Math.min(1, 0.3 + (this.st.motion ?? 0) * 0.5 + (this.st.volt ?? 0) * 0.5);
    const ends = [s.armFront[2], s.armBack[2], s.legFront[2], s.legBack[2]];
    ends.forEach((p, n) => {
      const bolts = 1 + Math.round(k * 2);
      for (let b = 0; b < bolts; b++) {
        // A new shape every 0.07 s so it flickers rather than glides.
        const seed = Math.floor(t * 14) * 7.31 + n * 3.7 + b * 1.9;
        const rnd = (i: number): number => {
          const v = Math.sin(seed * 12.9898 + i * 78.233) * 43758.5453;
          return v - Math.floor(v);
        };
        const ang = rnd(0) * Math.PI * 2;
        const len = w * (0.9 + 1.6 * k) * (0.5 + rnd(1));
        let x = p.x;
        let y = p.y;
        const pts: number[] = [x, y];
        for (let i = 1; i <= 4; i++) {
          const a = ang + (rnd(i + 2) - 0.5) * 1.6;
          x += Math.cos(a) * (len / 4);
          y += Math.sin(a) * (len / 4);
          pts.push(x, y);
        }
        const yellow = rnd(9) > 0.82;
        fire.poly(pts, false).stroke({
          width: w * 0.16,
          color: yellow ? st.fork : st.bolt,
          alpha: 0.55 * k + 0.2,
          cap: 'round',
          join: 'round',
        });
        fire.poly(pts, false).stroke({ width: w * 0.06, color: 0xffffff, alpha: 0.9, cap: 'round', join: 'round' });
      }
    });
    void g;
  }

  private fistFlames(g: Graphics, fire: Graphics, s: Skel): void {
    const k = Math.min(1, this.st.fireFists ?? 0);
    const { t, w } = this.st;
    const hands = [s.armFront, s.armBack, s.armFront2, s.armBack2];
    hands.forEach((arm, n) => {
      if (!arm) return;
      const [, el, hand] = arm;
      const vx = hand.x - el.x;
      const vy = hand.y - el.y;
      const l = Math.hypot(vx, vy) || 1;
      const ux = vx / l;
      const uy = vy / l;
      const r = w * 0.62 * k;
      fire.circle(hand.x, hand.y, r * 2.1).fill({ color: 0xff5a14, alpha: 0.2 * k });
      for (let i = 0; i < 5; i++) {
        const a = -Math.PI / 2 + (i - 2) * 0.55 + Math.sin(t * 9 + i * 1.7 + n) * 0.22;
        const len = r * (1.5 + 0.7 * Math.sin(t * 11 + i * 2.1 + n * 1.3)) + r * 0.6;
        const bx = hand.x + Math.cos(a) * r * 0.5 - ux * r * 0.2;
        const by = hand.y + Math.sin(a) * r * 0.5 - uy * r * 0.2;
        const tx = hand.x + Math.cos(a) * len - ux * r * 0.9;
        const ty = hand.y + Math.sin(a) * len - uy * r * 0.9;
        fire
          .poly([
            bx - Math.sin(a) * r * 0.45,
            by + Math.cos(a) * r * 0.45,
            tx,
            ty,
            bx + Math.sin(a) * r * 0.45,
            by - Math.cos(a) * r * 0.45,
          ])
          .fill({
            color: i % 2 ? 0xff8a1f : 0xe8400f,
            alpha: 0.85 * k,
          });
      }
      fire.circle(hand.x, hand.y, r * 0.9).fill({ color: 0xffd060, alpha: 0.9 * k });
      fire.circle(hand.x - ux * r * 0.2, hand.y - uy * r * 0.2, r * 0.5).fill({ color: 0xfff6c8, alpha: 0.95 * k });
      for (let i = 0; i < 3; i++) {
        const u = (t * 1.3 + i * 0.33 + n * 0.17) % 1;
        fire
          .circle(hand.x + Math.sin(t * 5 + i * 3 + n) * r * 0.9, hand.y - u * r * 3, r * 0.14 * (1 - u))
          .fill({ color: 0xffb040, alpha: 0.9 * (1 - u) * k });
      }
    });
    void g;
  }

  /** A single feather: a leaf from `base` along `ang`, bowed to one side, with a dark outline, a lit quill and a darker tip. */
  private feather(g: Graphics, base: Point, ang: number, len: number, wd: number, colour: number, bow: number): void {
    const dx = Math.cos(ang);
    const dy = Math.sin(ang);
    const nx = -dy;
    const ny = dx;
    const mid = { x: base.x + dx * len * 0.5 + nx * bow, y: base.y + dy * len * 0.5 + ny * bow };
    const tip = { x: base.x + dx * len + nx * bow * 1.6, y: base.y + dy * len + ny * bow * 1.6 };
    const pts = [
      base.x + nx * wd * 0.4,
      base.y + ny * wd * 0.4,
      mid.x + nx * wd,
      mid.y + ny * wd,
      tip.x,
      tip.y,
      mid.x - nx * wd,
      mid.y - ny * wd,
      base.x - nx * wd * 0.4,
      base.y - ny * wd * 0.4,
    ];
    g.poly(pts).fill(this.c(colour));
    g.poly(pts).stroke({ width: this.ow * 0.2, color: this.c(this.P.outline), join: 'round' });
    // Barbs: short slanted strokes either side of the quill, and a darker band at the tip, so the vane reads as layered plumage.
    const barb = this.c(toward(colour, 0x000000, 0.3));
    for (let i = 1; i <= 4; i++) {
      const k = i / 5;
      const px = base.x + (tip.x - base.x) * k;
      const py = base.y + (tip.y - base.y) * k;
      const half = wd * (0.85 - Math.abs(k - 0.45) * 0.9);
      for (const sd of [-1, 1])
        g.moveTo(px, py)
          .lineTo(px + nx * half * sd + dx * wd * 0.35, py + ny * half * sd + dy * wd * 0.35)
          .stroke({ width: this.ow * 0.1, color: barb, alpha: 0.45, cap: 'round' });
    }
    g.poly([
      mid.x + nx * wd * 0.2,
      mid.y + ny * wd * 0.2,
      tip.x,
      tip.y,
      mid.x - nx * wd * 0.2,
      mid.y - ny * wd * 0.2,
    ]).fill({ color: this.c(toward(colour, 0x000000, 0.22)), alpha: 0.35 });
    g.moveTo(base.x, base.y)
      .lineTo(tip.x, tip.y)
      .stroke({ width: wd * 0.18, color: this.c(toward(colour, 0x000000, 0.35)), alpha: 0.7, cap: 'round' });
  }

  /** A leather wrap bound round a limb between two fractions of its length: a dark-edged band with criss-cross binding. */
  private wrapBand(g: Graphics, p: Point, q: Point, from: number, to: number, wd: number, far: boolean): void {
    const a = lerp(p, q, from);
    const b = lerp(p, q, to);
    const u = frame(a, b);
    // A limb pointing at the camera is too short on screen to show a band: its capsules would only stack into rings round the hand (owner, 21/12/2026).
    if (Math.hypot(q.x - p.x, q.y - p.y) < wd * 3) return;
    const leather = far ? 0x5a3c20 : 0x80562f;
    capsule(g, a, b, wd + this.ow * 0.2, wd + this.ow * 0.2, this.c(this.P.outline));
    capsule(g, a, b, wd, wd, this.c(leather));
    capsule(g, a, b, wd * 0.8, wd * 0.8, this.c(far ? 0x6c4a28 : 0xa07040), 0.55);
    const turns = 3;
    for (let i = 0; i < turns; i++) {
      const k = (i + 0.5) / turns;
      const c = lerp(a, b, k);
      const lean = u.l / turns;
      for (const sd of [-1, 1])
        g.moveTo(c.x + u.nx * wd * 0.9 * sd - u.ux * lean * 0.5, c.y + u.ny * wd * 0.9 * sd - u.uy * lean * 0.5)
          .lineTo(c.x - u.nx * wd * 0.9 * sd + u.ux * lean * 0.5, c.y - u.ny * wd * 0.9 * sd + u.uy * lean * 0.5)
          .stroke({ width: this.ow * 0.14, color: this.c(0x3a2412), alpha: 0.75, cap: 'round' });
    }
  }

  /**
   * A feather pauldron on the shoulder (Kahrok, owner 21/12/2026): one fitted leather guard over the joint, rounded over the shoulder and narrowing down
   * the upper arm, with a row of feathers hanging from its hem. No rings or joint ball (owner: too many circles), so it reads as one piece of armour.
   */
  private featherPauldron(g: Graphics, sh: Point, el: Point, far: boolean): void {
    const t = this.skin.tribal;
    if (!t) return;
    const { w, motion } = this.st;
    const u = frame(sh, el);
    // An upper arm pointing at the camera hides under the feather mantle: a guard drawn end-on would only add rings at the throat (owner, 21/12/2026).
    if (u.l < w * 1.6) return;
    const down = Math.atan2(u.uy, u.ux);
    // One row of feathers hanging from under the guard's lower edge, fanned a little across the arm.
    const hem = lerp(sh, el, 0.42);
    const n = 4;
    for (let i = 0; i < n; i++) {
      const k = (i - (n - 1) / 2) / ((n - 1) / 2); // -1..1 across the arm
      const base = { x: hem.x + u.nx * k * w * 0.5, y: hem.y + u.ny * k * w * 0.5 };
      const shade = far ? toward(t.mantle, 0x000000, 0.3) : t.mantle;
      const col = i === 1 ? toward(shade, t.feathers[0], 0.45) : shade;
      this.feather(
        g,
        base,
        down + k * 0.28 + 0.05 * Math.sin(this.st.t * 5 + i) * motion,
        w * 1.7,
        w * 0.48,
        col,
        w * 0.05,
      );
    }
    // The fitted leather guard: rounded over the top of the shoulder, narrowing down the upper arm to the feathered hem. One flat piece, no stripes.
    const top = w * 0.7;
    const pts: number[] = [];
    for (let j = 0; j <= 8; j++) {
      const a = down + Math.PI / 2 + (Math.PI * j) / 8; // the half of the circle away from the elbow
      pts.push(sh.x + Math.cos(a) * top, sh.y + Math.sin(a) * top);
    }
    const end = lerp(sh, el, 0.46);
    pts.push(end.x + u.nx * w * 0.5, end.y + u.ny * w * 0.5, end.x - u.nx * w * 0.5, end.y - u.ny * w * 0.5);
    g.poly(pts).fill(this.c(far ? 0x4a301a : 0x7a512c));
    g.poly(pts).stroke({ width: w * 0.12, color: this.c(this.P.outline), join: 'round' });
  }

  /** Kahrok's headband (red, with two tails streaming behind) and the fan of feathers at the back of his head. */
  private headdress(g: Graphics, s: Skel): void {
    const t = this.skin.tribal;
    if (!t) return;
    const { headRadius: r, w, motion } = this.st;
    const h = s.head;
    // Feathers fan up and back behind the head, alternating red, white and tan.
    // Two layers: a darker row behind, longer, and the brighter row in front of it, so the fan has depth.
    for (const layer of t.junior ? [1] : [0, 1]) {
      for (let i = 0; i < (t.junior ? 3 : 7); i++) {
        const a = -Math.PI / 2 - 0.05 - i * 0.27 - layer * 0.13;
        const base = { x: h.x + Math.cos(a) * r * 0.8, y: h.y + Math.sin(a) * r * 0.8 };
        const len = r * (2.3 - i * 0.12 - layer * 0.35);
        const col = layer === 0 ? toward(t.feathers[(i + 1) % 3]!, 0x000000, 0.28) : t.feathers[i % 3]!;
        this.feather(g, base, a - 0.1 * motion, len, r * 0.33, col, r * 0.14);
      }
    }
    this.headband(g, h, r, t.band);
  }

  /**
   * The headband (owner, 22/12/2026: make it look good): a cloth band that curves round the head like it is tied there, shaded along its lower edge and
   * lit along its upper one, with a woven cream zigzag, a knot at the back and two tapered tails with notched ends streaming behind.
   */
  private headband(g: Graphics, h: Point, r: number, colour: number): void {
    const out = this.c(this.P.outline);
    const red = this.c(colour);
    const dark = this.c(toward(colour, 0x000000, 0.35));
    const lit = this.c(toward(colour, 0xffffff, 0.4));
    const motion = this.st.motion;
    const front = h.x + r * 0.99;
    const back = h.x - r * 0.97;
    const top = h.y - r * 0.44;
    const thick = r * 0.38;
    const sag = r * 0.2;
    const knot = { x: back + r * 0.02, y: top + thick * 0.5 };
    // The tails first, so the knot lies over their roots.
    for (const k of [0, 1]) {
      const sway = Math.sin(this.st.t * 7 + k * 2) * r * 0.09 * (0.4 + motion);
      const end = {
        x: knot.x - r * (1.05 + k * 0.2 + 0.3 * motion),
        y: knot.y + r * (0.38 + k * 0.55 - 0.25 * motion) + sway,
      };
      const u = frame(knot, end);
      const wide = r * 0.17;
      const tail = [
        knot.x + u.nx * wide * 0.45,
        knot.y + u.ny * wide * 0.45,
        end.x + u.nx * wide,
        end.y + u.ny * wide,
        lerp(end, knot, 0.2).x,
        lerp(end, knot, 0.2).y,
        end.x - u.nx * wide,
        end.y - u.ny * wide,
        knot.x - u.nx * wide * 0.45,
        knot.y - u.ny * wide * 0.45,
      ];
      g.poly(tail).fill(k === 0 ? dark : red);
      g.poly(tail).stroke({ width: r * 0.07, color: out, join: 'round' });
    }
    const band = (): Graphics =>
      g
        .moveTo(back, top)
        .quadraticCurveTo(h.x, top + sag, front, top)
        .lineTo(front, top + thick)
        .quadraticCurveTo(h.x, top + thick + sag, back, top + thick)
        .closePath();
    band().fill(red);
    g.moveTo(back, top + thick * 0.82)
      .quadraticCurveTo(h.x, top + thick * 0.82 + sag, front, top + thick * 0.82)
      .stroke({ width: thick * 0.28, color: dark });
    g.moveTo(back + r * 0.1, top + thick * 0.17)
      .quadraticCurveTo(h.x, top + thick * 0.17 + sag, front - r * 0.1, top + thick * 0.17)
      .stroke({ width: r * 0.06, color: lit, alpha: 0.85, cap: 'round' });
    // The woven zigzag, following the curve of the band.
    const at = (k: number, level: number): Point => ({
      x: back + (front - back) * k,
      y: top + thick * level + 2 * k * (1 - k) * sag,
    });
    for (let i = 0; i <= 10; i++) {
      const p = at(0.1 + i * 0.08, i % 2 === 0 ? 0.66 : 0.36);
      if (i === 0) g.moveTo(p.x, p.y);
      else g.lineTo(p.x, p.y);
    }
    g.stroke({ width: r * 0.055, color: this.c(0xf1e2bc), join: 'miter' });
    band().stroke({ width: r * 0.09, color: out, join: 'round' });
    g.circle(knot.x, knot.y, r * 0.2).fill(red);
    g.circle(knot.x, knot.y, r * 0.2).stroke({ width: r * 0.08, color: out });
    g.moveTo(knot.x - r * 0.12, knot.y - r * 0.05)
      .quadraticCurveTo(knot.x + r * 0.02, knot.y, knot.x + r * 0.06, knot.y + r * 0.13)
      .stroke({ width: r * 0.06, color: dark, cap: 'round' });
  }

  /**
   * The feather mantle: three overlapping rows of feathers fanned over both shoulders (back row darkest and longest, front row lightest and shortest,
   * so each row casts its shade on the one below), and a small red-gold medallion at the throat. The fan stops under the shoulder guards: its outer half
   * stuck out across the chest as two big pale pieces (owner, 22/12/2026). No feather collar either: short fanned feathers there read as a stack of rings
   * under the chin (owner, 21/12/2026).
   */
  private mantle(g: Graphics, s: Skel): void {
    const t = this.skin.tribal;
    if (!t) return;
    const { w, motion } = this.st;
    const u = frame(s.pelvis, s.chest);
    const half = w * 2.5 * (this.st.bodyWidthK ?? 1);
    const base = lerp(s.chest, s.pelvis, 0.02);
    const rows = [
      { colour: toward(t.mantleShade, 0x000000, 0.25), n: 7, lenK: 1.0, drop: 0.0, spread: 0.18 },
      { colour: t.mantleShade, n: 7, lenK: 0.82, drop: 0.2, spread: 0.12 },
      { colour: t.mantle, n: 6, lenK: 0.62, drop: 0.38, spread: 0.06 },
    ];
    for (const row of rows) {
      for (let i = 0; i < row.n / 2; i++) {
        const k = (i + 0.5) / row.n; // 0 at the neck, 1 at the shoulder tip
        for (const side of [-1, 1]) {
          const bx = base.x + u.nx * side * half * k;
          const by = base.y + u.ny * side * half * k + w * row.drop * 0.5;
          // Pointing down and out; the outer feathers lie flatter and flick with movement.
          const down = Math.atan2(-u.uy, -u.ux);
          const ang = down + side * (0.2 + k * 0.78 + row.spread) * (u.nx >= 0 ? 1 : -1);
          const len = w * (3.2 + k * 2.2) * row.lenK;
          this.feather(
            g,
            { x: bx, y: by },
            ang + 0.07 * Math.sin(this.st.t * 5 + i + row.drop * 9) * motion,
            len,
            w * 0.8,
            i % 3 === 1 ? toward(row.colour, t.feathers[0], 0.35) : row.colour,
            w * 0.1,
          );
        }
      }
    }
    // The medallion where the straps cross: a red stone in a gold-brown setting.
    const mc = { x: base.x, y: base.y + w * 0.3 };
    g.circle(mc.x, mc.y, w * 0.32).fill(this.c(this.P.outline));
    g.circle(mc.x, mc.y, w * 0.24).fill(this.c(0xa8742f));
    g.circle(mc.x, mc.y, w * 0.14).fill(this.c(t.clothTrim));
  }

  /**
   * The loincloth: a stitched and fringed tan front flap with a two-tone chevron, a shorter back flap, both swinging with the legs, held by a twisted
   * two-strand rope knotted at the hip with two frayed tails (owner, 22/12/2026: nicer ropes and cover).
   */
  private loincloth(g: Graphics, s: Skel): void {
    const t = this.skin.tribal;
    if (!t) return;
    const { w, motion } = this.st;
    const waist = lerp(s.pelvis, s.chest, 0.1);
    const sway = (s.legFront[1]!.x - s.legBack[1]!.x) * 0.22;
    this.hideFlap(g, waist.x - w * 0.55, waist.y, w * 0.85, w * 3.1, sway * 0.6 - w * 0.2 * motion, false);
    this.hideFlap(g, waist.x + w * 0.35, waist.y, w * 1.0, w * 4.3, sway, true);
    this.ropeBelt(g, waist, w * 1.5, sway * 0.3 - w * 0.25 * motion);
  }

  /** One hide flap hanging from the waist: a shaded side, a stitched border and a fringed hem; the front one carries the pattern. */
  private hideFlap(g: Graphics, x: number, y: number, half: number, drop: number, shift: number, front: boolean): void {
    const t = this.skin.tribal!;
    const w = this.st.w;
    const out = this.c(this.P.outline);
    const cloth = front ? t.cloth : toward(t.cloth, 0x000000, 0.18);
    const tipY = y + drop;
    const sideY = tipY - drop * 0.18;
    const pts = [
      x - half,
      y,
      x + half,
      y,
      x + half * 1.15 + shift,
      sideY,
      x + shift,
      tipY,
      x - half * 1.15 + shift,
      sideY,
    ];
    // The fringe first, so the hide's edge lies over the roots of the strands.
    for (let i = 0; i <= 8; i++) {
      const k = i / 4 - 1; // -1..1 across the hem
      const fx = x + shift + k * half * 1.08;
      const fy = tipY - drop * 0.18 * Math.abs(k);
      g.moveTo(fx, fy - w * 0.1)
        .lineTo(fx + shift * 0.12 + k * w * 0.12, fy + w * 0.55)
        .stroke({ width: w * 0.2, color: out, cap: 'round' });
      g.moveTo(fx, fy - w * 0.1)
        .lineTo(fx + shift * 0.12 + k * w * 0.12, fy + w * 0.55)
        .stroke({ width: w * 0.1, color: this.c(i % 3 === 1 ? 0x8a5a2a : cloth), cap: 'round' });
    }
    g.poly(pts).fill(this.c(cloth));
    g.poly([
      x - half,
      y,
      x - half * 0.35,
      y,
      x - half * 0.4 + shift,
      tipY - drop * 0.07,
      x - half * 1.15 + shift,
      sideY,
    ]).fill({
      color: this.c(toward(cloth, 0x6a4018, 0.5)),
      alpha: 0.45,
    });
    if (front) {
      const chevron = (at: number, thick: number, colour: number): void => {
        const cy = y + drop * at;
        const cx = x + shift * at;
        g.poly([
          cx - half * 0.92,
          cy - drop * 0.12,
          cx,
          cy + drop * 0.1,
          cx + half * 0.92,
          cy - drop * 0.12,
          cx + half * 0.92,
          cy - drop * 0.12 + thick,
          cx,
          cy + drop * 0.1 + thick,
          cx - half * 0.92,
          cy - drop * 0.12 + thick,
        ]).fill(this.c(colour));
      };
      chevron(0.36, drop * 0.1, t.clothTrim);
      chevron(0.53, drop * 0.04, 0x4a2a14);
      // A diamond mark between the waist and the first chevron.
      const dy = y + drop * 0.2;
      const dx = x + shift * 0.2;
      g.poly([dx, dy - w * 0.34, dx + w * 0.26, dy, dx, dy + w * 0.34, dx - w * 0.26, dy]).fill(this.c(t.clothTrim));
      g.circle(dx, dy, w * 0.1).fill(this.c(t.cloth));
    }
    // Stitches just inside each side edge.
    for (const side of [-1, 1]) {
      for (let i = 0; i < 5; i++) {
        const k = 0.14 + i * 0.15;
        const sx = x + side * half * (0.76 + 0.12 * k) + shift * k;
        g.moveTo(sx, y + (sideY - y) * k)
          .lineTo(sx + shift * 0.05, y + (sideY - y) * k + drop * 0.06)
          .stroke({ width: w * 0.08, color: this.c(0x6a4018), alpha: 0.9, cap: 'round' });
      }
    }
    g.poly(pts).stroke({ width: this.ow * 0.2, color: out, join: 'round' });
  }

  /** The rope round the waist: two strands twisted together, a knot at the front of the hip and two frayed tails swinging from it. */
  private ropeBelt(g: Graphics, waist: Point, half: number, swing: number): void {
    const w = this.st.w;
    const out = this.c(this.P.outline);
    const rope = this.c(0xb98a52);
    const lit = this.c(0xe0b878);
    const groove = this.c(0x5a3a1c);
    const knot = { x: waist.x + half * 0.55, y: waist.y + w * 0.08 };
    for (const [spread, len] of [
      [-0.25, 2.1],
      [0.35, 1.6],
    ] as const) {
      const end = { x: knot.x + w * spread + swing, y: knot.y + w * len };
      const mid = { x: knot.x + w * spread * 0.3, y: knot.y + w * len * 0.55 };
      for (const [width, color] of [
        [w * 0.36, out],
        [w * 0.22, rope],
      ] as const)
        g.moveTo(knot.x, knot.y).quadraticCurveTo(mid.x, mid.y, end.x, end.y).stroke({ width, color, cap: 'round' });
      for (const f of [-1, 0, 1])
        g.moveTo(end.x, end.y)
          .lineTo(end.x + f * w * 0.18 + swing * 0.2, end.y + w * 0.34)
          .stroke({ width: w * 0.08, color: lit, cap: 'round' });
    }
    g.moveTo(waist.x - half, waist.y)
      .lineTo(waist.x + half, waist.y)
      .stroke({ width: w * 0.8, color: out, cap: 'round' });
    g.moveTo(waist.x - half, waist.y)
      .lineTo(waist.x + half, waist.y)
      .stroke({ width: w * 0.6, color: rope, cap: 'round' });
    // The twist: slanted grooves with a lit ridge beside each, curved like the lay of a rope.
    for (let i = 0; i < 9; i++) {
      const x = waist.x - half + ((i + 0.3) / 9) * half * 2;
      g.moveTo(x - w * 0.12, waist.y + w * 0.27)
        .quadraticCurveTo(x + w * 0.16, waist.y + w * 0.08, x + w * 0.18, waist.y - w * 0.27)
        .stroke({ width: w * 0.09, color: groove, cap: 'round' });
      g.moveTo(x + w * 0.02, waist.y + w * 0.14)
        .lineTo(x + w * 0.16, waist.y - w * 0.14)
        .stroke({ width: w * 0.08, color: lit, alpha: 0.85, cap: 'round' });
    }
    g.circle(knot.x, knot.y, w * 0.46).fill(out);
    g.circle(knot.x, knot.y, w * 0.35).fill(rope);
    g.moveTo(knot.x - w * 0.24, knot.y - w * 0.16)
      .quadraticCurveTo(knot.x + w * 0.1, knot.y, knot.x + w * 0.2, knot.y + w * 0.24)
      .stroke({ width: w * 0.09, color: groove, cap: 'round' });
    g.circle(knot.x - w * 0.08, knot.y - w * 0.14, w * 0.09).fill(lit);
  }

  /** The crystal crown: five sharp points rising from the head. */
  private crown(g: Graphics, fire: Graphics, s: Skel): void {
    const cr = this.skin.crown;
    if (!cr) return;
    const { headRadius: r } = this.st;
    for (let i = 0; i < 5; i++) {
      const a = -Math.PI / 2 + (i - 2) * 0.42;
      const base = { x: s.head.x + Math.cos(a) * r * 0.95, y: s.head.y + Math.sin(a) * r * 0.95 };
      const tip = {
        x: s.head.x + Math.cos(a) * r * (1.55 + (i % 2 === 0 ? 0.35 : 0)),
        y: s.head.y + Math.sin(a) * r * (1.55 + (i % 2 === 0 ? 0.35 : 0)),
      };
      const nx = -Math.sin(a) * r * 0.2;
      const ny = Math.cos(a) * r * 0.2;
      this.crystal(
        g,
        fire,
        [{ x: base.x - nx, y: base.y - ny }, tip, { x: base.x + nx, y: base.y + ny }],
        cr.body,
        cr.glow,
        0.88,
      );
    }
  }

  /** The tool backpack: a boxy steel shell on the back with a tool rack, an antenna and a blinking status light. */
  private backpack(g: Graphics, fire: Graphics, s: Skel): void {
    const b = this.skin.backpack;
    if (!b) return;
    const { t, w } = this.st;
    const out = this.c(this.P.outline);
    const cx = s.chest.x - 0.2;
    const cy = (s.chest.y + s.pelvis.y) / 2 - 0.03;
    const hw = 0.13;
    const hh = 0.24;
    g.roundRect(cx - hw - w * 0.18, cy - hh - w * 0.18, hw * 2 + w * 0.36, hh * 2 + w * 0.36, 0.05).fill(out);
    g.roundRect(cx - hw, cy - hh, hw * 2, hh * 2, 0.04).fill(this.c(b.shell));
    g.roundRect(cx - hw * 0.7, cy - hh * 0.8, hw * 0.5, hh * 1.2, 0.02).fill({ color: this.c(b.trim), alpha: 0.9 });
    g.moveTo(cx - hw, cy)
      .lineTo(cx + hw, cy)
      .stroke({ width: w * 0.14, color: out });
    g.moveTo(cx + hw * 0.4, cy - hh)
      .lineTo(cx + hw * 0.7, cy - hh - 0.26)
      .stroke({ width: w * 0.12, color: this.c(b.trim) });
    const blink = 0.5 + 0.5 * Math.sin(t * 3.2);
    g.circle(cx + hw * 0.7, cy - hh - 0.26, w * 0.2).fill(b.light);
    fire.circle(cx + hw * 0.7, cy - hh - 0.26, w * (0.5 + blink * 0.6)).fill({ color: b.light, alpha: 0.35 });
    g.circle(cx + hw * 0.3, cy + hh * 0.55, w * 0.16).fill(b.light);
  }

  /** The machine arm: steel segments over the near arm, a piston along the forearm, a blocky fist, bolts and a stripe. */
  private machineArm(g: Graphics, fire: Graphics, pts: readonly Point[]): void {
    const m = this.skin.machineArm;
    if (!m) return;
    const [sh, el, hand] = pts as [Point, Point, Point];
    const { w, t } = this.st;
    const out = this.c(this.P.outline);
    const steel = this.c(m.steel);
    const upperA = lerp(sh, el, 0.1);
    const upperB = lerp(sh, el, 0.9);
    sleeveQuad(g, upperA, upperB, w * 0.86, w * 0.78, out);
    sleeveQuad(g, upperA, upperB, w * 0.7, w * 0.64, steel);
    const fa = lerp(el, hand, 0.08);
    const fb = lerp(el, hand, 0.78);
    sleeveQuad(g, fa, fb, w * 0.98, w * 0.9, out);
    sleeveQuad(g, fa, fb, w * 0.8, w * 0.72, steel);
    // The orange stripe, the piston rod alongside, and a joint ring at the elbow.
    const f = frame(el, hand);
    const s1 = lerp(el, hand, 0.2);
    const s2 = lerp(el, hand, 0.72);
    g.moveTo(s1.x, s1.y)
      .lineTo(s2.x, s2.y)
      .stroke({ width: w * 0.2, color: m.stripe });
    g.moveTo(s1.x + f.nx * w * 0.5, s1.y + f.ny * w * 0.5)
      .lineTo(s2.x + f.nx * w * 0.5, s2.y + f.ny * w * 0.5)
      .stroke({ width: w * 0.1, color: this.c(this.P.armourLit) });
    g.circle(el.x, el.y, w * 0.62).fill(out);
    g.circle(el.x, el.y, w * 0.46).fill(steel);
    g.circle(el.x, el.y, w * 0.2).fill(m.stripe);
    // The fist: a squared block with knuckle bolts.
    const fist = lerp(el, hand, 1);
    const fu = { x: f.ux, y: f.uy };
    const fw = w * 0.95;
    g.poly([
      fist.x - fu.x * w * 0.5 + f.nx * fw,
      fist.y - fu.y * w * 0.5 + f.ny * fw,
      fist.x + fu.x * w * 0.7 + f.nx * fw * 0.9,
      fist.y + fu.y * w * 0.7 + f.ny * fw * 0.9,
      fist.x + fu.x * w * 0.7 - f.nx * fw * 0.9,
      fist.y + fu.y * w * 0.7 - f.ny * fw * 0.9,
      fist.x - fu.x * w * 0.5 - f.nx * fw,
      fist.y - fu.y * w * 0.5 - f.ny * fw,
    ]).fill(steel);
    g.poly([
      fist.x - fu.x * w * 0.5 + f.nx * fw,
      fist.y - fu.y * w * 0.5 + f.ny * fw,
      fist.x + fu.x * w * 0.7 + f.nx * fw * 0.9,
      fist.y + fu.y * w * 0.7 + f.ny * fw * 0.9,
      fist.x + fu.x * w * 0.7 - f.nx * fw * 0.9,
      fist.y + fu.y * w * 0.7 - f.ny * fw * 0.9,
      fist.x - fu.x * w * 0.5 - f.nx * fw,
      fist.y - fu.y * w * 0.5 - f.ny * fw,
    ]).stroke({ width: w * 0.2, color: out, join: 'round' });
    for (const k of [-0.5, 0.5])
      g.circle(fist.x + fu.x * w * 0.3 + f.nx * fw * k, fist.y + fu.y * w * 0.3 + f.ny * fw * k, w * 0.14).fill(
        m.stripe,
      );
    // Idle glow in the fist, and a glow in the elbow that pulses.
    fire.circle(fist.x, fist.y, w * (1.2 + 0.2 * Math.sin(t * 4))).fill({ color: m.stripe, alpha: 0.18 });
    fire.circle(el.x, el.y, w * 0.55).fill({ color: m.stripe, alpha: 0.18 + 0.1 * Math.sin(t * 3) });
  }

  /** Armour plating (Overdrive): plates slide out from the backpack and lock on the shoulder, chest and arms as `plating` rises. */
  private platingOverlay(g: Graphics, fire: Graphics, s: Skel): void {
    const k = Math.min(1, this.st.plating ?? 0);
    const { w } = this.st;
    const out = this.c(this.P.outline);
    const plate = this.c(this.P.armourLit);
    const lit = this.c(0x9aa3b2);
    const dark = this.c(0x4a5160);
    const glow = this.P.seam ?? this.P.glow ?? 0xff7a1a;
    const slide = (1 - k) * 0.25; // plates start tucked in toward the back and slide forward
    const cx = s.chest.x + slide * 0.5;
    const cy = s.chest.y;
    const hw = 0.23 * (0.5 + 0.5 * k);
    const hh = 0.36;
    // Breastplate: a shaped cuirass, broad at the shoulders and tapering to the waist, with a raised centre ridge, a glowing
    // core, side vents and rivets, rather than a flat slab.
    const cuirass = (grow: number): number[] => [
      cx - hw - grow,
      cy - hh * 0.5 - grow,
      cx + hw + grow,
      cy - hh * 0.5 - grow,
      cx + hw * 0.92 + grow,
      cy + hh * 0.05,
      cx + hw * 0.62 + grow,
      cy + hh * 0.62 + grow,
      cx - hw * 0.62 - grow,
      cy + hh * 0.62 + grow,
      cx - hw * 0.92 - grow,
      cy + hh * 0.05,
    ];
    g.poly(cuirass(w * 0.14)).fill(out);
    g.poly(cuirass(0)).fill(plate);
    // The upper chest catches the light; the lower plate is shaded.
    g.poly([
      cx - hw,
      cy - hh * 0.5,
      cx + hw,
      cy - hh * 0.5,
      cx + hw * 0.92,
      cy - hh * 0.12,
      cx - hw * 0.92,
      cy - hh * 0.12,
    ]).fill({
      color: lit,
      alpha: 0.75,
    });
    g.poly([
      cx - hw * 0.9,
      cy + hh * 0.2,
      cx + hw * 0.9,
      cy + hh * 0.2,
      cx + hw * 0.62,
      cy + hh * 0.62,
      cx - hw * 0.62,
      cy + hh * 0.62,
    ]).fill({
      color: dark,
      alpha: 0.5,
    });
    // Centre ridge and the glowing power core.
    g.moveTo(cx, cy - hh * 0.5)
      .lineTo(cx, cy + hh * 0.62)
      .stroke({ width: w * 0.16, color: out, alpha: 0.9 });
    g.circle(cx, cy - hh * 0.02, w * 0.62 * k).fill(out);
    g.circle(cx, cy - hh * 0.02, w * 0.42 * k).fill(glow);
    fire.circle(cx, cy - hh * 0.02, w * 1.3 * k).fill({ color: glow, alpha: 0.22 * k });
    // Vents and rivets.
    for (const sx of [-1, 1]) {
      for (let v = 0; v < 3; v++)
        g.moveTo(cx + sx * hw * 0.55, cy + hh * (0.18 + v * 0.1))
          .lineTo(cx + sx * hw * 0.8, cy + hh * (0.16 + v * 0.1))
          .stroke({ width: w * 0.08, color: out, alpha: 0.85 });
      g.circle(cx + sx * hw * 0.78, cy - hh * 0.36, w * 0.1).fill(out);
    }
    for (const arm of [s.armFront, s.armBack]) {
      const [sh, el, hand] = arm as [Point, Point, Point];
      // Pauldron: three overlapping lamellae stepping down the upper arm under a domed cap, each edged and rivetted.
      for (let i = 2; i >= 0; i--) {
        const c = lerp(sh, el, 0.06 + i * 0.2);
        const r = w * (1.35 - i * 0.18) * k;
        g.circle(c.x, c.y, r * 1.12).fill(out);
        g.circle(c.x, c.y, r).fill(i === 0 ? plate : i === 1 ? lit : dark);
        g.circle(c.x + r * 0.25, c.y - r * 0.3, r * 0.3).fill({ color: lit, alpha: 0.6 });
      }
      g.circle(sh.x, sh.y, w * 0.42 * k).fill(glow);
      // Vambrace: a tapering sleeve with three raised bands and a flared cuff at the wrist.
      const c1 = lerp(el, hand, 0.12);
      const c2 = lerp(el, hand, 0.78);
      sleeveQuad(g, c1, c2, w * 1.0 * k, w * 0.78 * k, out);
      sleeveQuad(g, c1, c2, w * 0.8 * k, w * 0.6 * k, plate);
      for (const t of [0.25, 0.5, 0.75]) {
        const b = lerp(c1, c2, t);
        g.circle(b.x, b.y, w * (0.62 - t * 0.14) * k).stroke({ width: w * 0.1, color: out, alpha: 0.9 });
      }
      const cuff = lerp(el, hand, 0.84);
      g.circle(cuff.x, cuff.y, w * 0.78 * k).fill(out);
      g.circle(cuff.x, cuff.y, w * 0.6 * k).fill(lit);
    }
    if ((this.st.upgrade ?? 0) > 0.02) this.upgradeOverlay(g, fire, s, cx, cy, hw, hh);
    // A flash as each plate locks.
    if (k > 0.85 && k < 1) fire.circle(cx, cy, 0.38).fill({ color: this.P.glow ?? 0xff7a1a, alpha: (1 - k) * 4 });
  }

  /**
   * Mechanical Upgrade: the plates gain heavy orange-edged shoulder mounts for the launchers, glowing seams down the arms and a pulsing chest reactor
   * ringed with bolts, so the upgraded armour reads as a different, bulkier suit.
   */
  private upgradeOverlay(g: Graphics, fire: Graphics, s: Skel, cx: number, cy: number, hw: number, hh: number): void {
    const u = Math.min(1, this.st.upgrade ?? 0);
    const { w, t } = this.st;
    const out = this.c(this.P.outline);
    const steel = this.c(0x586070);
    const glow = this.P.seam ?? this.P.glow ?? 0xff7a1a;
    const pulse = 0.75 + 0.25 * Math.sin(t * 6);
    // Reactor: a bolted ring with a hot pulsing core.
    const ry = cy - hh * 0.02;
    g.circle(cx, ry, w * 0.95 * u).fill(out);
    g.circle(cx, ry, w * 0.78 * u).fill(steel);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      g.circle(cx + Math.cos(a) * w * 0.86 * u, ry + Math.sin(a) * w * 0.86 * u, w * 0.08).fill(out);
    }
    g.circle(cx, ry, w * 0.52 * u * pulse).fill(glow);
    fire.circle(cx, ry, w * 1.9 * u * pulse).fill({ color: glow, alpha: 0.28 * u });
    // Shoulder mounts: a squared housing on each shoulder with a hot edge, where the launcher sits.
    for (const arm of [s.armFront, s.armBack]) {
      const sh = arm[0] as Point;
      const half = w * 0.85 * u;
      g.rect(sh.x - half, sh.y - half * 1.5, half * 2, half * 1.6).fill(out);
      g.rect(sh.x - half * 0.82, sh.y - half * 1.35, half * 1.64, half * 1.3).fill(steel);
      g.rect(sh.x - half * 0.82, sh.y - half * 1.35, half * 1.64, half * 0.22).fill(glow);
      fire.circle(sh.x, sh.y - half * 0.6, w * 1.2 * u).fill({ color: glow, alpha: 0.16 * u });
      // A glowing seam down the arm.
      const el = arm[1] as Point;
      const hand = arm[2] as Point;
      g.moveTo(sh.x, sh.y)
        .lineTo(el.x, el.y)
        .lineTo(hand.x, hand.y)
        .stroke({ width: w * 0.12, color: glow, alpha: 0.85 * u });
    }
    // Side vents glow on the cuirass.
    for (const sx of [-1, 1])
      fire.circle(cx + sx * hw * 0.7, cy + hh * 0.3, w * 0.5 * u).fill({ color: glow, alpha: 0.25 * u * pulse });
  }

  /** Geometric fragments (small triangles and diamonds) orbiting the body, half behind it and half in front. */
  private fragments(g: Graphics, fire: Graphics, s: Skel, front: boolean): void {
    const f = this.skin.fragments;
    if (!f) return;
    const { t, w } = this.st;
    const cx = (s.pelvis.x + s.chest.x) / 2;
    const cy = (s.pelvis.y + s.chest.y) / 2;
    for (let i = 0; i < 8; i++) {
      const ang = t * (0.7 + (i % 3) * 0.15) + (i * Math.PI * 2) / 8;
      const inFront = Math.cos(ang) > 0;
      if (inFront !== front) continue;
      const rad = 0.5 + 0.12 * Math.sin(t * 1.3 + i);
      const px = cx + Math.sin(ang) * rad * 0.9;
      const py = cy + Math.cos(t * 0.9 + i * 1.7) * 0.42 - 0.05;
      const sz = w * (0.55 + 0.25 * ((i * 0.37) % 1));
      const rot = t * 1.4 + i;
      const pts = (i % 2 === 0 ? [0, -1, 0.9, 0.8, -0.9, 0.8] : [0, -1, 0.8, 0, 0, 1, -0.8, 0]).map((v, n) =>
        n % 2 === 0 ? px + (v * Math.cos(rot) - 0) * sz : py + v * sz,
      );
      fire.circle(px, py, sz * 1.6).fill({ color: f.glow, alpha: 0.18 });
      g.poly(pts).fill({ color: this.c(f.colour), alpha: 0.95 });
      g.poly(pts).stroke({ width: w * 0.1, color: this.c(this.P.outline), alpha: 0.9 });
    }
  }

  /** One glowing slanted eye on the head, towards the facing side. */
  private psyEye(g: Graphics, fire: Graphics, s: Skel): void {
    const colour = this.skin.psyEye;
    if (colour === undefined) return;
    const { headRadius: r, w } = this.st;
    const ex = s.head.x + r * 0.42;
    const ey = s.head.y - r * 0.1;
    fire.circle(ex, ey, r * 0.55).fill({ color: this.P.glow ?? 0x8a4fe0, alpha: 0.35 });
    g.poly([
      ex - r * 0.28,
      ey + r * 0.06,
      ex + r * 0.3,
      ey - r * 0.16,
      ex + r * 0.24,
      ey + r * 0.04,
      ex - r * 0.2,
      ey + r * 0.14,
    ]).fill(colour);
    fire.circle(ex + r * 0.04, ey - r * 0.04, r * 0.18).fill({ color: 0xffffff, alpha: 0.8 });
    g.moveTo(ex - r * 0.3, ey + r * 0.06)
      .lineTo(ex + r * 0.32, ey - r * 0.17)
      .stroke({ width: w * 0.1, color: this.c(this.P.outline) });
  }

  /** Psychic light pulsing round both hands. */
  private handGlow(fire: Graphics, s: Skel): void {
    const colour = this.skin.handGlow;
    if (colour === undefined) return;
    if (this.skin.mageRobe) {
      drawMageHands(fire, s, this.st.w, this.st.t, colour);
      return;
    }
    const { t, w } = this.st;
    for (const arm of [s.armFront, s.armBack]) {
      const h = arm[arm.length - 1]!;
      const pulse = 0.7 + 0.3 * Math.sin(t * 5 + h.x * 9);
      fire.circle(h.x, h.y, w * 1.9 * pulse).fill({ color: colour, alpha: 0.22 });
      fire.circle(h.x, h.y, w * 0.9 * pulse).fill({ color: 0xf4eaff, alpha: 0.5 });
    }
  }

  /** The kabuto: a domed bowl with a peak, a flaring neck guard behind, and two crescent horns on the brow. */
  private helm(g: Graphics, s: Skel): void {
    const helm = this.skin.helm;
    if (!helm) return;
    const { w, headRadius: r } = this.st;
    const hx = s.head.x;
    const hy = s.head.y;
    const dome: number[] = [];
    for (let i = 0; i <= 12; i++) {
      const a = Math.PI + (i / 12) * Math.PI * 1.04;
      dome.push(hx + Math.cos(a) * r * 1.14, hy - r * 0.05 + Math.sin(a) * r * 1.1);
    }
    const outline = this.c(this.P.outline);
    const neckGuard = [
      hx - r * 1.1,
      hy - r * 0.1,
      hx - r * 1.75,
      hy + r * 1.0,
      hx - r * 0.5,
      hy + r * 1.35,
      hx + r * 0.2,
      hy + r * 0.8,
    ];
    g.poly(neckGuard).fill(this.c(helm.armour));
    g.poly(neckGuard).stroke({ width: w * 0.3, color: outline, join: 'round' });
    for (let k = 1; k < 3; k++) {
      g.moveTo(hx - r * (1.2 + k * 0.2), hy + r * (0.2 + k * 0.3))
        .lineTo(hx - r * 0.2, hy + r * (0.55 + k * 0.28))
        .stroke({ width: w * 0.1, color: this.c(helm.trim), alpha: 0.9 });
    }
    g.poly(dome).fill(this.c(helm.armour));
    g.poly(dome).stroke({ width: w * 0.32, color: outline, join: 'round' });
    const peak = [hx + r * 0.9, hy - r * 0.25, hx + r * 1.55, hy - r * 0.05, hx + r * 0.9, hy + r * 0.12];
    g.poly(peak).fill(this.c(helm.armour));
    g.poly(peak).stroke({ width: w * 0.28, color: outline, join: 'round' });
    g.moveTo(hx - r * 1.05, hy - r * 0.15)
      .quadraticCurveTo(hx, hy - r * 0.3, hx + r * 1.2, hy - r * 0.12)
      .stroke({ width: w * 0.16, color: this.c(helm.trim) });
    for (const side of [-1, 1]) {
      g.moveTo(hx + r * 0.35, hy - r * 1.0)
        .quadraticCurveTo(hx + r * (0.5 + side * 0.15), hy - r * 1.9, hx + r * (1.25 + side * 0.65), hy - r * 2.15)
        .stroke({ width: w * 0.24, color: this.c(helm.trim), cap: 'round' });
    }
  }

  /** The waist cloth: a front and a rear flap from the belt, each following its leg to mid-thigh, with a gold-trimmed hem. */
  private tassets(g: Graphics, s: Skel): void {
    const t = this.skin.tassets;
    if (!t) return;
    const { w } = this.st;
    // Kusazuri (owner, 20/12/2026: no plain rectangle): a skirt of laced lamellar plates. Each plate is a slightly overlapping band with a lit top edge, a shadowed lower
    // lip and a gold lacing cord down the middle, the hem is scalloped, and the whole skirt is lit toward the light and darker on the far leg.
    const out = this.c(this.P.outline);
    const flap = (leg: readonly Point[], far: boolean) => {
      const knee = leg[1]!;
      const tipX = s.pelvis.x + (knee.x - s.pelvis.x) * 0.78;
      const tipY = s.pelvis.y + (knee.y - s.pelvis.y) * 0.78;
      const half = w * 1.5;
      const topY = s.pelvis.y - w * 0.2;
      const plates = 4;
      const cloth = far ? t.shade : t.cloth;
      // Plate edges run from a narrow waist to a wider hem; each edge is a straight line between the two ends.
      const edge = (k: number): { l: Point; r: Point } => {
        const cx = s.pelvis.x + (tipX - s.pelvis.x) * k;
        const cy = topY + (tipY + w * 0.1 - topY) * k;
        const hw = half * (1 + 0.1 * k) * (1 - 0.08 * (1 - k));
        return { l: { x: cx - hw, y: cy }, r: { x: cx + hw, y: cy } };
      };
      for (let i = 0; i < plates; i++) {
        const e0 = edge(i / plates);
        const e1 = edge((i + 1) / plates + (i < plates - 1 ? 0.035 : 0));
        const quad = [e0.l.x, e0.l.y, e0.r.x, e0.r.y, e1.r.x, e1.r.y, e1.l.x, e1.l.y];
        g.poly(quad).fill(this.c(i % 2 === 0 ? cloth : toward(cloth, 0x000000, 0.18)));
        // Lit top edge and a dark lower lip give each plate its own thickness.
        g.poly([e0.l.x, e0.l.y, e0.r.x, e0.r.y, e0.r.x, e0.r.y + w * 0.12, e0.l.x, e0.l.y + w * 0.12]).fill({
          color: this.c(toward(cloth, 0xffffff, 0.3)),
          alpha: far ? 0.25 : 0.5,
        });
        g.poly([e1.l.x, e1.l.y - w * 0.12, e1.r.x, e1.r.y - w * 0.12, e1.r.x, e1.r.y, e1.l.x, e1.l.y]).fill({
          color: 0x000000,
          alpha: 0.28,
        });
        g.poly(quad).stroke({ width: this.ow * 0.16, color: out, join: 'round' });
        // The lacing cord: a vertical gold line and a knot at the middle of the plate.
        const mx = (e0.l.x + e0.r.x) / 2;
        const my = (e0.l.y + e1.l.y) / 2;
        g.moveTo(mx, e0.l.y + w * 0.1)
          .lineTo(mx, e1.l.y - w * 0.04)
          .stroke({ width: w * 0.07, color: this.c(t.trim), alpha: far ? 0.6 : 0.95 });
        g.circle(mx, my, w * 0.09).fill(this.c(t.trim));
      }
      // The scalloped hem and its gold trim.
      const hem = edge(1);
      const bumps = 5;
      g.moveTo(hem.l.x, hem.l.y);
      for (let i = 0; i < bumps; i++) {
        const x0 = hem.l.x + ((hem.r.x - hem.l.x) * i) / bumps;
        const x1 = hem.l.x + ((hem.r.x - hem.l.x) * (i + 1)) / bumps;
        g.quadraticCurveTo((x0 + x1) / 2, hem.l.y + w * 0.3, x1, hem.l.y);
      }
      g.stroke({ width: w * 0.12, color: this.c(t.trim), alpha: far ? 0.7 : 1, join: 'round' });
    };
    flap(s.legBack, true);
    flap(s.legFront, false);
  }

  /**
   * Crazella's outfit: a pleated skirt that swings with the legs and flares as she moves, and a crop top over a softly sprung chest. The chest is small and
   * covered, and moves only a little (it never leaves the top), so it stays tasteful.
   */
  private cheerOutfit(g: Graphics, s: Skel): void {
    const c = this.skin.cheer;
    if (!c) return;
    const { w, motion } = this.st;
    const out = this.c(this.P.outline);
    // The skirt (owner, 21/12/2026: a real skirt, and no thigh through it): it hangs from the waist over the top of both thighs, and its hem is built from where each thigh
    // actually is, so a leg swung forward or back stays under the cloth in every walk, run, jump and attack. A darker under-layer sits behind the main layer, the pleats
    // fall in alternating light and shade, and a white trim band follows the scalloped hem.
    const waist = lerp(s.pelvis, s.chest, 0.1);
    const reach = 0.8; // how far down each thigh the hem hangs
    const hemPts = [lerp(s.legFront[0]!, s.legFront[1]!, reach), lerp(s.legBack[0]!, s.legBack[1]!, reach)].sort(
      (a, b) => a.x - b.x,
    );
    const pL = hemPts[0]!;
    const pR = hemPts[1]!;
    const waistHalf = w * 1.15;
    const margin = Math.max(w * 1.25, (w * 2.1 - (pR.x - pL.x)) / 2);
    const left = pL.x - margin;
    const right = pR.x + margin;
    const n = 7;
    const hemAt = (k: number): { x: number; y: number } => {
      const t = k / n;
      const pleat = k % 2 === 0 ? w * 0.34 : -w * 0.04;
      return { x: left + (right - left) * t, y: lerp(pL, pR, t).y + pleat + w * 0.2 };
    };
    const skirtPoly = (inset: number, drop: number): number[] => {
      const out: number[] = [waist.x - waistHalf, waist.y, waist.x + waistHalf, waist.y];
      for (let k = n; k >= 0; k--) {
        const h = hemAt(k);
        out.push(h.x - (h.x - (left + right) / 2) * inset, h.y + drop);
      }
      return out;
    };
    // The under-layer: a darker, slightly longer petticoat showing under the hem.
    g.poly(skirtPoly(0.04, w * 0.22)).fill(this.c(c.skirtShade));
    g.poly(skirtPoly(0, 0)).fill(this.c(c.skirt));
    // Pleats: wedges from the waist to every other hem point, shaded; the lit side catches the light.
    const lit = this.lx > 0 ? 1 : -1;
    for (let k = 0; k < n; k += 2) {
      const h0 = hemAt(k);
      const h1 = hemAt(k + 1);
      const wx0 = waist.x + ((k / n) * 2 - 1) * waistHalf;
      const wx1 = waist.x + (((k + 1) / n) * 2 - 1) * waistHalf;
      g.poly([wx0, waist.y, wx1, waist.y, h1.x, h1.y - w * 0.1, h0.x, h0.y]).fill({
        color: this.c(c.skirtShade),
        alpha: 0.38,
      });
    }
    for (let k = 1; k < n; k += 2) {
      const h0 = hemAt(k);
      const h1 = hemAt(k + 1);
      const wx0 = waist.x + ((k / n) * 2 - 1) * waistHalf;
      const wx1 = waist.x + (((k + 1) / n) * 2 - 1) * waistHalf;
      const onLit = ((wx0 + wx1) / 2) * lit >= waist.x * lit;
      if (onLit)
        g.poly([wx0, waist.y, wx1, waist.y, h1.x, h1.y - w * 0.1, h0.x, h0.y]).fill({ color: 0xffffff, alpha: 0.12 });
    }
    for (let k = 1; k < n; k++) {
      const h = hemAt(k);
      g.moveTo(waist.x + ((k / n) * 2 - 1) * waistHalf, waist.y + w * 0.05)
        .lineTo(h.x, h.y - w * 0.12)
        .stroke({ width: w * 0.07, color: this.c(c.skirtShade), alpha: 0.7, cap: 'round' });
    }
    // The waistband, a soft shadow under the crop top, and the outline.
    g.moveTo(waist.x - waistHalf, waist.y + w * 0.04)
      .lineTo(waist.x + waistHalf, waist.y + w * 0.04)
      .stroke({ width: w * 0.2, color: this.c(c.skirtShade) });
    g.poly(skirtPoly(0, 0)).stroke({ width: this.ow * 0.22, color: out, join: 'round' });
    // The white trim band along the scalloped hem.
    const trimBand: number[] = [];
    for (let k = 0; k <= n; k++) trimBand.push(hemAt(k).x, hemAt(k).y - w * 0.16);
    for (let k = n; k >= 0; k--) trimBand.push(hemAt(k).x, hemAt(k).y);
    g.poly(trimBand).fill(this.c(c.trim));
    g.poly(trimBand).stroke({ width: this.ow * 0.12, color: out, alpha: 0.7, join: 'round' });
    // The crop top, a band over the chest with a trimmed hem, and the chest under it.
    const hemTop = lerp(s.pelvis, s.chest, 0.5);
    const top = lerp(s.pelvis, s.chest, 1);
    const u = frame(s.pelvis, s.chest);
    const half = w * 1.15 * (this.st.bodyWidthK ?? 1);
    const bob = this.soft.chest.y * w * 0.45;
    const band = [
      hemTop.x + u.nx * half * 0.9,
      hemTop.y + u.ny * half * 0.9,
      top.x + u.nx * half,
      top.y + u.ny * half,
      top.x - u.nx * half,
      top.y - u.ny * half,
      hemTop.x - u.nx * half * 0.9,
      hemTop.y - u.ny * half * 0.9,
    ];
    g.poly(band).fill(this.c(c.top));
    g.poly(band).stroke({ width: this.ow * 0.22, color: out, join: 'round' });
    g.moveTo(band[0]!, band[1]!)
      .lineTo(band[6]!, band[7]!)
      .stroke({ width: w * 0.16, color: this.c(c.trim) });
    const bust = lerp(hemTop, top, 0.62);
    const fx = Math.abs(this.st.bodyWidthK ?? 1) * 0.1;
    // The bust sits inside the shirt (owner, 21/12/2026): filled with the top's own colour, no outline of its own, only a soft shade underneath and a highlight,
    // and it still follows the chest spring.
    const chestSway = this.soft.chest.x * w * 0.5;
    const squash = 1 + this.soft.chest.y * 0.25;
    const bx = bust.x + w * (1.1 + fx) + chestSway;
    const by = bust.y + bob + w * 0.12;
    const rx = (w * 1.3) / squash;
    const ry = w * 1.15 * squash;
    g.ellipse(bx, by + w * 0.12, rx, ry).fill({ color: this.c(c.topShade), alpha: 0.55 });
    g.ellipse(bx, by, rx, ry).fill(this.c(c.top));
    // Form shading (owner, 21/12/2026): the side away from the light and the underside fall into shade, a crease marks the underbust, and a soft highlight sits high on the lit side.
    g.ellipse(bx - this.lx * rx * 0.3, by + ry * 0.28, rx * 0.78, ry * 0.72).fill({
      color: this.c(c.topShade),
      alpha: 0.5,
    });
    g.moveTo(bx - rx * 0.8, by + ry * 0.5)
      .quadraticCurveTo(bx, by + ry * 1.12, bx + rx * 0.8, by + ry * 0.5)
      .stroke({ width: w * 0.12, color: this.c(c.topShade), alpha: 0.85, cap: 'round' });
    g.ellipse(bx + this.lx * rx * 0.32, by - ry * 0.34, rx * 0.3, ry * 0.2).fill({ color: 0xffffff, alpha: 0.42 });
    g.moveTo(bx - rx * 0.1, by - ry * 0.55)
      .quadraticCurveTo(bx + rx * 0.45, by - ry * 0.7, bx + rx * 0.75, by - ry * 0.15)
      .stroke({ width: w * 0.1, color: this.c(c.trim), alpha: 0.55 });
  }

  /**
   * One of Crazella's two high ponytails: tied at the crown with a ribbon, it first rises, then arches back and falls, and swings on its spring behind the
   * motion of the body. The far one is drawn behind the head and a little darker.
   */
  private ponytail(g: Graphics, s: Skel, far: boolean): void {
    const c = this.skin.cheer;
    if (!c) return;
    const r = this.st.headRadius;
    const h = s.head;
    const sp = this.soft.ponytails[far ? 1 : 0];
    const anchor = { x: h.x - r * (far ? 0.25 : 0.5), y: h.y - r * (far ? 1.0 : 0.85) };
    const len = r * (far ? 3.1 : 3.4);
    const sway = Math.sin(this.st.t * 2.2 + (far ? 1 : 0)) * 0.03 * len;
    const tip = {
      x: anchor.x + (-0.5 + sp.x * 1.1) * len + sway,
      y: anchor.y + (0.8 + sp.y * 0.7) * len,
    };
    const ctrl = { x: anchor.x - 0.2 * len + sp.x * 0.35 * len, y: anchor.y - 0.28 * len };
    const colour = this.c(far ? c.hairShade : c.hair);
    const out = this.c(this.P.outline);
    for (const [width, col] of [
      [r * 0.62, out],
      [r * 0.5, colour],
    ] as const) {
      g.moveTo(anchor.x, anchor.y)
        .quadraticCurveTo(ctrl.x, ctrl.y, tip.x, tip.y)
        .stroke({ width, color: col, cap: 'round' });
    }
    g.moveTo(anchor.x, anchor.y)
      .quadraticCurveTo(ctrl.x + r * 0.15, ctrl.y + r * 0.1, tip.x, tip.y)
      .stroke({ width: r * 0.12, color: this.c(toward(c.hair, 0xffffff, 0.35)), alpha: 0.5, cap: 'round' });
    // The ribbon bow at the tie.
    const bow = this.c(c.ribbon);
    g.poly([anchor.x, anchor.y, anchor.x - r * 0.5, anchor.y - r * 0.35, anchor.x - r * 0.5, anchor.y + r * 0.3])
      .fill(bow)
      .stroke({ width: this.ow * 0.14, color: out });
    g.poly([anchor.x, anchor.y, anchor.x + r * 0.45, anchor.y - r * 0.35, anchor.x + r * 0.45, anchor.y + r * 0.3])
      .fill(bow)
      .stroke({ width: this.ow * 0.14, color: out });
    g.circle(anchor.x, anchor.y, r * 0.16).fill(this.c(c.top));
  }

  /** How far the heels raise the whole figure (Stacey), in the rig's metres. */
  get heelM(): number {
    return this.skin.heelM ?? 0;
  }

  /** Where the hover lifts the figure when standing (render only). */
  /** A torn-in-half body has no legs to stand on: its torn edge rests on the floor. */
  get torsoOnly(): boolean {
    return !!this.skin.noLegs;
  }

  get hoverM(): number {
    return this.skin.hoverM ?? 0;
  }

  /**
   * Layered feathered wings from the shoulder blades, behind the whole body. Folded (spread 0) they hang down the
   * back; spread (1) the leading edge lifts up and back and the feathers fan out. A beat sweeps the whole wing, and
   * the far wing sits a little higher, darker and out of step, so they read as a pair from the side.
   */
  private wings(g: Graphics, fire: Graphics, s: Skel): void {
    const wing = this.skin.wings;
    if (!wing) return;
    const { t, w } = this.st;
    const spread = Math.min(1, Math.max(-0.2, this.st.wingSpread ?? 0.3));
    const flap = this.st.wingFlap ?? 0;
    const root = {
      x: s.neck.x + (s.chest.x - s.neck.x) * 0.3 - w * 0.55,
      y: s.neck.y + (s.chest.y - s.neck.y) * 0.3,
    };
    const feathers = 7;
    for (const far of [true, false]) {
      const beat = Math.sin(t * (1.6 + flap * 5) + (far ? 0.9 : 0)) * (0.07 + flap * 0.2);
      // Angle from straight up, turning backward (so 180 degrees hangs straight down).
      const lead =
        ((165 - 105 * Math.max(0, spread)) * Math.PI) / 180 +
        beat -
        (far ? 0.14 : 0) +
        (spread < 0 ? -spread * 0.5 : 0);
      const fan = ((5 + 8 * Math.max(0, spread)) * Math.PI) / 180;
      const reach = 0.78 + 0.5 * Math.max(0, spread);
      const colour = this.c(far ? wing.featherShade : wing.feather);
      const ox = far ? w * 0.4 : 0;
      const oy = far ? -w * 0.5 : 0;
      for (let k = feathers - 1; k >= 0; k--) {
        const a = lead + k * fan;
        const len = reach * (1 - 0.38 * (k / (feathers - 1)));
        const ux = -Math.sin(a);
        const uy = -Math.cos(a);
        const px = -uy;
        const py = ux;
        const wd = w * (2.1 - 0.4 * (k / feathers));
        const sx = root.x + ox + ux * w * 0.5;
        const sy = root.y + oy + uy * w * 0.5;
        const mx = sx + ux * len * 0.55;
        const my = sy + uy * len * 0.55;
        const tx = sx + ux * len;
        const ty = sy + uy * len;
        const pts = [
          sx + px * wd * 0.35,
          sy + py * wd * 0.35,
          mx + px * wd,
          my + py * wd,
          tx,
          ty,
          mx - px * wd * 0.8,
          my - py * wd * 0.8,
          sx - px * wd * 0.35,
          sy - py * wd * 0.35,
        ];
        g.poly(pts).fill({ color: colour, alpha: 1 });
        g.poly(pts).stroke({ width: w * 0.28, color: this.c(wing.edge), alpha: far ? 0.8 : 1, join: 'round' });
        // The quill and a pale-blue light along each tip.
        g.moveTo(sx, sy)
          .lineTo(tx, ty)
          .stroke({ width: w * 0.1, color: this.c(wing.featherShade), alpha: 0.9 });
        fire
          .moveTo(mx, my)
          .lineTo(tx, ty)
          .stroke({ width: w * 0.22, color: wing.glow, alpha: (far ? 0.2 : 0.35) + flap * 0.25, cap: 'round' });
      }
    }
  }

  /**
   * Vesper's cape (owner reference, 02/12/2026): a long black cape from the shoulders that streams back with speed, its red lining showing along the
   * lower and trailing part and through a jagged, torn hem, and the back half of a tall pointed collar rising behind the head.
   */
  private cape(g: Graphics, s: Skel): void {
    const cape = this.skin.cape;
    if (!cape) return;
    const { w, hemY, trail, sway } = this.coatFrame(s);
    const H = Math.max(0.3, Math.hypot(s.neck.x - s.pelvis.x, s.neck.y - s.pelvis.y));
    const ax = s.neck.x - 0.02 * H;
    const ay = s.neck.y + 0.03 * H;
    const hem = hemY + 0.05 * H;
    const stream = 0.7 * H + trail * 2.4;
    /** A jagged edge from (x0,y0) to (x1,y1): `n` spikes of depth `d`. */
    const jag = (x0: number, y0: number, x1: number, y1: number, n: number, d: number, seed: number): number[] => {
      const out: number[] = [];
      for (let k = 0; k <= n * 2; k++) {
        const f = k / (n * 2);
        const spike = k % 2 === 1 ? d * (0.7 + 0.5 * Math.sin(seed + k * 2.1)) : 0;
        out.push(x0 + (x1 - x0) * f, y0 + (y1 - y0) * f + spike);
      }
      return out;
    };
    // The whole cape in red (the lining), swept back and ending in a jagged hem.
    const lining = [
      ax + 0.1 * H,
      ay,
      ax - 0.12 * H,
      ay - 0.02 * H,
      ax - 0.3 * H - stream * 0.3,
      ay + 0.35 * H,
      ax - 0.1 * H - stream,
      hem - 0.1 * H,
    ];
    lining.push(...jag(ax - 0.1 * H - stream, hem - 0.1 * H, ax + 0.14 * H, hem, 5, 0.11 * H, 1.3 + sway(1) * 6));
    g.poly(lining).fill({ color: this.c(cape.lining), alpha: 1 });
    g.poly(lining).stroke({ width: w * 0.3, color: this.c(cape.shade), alpha: 1, join: 'round' });
    // The black outside: the upper, shoulder-side part, ending in its own torn edge so the red shows beneath and behind it.
    const black = [
      ax + 0.08 * H,
      ay,
      ax - 0.12 * H,
      ay - 0.02 * H,
      ax - 0.26 * H - stream * 0.3,
      ay + 0.3 * H,
      ax - 0.1 * H - stream * 0.6,
      hem - 0.46 * H,
    ];
    black.push(...jag(ax - 0.1 * H - stream * 0.6, hem - 0.46 * H, ax + 0.1 * H, hem - 0.6 * H, 4, 0.14 * H, 0.4));
    g.poly(black).fill({ color: this.c(cape.cloth), alpha: 1 });
    g.poly(black).stroke({ width: w * 0.22, color: this.c(cape.shade), alpha: 1, join: 'round' });
    if (cape.collar) this.collar(g, s, H);
  }

  /**
   * The upright Dracula collar (Vesper): black outside, red inside, rising from the back of the shoulders and the neckline to two points that lift up and a little
   * outward beside the back and sides of the head. It is drawn before the head and neck, so they always cover it: it can never reach the chin or the face.
   */
  private collar(g: Graphics, s: Skel, H: number): void {
    const cape = this.skin.cape;
    if (!cape) return;
    const nx = s.neck.x;
    const ny = s.neck.y;
    const outer = [
      nx - 0.16 * H,
      ny + 0.16 * H, // back of the shoulder line
      nx - 0.52 * H,
      ny - 0.56 * H, // the back point, up and outward
      nx - 0.1 * H,
      ny - 0.08 * H, // the notch behind the neck
      nx + 0.12 * H,
      ny - 0.08 * H,
      nx + 0.46 * H,
      ny - 0.52 * H, // the side point, up and outward behind the head
      nx + 0.2 * H,
      ny + 0.16 * H,
    ];
    const inner = [
      nx - 0.11 * H,
      ny + 0.12 * H,
      nx - 0.44 * H,
      ny - 0.46 * H,
      nx - 0.08 * H,
      ny - 0.03 * H,
      nx + 0.1 * H,
      ny - 0.03 * H,
      nx + 0.39 * H,
      ny - 0.43 * H,
      nx + 0.15 * H,
      ny + 0.12 * H,
    ];
    g.poly(outer).fill({ color: this.c(cape.cloth), alpha: 1 });
    g.poly(inner).fill({ color: this.c(cape.lining), alpha: 1 });
    g.poly(outer).stroke({ width: this.st.w * 0.2, color: this.c(cape.shade), alpha: 1, join: 'round' });
  }

  /**
   * Vesper's formal dress over the torso (owner reference): a white lace cravat with a red gem at the throat, the black waistcoat's silver buttons,
   * the front point of the collar, and white cuffs at both wrists.
   */
  private formalDress(g: Graphics, s: Skel): void {
    const cape = this.skin.cape;
    if (!cape) return;
    const H = Math.max(0.3, Math.hypot(s.neck.x - s.pelvis.x, s.neck.y - s.pelvis.y));
    const nx = s.neck.x;
    const ny = s.neck.y;
    const spine = (k: number): Point => lerp(s.neck, s.chest, k);
    // The cravat: a white frill with scalloped edges, and a red gem.
    const c0 = { x: nx + 0.07 * H, y: ny + 0.02 * H };
    g.poly([
      c0.x - 0.05 * H,
      c0.y,
      c0.x + 0.08 * H,
      c0.y + 0.01 * H,
      c0.x + 0.1 * H,
      c0.y + 0.14 * H,
      c0.x + 0.07 * H,
      c0.y + 0.2 * H,
      c0.x + 0.02 * H,
      c0.y + 0.15 * H,
      c0.x - 0.02 * H,
      c0.y + 0.24 * H,
      c0.x - 0.07 * H,
      c0.y + 0.1 * H,
    ]).fill({ color: this.c(0xf4f0ea), alpha: 1 });
    g.poly([c0.x - 0.02 * H, c0.y + 0.03 * H, c0.x + 0.02 * H, c0.y + 0.1 * H, c0.x - 0.01 * H, c0.y + 0.17 * H]).fill({
      color: this.c(0xcfc8c2),
      alpha: 0.8,
    });
    const gem = { x: c0.x + 0.02 * H, y: c0.y + 0.02 * H };
    g.poly([gem.x, gem.y - 0.035 * H, gem.x + 0.03 * H, gem.y, gem.x, gem.y + 0.035 * H, gem.x - 0.03 * H, gem.y]).fill(
      { color: this.c(0xe5242e), alpha: 1 },
    );
    // Silver waistcoat buttons down the front of the torso.
    for (const k of [0.45, 0.65, 0.85]) {
      const b = spine(k);
      g.circle(b.x + 0.06 * H, b.y + 0.1 * H, this.st.w * 0.28).fill({ color: this.c(0xd7dae0), alpha: 1 });
    }
    // White cuffs at the wrists.
    for (const arm of [s.armBack, s.armFront]) {
      const a = lerp(arm[1]!, arm[2]!, 0.72);
      const b = lerp(arm[1]!, arm[2]!, 0.9);
      g.moveTo(a.x, a.y)
        .lineTo(b.x, b.y)
        .stroke({ width: this.st.w * 1.9, color: this.c(0xf4f0ea), alpha: 1, cap: 'butt' });
    }
  }

  /**
   * Rawa's hair (owner redesign, 02/12/2026): long swamp-kelp strands that hang DOWN from the crown, back and sides of the head past the neck, in
   * drooping, slightly wavy curtains that sway with the body and trail a little behind him when he moves. Nothing stands upright and nothing crosses
   * the face.
   */
  private kelpHair(g: Graphics, s: Skel): void {
    const hair = this.skin.hair;
    if (!hair) return;
    const r = this.st.headRadius;
    const { t } = this.st;
    const motion = this.st.motion;
    const h = s.head;
    for (let i = 0; i < hair.strands; i++) {
      const k = i / (hair.strands - 1);
      const a = -Math.PI * 0.97 + k * Math.PI * 0.72; // from the back of the head over the crown to just short of the brow
      const rootX = h.x + Math.cos(a) * r * 0.9;
      const rootY = h.y + Math.sin(a) * r * 0.9;
      const len = r * (2.3 + 1.2 * (((i * 7) % 5) / 4));
      const sway = Math.sin(t * 2.6 + i * 1.3) * r * (0.12 + 0.22 * motion);
      const trail = -r * (0.25 + 1.0 * motion); // hangs behind him a little, more when he runs
      const out = Math.cos(a) * r * 0.35; // the strand first leaves the head outward, then gravity takes it
      const mid = { x: rootX + out + trail * 0.35 + sway * 0.6, y: rootY + len * 0.45 };
      const tip = { x: rootX + out * 0.8 + trail + sway * 1.5, y: rootY + len };
      const col = this.c(i % 2 === 0 ? hair.colour : hair.shade);
      g.moveTo(rootX, rootY)
        .quadraticCurveTo(mid.x, mid.y, tip.x, tip.y)
        .stroke({ width: r * 0.3, color: this.c(this.P.outline), cap: 'round' });
      g.moveTo(rootX, rootY)
        .quadraticCurveTo(mid.x, mid.y, tip.x, tip.y)
        .stroke({ width: r * 0.19, color: col, cap: 'round' });
    }
  }

  /** Vesper as a bat: a small dark body with ears and a red eye, and two scalloped wings, red-lined, beating fast. */
  private batShape(g: Graphics, s: Skel): void {
    const cape = this.skin.cape;
    if (!cape) return;
    const H = Math.max(0.3, Math.hypot(s.neck.x - s.pelvis.x, s.neck.y - s.pelvis.y));
    const c = lerp(s.pelvis, s.neck, 0.55);
    const t = this.st.t;
    const w = this.st.w;
    for (const far of [true, false]) {
      const beat = Math.sin(t * 17 + (far ? 0.8 : 0));
      const lift = 0.25 + 0.75 * (0.5 + 0.5 * beat); // 0.25 wings low .. 1 wings high
      const ox = far ? 0.06 * H : 0;
      const oy = far ? -0.05 * H : 0;
      const root = { x: c.x - 0.02 * H + ox, y: c.y - 0.06 * H + oy };
      const tip = { x: root.x - (far ? 0.75 : 0.9) * H, y: root.y - (0.2 + 1.1 * lift) * H * (far ? 0.85 : 1) };
      const lowRoot = { x: root.x + 0.04 * H, y: root.y + 0.14 * H };
      const pts = [
        root.x,
        root.y,
        root.x - 0.3 * H,
        root.y - (0.15 + 0.7 * lift) * H,
        tip.x,
        tip.y,
        tip.x + 0.24 * H,
        tip.y + 0.3 * H * (1.2 - lift),
        tip.x + 0.44 * H,
        tip.y + 0.3 * H + 0.3 * H,
        tip.x + 0.68 * H,
        tip.y + 0.5 * H + 0.3 * H,
        lowRoot.x,
        lowRoot.y,
      ];
      g.poly(pts).fill({ color: this.c(far ? cape.shade : cape.lining), alpha: 1 });
      g.poly(pts.map((v, i) => (i % 2 === 0 ? root.x + (v - root.x) * 0.82 : root.y + (v - root.y) * 0.82))).fill({
        color: this.c(cape.cloth),
        alpha: 1,
      });
      g.poly(pts).stroke({ width: w * 0.22, color: this.c(cape.shade), alpha: 1, join: 'round' });
    }
    g.ellipse(c.x, c.y, 0.22 * H, 0.3 * H)
      .fill({ color: this.c(cape.cloth), alpha: 1 })
      .stroke({ width: w * 0.22, color: this.c(cape.shade), alpha: 1 });
    const hd = { x: c.x + 0.22 * H, y: c.y - 0.14 * H };
    g.circle(hd.x, hd.y, 0.11 * H)
      .fill({ color: this.c(cape.cloth), alpha: 1 })
      .stroke({ width: w * 0.2, color: this.c(cape.shade), alpha: 1 });
    g.poly([hd.x - 0.06 * H, hd.y - 0.08 * H, hd.x - 0.02 * H, hd.y - 0.2 * H, hd.x + 0.02 * H, hd.y - 0.09 * H]).fill({
      color: this.c(cape.cloth),
      alpha: 1,
    });
    g.poly([hd.x + 0.03 * H, hd.y - 0.09 * H, hd.x + 0.09 * H, hd.y - 0.2 * H, hd.x + 0.1 * H, hd.y - 0.06 * H]).fill({
      color: this.c(cape.cloth),
      alpha: 1,
    });
    g.circle(hd.x + 0.06 * H, hd.y - 0.01 * H, 0.025 * H).fill({ color: this.c(0xe5242e), alpha: 1 });
  }

  // ---------------------------------------------------------------- colour helpers

  private c(colour: number): number {
    const tinted = this.st.tint ? toward(colour, this.st.tint.colour, this.st.tint.k) : colour;
    return toward(tinted, this.st.flashColour, this.st.flash);
  }

  /** Which side of p→q faces the light: +1 or −1 (sign of the normal). */
  private litSide(p: Point, q: Point): number {
    const { nx, ny } = frame(p, q);
    return nx * this.lx + ny * this.ly >= 0 ? 1 : -1;
  }

  /**
   * A painted skin segment: outline, mid tone, shadow side, lit side, and a warm rim of fire-light
   * on the shadow edge. `far` darkens it (the limb on the far side of the body).
   */
  private flesh(g: Graphics, p: Point, q: Point, ra: number, rb: number, far: boolean, outlined = true): void {
    const o = this.ow * 0.32;
    const base = this.c(far ? this.P.skinBack : this.P.skin);
    if (outlined) capsule(g, p, q, ra + o, rb + o, this.c(this.P.outline));
    capsule(g, p, q, ra, rb, base);
    const side = this.litSide(p, q);
    band(
      g,
      p,
      q,
      ra,
      rb,
      -side,
      0.2,
      1,
      this.c(far ? toward(this.P.skinShade, 0x000000, 0.25) : this.P.skinShade),
      0.85,
    );
    band(g, p, q, ra, rb, side, 0.1, 0.75, this.c(this.P.skinLit), far ? 0.35 : 0.7);
    band(g, p, q, ra, rb, -side, 0.84, 0.98, this.c(this.P.rim), far ? 0.25 : 0.55);
  }

  /** An armour plate along p→q (charcoal with a lit edge and a glowing seam). */
  private plate(
    g: Graphics,
    fire: Graphics,
    p: Point,
    q: Point,
    ra: number,
    rb: number,
    far: boolean,
    seam = true,
    sleeve = false,
  ): void {
    const o = this.st.w * 0.3;
    const shape = sleeve ? sleeveQuad : capsule;
    shape(g, p, q, ra + o, rb + o, this.c(this.P.armourEdge));
    shape(g, p, q, ra, rb, this.c(far ? toward(this.P.armour, 0x000000, 0.3) : this.P.armour));
    band(g, p, q, ra, rb, this.litSide(p, q), 0.25, 0.85, this.c(this.P.armourLit), far ? 0.4 : 0.8);
    if (!seam || this.P.seam === null) return;
    // The glowing seam down the plate's middle.
    const { nx, ny } = frame(p, q);
    const off = -this.litSide(p, q) * 0.15;
    fire
      .moveTo(p.x + nx * ra * off, p.y + ny * ra * off)
      .lineTo(q.x + nx * rb * off, q.y + ny * rb * off)
      .stroke({ width: this.st.w * 0.16, color: this.P.seam, alpha: far ? 0.35 : 0.75, cap: 'round' });
  }

  /** A trouser leg: the cloth plate, or (a `pants` skin) own-coloured cloth with a ragged torn hem and a rip showing the skin. */
  private trouserPlate(g: Graphics, fire: Graphics, p: Point, q: Point, ra: number, rb: number, far: boolean): void {
    const pants = this.skin.pants;
    if (!pants) {
      this.plate(g, fire, p, q, ra, rb, far, false, false);
      return;
    }
    const o = this.st.w * 0.3;
    capsule(g, p, q, ra + o, rb + o, this.c(pants.edge));
    capsule(g, p, q, ra, rb, this.c(far ? toward(pants.cloth, 0x000000, 0.3) : pants.cloth));
    band(g, p, q, ra, rb, this.litSide(p, q), 0.25, 0.85, this.c(pants.lit), far ? 0.3 : 0.6);
    // A torn patch across the middle (the skin showing) and a ragged lower edge.
    const { nx, ny, ux, uy, l } = frame(p, q);
    const rip = lerp(p, q, 0.55);
    g.poly([
      rip.x + nx * ra * 0.7,
      rip.y + ny * ra * 0.7,
      rip.x + ux * l * 0.1,
      rip.y + uy * l * 0.1,
      rip.x - nx * ra * 0.2,
      rip.y - ny * ra * 0.2,
    ]).fill(this.c(toward(this.P.skin, 0x000000, far ? 0.4 : 0.1)));
    const hem = lerp(p, q, 0.97);
    for (const k of [-0.6, 0, 0.6]) {
      const tip = { x: hem.x + nx * rb * k + ux * l * 0.07, y: hem.y + ny * rb * k + uy * l * 0.07 };
      g.poly([
        hem.x + nx * rb * (k - 0.3),
        hem.y + ny * rb * (k - 0.3),
        tip.x,
        tip.y,
        hem.x + nx * rb * (k + 0.3),
        hem.y + ny * rb * (k + 0.3),
      ]).fill(this.c(far ? toward(pants.cloth, 0x000000, 0.3) : pants.cloth));
    }
  }

  /** A pulsing lava vein: a jagged glowing line from p to q. */
  private vein(fire: Graphics, p: Point, q: Point, seed: number, far: boolean): void {
    if (this.P.glow === null || this.P.lava === null) return;
    const { nx, ny } = frame(p, q);
    const t = this.st.t;
    const pulse = 0.55 + 0.3 * Math.sin(t * 5 + seed * 2.1) + 0.15 * Math.sin(t * 13 + seed);
    const pts: Point[] = [];
    for (let i = 0; i <= 4; i++) {
      const k = i / 4;
      const j = (i % 2 ? 1 : -1) * this.st.w * 0.12 * (0.6 + 0.4 * Math.sin(seed * 3 + i));
      pts.push({ x: p.x + (q.x - p.x) * k + nx * j, y: p.y + (q.y - p.y) * k + ny * j });
    }
    for (const [width, colour, alpha] of [
      [this.st.w * 0.34, this.P.glow, 0.25],
      [this.st.w * 0.12, this.P.lava, 0.9],
    ] as const) {
      fire.moveTo(pts[0]!.x, pts[0]!.y);
      for (const v of pts.slice(1)) fire.lineTo(v.x, v.y);
      fire.stroke({ width, color: colour, alpha: alpha * pulse * (far ? 0.5 : 1), cap: 'round', join: 'round' });
    }
  }

  // ---------------------------------------------------------------- body parts

  /** A ball joint (mannequin skins): a shaded sphere at the joint. */
  private joint(g: Graphics, c: Point, r: number, far: boolean): void {
    if (!this.skin.gear.joints) return;
    g.circle(c.x, c.y, r + this.ow * 0.2).fill(this.c(this.P.outline));
    g.circle(c.x, c.y, r).fill(this.c(far ? toward(this.P.armour, 0x000000, 0.25) : this.P.armour));
    g.circle(c.x + this.lx * r * 0.3, c.y + this.ly * r * 0.3, r * 0.45).fill({
      color: this.c(this.P.armourLit),
      alpha: 0.8,
    });
  }

  /** Both segments' outlines first, so a heavy limb has one silhouette with no outlined ring where the two meet. */
  private limbOutline(g: Graphics, a: [Point, Point, number, number], b: [Point, Point, number, number]): void {
    const o = this.ow * 0.32;
    const col = this.c(this.P.outline);
    capsule(g, a[0], a[1], a[2] + o, a[3] + o, col);
    capsule(g, b[0], b[1], b[2] + o, b[3] + o, col);
  }

  /**
   * Heavy build elbow: a filled knuckle of flesh that joins upper arm and forearm without an outlined ring, a fold crease on the inner side, and stitched scars and rot
   * patches along the arm so it reads as torn, mottled skin (owner 20/12/2026).
   */
  private heavyElbow(g: Graphics, sh: Point, el: Point, hand: Point, far: boolean): void {
    const w = this.st.w;
    const base = this.c(far ? this.P.skinBack : this.P.skin);
    const shade = this.c(far ? toward(this.P.skinShade, 0x000000, 0.25) : this.P.skinShade);
    const ink = this.c(this.P.outline);
    const u = frame(sh, el);
    const f = frame(el, hand);
    const side = this.litSide(sh, el);
    g.circle(el.x, el.y, w * 0.46).fill(base);
    // Fold crease on the inside of the bend.
    const cx = el.x - side * (u.uy + f.uy) * w * 0.12;
    const cy = el.y + side * (u.ux + f.ux) * w * 0.12;
    g.moveTo(cx - u.ux * w * 0.3, cy - u.uy * w * 0.3)
      .quadraticCurveTo(cx, cy, cx + f.ux * w * 0.3, cy + f.uy * w * 0.3)
      .stroke({ width: w * 0.09, color: ink, alpha: far ? 0.5 : 0.8 });
    if (far) return;
    // A stitched scar across the upper arm and rotten patches on the forearm.
    const sc = lerp(sh, el, 0.62);
    for (let i = -1; i <= 1; i++) {
      const o = i * w * 0.2;
      g.moveTo(sc.x + u.ux * o - u.uy * w * 0.17, sc.y + u.uy * o + u.ux * w * 0.17)
        .lineTo(sc.x + u.ux * o + u.uy * w * 0.17, sc.y + u.uy * o - u.ux * w * 0.17)
        .stroke({ width: w * 0.06, color: ink, alpha: 0.7 });
    }
    blotch(g, lerp(el, hand, 0.3), f.ux, f.uy, f.l * 0.12, w * 0.2, shade, 0.6);
    blotch(g, lerp(sh, el, 0.2), u.ux, u.uy, u.l * 0.1, w * 0.18, shade, 0.5);
  }

  private arm(g: Graphics, fire: Graphics, pts: readonly Point[], far: boolean): void {
    const [sh, el, hand] = pts as [Point, Point, Point];
    const w = this.st.w;
    const m = this.skin.muscle;
    const gear = this.skin.gear;
    const solid = this.skin.heavyBuild === true;
    if (solid)
      this.limbOutline(g, [sh, el, w * (0.5 + 0.16 * Math.min(1.4, m)), w * 0.47], [el, hand, w * 0.52, w * 0.4]);
    // Upper arm with the biceps/triceps mass and a deltoid cap over the shoulder.
    this.flesh(g, sh, el, w * (0.5 + 0.16 * Math.min(1.4, m)), w * 0.47, far, !solid);
    const u = frame(sh, el);
    const _bi = lerp(sh, el, 0.45);
    const _front = this.litSide(sh, el);
    const plain = this.skin.heavyBuild === true;
    // Forearm, tapering to the wrist; bracers or wraps over its lower part; a flared sleeve cuff
    // on a robe or cloak.
    this.flesh(g, el, hand, w * 0.52, w * 0.4, far, !solid);
    if (this.skin.torsoCloth !== undefined) {
      // A suit sleeve from the shoulder to just short of the cuff: black cloth with a lit fold, so only the hands and face stay bare.
      const wrist = lerp(el, hand, 0.74);
      const cloth = this.c(far ? toward(this.skin.torsoCloth, 0x000000, 0.35) : this.skin.torsoCloth);
      const o = w * 0.26;
      capsule(g, sh, el, w * 0.58 + o, w * 0.5 + o, this.c(this.P.outline));
      capsule(g, el, wrist, w * 0.5 + o, w * 0.42 + o, this.c(this.P.outline));
      capsule(g, sh, el, w * 0.58, w * 0.5, cloth);
      capsule(g, el, wrist, w * 0.5, w * 0.42, cloth);
      band(g, sh, el, w * 0.58, w * 0.5, this.litSide(sh, el), 0.2, 0.8, this.c(this.P.armourLit), far ? 0.25 : 0.55);
      band(
        g,
        el,
        wrist,
        w * 0.5,
        w * 0.42,
        this.litSide(el, wrist),
        0.2,
        0.8,
        this.c(this.P.armourLit),
        far ? 0.25 : 0.55,
      );
    }
    if (gear.bracers)
      this.plate(g, fire, lerp(el, hand, 0.35), lerp(el, hand, 0.92), w * 0.5, w * 0.44, far, true, true);
    if (this.skin.tribal) {
      this.wrapBand(g, el, hand, 0.3, 0.84, w * 0.56, far);
      this.featherPauldron(g, sh, el, far);
    }
    if (this.skin.garment) this.cuff(g, el, hand, far);
    if (this.skin.elder) drawElderSleeve(g, pts, far, this.elderState(this.skin.elder));
    if (this.skin.robe) this.robeSleeve(g, sh, el, hand, far);
    if (this.skin.fire.veins) this.vein(fire, lerp(sh, el, 0.15), lerp(sh, el, 0.85), far ? 3 : 1, far);
    if (this.skin.slimed && !far) {
      const pc = this.c(this.skin.slimed.patch);
      blotch(g, lerp(sh, el, 0.35), u.ux, u.uy, u.l * 0.2, w * 0.34, pc, 0.9);
      blotch(g, lerp(el, hand, 0.55), u.ux, u.uy, u.l * 0.14, w * 0.26, pc, 0.9);
    }
    if (solid) this.heavyElbow(g, sh, el, hand, far);
    if (!plain && !this.skin.robe && !this.skin.tribal) this.joint(g, el, w * 0.3, far);
    // The shoulder: an armour guard, a bone pauldron, a mannequin joint, or a deltoid cap.
    const capR = w * 0.55;
    const capC = lerp(sh, el, 0.12);
    if (!far && gear.shoulder === 'guard') {
      g.circle(capC.x, capC.y, capR + w * 0.22).fill(this.c(this.P.armourEdge));
      g.circle(capC.x, capC.y, capR).fill(this.c(this.P.armour));
      g.circle(capC.x + this.lx * capR * 0.3, capC.y + this.ly * capR * 0.3, capR * 0.55).fill({
        color: this.c(this.P.armourLit),
        alpha: 0.8,
      });
      if (this.P.seam !== null)
        arcPath(fire, capC.x, capC.y, capR * 0.82, Math.PI * 0.15, Math.PI * 0.95).stroke({
          width: w * 0.14,
          color: this.P.seam,
          alpha: 0.75,
        });
    } else if (!far && gear.shoulder === 'bone') {
      this.bonePauldron(g, sh);
    } else if (gear.joints && !plain && !this.skin.tribal) {
      // (Kahrok's leather shoulder guard covers the joint, so no ball is drawn over it.)
      // A brute's shoulder is a big round ball (Titan's reference); a mannequin's a small joint.
      this.joint(g, m > 1.2 ? capC : sh, m > 1.2 ? w * 0.66 : w * 0.36, far);
    }
    this.fist(g, fire, el, hand, far);
  }

  /** The robe's long skirt: open, swept back, with the dark front panel, hem stripe and a wave swirl. Follows the legs, so it moves with every step and kick. */
  private robeSkirt(g: Graphics, s: Skel): void {
    const rb = this.skin.robe!;
    const w = this.st.w;
    const [cloth, lit, shade] = rb.cloth;
    const t = this.st.t;
    const top = s.pelvis.y - w * 0.3;
    const hF = lerp(s.legFront[1]!, s.legFront[2]!, 0.82);
    const hB = lerp(s.legBack[1]!, s.legBack[2]!, 0.82);
    const hemY = Math.max(hF.y, hB.y);
    const frontX = Math.max(hF.x, hB.x) + w * 1.1;
    const flutter = 1 + 0.12 * Math.sin(t * 3.1);
    const backX = Math.min(hF.x, hB.x) - w * 1.5 * flutter;
    const wf = s.pelvis.x + w * 0.95;
    const wb = s.pelvis.x - w * 0.95;
    const midX = (frontX + backX) / 2;
    const shape = (grow: number): number[] => [
      wb - grow,
      top - grow,
      wf + grow,
      top - grow,
      frontX + grow,
      hemY - w * 0.6 + grow,
      midX + w * 0.5,
      hemY + w * 0.05 + grow,
      backX - grow,
      hemY + w * 0.5 + grow,
    ];
    g.poly(shape(this.ow * 0.28)).fill(this.c(this.P.outline));
    g.poly(shape(0)).fill(this.c(cloth));
    // The shaded half (away from the light) and a lit edge.
    g.poly([wb, top, s.pelvis.x, top, midX + w * 0.5, hemY + w * 0.05, backX, hemY + w * 0.5]).fill({
      color: this.c(shade),
      alpha: 0.7,
    });
    g.moveTo(wf, top + w * 0.2)
      .lineTo(frontX - w * 0.1, hemY - w * 0.7)
      .stroke({ width: w * 0.16, color: this.c(lit), alpha: 0.7, cap: 'round' });
    // The dark-blue front panel hanging from the sash, narrowing slightly at the hem, with a light edge.
    const px = s.pelvis.x + (frontX - s.pelvis.x) * 0.5;
    const panel = (grow: number): number[] => [
      s.pelvis.x + w * 0.15 - w * 0.3 - grow,
      top + w * 0.3,
      s.pelvis.x + w * 0.15 + w * 0.3 + grow,
      top + w * 0.3,
      px + w * 0.55 + grow,
      hemY - w * 0.55 + grow,
      px - w * 0.35 - grow,
      hemY - w * 0.2 + grow,
    ];
    g.poly(panel(this.ow * 0.12)).fill(this.c(this.P.outline));
    g.poly(panel(0)).fill(this.c(rb.panel));
    // Folds.
    for (const k of [0.25, 0.7]) {
      const x0 = wb + (wf - wb) * k;
      const x1 = backX + (frontX - backX) * k;
      g.moveTo(x0, top + w * 0.4)
        .quadraticCurveTo((x0 + x1) / 2 - w * 0.2, (top + hemY) / 2, x1, hemY - w * 0.3)
        .stroke({ width: w * 0.08, color: this.c(shade), alpha: 0.8, cap: 'round' });
    }
    // A light-blue hem stripe and a wave swirl above it.
    g.moveTo(backX, hemY + w * 0.5 - w * 0.3)
      .lineTo(midX + w * 0.5, hemY + w * 0.05 - w * 0.3)
      .lineTo(frontX, hemY - w * 0.6 - w * 0.25)
      .stroke({ width: w * 0.16, color: this.c(rb.trim), alpha: 0.95, cap: 'round', join: 'round' });
    const cx = backX + (frontX - backX) * 0.42;
    const cy = hemY - w * 1.25;
    const turns = 1.7;
    const spiral: number[] = [];
    for (let i = 0; i <= 22; i++) {
      const a = (i / 22) * turns * Math.PI * 2 + Math.PI * 0.2;
      const r = w * (0.12 + 0.95 * (1 - i / 22));
      spiral.push(cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.85);
    }
    g.moveTo(spiral[0]!, spiral[1]!);
    for (let i = 2; i < spiral.length; i += 2) g.lineTo(spiral[i]!, spiral[i + 1]!);
    g.stroke({ width: w * 0.18, color: this.c(rb.trim), alpha: 0.95, cap: 'round', join: 'round' });
    g.moveTo(cx - w * 1.1, cy + w * 0.35)
      .quadraticCurveTo(cx - w * 0.5, cy + w * 0.15, cx - w * 0.1, cy + w * 0.5)
      .stroke({ width: w * 0.11, color: this.c(rb.trim), alpha: 0.9, cap: 'round' });
  }

  /** The robe over the torso: white lapels, the dark front strip, and the knotted sash with its tails. */
  private robeBody(g: Graphics, s: Skel): void {
    const rb = this.skin.robe!;
    const w = this.st.w;
    const [cloth, lit, shade] = rb.cloth;
    const u = frame(s.pelvis, s.chest);
    const half = (k: number) => w * (0.95 + 0.1 * k);
    const at = (k: number, off: number): Point => ({
      x: s.pelvis.x + (s.chest.x - s.pelvis.x) * k + u.nx * off,
      y: s.pelvis.y + (s.chest.y - s.pelvis.y) * k + u.ny * off,
    });
    const body = (grow: number): number[] => [
      at(-0.05, -half(0) - grow).x,
      at(-0.05, -half(0) - grow).y,
      at(-0.05, half(0) + grow).x,
      at(-0.05, half(0) + grow).y,
      at(1.02, half(1) + grow).x,
      at(1.02, half(1) + grow).y,
      at(1.02, -half(1) - grow).x,
      at(1.02, -half(1) - grow).y,
    ];
    g.poly(body(this.ow * 0.28)).fill(this.c(this.P.outline));
    g.poly(body(0)).fill(this.c(cloth));
    g.poly([
      at(-0.05, -half(0)).x,
      at(-0.05, -half(0)).y,
      at(-0.05, 0).x,
      at(-0.05, 0).y,
      at(1.02, 0).x,
      at(1.02, 0).y,
      at(1.02, -half(1)).x,
      at(1.02, -half(1)).y,
    ]).fill({
      color: this.c(shade),
      alpha: 0.55,
    });
    // The dark inner strip down the chest, bordered by a light stripe along the lapel.
    const strip = [at(0.25, 0.05), at(0.25, w * 0.45), at(1.0, w * 0.55), at(1.0, w * 0.05)];
    g.poly(strip.flatMap((p) => [p.x, p.y])).fill(this.c(rb.panel));
    g.moveTo(at(0.25, w * 0.62).x, at(0.25, w * 0.62).y)
      .lineTo(at(1.0, w * 0.72).x, at(1.0, w * 0.72).y)
      .stroke({ width: w * 0.14, color: this.c(rb.trim), alpha: 0.95, cap: 'round' });
    g.moveTo(at(0.3, -w * 0.5).x, at(0.3, -w * 0.5).y)
      .lineTo(at(0.95, -w * 0.4).x, at(0.95, -w * 0.4).y)
      .stroke({ width: w * 0.1, color: this.c(lit), alpha: 0.8, cap: 'round' });
    // The sash: a broad dark band round the waist, a knot at the front and two tails.
    const sash = (grow: number): number[] => [
      at(-0.06, -half(0) - grow).x,
      at(-0.06, -half(0) - grow).y,
      at(-0.06, half(0) + grow).x,
      at(-0.06, half(0) + grow).y,
      at(0.2, half(0) + grow).x,
      at(0.2, half(0) + grow).y,
      at(0.2, -half(0) - grow).x,
      at(0.2, -half(0) - grow).y,
    ];
    g.poly(sash(this.ow * 0.22)).fill(this.c(rb.sashEdge));
    g.poly(sash(0)).fill(this.c(rb.sash));
    const knot = at(0.07, w * 0.8);
    g.circle(knot.x, knot.y, w * 0.4 + this.ow * 0.2).fill(this.c(rb.sashEdge));
    g.circle(knot.x, knot.y, w * 0.4).fill(this.c(rb.sash));
    for (const d of [-0.25, 0.3]) {
      g.poly([knot.x, knot.y, knot.x + w * (0.35 + d), knot.y + w * 1.6, knot.x + w * (0.8 + d), knot.y + w * 1.5])
        .fill(this.c(rb.sash))
        .stroke({ width: this.ow * 0.22, color: this.c(rb.sashEdge) });
    }
  }

  /** The raised collar: a tall white stand-up collar round the neck with a light-blue stripe; the head is drawn over its top. */
  private robeCollar(g: Graphics, s: Skel): void {
    const rb = this.skin.robe!;
    const w = this.st.w;
    const [cloth, , shade] = rb.cloth;
    const u = frame(s.neck, s.head);
    const base = { x: s.neck.x - u.ux * w * 0.5, y: s.neck.y - u.uy * w * 0.5 };
    const top = lerp(s.neck, s.head, 0.7);
    const shape = (grow: number): number[] => [
      base.x + u.nx * (w * 1.15 + grow),
      base.y + u.ny * (w * 1.15 + grow),
      top.x + u.nx * (w * 0.8 + grow) - u.ux * 0,
      top.y + u.ny * (w * 0.8 + grow),
      top.x - u.nx * (w * 0.95 + grow),
      top.y - u.ny * (w * 0.95 + grow),
      base.x - u.nx * (w * 1.3 + grow),
      base.y - u.ny * (w * 1.3 + grow),
    ];
    g.poly(shape(this.ow * 0.28)).fill(this.c(this.P.outline));
    g.poly(shape(0)).fill(this.c(cloth));
    g.poly([
      base.x,
      base.y,
      top.x,
      top.y,
      top.x - u.nx * w * 0.95,
      top.y - u.ny * w * 0.95,
      base.x - u.nx * w * 1.3,
      base.y - u.ny * w * 1.3,
    ]).fill({ color: this.c(shade), alpha: 0.6 });
    g.moveTo(base.x + u.nx * w * 0.15, base.y + u.ny * w * 0.15)
      .lineTo(top.x + u.nx * w * 0.1, top.y + u.ny * w * 0.1)
      .stroke({ width: w * 0.16, color: this.c(rb.trim), alpha: 0.95, cap: 'round' });
  }

  /** A wide flared sleeve over the arm: white, drooping from the elbow to a broad cuff with a light-blue stripe, the hand coming out of it. */
  private robeSleeve(g: Graphics, sh: Point, el: Point, hand: Point, far: boolean): void {
    const rb = this.skin.robe!;
    const w = this.st.w;
    const tone = (col: number) => this.c(far ? toward(col, 0x000000, 0.22) : col);
    const [cloth, , shade] = rb.cloth;
    const cuff = lerp(el, hand, 0.9);
    const u = frame(sh, cuff);
    const drop = w * 0.8;
    // The robe's shoulder: a rounded white mantle over the joint, so no bare shoulder shows.
    g.circle(sh.x, sh.y, w * 1.05 + this.ow * 0.28).fill(tone(this.P.outline));
    g.circle(sh.x, sh.y, w * 1.05).fill(tone(cloth));
    const pts = (grow: number): number[] => [
      sh.x + u.nx * (w * 0.8 + grow),
      sh.y + u.ny * (w * 0.8 + grow),
      el.x + u.nx * (w * 1.05 + grow),
      el.y + u.ny * (w * 1.05 + grow) + drop * 0.3,
      cuff.x + u.nx * (w * 2.0 + grow),
      cuff.y + u.ny * (w * 2.0 + grow) + drop,
      cuff.x - u.nx * (w * 2.0 + grow),
      cuff.y - u.ny * (w * 2.0 + grow) + drop,
      el.x - u.nx * (w * 1.05 + grow),
      el.y - u.ny * (w * 1.05 + grow) + drop * 0.3,
      sh.x - u.nx * (w * 0.8 + grow),
      sh.y - u.ny * (w * 0.8 + grow),
    ];
    g.poly(pts(this.ow * 0.28)).fill(tone(this.P.outline));
    g.poly(pts(0)).fill(tone(cloth));
    g.poly([
      sh.x,
      sh.y,
      el.x,
      el.y + drop * 0.3,
      cuff.x,
      cuff.y + drop,
      cuff.x - u.nx * w * 1.5,
      cuff.y - u.ny * w * 1.5 + drop,
      el.x - u.nx * w * 1.05,
      el.y - u.ny * w * 1.05 + drop * 0.3,
      sh.x - u.nx * w * 0.8,
      sh.y - u.ny * w * 0.8,
    ]).fill({ color: tone(shade), alpha: 0.55 });
    // The cuff stripe and a stripe running down the sleeve's edge.
    const c0 = lerp(el, hand, 0.68);
    g.moveTo(c0.x + u.nx * w * 1.75, c0.y + u.ny * w * 1.75 + drop * 0.7)
      .lineTo(c0.x - u.nx * w * 1.75, c0.y - u.ny * w * 1.75 + drop * 0.7)
      .stroke({ width: w * 0.2, color: tone(rb.trim), alpha: 0.95, cap: 'round' });
    g.moveTo(sh.x + u.nx * w * 0.5, sh.y + u.ny * w * 0.5)
      .lineTo(el.x + u.nx * w * 0.8, el.y + u.ny * w * 0.8 + drop * 0.25)
      .stroke({ width: w * 0.12, color: tone(rb.trim), alpha: 0.8, cap: 'round' });
  }

  /** A flared sleeve cuff at the wrist (robes and cloaks). */
  private cuff(g: Graphics, el: Point, hand: Point, far: boolean): void {
    const w = this.st.w;
    const u = frame(el, hand);
    const a = lerp(el, hand, 0.62);
    const b = lerp(el, hand, 1.02);
    const flare = this.skin.garment?.hem === 'tattered' ? 0.85 : 0.75;
    const pts = (grow: number) => [
      a.x + u.nx * (w * 0.5 + grow),
      a.y + u.ny * (w * 0.5 + grow),
      b.x + u.nx * (w * flare + grow),
      b.y + u.ny * (w * flare + grow),
      b.x - u.nx * (w * flare + grow),
      b.y - u.ny * (w * flare + grow),
      a.x - u.nx * (w * 0.5 + grow),
      a.y - u.ny * (w * 0.5 + grow),
    ];
    g.poly(pts(this.ow * 0.22)).fill(this.c(this.P.outline));
    g.poly(pts(0)).fill(this.c(far ? this.P.skinBack : this.P.skin));
    band(g, a, b, w * 0.5, w * flare, -this.litSide(a, b), 0.2, 1, this.c(this.P.skinShade), 0.8);
    const trim = this.skin.garment?.trim;
    if (trim !== undefined)
      g.moveTo(b.x + u.nx * w * flare, b.y + u.ny * w * flare)
        .lineTo(b.x - u.nx * w * flare, b.y - u.ny * w * flare)
        .stroke({ width: w * 0.16, color: this.c(trim), alpha: far ? 0.5 : 0.9, cap: 'round' });
  }

  /** A clenched fist: a rounded block with knuckles (glowing with heat on fire skins). */
  /**
   * A heavy build's fist (owner, 20/12/2026: shading and texture only, no knuckles or fingers): a shadowed underside and a lit top give it volume, and layered rot
   * blotches, a soft mid-tone patch and a few fine pores break up the flat colour.
   */
  private heavyFist(g: Graphics, c: Point, u: ReturnType<typeof frame>, r: number, base: number, far: boolean): void {
    const dark = this.c(toward(base, 0x000000, 0.5));
    const mid = this.c(toward(base, 0x000000, 0.22));
    const lit = this.c(toward(base, 0xffffff, 0.3));
    const at = (a: number, b: number): Point => ({
      x: c.x + u.ux * r * a + u.nx * r * b,
      y: c.y + u.uy * r * a + u.ny * r * b,
    });
    const side = this.litSide(c, { x: c.x + u.ux, y: c.y + u.uy });
    oval(g, at(0, -side * 0.3), u.ux, u.uy, r * 1.05, r * 0.62, dark, far ? 0.35 : 0.5);
    oval(g, at(0.05, side * 0.08), u.ux, u.uy, r * 0.85, r * 0.55, mid, far ? 0.3 : 0.45);
    oval(g, at(-0.08, side * 0.32), u.ux, u.uy, r * 0.7, r * 0.4, lit, far ? 0.25 : 0.5);
    // Mottled, rotten skin: overlapping dark blotches of different sizes.
    blotch(g, at(-0.35, 0.2), u.ux, u.uy, r * 0.3, r * 0.22, dark, far ? 0.35 : 0.55);
    blotch(g, at(0.4, -0.25), u.ux, u.uy, r * 0.22, r * 0.18, dark, far ? 0.3 : 0.45);
    blotch(g, at(0.1, 0.45), u.ux, u.uy, r * 0.16, r * 0.12, mid, far ? 0.4 : 0.6);
    // Fine pores and speckles.
    for (const [a, b, k] of [
      [-0.55, -0.1, 0.05],
      [0.0, 0.1, 0.04],
      [0.5, 0.15, 0.05],
      [-0.2, -0.45, 0.04],
      [0.3, -0.5, 0.04],
      [0.7, -0.05, 0.035],
    ] as const) {
      const p = at(a, b);
      g.circle(p.x, p.y, r * k).fill({ color: dark, alpha: far ? 0.3 : 0.5 });
    }
  }

  /** The near fist drawn again over something it holds, so the thing sits inside the hand. Call after `draw`, in the same frame. */
  nearFist(g: Graphics, fire: Graphics, s: Skel): void {
    const [, elbow, hand] = s.armFront;
    this.fist(g, fire, elbow as Point, hand as Point, false);
  }

  private fist(g: Graphics, fire: Graphics, el: Point, hand: Point, far: boolean): void {
    const w = this.st.w;
    const u = frame(el, hand);
    const c = { x: hand.x + u.ux * w * 0.35, y: hand.y + u.uy * w * 0.35 };
    const r = w * 0.62 * (this.skin.heavyBuild ? 0.95 : this.skin.muscle > 1.2 ? 0.85 : 1);
    const handColour = this.P.hand ?? this.P.skin;
    const glowing = this.skin.fire.fists && this.P.glow !== null && this.P.lava !== null;
    if (glowing)
      fire.circle(c.x, c.y, r * 2.1).fill({
        color: this.P.glow as number,
        alpha: (far ? 0.12 : 0.22) * (0.8 + 0.2 * Math.sin(this.st.t * 9)),
      });
    oval(g, c, u.ux, u.uy, r * 1.1 + this.ow * 0.28, r + this.ow * 0.28, this.c(this.P.outline));
    oval(g, c, u.ux, u.uy, r * 1.1, r, this.c(far ? toward(handColour, 0x000000, 0.2) : handColour));
    if (this.skin.heavyBuild) {
      this.heavyFist(g, c, u, r, handColour, far);
      return;
    }
    oval(
      g,
      { x: c.x + this.lx * r * 0.3, y: c.y + this.ly * r * 0.3 },
      u.ux,
      u.uy,
      r * 0.6,
      r * 0.5,
      this.c(toward(handColour, 0xffffff, 0.35)),
      far ? 0.3 : 0.7,
    );
    // Knuckle ridge across the front of the fist.
    const k0 = { x: c.x + u.ux * r * 0.7 + u.nx * r * 0.7, y: c.y + u.uy * r * 0.7 + u.ny * r * 0.7 };
    const k1 = { x: c.x + u.ux * r * 0.7 - u.nx * r * 0.7, y: c.y + u.uy * r * 0.7 - u.ny * r * 0.7 };
    g.moveTo(k0.x, k0.y)
      .lineTo(k1.x, k1.y)
      .stroke({ width: w * 0.12, color: this.c(toward(handColour, 0x000000, 0.35)), alpha: 0.8, cap: 'round' });
    if (glowing)
      fire
        .circle(c.x + u.ux * r * 0.4, c.y + u.uy * r * 0.4, r * 0.45)
        .fill({ color: this.P.lava as number, alpha: far ? 0.2 : 0.4 });
  }

  private leg(g: Graphics, fire: Graphics, pts: readonly Point[], far: boolean): void {
    if (this.skin.noLegs) return;
    if (this.skin.elder) {
      drawElderLeg(g, pts, far, this.elderState(this.skin.elder));
      return;
    }
    const [hip, knee, ankle] = pts as [Point, Point, Point];
    const w = this.st.w;
    const _m = this.skin.muscle;
    const gear = this.skin.gear;
    const trousers = gear.legs === 'trousers';
    // Thigh with the quadriceps mass toward the front (cloth over it for trousers).
    if (trousers) this.trouserPlate(g, fire, hip, knee, w * 0.74, w * 0.56, far);
    else this.flesh(g, hip, knee, w * 0.8, w * 0.55, far);
    const u = frame(hip, knee);
    const _quad = lerp(hip, knee, 0.5);
    const _fwd = u.nx >= 0 ? 1 : -1; // toward +x (the front)
    if (gear.legs === 'trunks')
      this.plate(g, fire, lerp(hip, knee, -0.05), lerp(hip, knee, 0.24), w * 0.84, w * 0.78, far, false, true);
    // Shin with the calf behind.
    if (trousers) this.trouserPlate(g, fire, knee, lerp(knee, ankle, 0.92), w * 0.54, w * 0.46, far);
    else this.flesh(g, knee, ankle, w * 0.58, w * 0.42, far);
    const v = frame(knee, ankle);
    const _calf = lerp(knee, ankle, 0.32);
    const _back = v.nx >= 0 ? -1 : 1;
    if (trousers) {
      // Cloth folds behind the knee and a lit crease down the front.
      g.moveTo(knee.x - v.nx * w * 0.2, knee.y - v.ny * w * 0.2)
        .lineTo(lerp(knee, ankle, 0.25).x, lerp(knee, ankle, 0.25).y)
        .stroke({ width: w * 0.08, color: this.c(this.P.armourEdge), alpha: 0.6, cap: 'round' });
    }
    if (this.skin.slimed && !far) {
      const pc = this.c(this.skin.slimed.patch);
      blotch(g, lerp(hip, knee, 0.6), u.ux, u.uy, u.l * 0.22, w * 0.36, pc, 0.9);
      blotch(g, lerp(knee, ankle, 0.6), v.ux, v.uy, v.l * 0.2, w * 0.28, pc, 0.9);
    }
    if (gear.shinGuards)
      this.plate(g, fire, lerp(knee, ankle, 0.5), lerp(knee, ankle, 0.9), w * 0.5, w * 0.45, far, true, true);
    if (this.skin.tribal) this.wrapBand(g, knee, ankle, 0.62, 0.92, w * 0.5, far);
    if (this.skin.fire.veins) this.vein(fire, lerp(hip, knee, 0.42), lerp(hip, knee, 0.92), far ? 7 : 5, far);
    if (gear.kneeGuards) {
      const kr = w * 0.4;
      g.circle(knee.x, knee.y, kr + w * 0.2).fill(this.c(this.P.armourEdge));
      g.circle(knee.x, knee.y, kr).fill(this.c(far ? toward(this.P.armour, 0x000000, 0.3) : this.P.armour));
      g.circle(knee.x + this.lx * kr * 0.3, knee.y + this.ly * kr * 0.3, kr * 0.5).fill({
        color: this.c(this.P.armourLit),
        alpha: 0.8,
      });
    }
    this.joint(g, knee, w * 0.34, far);
    this.boot(g, fire, knee, ankle, far);
  }

  /**
   * Stacey's stiletto (owner, 13/12/2026): a red court shoe with a pointed toe, the heel lifted high on a thin silver spike that ends exactly on the floor
   * line. The kicks land with that point, so the spike is drawn sharp and bright.
   */
  private stiletto(g: Graphics, ankle: Point, v: { ux: number; uy: number }, far: boolean): void {
    const w = this.st.w;
    const heel = this.skin.heelM ?? 0;
    const fx = 1; // the toe always points forward
    // The ankle stands `heel` above the floor: everything below it follows the shin's own direction, so the foot stays on the floor line when she stands and
    // tips with the leg when she kicks.
    const at = (ax: number, ay: number, drop: number): Point => ({
      x: ankle.x + fx * ax * w + v.ux * heel * drop,
      y: ankle.y + ay * w + v.uy * heel * drop,
    });
    const shade = far ? 0.3 : 0;
    const red = toward(0xe3123f, 0x000000, shade);
    const redLit = toward(0xff5c7c, 0x000000, shade);
    const silver = toward(0xe6e9f0, 0x000000, shade);
    const edge = this.c(this.P.outline);
    // The spike: a thin silver needle from under the heel seat to the floor.
    const spike = [at(-0.5, 0, 0.3), at(-0.22, 0, 0.3), at(-0.36, 0.02, 1)].flatMap((p) => [p.x, p.y]);
    g.poly(spike)
      .fill(this.c(silver))
      .stroke({ width: w * 0.06, color: edge, join: 'round' });
    // The red court shoe: a high arch from the heel seat down to a pointed toe that just clears the floor.
    const shoe = [
      at(-0.32, -0.06, 0),
      at(0.38, -0.06, 0),
      at(1.9, 0.0, 0.9),
      at(0.95, 0.06, 0.78),
      at(0.1, 0.04, 0.45),
      at(-0.46, 0, 0.3),
    ].flatMap((p) => [p.x, p.y]);
    g.poly(shoe)
      .fill(this.c(red))
      .stroke({ width: w * 0.09, color: edge, join: 'round' });
    // A bright line along the top of the shoe and a glint on the spike.
    const a0 = at(0.2, 0, 0);
    const a1 = at(1.3, -0.03, 0.6);
    g.moveTo(a0.x, a0.y)
      .lineTo(a1.x, a1.y)
      .stroke({ width: w * 0.07, color: this.c(redLit), alpha: far ? 0.4 : 0.85, cap: 'round' });
    const g0 = at(-0.38, 0, 0.4);
    const g1 = at(-0.35, 0, 0.9);
    g.moveTo(g0.x, g0.y)
      .lineTo(g1.x, g1.y)
      .stroke({ width: w * 0.03, color: 0xffffff, alpha: far ? 0.3 : 0.9, cap: 'round' });
  }

  /** A foot pointing forward along the floor from the ankle: a boot, or a bare/mannequin foot. */
  private boot(g: Graphics, fire: Graphics, knee: Point, ankle: Point, far: boolean): void {
    const v = frame(knee, ankle);
    if (this.skin.cheer) {
      this.stiletto(g, ankle, v, far);
      return;
    }
    const bare = this.skin.gear.feet === 'bare';
    const w = this.st.w * (this.skin.heavyBuild ? 1.25 : 1);
    // The foot is built in the shin's own frame (`footFrame`), so it keeps its shape and its toe forward through a whole stride.
    const at = footFrame(ankle, v.ux, v.uy);
    const soleB = w * 0.3;
    const toe = at(w * (bare ? 1.05 : 1.3), soleB + w * 0.06);
    const heel = at(-w * (bare ? 0.3 : 0.36), soleB + w * 0.04);
    const topB = -w * (bare ? 0.1 : 0.3);
    const top = at(0, topB);
    const outline = this.c(bare ? this.P.outline : this.P.armourEdge);
    const shape = (grow: number) =>
      [
        at(-(w * 0.34 + grow), topB - grow),
        at(w * 0.38 + grow, topB - grow),
        at(w * (bare ? 1.05 : 1.3) + grow, soleB + w * 0.06 - w * (bare ? 0.22 : 0.3) - grow),
        at(w * (bare ? 1.05 : 1.3) + grow, soleB + w * 0.06 + grow),
        at(-w * (bare ? 0.3 : 0.36) - grow, soleB + w * 0.04 + grow),
      ].flatMap((p) => [p.x, p.y]);
    const base = bare ? this.P.skin : this.P.armour;
    const lit = bare ? this.P.skinLit : this.P.armourLit;
    g.poly(shape(w * 0.2)).fill(outline);
    g.poly(shape(0)).fill(this.c(far ? toward(base, 0x000000, 0.3) : base));
    // Lit upper (and a glowing sole line on fire skins).
    const l0 = at(-w * 0.14, topB + w * 0.05);
    const l1 = at(w * 0.34, topB + w * 0.05);
    const l2 = at(w * (bare ? 1.05 : 1.3) - w * 0.2, soleB + w * 0.06 - w * 0.18);
    g.poly([l0.x, l0.y, l1.x, l1.y, l2.x, l2.y]).fill({
      color: this.c(lit),
      alpha: far ? 0.35 : 0.7,
    });
    if (!bare && this.P.seam !== null)
      fire
        .moveTo(heel.x, heel.y - w * 0.06)
        .lineTo(toe.x, toe.y - w * 0.06)
        .stroke({
          width: w * 0.14,
          color: this.P.seam,
          alpha: far ? 0.35 : 0.8,
          cap: 'round',
        });
  }

  /**
   * A long garment from the waist over both legs, swaying with them: a robe to the ankles with a
   * trimmed hem, or a cloak whose hem hangs in ragged tatters. Folds run down from the waist.
   */
  /** Shared measurements of the coat for both halves (so the two always agree). */
  private coatFrame(s: Skel) {
    const w = this.st.w * (this.st.bodyWidthK ?? 1);
    const shin = (leg: readonly Point[], k: number) => lerp(leg[1]!, leg[2]!, k);
    // The coat hangs nearly straight: its hem follows only part of each leg's reach, so a wide stance steps out of it.
    // A kick throws a leg out and the panel over it flares with it, sharply (owner, 20/11/2026: snaps and flares in kicks).
    const hangs = (leg: readonly Point[]) => {
      const p = shin(leg, 0.9);
      const reach = Math.abs(p.x - s.pelvis.x) / w;
      const flare = Math.min(1, Math.max(0, (reach - 2.6) / 3.2));
      return { x: s.pelvis.x + (p.x - s.pelvis.x) * (0.55 + 0.45 * flare), y: p.y };
    };
    // A torso twist or lunge (the chest well ahead of the hips) whips the tails back.
    const lunge = Math.min(1, Math.max(0, (s.chest.x - s.pelvis.x) / (w * 3)));
    const hemF = hangs(s.legFront);
    const hemB = hangs(s.legBack);
    const motion = this.st.motion;
    const t = this.st.t;
    // A tailored trench: it hangs straight down, and trails back only a little with speed and the stride's swing.
    const trail = w * (0.12 + 0.9 * motion + 0.9 * lunge) + Math.sin(t * 7) * w * 0.1 * (0.3 + motion + lunge);
    const sway = (i: number) => Math.sin(t * 6 + i * 1.7) * w * 0.07 * (0.4 + motion);
    return { w, waist: s.pelvis, hemF, hemB, hemY: Math.max(hemF.y, hemB.y) + w * 0.12, trail, sway };
  }

  /**
   * The coat's back half (Vexoris, owner 20/11/2026): the back tail and a dark lining, drawn BEHIND both legs so they
   * stand inside the coat's volume. It hangs straight from the waist to the shins and trails with the stride.
   */
  private coatBack(g: Graphics, s: Skel): void {
    const { w, waist, hemF, hemB, hemY, trail, sway } = this.coatFrame(s);
    const gm = this.skin.garment!;
    const [cloth, , clothShade] = gm.cloth ?? [this.P.skin, this.P.skinLit, this.P.skinShade];
    const top = waist.y - w * 0.4;
    const front = Math.max(hemF.x, hemB.x) + w * 0.5;
    const back = Math.min(hemF.x, hemB.x) - w * 0.7 - trail;
    const shape = (grow: number): number[] => {
      const pts = [
        waist.x - w * 0.95 - grow,
        top - grow,
        waist.x + w * 0.9 + grow,
        top - grow,
        front + grow,
        hemY - w * 0.2,
      ];
      for (let i = 1; i < 5; i++) pts.push(front + ((back - front) * i) / 5, hemY + sway(i) + grow);
      pts.push(back - grow, hemY - w * 0.25 + sway(5));
      return pts;
    };
    g.poly(shape(this.ow * 0.22)).fill(this.c(this.P.outline));
    g.poly(shape(0)).fill(this.c(cloth));
    // The lining inside: the darkest tone, filling the interior the legs stand in.
    const lining = [
      waist.x - w * 0.8,
      top + w * 0.2,
      waist.x + w * 0.75,
      top + w * 0.2,
      front - w * 0.15,
      hemY - w * 0.3,
      back + w * 0.3,
      hemY - w * 0.3,
    ];
    g.poly(lining).fill({ color: this.c(clothShade), alpha: 0.95 });
    // A vertical fold or two on the lining, for depth.
    for (const k of [0.3, 0.62]) {
      const x0 = waist.x - w * 0.6 + w * 1.2 * k;
      const x1 = back + w * 0.4 + (front - back - w * 0.6) * k;
      g.moveTo(x0, top + w * 0.5)
        .lineTo(x1, hemY - w * 0.35)
        .stroke({ width: w * 0.07, color: this.c(this.P.outline), alpha: 0.5, cap: 'round' });
    }
  }

  /**
   * The coat's front half: a waist belt that seals the hips, and two narrow open panels, one over the back leg's rear
   * edge and one over the lead leg's front edge. The centre front stays open, so the lead leg steps out of the slit.
   * Each panel's hem follows its own leg, so the coat parts with every stride, punch and kick.
   */
  private coatFront(g: Graphics, s: Skel): void {
    const { w, waist, hemF, hemB, hemY, trail, sway } = this.coatFrame(s);
    const gm = this.skin.garment!;
    const [cloth, clothLit, clothShade] = gm.cloth ?? [this.P.skin, this.P.skinLit, this.P.skinShade];
    const top = waist.y - w * 0.4;
    const lightRight = this.lx > 0;
    const panel = (x0: number, x1: number, h0: number, h1: number, hy: number, lit: boolean) => {
      // A straight, slightly tapered drape: top edge at the waist, hem tracking the leg.
      const pts = (grow: number): number[] => [
        x0 - grow,
        top - grow,
        x1 + grow,
        top - grow,
        h1 + grow,
        hy - w * 0.05,
        h1 + grow * 0.5,
        hy + w * 0.08 + grow,
        h0 - grow * 0.5,
        hy + w * 0.08 + grow,
        h0 - grow,
        hy - w * 0.05,
      ];
      g.poly(pts(this.ow * 0.2)).fill(this.c(this.P.outline));
      g.poly(pts(0)).fill(this.c(cloth));
      // The edge facing the opening catches the light; the outer edge falls into shade.
      const inner = x1 === Math.max(x0, x1) && lit;
      g.moveTo(inner ? x1 - w * 0.06 : x0 + w * 0.06, top + w * 0.3)
        .lineTo(inner ? h1 - w * 0.06 : h0 + w * 0.06, hy - w * 0.1)
        .stroke({ width: w * 0.12, color: this.c(clothLit), alpha: 0.6, cap: 'round' });
      g.moveTo((x0 + x1) / 2, top + w * 0.5)
        .lineTo((h0 + h1) / 2, hy - w * 0.15)
        .stroke({ width: w * 0.07, color: this.c(clothShade), alpha: 0.85, cap: 'round' });
      // A trimmed hem.
      if (gm.trim !== undefined)
        g.moveTo(h0, hy + w * 0.05)
          .lineTo(h1, hy + w * 0.05)
          .stroke({ width: w * 0.1, color: this.c(gm.trim), alpha: 0.75, cap: 'round' });
    };
    // The rear panel: over the back leg's rear edge, trailing a little.
    panel(
      waist.x - w * 1.0,
      waist.x - w * 0.15,
      hemB.x - w * 1.0 - trail,
      hemB.x + w * 0.1,
      Math.min(hemB.y + w * 0.16, hemY) + sway(1),
      !lightRight,
    );
    // The front lapel: ahead of the lead leg's front edge, which steps out of the open centre.
    panel(
      waist.x + w * 0.22,
      waist.x + w * 0.98,
      hemF.x + w * 0.2,
      hemF.x + w * 1.0,
      Math.min(hemF.y + w * 0.16, hemY) + sway(3),
      lightRight,
    );
    // The belt: a dark band across the hips with a buckle, so no gap shows where the coat meets the torso.
    const belt = [
      waist.x - w * 1.05,
      top + w * 0.05,
      waist.x + w * 1.0,
      top + w * 0.05,
      waist.x + w * 1.0,
      top + w * 0.62,
      waist.x - w * 1.05,
      top + w * 0.62,
    ];
    g.poly(
      belt.map((v, i) =>
        i % 2 ? v + (v > top + w * 0.3 ? w * 0.1 : -w * 0.1) : v + (v > waist.x ? w * 0.1 : -w * 0.1),
      ),
    ).fill(this.c(this.P.outline));
    g.poly(belt).fill(this.c(this.P.armour));
    g.moveTo(waist.x - w * 0.95, top + w * 0.13)
      .lineTo(waist.x + w * 0.9, top + w * 0.13)
      .stroke({ width: w * 0.08, color: this.c(this.P.armourLit), alpha: 0.7, cap: 'round' });
    g.roundRect(waist.x + w * 0.35, top + w * 0.1, w * 0.4, w * 0.45, w * 0.06).fill(this.c(this.P.skinShade));
    g.roundRect(waist.x + w * 0.4, top + w * 0.16, w * 0.3, w * 0.33, w * 0.05).stroke({
      width: w * 0.05,
      color: this.c(this.P.rim),
      alpha: 0.7,
    });
  }

  private garment(g: Graphics, s: Skel): void {
    const w = this.st.w * (this.st.bodyWidthK ?? 1);
    const gm = this.skin.garment!;
    const [cloth, clothLit, clothShade] = gm.cloth ?? [this.P.skin, this.P.skinLit, this.P.skinShade];
    const waist = s.pelvis;
    const shin = (leg: readonly Point[], k: number) => lerp(leg[1]!, leg[2]!, k);
    const hemF = shin(s.legFront, 0.86);
    const hemB = shin(s.legBack, 0.86);
    const left = Math.min(hemF.x, hemB.x) - w * 0.7;
    const right = Math.max(hemF.x, hemB.x) + w * 0.7;
    const hem = Math.max(hemF.y, hemB.y);
    const top = waist.y - w * 0.3;
    // Outline of the skirt: the waist, flaring out to the hem; a tattered hem zig-zags.
    const shape = (grow: number): number[] => {
      const pts: number[] = [waist.x - w * 0.95 - grow, top - grow, waist.x + w * 0.95 + grow, top - grow];
      pts.push(right + grow, hem - w * 0.2);
      if (gm.hem === 'tattered') {
        const n = 7;
        for (let i = 1; i < n; i++) {
          const x = right + ((left - right) * i) / n;
          const drop = i % 2 ? w * (0.55 + 0.2 * Math.sin(i * 2.3 + this.st.t * 2)) : -w * 0.05;
          pts.push(x, hem + drop + grow);
        }
      } else {
        pts.push((left + right) / 2 + w * 0.3, hem + w * 0.18 + grow);
      }
      pts.push(left - grow, hem - w * 0.1);
      return pts;
    };
    g.poly(shape(this.ow * 0.24)).fill(this.c(this.P.outline));
    g.poly(shape(0)).fill(this.c(cloth));
    // Shade the side away from the light, light the near panel, rim the far edge.
    const lightRight = this.lx > 0;
    const shadeX = lightRight ? left : right;
    const litX = lightRight ? right : left;
    g.poly([waist.x, top, shadeX, hem - w * 0.1, (left + right) / 2, hem]).fill({
      color: this.c(clothShade),
      alpha: 0.75,
    });
    // Each edge light runs down its own side of the skirt (owner, 13/11/2026: no lines crossing the
    // robe, which read as overlapping pieces of cloth).
    g.moveTo(waist.x + (lightRight ? 1 : -1) * w * 0.9, top)
      .lineTo(litX, hem - w * 0.25)
      .stroke({ width: w * 0.18, color: this.c(clothLit), alpha: 0.55, cap: 'round' });
    g.moveTo(waist.x + (lightRight ? -1 : 1) * w * 0.9, top)
      .lineTo(shadeX, hem - w * 0.2)
      .stroke({ width: w * 0.1, color: this.c(this.P.rim), alpha: 0.35, cap: 'round' });
    // Folds.
    for (const k of [0.3, 0.55, 0.78]) {
      const x0 = waist.x - w * 0.7 + w * 1.4 * k;
      const x1 = left + (right - left) * k;
      g.moveTo(x0, top + w * 0.2)
        .quadraticCurveTo((x0 + x1) / 2 + w * 0.15, (top + hem) / 2, x1, hem - w * 0.1)
        .stroke({ width: w * 0.1, color: this.c(clothShade), alpha: 0.85, cap: 'round' });
    }
    // A trimmed hem: along the hem itself (a tattered hem's trim follows its points, so it never
    // runs straight across the cloth above them).
    if (gm.trim !== undefined) {
      const edge = shape(0).slice(4);
      g.moveTo(edge[0]!, edge[1]!);
      for (let i = 2; i < edge.length; i += 2) g.lineTo(edge[i]!, edge[i + 1]!);
      g.stroke({ width: w * 0.14, color: this.c(gm.trim), alpha: 0.85, cap: 'round', join: 'round' });
    }
  }

  /** Three overlapping bone plates over the near shoulder. */
  private bonePauldron(g: Graphics, sh: Point): void {
    const w = this.st.w;
    const bone = this.P.hand ?? 0xd8cdb6;
    for (const [dx, dy, r] of [
      [-w * 0.3, -w * 0.08, w * 0.72],
      [0, -w * 0.2, w * 0.62],
      [w * 0.28, -w * 0.3, w * 0.48],
    ] as const) {
      g.circle(sh.x + dx, sh.y + dy, r + this.ow * 0.2).fill(this.c(this.P.outline));
      g.circle(sh.x + dx, sh.y + dy, r).fill(this.c(bone));
      g.circle(sh.x + dx + this.lx * r * 0.25, sh.y + dy + this.ly * r * 0.25, r * 0.45).fill({
        color: 0xffffff,
        alpha: 0.4,
      });
      arcPath(g, sh.x + dx, sh.y + dy, r * 0.8, Math.PI * 0.2, Math.PI * 0.8).stroke({
        width: w * 0.06,
        color: this.c(toward(bone, 0x000000, 0.4)),
        alpha: 0.7,
      });
    }
  }

  /**
   * A brute's back and shoulder definition: the trapezius ridge from neck to shoulder point on both
   * sides, the deltoid groove, and the lats flaring under the arms, so the muscles read as one body.
   */
  private bruteDefinition(g: Graphics, at: (k: number, n: number) => Point, w: number): void {
    const line = (pts: Point[], width: number, colour: number, alpha: number): void => {
      g.moveTo(pts[0]!.x, pts[0]!.y);
      for (let i = 1; i + 1 < pts.length; i += 2)
        g.quadraticCurveTo(pts[i]!.x, pts[i]!.y, pts[i + 1]!.x, pts[i + 1]!.y);
      g.stroke({ width, color: this.c(colour), alpha, cap: 'round' });
    };
    for (const side of [1, -1]) {
      // Trapezius ridge: lit along the top, a shadow groove under it where it meets the shoulder.
      line([at(1.15, 0.5 * side), at(1.08, 1.0 * side), at(0.99, 1.42 * side)], w * 0.16, this.P.skinLit, 0.6);
      line([at(1.07, 0.45 * side), at(1.0, 0.95 * side), at(0.93, 1.3 * side)], w * 0.08, this.P.skinShade, 0.75);
      // The lats flaring out under the shoulder, a shadow down the side.
      line([at(0.86, 1.45 * side), at(0.6, 1.25 * side), at(0.36, 0.78 * side)], w * 0.1, this.P.skinShade, 0.7);
    }
    // The spine's groove between the shoulder blades, on the back.
    line([at(1.05, -0.55), at(0.8, -0.75), at(0.5, -0.6)], w * 0.07, this.P.skinShade, 0.6);
  }

  /** The neck, for skins whose head the view draws (its own head style sits on top). */
  private neck(g: Graphics, s: Skel): void {
    const w = this.st.w;
    capsule(g, s.neck, s.head, w * 0.42 + this.ow * 0.3, w * 0.4 + this.ow * 0.3, this.c(this.P.outline));
    capsule(g, s.neck, s.head, w * 0.42, w * 0.4, this.c(this.P.skin));
  }

  /**
   * Pelvis to neck: one sculpted body (or the garment's bodice) with, by skin, the chest and
   * a belt, a bone ribcage plate and a molten core.
   */
  private torso(g: Graphics, fire: Graphics, s: Skel): void {
    if (this.skin.elder) {
      drawElderRobe(g, s, this.elderState(this.skin.elder));
      return;
    }
    // Gutrot's torso is broader than the limb width alone gives: broad shoulders over a heavy trunk.
    const w = this.st.w * (this.st.bodyWidthK ?? 1) * (this.skin.heavyBuild ? 1.2 : 1);
    const m = this.skin.muscle;
    const base = s.pelvis;
    const top = s.chest;
    const u = frame(base, top);
    // The torso's outline as a smooth profile: hips, waist, ribcage, shoulders (half-widths). A brute
    // has a broader chest; cloth hangs straighter.
    // A brute (owner, 13/11/2026: "a properly structured muscular body, not a semicircle"): a V from
    // a narrow waist out to broad shoulder points, then the trapezius sloping in to a thick neck.
    const brute = m > 1.2 && !this.skin.heavyBuild;
    const chestK = m === 0 ? 0.9 : 1;
    // A heavy build's back is one smooth hump: no shoulder point sticking out behind the neck.
    const fullProf: [number, number][] = this.skin.heavyBuild
      ? [
          [-0.12, 0.5],
          [0.0, 0.8],
          [0.14, 0.96],
          [0.3, 1.0],
          [0.55, 1.0],
          [0.74, 0.96],
          [0.86, 0.84],
          [0.95, 0.62],
          [1.0, 0.42],
        ]
      : brute
        ? [
            [-0.06, 0.8],
            [0.08, 0.82],
            [0.3, 0.7],
            [0.52, 1.05],
            [0.74, 1.38],
            [0.9, 1.55],
            [0.99, 1.52],
            [1.05, 1.3],
            [1.11, 0.92],
            [1.17, 0.62],
          ]
        : [
            [-0.06, 0.82],
            [0.08, 0.86],
            [0.3, m === 0 ? 0.82 : 0.72],
            [0.55, 1.02 * chestK],
            [0.8, 1.27 * chestK],
            [0.92, 1.3 * chestK],
            [1.0, 1.2 * chestK],
            [1.05, 1.02 + 0.1 * (chestK - 1)],
            [1.09, 0.8],
          ];
    // Torn in half (owner, 14/12/2026): the body ends at the ribs, along a ragged, uneven tear, not a clean cut or a stump of hips.
    const tornAt = TORN_EDGE_K;
    const prof: [number, number][] = this.skin.noLegs
      ? [[tornAt, 0.86 * (m === 0 ? 0.95 : 1)], ...fullProf.filter(([k]) => k > tornAt)]
      : fullProf;
    const outline = (grow: number): number[] => {
      const left: number[] = [];
      const right: number[] = [];
      for (const [k, half] of prof) {
        const p = lerp(base, top, k);
        const h = half * w + grow;
        left.push(p.x + u.nx * h, p.y + u.ny * h);
        right.unshift(p.x - u.nx * h, p.y - u.ny * h);
      }
      const r: number[] = [];
      for (let i = 0; i < right.length; i += 2) r.push(right[i]!, right[i + 1]!);
      if (!this.skin.noLegs) return [...left, ...r];
      // The ragged lower edge, walked from the far flank to the near one: uneven teeth of different depths and widths.
      const teeth: number[] = [];
      const first = prof[0]![1] * w + grow;
      for (let i = 0; i < TORN_TEETH.length; i++) {
        const [across, depth] = TORN_TEETH[i]!;
        const p = lerp(base, top, tornAt - depth);
        const n = across * (first + 0.04 * w);
        teeth.push(p.x - u.nx * n, p.y - u.ny * n);
      }
      return [...left, ...r, ...teeth];
    };
    const fwd = u.nx >= 0 ? 1 : -1; // toward +x (the front)
    // Points on the torso in its own frame: k along the spine, n across it toward the front.
    const at = (k: number, n: number): Point => {
      const p = lerp(base, top, k);
      return { x: p.x + u.nx * w * n * fwd, y: p.y + u.ny * w * n * fwd };
    };
    // The belly is part of the body, not a ball stuck on it: its outline goes down first, under the torso's fill, so the two share one silhouette with no line between them.
    const bellyShape = this.skin.belly
      ? {
          c: at(
            (this.skin.heavyBuild ? 0.3 : 0.2) -
              (this.skin.heavyBuild ? Math.sin(this.st.t * 9) * 0.04 * this.st.motion : 0),
            (this.skin.heavyBuild ? 0.8 : 0.62) * this.skin.belly.size,
          ),
          rx: w * 1.1 * this.skin.belly.size,
          ry: w * 0.95 * this.skin.belly.size,
        }
      : null;
    if (bellyShape)
      oval(
        g,
        bellyShape.c,
        u.nx * fwd,
        u.ny * fwd,
        bellyShape.rx + this.ow * 0.3,
        bellyShape.ry + this.ow * 0.3,
        this.c(this.P.outline),
      );
    g.poly(outline(this.ow * 0.32)).fill(this.c(this.P.outline));
    g.poly(outline(0)).fill(this.c(this.skin.torsoCloth ?? this.P.skin));
    if (this.skin.torsoCloth !== undefined) {
      // A tailored suit top: a red waistcoat V down the front with a lit lapel edge, so the chest reads as black and red cloth, not bare skin.
      const neckTop = lerp(base, top, 0.97);
      const vest = lerp(base, top, 0.22);
      const f = u.nx >= 0 ? 1 : -1;
      g.poly([neckTop.x - f * w * 0.55, neckTop.y, neckTop.x + f * w * 0.55, neckTop.y, vest.x, vest.y]).fill(
        this.c(0xa8101c),
      );
      g.moveTo(neckTop.x - f * w * 0.55, neckTop.y)
        .lineTo(vest.x, vest.y)
        .lineTo(neckTop.x + f * w * 0.55, neckTop.y)
        .stroke({ width: w * 0.1, color: this.c(0xd1263a), alpha: 0.8, join: 'round', cap: 'round' });
    }
    if (this.skin.noLegs) {
      // The torn face: dark raw flesh just inside the ragged edge, a few pale rib tips poking out of it and ragged strands hanging below it.
      const flesh = TORN_TEETH.map(([across, depth]) => {
        const p = lerp(base, top, tornAt - depth + 0.09 + 0.05 * Math.abs(across));
        const n = across * (prof[0]![1] * w + 0.04 * w) * 0.92;
        return [p.x - u.nx * n, p.y - u.ny * n] as const;
      });
      const edge = TORN_TEETH.map(([across, depth]) => {
        const p = lerp(base, top, tornAt - depth);
        const n = across * (prof[0]![1] * w + 0.04 * w);
        return [p.x - u.nx * n, p.y - u.ny * n] as const;
      });
      g.poly([...edge, ...flesh.slice().reverse()].flat()).fill(0x3a2220);
      g.poly([...edge.slice(1, -1), ...flesh.slice(1, -1).reverse()].flat()).fill({ color: 0x6b2d2a, alpha: 0.7 });
      for (const [across, len] of [
        [-0.55, 0.2],
        [-0.05, 0.28],
        [0.5, 0.16],
      ] as const) {
        const a0 = lerp(base, top, tornAt + 0.02);
        const n = across * prof[0]![1] * w;
        const from = { x: a0.x - u.nx * n, y: a0.y - u.ny * n };
        const to = { x: from.x - u.ux * w * len, y: from.y - u.uy * w * len - u.nx * w * 0.05 * Math.sign(across) };
        capsule(g, from, to, w * 0.1 + this.ow * 0.3, w * 0.05 + this.ow * 0.3, this.c(this.P.outline));
        capsule(g, from, to, w * 0.1, w * 0.05, this.c(0xe6dcc4));
      }
      for (const [across, len] of [
        [-0.25, 0.5],
        [0.3, 0.38],
      ] as const) {
        const a0 = lerp(base, top, tornAt - 0.04);
        const n = across * prof[0]![1] * w;
        const from = { x: a0.x - u.nx * n, y: a0.y - u.ny * n };
        const to = { x: from.x - u.ux * w * len, y: from.y - u.uy * w * len };
        capsule(g, from, to, w * 0.1 + this.ow * 0.3, w * 0.07 + this.ow * 0.3, this.c(this.P.outline));
        capsule(g, from, to, w * 0.1, w * 0.07, this.c(0x7a3430));
      }
    }
    // Trapezius up into the neck (a brute's is part of the profile's slope).
    const neckTop = lerp(top, s.neck, 0.9);
    if (!brute) {
      capsule(g, top, neckTop, w * 0.62 + this.ow * 0.3, w * 0.42 + this.ow * 0.3, this.c(this.P.outline));
      capsule(g, top, neckTop, w * 0.62, w * 0.42, this.c(this.P.skin));
      band(g, top, neckTop, w * 0.62, w * 0.42, -this.litSide(top, neckTop), 0.2, 1, this.c(this.P.skinShade), 0.8);
    }
    // Shading: the far side in shadow, the near side lit, a rim light on the shadow edge.
    const side = this.litSide(base, top);
    const shadeBand = (from: number, to: number, sgn: number, colour: number, alpha: number) => {
      const pts: number[] = [];
      for (const [k, half] of prof) {
        const p = lerp(base, top, k);
        pts.push(p.x + u.nx * half * w * from * sgn, p.y + u.ny * half * w * from * sgn);
      }
      for (let i = prof.length - 1; i >= 0; i--) {
        const [k, half] = prof[i]!;
        const p = lerp(base, top, k);
        pts.push(p.x + u.nx * half * w * to * sgn, p.y + u.ny * half * w * to * sgn);
      }
      g.poly(pts).fill({ color: colour, alpha });
    };
    // Suit cloth is shaded with its own darker and lighter tones; the skin's pale ones would wash it grey.
    const cloth = this.skin.torsoCloth;
    shadeBand(0.15, 1, -side, this.c(cloth === undefined ? this.P.skinShade : toward(cloth, 0x000000, 0.5)), 0.8);
    shadeBand(0.05, 0.7, side, this.c(cloth === undefined ? this.P.skinLit : toward(cloth, 0xffffff, 0.12)), 0.55);
    if (cloth === undefined) shadeBand(0.85, 0.98, -side, this.c(this.P.rim), 0.5);
    if (this.skin.slimed) {
      const pc = this.c(this.skin.slimed.patch);
      for (const [k, n, a, b] of [
        [0.85, 0.3, 0.8, 0.5],
        [0.55, -0.1, 0.75, 0.45],
        [0.3, 0.1, 0.7, 0.4],
        [0.95, -0.35, 0.4, 0.25],
      ] as const)
        blotch(g, at(k, n), u.ux, u.uy, w * a, w * b, pc, 0.9);
    }
    const chestC = lerp(base, top, 0.78);
    if (brute && !this.skin.heavyBuild) this.bruteDefinition(g, at, w);
    if (this.skin.chestPanel !== undefined && !this.st.profile) {
      // The light chest panel: from the collar down to a point above the navel, shaded like the skin.
      // A white panel slanting from the collar across the near pectoral down to the abdomen.
      const panel = [at(1.08, 0.05), at(1.03, 1.0), at(0.82, 1.42), at(0.5, 1.0), at(0.44, 0.55), at(0.8, 0.25)];
      const pc = this.skin.chestPanel;
      g.poly(panel.flatMap((p) => [p.x, p.y])).fill(this.c(pc));
      g.poly([at(1.04, 0.2), at(1.0, 0.95), at(0.84, 1.25), at(0.78, 0.55)].flatMap((p) => [p.x, p.y])).fill({
        color: this.c(0xffffff),
        alpha: 0.6,
      });
      g.poly([at(0.82, 1.42), at(0.5, 1.0), at(0.44, 0.55), at(0.62, 0.95)].flatMap((p) => [p.x, p.y])).fill({
        color: this.c(toward(pc, 0x000000, 0.28)),
        alpha: 0.6,
      });
    }
    if (m > 0 && this.skin.torsoCloth === undefined) {
      // Chest: two pectoral masses under the shoulders, split down the middle.
      const k2 = Math.min(1.3, m);
      for (const [off, k] of [
        [0.45, 1],
        [-0.25, 0.75],
      ] as const) {
        const c = { x: chestC.x + u.nx * w * off * fwd, y: chestC.y + u.ny * w * off * fwd };
        oval(g, c, u.nx, u.ny, w * 0.62 * k * k2, w * 0.4 * k2, this.c(this.P.skinShade), 0.55);
        oval(
          g,
          { x: c.x + this.lx * w * 0.08, y: c.y + this.ly * w * 0.08 },
          u.nx,
          u.ny,
          w * 0.5 * k * k2,
          w * 0.28 * k2,
          this.c(this.P.skinLit),
          0.55,
        );
      }
    } else {
      // Cloth: a fold from the shoulder down across the chest, and a lit lapel edge.
      const a = lerp(base, top, 0.95);
      const b = lerp(base, top, 0.3);
      g.moveTo(a.x + u.nx * w * 0.9 * fwd, a.y + u.ny * w * 0.9 * fwd)
        .quadraticCurveTo(b.x + u.nx * w * 0.5 * fwd, b.y + u.ny * w * 0.5 * fwd, b.x - u.nx * w * 0.2 * fwd, b.y)
        .stroke({ width: w * 0.1, color: this.c(this.P.skinShade), alpha: 0.85, cap: 'round' });
      g.moveTo(a.x + u.nx * w * 0.7 * fwd, a.y + u.ny * w * 0.7 * fwd)
        .lineTo(b.x + u.nx * w * 0.35 * fwd, b.y + u.ny * w * 0.35 * fwd)
        .stroke({ width: w * 0.08, color: this.c(this.P.skinLit), alpha: 0.6, cap: 'round' });
    }
    if (this.skin.gear.ribcage) {
      // A bone ribcage plate across the chest, a sternum down the middle.
      const bone = this.P.hand ?? 0xd8cdb6;
      for (const k of [0.62, 0.74, 0.86]) {
        const p0 = lerp(base, top, k);
        const a = { x: p0.x - u.nx * w * 0.6 * fwd, y: p0.y - u.ny * w * 0.6 * fwd };
        const b = { x: p0.x + u.nx * w * 0.95 * fwd + u.ux * w * 0.05, y: p0.y + u.ny * w * 0.95 * fwd - w * 0.06 };
        g.moveTo(a.x, a.y)
          .lineTo(b.x, b.y)
          .stroke({ width: this.ow * 0.24, color: this.c(this.P.outline), cap: 'round' });
        g.moveTo(a.x, a.y)
          .lineTo(b.x, b.y)
          .stroke({ width: w * 0.15, color: this.c(bone), cap: 'round' });
        g.moveTo(a.x, a.y - w * 0.03)
          .lineTo(b.x, b.y - w * 0.03)
          .stroke({ width: w * 0.05, color: 0xffffff, alpha: 0.45, cap: 'round' });
      }
      const st0 = lerp(base, top, 0.92);
      const st1 = lerp(base, top, 0.55);
      const off = { x: u.nx * w * 0.25 * fwd, y: u.ny * w * 0.25 * fwd };
      g.moveTo(st0.x + off.x, st0.y + off.y)
        .lineTo(st1.x + off.x, st1.y + off.y)
        .stroke({ width: w * 0.2, color: this.c(toward(bone, 0x000000, 0.25)), cap: 'round' });
    }
    if (this.skin.gear.belt) {
      // A belt (or sash) just above the hips, with a buckle (glowing on fire skins).
      const b0 = lerp(base, top, 0.02);
      const b1 = lerp(base, top, 0.14);
      const beltHalf = w * 0.9;
      const beltPts = (grow: number) => [
        b0.x + u.nx * (beltHalf + grow),
        b0.y + u.ny * (beltHalf + grow),
        b1.x + u.nx * (beltHalf + grow),
        b1.y + u.ny * (beltHalf + grow),
        b1.x - u.nx * (beltHalf + grow),
        b1.y - u.ny * (beltHalf + grow),
        b0.x - u.nx * (beltHalf + grow),
        b0.y - u.ny * (beltHalf + grow),
      ];
      g.poly(beltPts(w * 0.22)).fill(this.c(this.P.armourEdge));
      g.poly(beltPts(0)).fill(this.c(this.P.armour));
      const buckle = lerp(b0, b1, 0.5);
      const bc = { x: buckle.x + u.nx * w * 0.45 * fwd, y: buckle.y + u.ny * w * 0.45 * fwd };
      g.circle(bc.x, bc.y, w * 0.32).fill(this.c(this.P.armourLit));
      if (this.P.seam !== null) fire.circle(bc.x, bc.y, w * 0.2).fill({ color: this.P.seam, alpha: 0.9 });
    }
    if (this.skin.belly) {
      // The bloated belly: a huge round mass hanging in front of the hips, split open with raw muscle showing and ragged tears across it.
      const bl = this.skin.belly;
      const { c, rx, ry } = bellyShape!;
      const nx = u.nx * fwd;
      const ny = u.ny * fwd;
      oval(g, c, nx, ny, rx, ry, this.c(this.P.skin));
      oval(
        g,
        { x: c.x - this.lx * ry * 0.18, y: c.y - this.ly * ry * 0.18 },
        nx,
        ny,
        rx * 0.8,
        ry * 0.7,
        this.c(this.P.skinShade),
        0.6,
      );
      oval(
        g,
        { x: c.x + this.lx * ry * 0.3, y: c.y + this.ly * ry * 0.3 },
        nx,
        ny,
        rx * 0.5,
        ry * 0.42,
        this.c(this.P.skinLit),
        0.7,
      );
      if (this.skin.slimed) {
        const pc = this.c(this.skin.slimed.patch);
        blotch(
          g,
          { x: c.x + nx * rx * 0.1 + u.ux * ry * 0.25, y: c.y + ny * rx * 0.1 + u.uy * ry * 0.25 },
          nx,
          ny,
          rx * 0.55,
          ry * 0.5,
          pc,
          0.92,
        );
        blotch(
          g,
          { x: c.x - nx * rx * 0.2 - u.ux * ry * 0.4, y: c.y - ny * rx * 0.2 - u.uy * ry * 0.4 },
          nx,
          ny,
          rx * 0.32,
          ry * 0.26,
          pc,
          0.85,
        );
        blotch(g, at(0.82, 0.25), u.ux, u.uy, w * 0.55, w * 0.3, pc, 0.85);
      }
      // A heavy build stays one clean mass: the open wound and tears read as stray red shapes beside the hands.
      if (!this.skin.heavyBuild) {
        const wound = { x: c.x + nx * rx * 0.2 - u.ux * ry * 0.12, y: c.y + ny * rx * 0.2 - u.uy * ry * 0.12 };
        oval(g, wound, nx, ny, rx * 0.34, ry * 0.3, this.c(this.P.outline));
        oval(g, wound, nx, ny, rx * 0.28, ry * 0.24, this.c(bl.exposed));
        for (const k of [-0.5, 0, 0.5]) {
          g.moveTo(wound.x - nx * rx * 0.2 + u.ux * ry * 0.22 * k, wound.y - ny * rx * 0.2 + u.uy * ry * 0.22 * k)
            .lineTo(wound.x + nx * rx * 0.2 + u.ux * ry * 0.18 * k, wound.y + ny * rx * 0.2 + u.uy * ry * 0.18 * k)
            .stroke({ width: w * 0.05, color: this.c(bl.torn), alpha: 0.85, cap: 'round' });
        }
        for (const k of [-0.6, 0.55]) {
          const a = { x: c.x + u.ux * ry * k - nx * rx * 0.25, y: c.y + u.uy * ry * k - ny * rx * 0.25 };
          g.moveTo(a.x, a.y)
            .lineTo(a.x + nx * rx * 0.28 + u.ux * ry * 0.1, a.y + ny * rx * 0.28 + u.uy * ry * 0.1)
            .lineTo(a.x + nx * rx * 0.5 - u.ux * ry * 0.06, a.y + ny * rx * 0.5 - u.uy * ry * 0.06)
            .stroke({ width: w * 0.06, color: this.c(bl.torn), alpha: 0.9, cap: 'round', join: 'round' });
        }
      }
    }
    if (this.skin.pelvisBall) {
      // The mannequin's hip ball, in front of the pelvis.
      const hb = at(-0.02, 0.3);
      const pr = w * 0.62;
      g.circle(hb.x, hb.y, pr + this.ow * 0.28).fill(this.c(this.P.outline));
      g.circle(hb.x, hb.y, pr).fill(this.c(this.P.skin));
      g.circle(hb.x + this.lx * pr * 0.3, hb.y + this.ly * pr * 0.3, pr * 0.55).fill({
        color: this.c(this.P.skinLit),
        alpha: 0.75,
      });
    }
    if (this.skin.fire.core && this.P.glow !== null && this.P.lava !== null) {
      // The molten core in the chest: a glowing heart of fire with cracks running out of it.
      const t = this.st.t;
      const pulse = 0.75 + 0.25 * Math.sin(t * 4);
      const core = {
        x: chestC.x + u.nx * w * 0.18 * fwd - u.ux * w * 0.05,
        y: chestC.y + u.ny * w * 0.18 * fwd - u.uy * w * 0.05,
      };
      g.circle(core.x, core.y, w * 0.42).fill(this.c(this.P.armourEdge));
      for (const [r, colour, alpha] of [
        [w * 1.1, this.P.glow, 0.18 * pulse],
        [w * 0.36, this.P.glow, 0.85],
        [w * 0.24, this.P.lava, 0.95],
        [w * 0.11, 0xffffff, 0.9 * pulse],
      ] as const)
        fire.circle(core.x, core.y, r).fill({ color: colour, alpha });
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + 0.6;
        const len = w * (0.55 + 0.15 * Math.sin(t * 3 + i));
        fire
          .moveTo(core.x + Math.cos(a) * w * 0.3, core.y + Math.sin(a) * w * 0.3)
          .lineTo(core.x + Math.cos(a + 0.25) * len, core.y + Math.sin(a + 0.25) * len)
          .stroke({ width: w * 0.08, color: this.P.lava, alpha: 0.7 * pulse, cap: 'round' });
      }
    }
  }

  /** The slime cap on Gutrot's featureless head: a glossy cap with long drips running down the face (see `PremiumSkin.slimed`). */
  private slimeCap(g: Graphics, s: Skel): void {
    const sl = this.skin.slimed!;
    const r = this.st.headRadius;
    const h = s.head;
    const col = this.c(sl.drip);
    const cx = h.x;
    const cy = h.y - r * 0.05;
    const pts: number[] = [];
    const steps = 14;
    for (let i = 0; i <= steps; i++) {
      const a = Math.PI + (i / steps) * Math.PI;
      pts.push(cx + Math.cos(a) * r * 0.92, cy + Math.sin(a) * r * 0.92 + r * 0.05);
    }
    // The lower edge runs back along drips of different lengths.
    const drips = [0.15, 0.5, 0.25, 0.7, 0.2, 0.45, 0.12];
    for (let i = steps; i >= 0; i -= 2) {
      const k = i / steps;
      const dl = drips[(i / 2) % drips.length]! * r;
      const x = cx - r * 0.92 + k * r * 1.84;
      const base = cy + r * 0.3 * Math.sin(k * Math.PI) * 0.4;
      pts.push(x + r * 0.08, base + dl, x - r * 0.08, base + dl * 0.8);
    }
    g.poly(pts).fill(col);
    g.circle(cx - r * 0.3, cy - r * 0.45, r * 0.14).fill({ color: 0xffffff, alpha: 0.45 });
  }

  /**
   * The head (owner, 13/11/2026: "a round circle with shadings"): a round, shaded ball on the neck
   * with no face; a crest of flame on top for the fire skin.
   */
  private head(g: Graphics, fire: Graphics, s: Skel, style: 'crest' | 'brute' = 'crest'): void {
    const r = this.st.headRadius;
    const w = this.st.w;
    const h = s.head;
    // Neck (a brute's thick and short, rising out of the trapezius).
    const nk = style === 'brute' ? 0.62 : 0.42;
    capsule(g, s.neck, h, w * nk + this.ow * 0.3, w * (nk - 0.02) + this.ow * 0.3, this.c(this.P.outline));
    capsule(g, s.neck, h, w * nk, w * (nk - 0.02), this.c(this.P.skin));
    shadedBall(
      g,
      h.x,
      h.y - r * 0.05,
      r,
      this.ow * 0.32,
      {
        outline: this.c(this.P.outline),
        shade: this.c(this.P.skinShade),
        base: this.c(this.P.skin),
        lit: this.c(this.P.skinLit),
        rim: this.c(this.P.rim),
      },
      this.lx,
      this.ly,
    );
    if (style === 'crest') this.crest(fire, h, r);
    if (this.skin.eye !== undefined) {
      // One white eye, a sharp slanted leaf toward the front of the face (Titan's reference).
      const ex = h.x + r * 0.42;
      const ey = h.y - r * 0.08;
      const eye = [ex - r * 0.26, ey - r * 0.14, ex + r * 0.3, ey + r * 0.04, ex - r * 0.16, ey + r * 0.12];
      g.poly(eye).fill(this.c(this.skin.eye));
      fire.poly(eye).fill({ color: this.skin.eye, alpha: 0.35 });
    }
  }

  /**
   * Necro's death cloak (owner reference, 20/12/2026), drawn behind the body: a wide cape hung from both shoulders that falls to the ankles,
   * spreading out behind him and a little ahead of his chest, deep purple with its darker inside showing near the body, long folds, and a torn,
   * stirring hem. A violet glow runs along every outer edge so the silhouette reads against a dark arena.
   */
  private deathCloakBack(g: Graphics, s: Skel): void {
    const dc = this.skin.deathCloak;
    if (!dc) return;
    const { w, hemY, trail } = this.coatFrame(s);
    const H = Math.max(0.3, Math.hypot(s.neck.x - s.pelvis.x, s.neck.y - s.pelvis.y));
    const t = this.st.t;
    const ax = s.neck.x;
    const ay = s.neck.y + 0.02 * H;
    const hem = hemY + 0.12 * H;
    const back = 0.55 * H + trail * 1.6;
    const ahead = 0.46 * H - trail * 0.3;
    const ripple = (i: number) => Math.sin(t * 3.2 + i * 1.9) * 0.03 * H;
    // The outline: from the front shoulder down the front edge, along a torn hem to the back, and up the back edge.
    const edge: number[] = [
      ax + 0.1 * H,
      ay - 0.04 * H,
      ax + 0.3 * H,
      ay + 0.14 * H,
      ax + ahead + ripple(0),
      ay + 0.7 * H,
      ax + ahead + 0.04 * H + ripple(1),
      hem - 0.06 * H,
    ];
    const n = 9;
    const x0 = ax + ahead + 0.04 * H;
    const x1 = ax - back;
    for (let k = 1; k < n * 2; k++) {
      const f = k / (n * 2);
      const tear = k % 2 === 1 ? (0.1 + 0.07 * Math.sin(k * 2.3)) * H + ripple(k) : -0.01 * H;
      edge.push(x0 + (x1 - x0) * f, hem - 0.06 * H + 0.1 * H * f + tear);
    }
    edge.push(
      x1 + ripple(3),
      hem + 0.04 * H,
      ax - back * 0.72 + ripple(4),
      ay + 0.55 * H,
      ax - 0.3 * H,
      ay + 0.1 * H,
      ax - 0.1 * H,
      ay - 0.05 * H,
    );
    g.poly(edge)
      .fill(this.c(this.P.outline))
      .stroke({ width: this.ow * 0.6, color: this.c(this.P.outline), join: 'round' });
    g.poly(edge).fill(this.c(dc.cloth));
    // The darker inside of the cloak, seen past the body between the folds.
    const inner = [
      ax + 0.05 * H,
      ay + 0.1 * H,
      ax + ahead * 0.6,
      ay + 0.75 * H,
      ax + ahead * 0.55,
      hem - 0.15 * H,
      ax - back * 0.55,
      hem - 0.05 * H,
      ax - back * 0.5,
      ay + 0.6 * H,
      ax - 0.15 * H,
      ay + 0.15 * H,
    ];
    g.poly(inner).fill({ color: this.c(dc.inside), alpha: 0.9 });
    // Long folds from the shoulders to the hem, each a shadow groove with a lit crest beside it.
    for (let i = 0; i < 4; i++) {
      const f = (i + 0.5) / 4;
      const top = { x: ax + (0.2 - 0.45 * f) * H, y: ay + 0.12 * H };
      const bot = { x: x0 + (x1 - x0) * (0.12 + 0.8 * f), y: hem - 0.04 * H + 0.1 * H * f };
      const mid = { x: (top.x + bot.x) / 2 + ripple(i + 5), y: (top.y + bot.y) / 2 };
      g.moveTo(top.x, top.y)
        .quadraticCurveTo(mid.x, mid.y, bot.x, bot.y)
        .stroke({ width: w * 0.22, color: this.c(dc.inside), alpha: 0.75, cap: 'round' });
      g.moveTo(top.x + w * 0.25, top.y)
        .quadraticCurveTo(mid.x + w * 0.25, mid.y, bot.x + w * 0.25, bot.y)
        .stroke({ width: w * 0.1, color: this.c(toward(dc.cloth, 0xffffff, 0.18)), alpha: 0.6, cap: 'round' });
    }
    // The glowing violet edge: a soft wide band, then a bright thin line.
    const traced = (width: number, alpha: number, colour: number) => {
      g.moveTo(edge[0]!, edge[1]!);
      for (let i = 2; i < edge.length; i += 2) g.lineTo(edge[i]!, edge[i + 1]!);
      g.closePath().stroke({ width, color: colour, alpha, join: 'round' });
    };
    traced(w * 0.55, 0.28, this.c(dc.glow));
    traced(w * 0.16, 0.95, this.c(toward(dc.glow, 0xffffff, 0.3)));
  }

  /**
   * Necro's front details (owner reference, 20/12/2026): a dark leather belt with a silver buckle set with a violet stone across the robe at the
   * waist, and two straps of the cloak falling from the shoulders over the chest, glowing at their edges.
   */
  private deathCloakFront(g: Graphics, fire: Graphics, s: Skel): void {
    const dc = this.skin.deathCloak;
    if (!dc) return;
    const w = this.st.w;
    const f = frame(s.pelvis, s.chest);
    const at = (along: number, across: number): Point => ({
      x: s.pelvis.x + (s.chest.x - s.pelvis.x) * along + f.nx * across * w,
      y: s.pelvis.y + (s.chest.y - s.pelvis.y) * along + f.ny * across * w,
    });
    // The cloak's front edges hanging from the shoulders down over the chest.
    for (const side of [-1, 1]) {
      const a = at(1.12, side * 0.95);
      const b = at(0.55, side * 1.15);
      const c = at(0.15, side * 1.05);
      g.moveTo(a.x, a.y)
        .quadraticCurveTo(b.x, b.y, c.x, c.y)
        .stroke({ width: w * 0.5, color: this.c(this.P.outline), cap: 'round' });
      g.moveTo(a.x, a.y)
        .quadraticCurveTo(b.x, b.y, c.x, c.y)
        .stroke({ width: w * 0.34, color: this.c(dc.cloth), cap: 'round' });
      g.moveTo(a.x, a.y)
        .quadraticCurveTo(b.x, b.y, c.x, c.y)
        .stroke({ width: w * 0.08, color: this.c(dc.glow), alpha: 0.85, cap: 'round' });
    }
    // The belt: a dark band round the waist with a lit upper edge, and a square silver buckle with a violet stone.
    const l = at(0.08, -1.05);
    const r = at(0.08, 1.05);
    g.moveTo(l.x, l.y)
      .lineTo(r.x, r.y)
      .stroke({ width: w * 0.62, color: this.c(this.P.outline), cap: 'butt' });
    g.moveTo(l.x, l.y)
      .lineTo(r.x, r.y)
      .stroke({ width: w * 0.46, color: this.c(0x231629), cap: 'butt' });
    const lt = at(0.13, -1.0);
    const rt = at(0.13, 1.0);
    g.moveTo(lt.x, lt.y)
      .lineTo(rt.x, rt.y)
      .stroke({ width: w * 0.08, color: this.c(0x4a3557), alpha: 0.9, cap: 'butt' });
    const bk = at(0.08, 0.15);
    const bs = w * 0.36;
    g.roundRect(
      bk.x - bs - this.ow * 0.2,
      bk.y - bs - this.ow * 0.2,
      (bs + this.ow * 0.2) * 2,
      (bs + this.ow * 0.2) * 2,
      bs * 0.3,
    ).fill(this.c(this.P.outline));
    g.roundRect(bk.x - bs, bk.y - bs, bs * 2, bs * 2, bs * 0.3).fill(this.c(0x9a93a6));
    g.roundRect(bk.x - bs * 0.6, bk.y - bs * 0.6, bs * 1.2, bs * 1.2, bs * 0.2).fill(this.c(0x3a3346));
    g.circle(bk.x, bk.y, bs * 0.38).fill(this.c(dc.glow));
    g.circle(bk.x - bs * 0.12, bk.y - bs * 0.14, bs * 0.13).fill({ color: 0xffffff, alpha: 0.7 });
    fire.circle(bk.x, bk.y, bs * 0.9).fill({ color: dc.glow, alpha: 0.25 });
  }

  /** The brooch that closes Necro's cloak at the throat: a silver setting round a glowing violet gem, drawn over the hood's mantle. */
  private cloakBrooch(g: Graphics, fire: Graphics, s: Skel): void {
    const dc = this.skin.deathCloak;
    if (!dc) return;
    const w = this.st.w;
    const f = frame(s.pelvis, s.chest);
    const c0 = lerp(s.chest, s.neck, 0.35);
    const c = { x: c0.x + f.nx * w * 0.55, y: c0.y + f.ny * w * 0.55 };
    const r = w * 0.5;
    const diamond = (k: number): number[] => [
      c.x,
      c.y - r * k,
      c.x + r * k * 0.8,
      c.y,
      c.x,
      c.y + r * k,
      c.x - r * k * 0.8,
      c.y,
    ];
    g.poly(diamond(1.25)).fill(this.c(this.P.outline));
    g.poly(diamond(1.05)).fill(this.c(0xa29bb0));
    g.poly(diamond(0.62)).fill(this.c(toward(dc.glow, 0x000000, 0.2)));
    g.poly([c.x, c.y - r * 0.62, c.x + r * 0.5, c.y, c.x, c.y]).fill({ color: 0xffffff, alpha: 0.35 });
    fire.circle(c.x, c.y, r * 1.6).fill({ color: dc.glow, alpha: 0.3 });
    fire.circle(c.x, c.y, r * 0.5).fill({ color: 0xf0e2ff, alpha: 0.7 });
  }

  /**
   * Necro's hood (owner reference, 20/12/2026): a large deep-black hood rising to a tall point that sweeps back, falling in a heavy drape behind
   * the neck, with a thick front lip round a hollow that faces forward. Violet rim light runs along the crown and the front lip, and the hollow is
   * empty darkness deepening inward: no eyes, mouth or bones.
   */
  private cowlHood(g: Graphics, s: Skel): void {
    const r = this.st.headRadius * 1.1;
    const h = s.head;
    const at = (x: number, y: number): Point => ({ x: h.x + x * r, y: h.y + y * r });
    const cubic = (a: Point, b: Point, c: Point, d: Point, out: number[]): void => {
      for (let k = 1; k <= 8; k++) {
        const t = k / 8;
        const m = 1 - t;
        out.push(
          m * m * m * a.x + 3 * m * m * t * b.x + 3 * m * t * t * c.x + t * t * t * d.x,
          m * m * m * a.y + 3 * m * m * t * b.y + 3 * m * t * t * c.y + t * t * t * d.y,
        );
      }
    };
    // The tip stirs a little as he moves.
    const sway = Math.sin(this.st.t * 2.4) * 0.06 - this.st.motion * 0.18;
    const tip: [number, number] = [-0.85 + sway, -2.2];
    const hood = (grow: number): number[] => {
      const out: number[] = [];
      const o = grow / r;
      const q = (x: number, y: number): Point => at(x + Math.sign(x) * o, y + Math.sign(y) * o);
      out.push(q(-1.25, 1.2).x, q(-1.25, 1.2).y);
      cubic(q(-1.25, 1.2), q(-1.55, 0.35), q(-1.4, -0.65), q(-1.0, -1.3), out); // the back, up to the crown
      cubic(q(-1.0, -1.3), q(-0.9, -1.6), q(-0.9, -1.9), q(...tip), out); // up into the swept-back point
      cubic(q(...tip), q(-0.45, -1.95), q(0.3, -1.6), q(0.85, -1.0), out); // down the front of the crown
      cubic(q(0.85, -1.0), q(0.97, -0.85), q(1.06, -0.72), q(1.06, -0.6), out); // to the brow
      cubic(q(1.06, -0.6), q(1.3, -0.2), q(1.24, 0.42), q(0.9, 1.0), out); // the front lip, down to the chin
      cubic(q(0.9, 1.0), q(0.6, 1.38), q(-0.35, 1.42), q(-1.25, 1.2), out); // under the chin, back to the drape
      return out;
    };
    g.poly(hood(this.ow * 0.4)).fill(this.c(this.P.outline));
    g.poly(hood(0)).fill(this.c(this.P.armour));
    // Fold shading: darker toward the back.
    g.poly(
      [at(-1.25, 1.2), at(-1.45, 0.2), at(-1.2, -0.9), at(-0.8, -1.6), at(-0.45, -0.3), at(-0.55, 1.0)].flatMap((p) => [
        p.x,
        p.y,
      ]),
    ).fill({ color: this.c(this.P.armourEdge), alpha: 0.65 });
    for (const k of [0.3, 0.6]) {
      const a = at(-0.3 - k * 0.7, -1.2 + k * 0.2);
      const b = at(-0.6 - k * 0.45, 1.1);
      g.moveTo(a.x, a.y)
        .quadraticCurveTo(h.x - (0.8 + k * 0.5) * r, h.y, b.x, b.y)
        .stroke({ width: r * 0.06, color: this.c(this.P.armourLit), alpha: 0.55, cap: 'round' });
    }
    // Violet rim light along the crown, over the point and down the front: a soft wide band and a bright line.
    const crown = (): Graphics => {
      const pts: number[] = [];
      const p0 = at(-1.0, -1.3);
      pts.push(p0.x, p0.y);
      cubic(at(-1.0, -1.3), at(-0.9, -1.6), at(-0.9, -1.9), at(...tip), pts);
      cubic(at(...tip), at(-0.45, -1.95), at(0.3, -1.6), at(0.85, -1.0), pts);
      cubic(at(0.85, -1.0), at(0.97, -0.85), at(1.06, -0.72), at(1.06, -0.6), pts);
      cubic(at(1.06, -0.6), at(1.3, -0.2), at(1.24, 0.42), at(0.9, 1.0), pts);
      g.moveTo(pts[0]!, pts[1]!);
      for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i]!, pts[i + 1]!);
      return g;
    };
    crown().stroke({ width: r * 0.22, color: this.c(this.P.rim), alpha: 0.3, cap: 'round', join: 'round' });
    crown().stroke({
      width: r * 0.07,
      color: this.c(toward(this.P.rim, 0xffffff, 0.35)),
      alpha: 0.95,
      cap: 'round',
      join: 'round',
    });
    // The hollow: an upright arch in the front of the hood. A violet-lit lip, then shadow deepening inward.
    const arch = (cx: number, cy: number, rx: number, ry: number, colour: number, alpha = 1): void => {
      const pts: number[] = [];
      for (let k = 0; k < 24; k++) {
        const th = (k / 24) * Math.PI * 2;
        const sn = Math.sin(th);
        // A pointed crown to the opening, narrower at the bottom, so it reads as a hood opening and not an egg.
        const taper = sn > 0 ? 1 - 0.16 * sn : 1 - 0.2 * -sn;
        const peak = sn < 0 ? -0.18 * sn ** 4 : 0;
        pts.push(h.x + (cx + Math.cos(th) * rx * taper) * r, h.y + (cy + sn * ry + peak) * r);
      }
      g.poly(pts).fill({ color: colour, alpha });
    };
    arch(0.5, 0.0, 0.62, 1.0, this.c(this.P.outline));
    arch(0.5, 0.0, 0.57, 0.95, this.c(this.P.rim), 0.75);
    arch(0.49, 0.01, 0.5, 0.88, this.c(0x0b0710));
    arch(0.43, 0.02, 0.41, 0.76, this.c(0x050309));
    arch(0.36, 0.03, 0.29, 0.58, this.c(0x010003));
  }

  /** Necro's hood mantle: a draped cowl over the shoulders under the hood, so the head joins the neck and shoulders instead of floating. */
  private cowlMantle(g: Graphics, s: Skel): void {
    const w = this.st.w;
    const f = frame(s.pelvis, s.chest);
    const c = lerp(s.chest, s.neck, 0.45);
    const at = (across: number, up: number): [number, number] => [
      c.x + f.nx * across * w + f.ux * up * w,
      c.y + f.ny * across * w + f.uy * up * w,
    ];
    const pts = [
      at(-1.6, -0.5),
      at(-1.15, 0.45),
      at(-0.4, 0.8),
      at(0.4, 0.8),
      at(1.15, 0.45),
      at(1.6, -0.5),
      at(0.9, -1.15),
      at(-0.9, -1.15),
    ].flat();
    g.poly(pts)
      .fill(this.c(this.P.armour))
      .stroke({ width: this.ow * 0.3, color: this.c(this.P.outline), join: 'round' });
    const [x0, y0] = at(-1.15, 0.45);
    const [x1, y1] = at(-0.4, 0.8);
    const [x2, y2] = at(0.4, 0.8);
    const [x3, y3] = at(1.15, 0.45);
    g.moveTo(x0, y0)
      .lineTo(x1, y1)
      .lineTo(x2, y2)
      .lineTo(x3, y3)
      .stroke({ width: w * 0.12, color: this.c(this.P.armourLit), alpha: 0.9, cap: 'round', join: 'round' });
  }

  /**
   * A hood over the head: a peaked cowl with folds, a lit crown and a rim light. `cowl` hides a dark
   * void with two glowing eyes; `mask` shows a white mask with dark eye hollows in the opening.
   */
  get animal(): PremiumSkin['animal'] {
    return this.skin.animal;
  }

  get palette(): PremiumSkin['palette'] {
    return this.skin.palette;
  }

  /** How far a jaw that never quite closes hangs open (0..1). */
  get jawRest(): number {
    return this.skin.ink === 'beast' ? 0.75 : 0;
  }

  get bent(): boolean {
    return !!this.skin.elder;
  }

  private elderState(wear: ElderClothes): ElderDraw {
    const { w, headRadius, t, motion } = this.st;
    const dyed = Object.fromEntries(Object.entries(wear).map(([k, v]) => [k, this.c(v)])) as unknown as ElderClothes;
    const [skin, skinShade, outline] = [this.c(this.P.skin), this.c(this.P.skinShade), this.c(this.P.outline)];
    return { wear: dyed, skin, skinShade, outline, w, ow: this.ow, headRadius, t, motion };
  }

  private mageState(robe: MageRobe): MageDraw {
    const { w, headRadius, t, motion } = this.st;
    return { robe, outline: this.c(this.P.outline), w, ow: this.ow, headRadius, t, motion };
  }

  private hooded(g: Graphics, fire: Graphics, s: Skel, style: 'cowl' | 'mask'): void {
    const r = this.st.headRadius * 1.15;
    const w = this.st.w;
    const h = s.head;
    this.neck(g, s);
    if (style === 'cowl') {
      this.cowlMantle(g, s);
      this.cowlHood(g, s);
      this.cloakBrooch(g, fire, s);
      return;
    }
    const shape: [number, number][] = [
      [0.95, -0.55],
      [0.55, -1.05],
      [-0.25, -1.25],
      [-1.0, -1.5],
      [-0.95, -0.7],
      [-1.15, 0.1],
      [-1.05, 0.95],
      [-0.35, 1.25],
      [0.55, 1.1],
      [0.98, 0.65],
    ];
    const hood = (grow: number): number[] =>
      shape.flatMap(([x, y]) => {
        const len = Math.hypot(x, y) || 1;
        return [h.x + x * r + (x / len) * grow, h.y + y * r + (y / len) * grow];
      });
    g.poly(hood(w * 0.3)).fill(this.c(this.P.outline));
    g.poly(hood(0)).fill(this.c(this.P.armour));
    g.poly([
      h.x - 1.0 * r,
      h.y - 1.5 * r,
      h.x - 0.95 * r,
      h.y - 0.7 * r,
      h.x - 1.15 * r,
      h.y + 0.1 * r,
      h.x - 1.05 * r,
      h.y + 0.95 * r,
      h.x - 0.35 * r,
      h.y + 1.2 * r,
      h.x - 0.2 * r,
      h.y - 0.6 * r,
    ]).fill({ color: this.c(this.P.armourEdge), alpha: 0.55 });
    g.moveTo(h.x - 0.2 * r, h.y - 1.15 * r)
      .quadraticCurveTo(h.x + 0.5 * r, h.y - 1.0 * r, h.x + 0.85 * r, h.y - 0.55 * r)
      .stroke({ width: r * 0.16, color: this.c(this.P.armourLit), alpha: 0.85, cap: 'round' });
    g.moveTo(h.x - 0.98 * r, h.y - 1.38 * r)
      .lineTo(h.x - 1.08 * r, h.y + 0.85 * r)
      .stroke({ width: r * 0.08, color: this.c(this.P.rim), alpha: 0.5, cap: 'round' });
    for (const k of [0.25, 0.55]) {
      g.moveTo(h.x - (0.2 + k) * r, h.y - 0.9 * r)
        .quadraticCurveTo(h.x - (0.5 + k) * r, h.y + 0.1 * r, h.x - (0.3 + k * 0.6) * r, h.y + 1.0 * r)
        .stroke({ width: r * 0.06, color: this.c(this.P.armourEdge), alpha: 0.8, cap: 'round' });
    }
    // A glowing seam along the hood's edge, like Inferno's armour.
    if (this.P.seam !== null)
      fire
        .moveTo(h.x + 0.95 * r, h.y - 0.5 * r)
        .quadraticCurveTo(h.x + 1.1 * r, h.y + 0.1 * r, h.x + 0.95 * r, h.y + 0.62 * r)
        .stroke({ width: r * 0.06, color: this.P.seam, alpha: 0.75, cap: 'round' });
    this.maskInHood(g, fire, h, r, w);
  }

  /**
   * Shroud's face (owner, 13/11/2026: "a clearly defined face opening, the mask filling it, curved
   * outward, not a small flat sticker"): a deep opening cut in the hood with a lit lip round it and
   * the hood's shadow falling across its top; the mask fills it and bulges outward, shaded from its
   * lit crown to a dark rim, with a highlight on the brow and cheek. Tipped down a little.
   */
  private maskInHood(g: Graphics, fire: Graphics, h: Point, r: number, w: number): void {
    // Owner, 13/11/2026 (later): the mask sits inside the hood, never past its front edge, so the
    // opening is set back from the hood's front (about 0.95 r) and the mask fills it within the lip.
    const oc = { x: h.x + 0.36 * r, y: h.y + 0.14 * r };
    // The opening: outline, the hood's lit lip round it, then the dark recess.
    oval(g, oc, MASK_TILT, 1, r * 0.76 + w * 0.1, r * 0.54 + w * 0.1, this.c(this.P.outline));
    oval(g, oc, MASK_TILT, 1, r * 0.76, r * 0.54, this.c(this.P.armourLit));
    oval(g, { x: oc.x + r * 0.02, y: oc.y + r * 0.02 }, MASK_TILT, 1, r * 0.69, r * 0.48, this.c(0x050407));
    // The mask fills the opening, just inside the lip.
    const mc = { x: oc.x + r * 0.04, y: oc.y + r * 0.04 };
    const mw = r * 0.64;
    const mh = r * 0.45;
    const bone = 0xeeeae1;
    oval(g, mc, MASK_TILT, 1, mw + w * 0.1, mh + w * 0.1, this.c(0x111114));
    // Curved surface: a dark rim, then lighter layers stepping toward the lit upper front.
    oval(g, mc, MASK_TILT, 1, mw, mh, this.c(0x9d978b));
    oval(g, { x: mc.x + r * 0.03, y: mc.y - r * 0.03 }, MASK_TILT, 1, mw * 0.9, mh * 0.88, this.c(0xc9c4b8));
    oval(g, { x: mc.x + r * 0.06, y: mc.y - r * 0.06 }, MASK_TILT, 1, mw * 0.76, mh * 0.74, this.c(bone));
    oval(g, { x: mc.x + r * 0.09, y: mc.y - r * 0.1 }, MASK_TILT, 1, mw * 0.5, mh * 0.45, this.c(0xfbf9f4), 0.85);
    // (The mask's long axis runs down the face: `mw` is its half-height, `mh` its half-width.)
    // The hood's overhang shades the top of the mask: a band across its crown.
    oval(
      g,
      { x: mc.x - mw * MASK_TILT * 0.8, y: mc.y - mw * 0.82 },
      1,
      -MASK_TILT,
      mh * 0.9,
      mw * 0.24,
      this.c(0x050407),
      0.5,
    );
    // Specular highlights: a glint across the brow and a softer one on the cheek, where it curves out.
    oval(g, { x: mc.x + r * 0.1, y: mc.y - r * 0.3 }, 1, -MASK_TILT, r * 0.16, r * 0.05, 0xffffff, 0.85);
    oval(g, { x: mc.x + r * 0.3, y: mc.y + r * 0.22 }, 1, -MASK_TILT, r * 0.08, r * 0.045, 0xffffff, 0.5);
    // Eye opening after the owner's reference (13/11/2026), as a sharp slanted slit (20/11/2026), pointed and dipped low
    // at the inner corner by the nose, so the blank face scowls. A profile shows ONE eye: the far one is not drawn.
    const k0 = 1.15;
    for (const [dx, k, dir] of [[0.12, 1, 1]] as const) {
      const cx = mc.x + dx * r;
      const cy = mc.y - r * 0.08;
      const kk = k * k0;
      // Owner, 20/11/2026: a slim slit.
      const half = r * 0.22 * 0.7 * kk;
      const inner = cx + dir * half;
      const outer = cx - dir * half;
      // Owner, 20/11/2026: the eyes are sharp, narrow slits, rectangular and slanted (a parallelogram with hard
      // corners), the inner end low by the nose so the mask scowls, not rounded almonds.
      const hole = [
        outer,
        cy - r * 0.13 * kk,
        inner + dir * half * 0.12,
        cy - r * 0.01 * kk,
        inner + dir * half * 0.12,
        cy + r * 0.1 * kk,
        outer,
        cy - r * 0.01 * kk,
      ];
      // A shadow round the hole gives the cut depth through the curved shell, then the hollow.
      g.poly(hole.map((v, i) => (i % 2 ? cy + (v - cy) * 1.35 : cx + (v - cx) * 1.15))).fill({
        color: this.c(0x8e897e),
        alpha: 0.6,
      });
      g.poly(hole).fill(this.c(0x050506));
      const glow = this.st.eyeGlow ?? 0;
      if (glow > 0.01) {
        // Death Mark charged (owner, 20/11/2026): the slits burn red.
        g.poly(hole).fill({ color: 0xff1c1c, alpha: Math.min(1, glow) });
        fire.poly(hole.map((v, i) => (i % 2 ? cy + (v - cy) * 2.2 : cx + (v - cx) * 1.7))).fill({
          color: 0xff2a2a,
          alpha: 0.4 * glow,
        });
      }
    }
    g.circle(mc.x + r * 0.3, mc.y + r * 0.16, r * 0.028).fill(0x2a2a30);
    g.circle(mc.x + r * 0.36, mc.y + r * 0.15, r * 0.024).fill(0x2a2a30);
    // The mouth is one flat, straight, horizontal line (owner, 20/11/2026), not a smile.
    g.moveTo(mc.x + r * 0.15, mc.y + r * 0.42)
      .lineTo(mc.x + r * 0.37, mc.y + r * 0.42)
      .stroke({ width: r * 0.05, color: 0x1a1a1e, cap: 'butt' });
  }

  /** A mannequin's head: a smooth egg with a seam round it and a soft highlight. */
  private egg(g: Graphics, s: Skel): void {
    const r = this.st.headRadius;
    const w = this.st.w;
    const h = s.head;
    this.neck(g, s);
    oval(g, h, 0.2, 1, r * 1.12 + w * 0.22, r * 0.92 + w * 0.22, this.c(this.P.outline));
    oval(g, h, 0.2, 1, r * 1.12, r * 0.92, this.c(this.P.skin));
    oval(g, { x: h.x - this.lx * r * 0.3, y: h.y + r * 0.25 }, 0.2, 1, r * 0.9, r * 0.6, this.c(this.P.skinShade), 0.6);
    oval(
      g,
      { x: h.x + this.lx * r * 0.35, y: h.y - r * 0.35 },
      0.2,
      1,
      r * 0.4,
      r * 0.28,
      this.c(this.P.skinLit),
      0.85,
    );
    g.moveTo(h.x - r * 0.75, h.y - r * 0.6)
      .quadraticCurveTo(h.x, h.y - r * 0.1, h.x + r * 0.85, h.y + r * 0.45)
      .stroke({ width: r * 0.05, color: this.c(this.P.skinShade), alpha: 0.9, cap: 'round' });
  }

  /**
   * Vexoris's gas mask (spec B1: "the most recognisable feature"): an olive helmet, a dark rubber face
   * with two round glowing lenses, a round breathing filter on the front with a corrugated tube that runs down
   * to the chest rig, and a strap round the back of the head.
   */
  private gasMask(g: Graphics, fire: Graphics, s: Skel): void {
    const r = this.st.headRadius * 1.1;
    const w = this.st.w;
    const h = s.head;
    const seam = this.P.seam ?? 0x7dff3a;
    this.neck(g, s);
    // The corrugated breathing tube first, so the head sits over its root: from the filter down to the chest.
    const root = { x: h.x + r * 0.92, y: h.y + r * 0.62 };
    const mid = { x: h.x + r * 1.2, y: h.y + r * 1.9 };
    const end = { x: h.x + r * 0.15, y: h.y + r * 2.6 };
    g.moveTo(root.x, root.y)
      .quadraticCurveTo(mid.x, mid.y, end.x, end.y)
      .stroke({ width: w * 0.9, color: this.c(this.P.outline), cap: 'round' });
    g.moveTo(root.x, root.y)
      .quadraticCurveTo(mid.x, mid.y, end.x, end.y)
      .stroke({ width: w * 0.62, color: this.c(this.P.armour), cap: 'round' });
    for (let i = 1; i < 8; i++) {
      const k = i / 8;
      const x = (1 - k) * (1 - k) * root.x + 2 * k * (1 - k) * mid.x + k * k * end.x;
      const y = (1 - k) * (1 - k) * root.y + 2 * k * (1 - k) * mid.y + k * k * end.y;
      g.moveTo(x - w * 0.3, y - w * 0.12)
        .lineTo(x + w * 0.3, y + w * 0.12)
        .stroke({ width: w * 0.1, color: this.c(this.P.armourLit), alpha: 0.9, cap: 'round' });
    }
    // The head: dark rubber, shaded to the back.
    oval(g, h, 1, 0, r * 1.02 + w * 0.2, r * 1.1 + w * 0.2, this.c(this.P.outline));
    oval(g, h, 1, 0, r * 1.02, r * 1.1, this.c(0x1d1f1a));
    oval(g, { x: h.x - this.lx * r * 0.2, y: h.y + r * 0.25 }, 1, 0, r * 0.85, r * 0.7, this.c(0x0f100d), 0.6);
    // The snout: a rounded muzzle at the front.
    oval(g, { x: h.x + r * 0.78, y: h.y + r * 0.42 }, 1, 0, r * 0.52, r * 0.46, this.c(this.P.outline));
    oval(g, { x: h.x + r * 0.78, y: h.y + r * 0.42 }, 1, 0, r * 0.44, r * 0.38, this.c(0x2a2d26));
    oval(g, { x: h.x + r * 0.7, y: h.y + r * 0.3 }, 1, 0, r * 0.2, r * 0.12, this.c(0x5a5f52), 0.8);
    // The filter canister on the muzzle: an olive can with ridges and a green indicator.
    const fc = { x: h.x + r * 1.02, y: h.y + r * 0.52 };
    oval(g, fc, 1, 0, r * 0.32 + w * 0.12, r * 0.34 + w * 0.12, this.c(this.P.outline));
    oval(g, fc, 1, 0, r * 0.32, r * 0.34, this.c(this.P.skin));
    oval(g, { x: fc.x - r * 0.06, y: fc.y - r * 0.08 }, 1, 0, r * 0.18, r * 0.2, this.c(this.P.skinLit), 0.9);
    for (const k of [-0.15, 0.02, 0.19]) {
      g.moveTo(fc.x - r * 0.28, fc.y + r * k)
        .lineTo(fc.x + r * 0.28, fc.y + r * k)
        .stroke({ width: r * 0.045, color: this.c(this.P.skinShade), alpha: 0.9, cap: 'round' });
    }
    // The lens: a profile view shows ONE eye, the one nearer the camera (owner, 20/11/2026: the far eye is gone).
    for (const [dx, k] of [[0.42, 0.36]] as const) {
      const lc = { x: h.x + r * dx, y: h.y - r * 0.12 };
      oval(g, lc, 1, 0, r * k * 0.8 + w * 0.12, r * k + w * 0.12, this.c(this.P.outline));
      oval(g, lc, 1, 0, r * k * 0.8, r * k, this.c(0x3a3d34)); // the rim
      oval(g, lc, 1, 0, r * k * 0.66, r * k * 0.84, this.c(0x0d1a06));
      oval(g, lc, 1, 0, r * k * 0.52, r * k * 0.68, this.c(seam), 0.9);
      oval(g, { x: lc.x - r * k * 0.08, y: lc.y - r * k * 0.2 }, 1, 0, r * k * 0.2, r * k * 0.26, 0xffffff, 0.8);
      fire.circle(lc.x, lc.y, r * k * 1.15).fill({ color: seam, alpha: 0.12 });
    }
    // The helmet: an olive shell over the crown with a rolled brim, riveted.
    const rim = [-1.05, -0.2, 1.0, -0.1];
    const shell: number[] = [];
    for (let i = 0; i <= 14; i++) {
      const th = Math.PI + (i / 14) * Math.PI; // a half circle over the top
      shell.push(h.x + Math.cos(th) * r * 1.12, h.y - r * 0.18 + Math.sin(th) * r * 1.2);
    }
    g.poly(shell).fill(this.c(this.P.outline));
    const inner = shell.map((v, k) =>
      k % 2 === 0 ? h.x + (v - h.x) * 0.94 : h.y - r * 0.18 + (v - (h.y - r * 0.18)) * 0.92,
    );
    g.poly(inner).fill(this.c(this.P.skin));
    oval(g, { x: h.x + this.lx * r * 0.2, y: h.y - r * 0.85 }, 1, 0, r * 0.6, r * 0.24, this.c(this.P.skinLit), 0.85);
    g.moveTo(h.x + r * rim[0]!, h.y + r * rim[1]!)
      .lineTo(h.x + r * 1.16, h.y + r * rim[3]!)
      .stroke({ width: r * 0.14, color: this.c(this.P.armourEdge), cap: 'round' });
    g.moveTo(h.x - r * 1.0, h.y - r * 0.26)
      .lineTo(h.x + r * 1.1, h.y - r * 0.18)
      .stroke({ width: r * 0.06, color: this.c(this.P.rim), alpha: 0.55, cap: 'round' });
    // The strap round the back of the head, with a buckle.
    g.moveTo(h.x - r * 1.0, h.y + r * 0.05)
      .lineTo(h.x - r * 0.1, h.y + r * 0.6)
      .stroke({ width: r * 0.12, color: this.c(this.P.armour), cap: 'round' });
    oval(g, { x: h.x - r * 0.7, y: h.y + r * 0.22 }, 1, 0, r * 0.08, r * 0.1, this.c(this.P.armourLit));
  }

  /** A crest of flame for hair: tongues swept back and up from the crown, streaming with speed. */
  private crest(fire: Graphics, h: Point, r: number): void {
    const t = this.st.t;
    const back = -0.35 - this.st.motion * 0.9;
    for (const L of [
      { n: 6, colour: 0xff3c14, alpha: 0.6, len: 1.9, w: 0.4 },
      { n: 5, colour: 0xff8c1e, alpha: 0.7, len: 1.5, w: 0.36 },
      { n: 4, colour: 0xffd95a, alpha: 0.8, len: 1.05, w: 0.32 },
    ]) {
      for (let i = 0; i < L.n; i++) {
        const k = (i + 0.5) / L.n; // front of the crown to the back
        const bx = h.x + r * (0.55 - k * 1.25);
        const by = h.y - r * (0.75 + 0.15 * Math.sin(k * Math.PI));
        const flick = Math.sin(t * 9 + i * 2.1 + L.len * 3) * 0.5 + Math.sin(t * 15.3 + i * 1.3) * 0.3;
        const tipX = bx + back * r * (0.6 + k) + flick * r * 0.2;
        const tipY = by - r * (L.len * (0.65 + 0.35 * Math.sin(k * Math.PI)) + flick * 0.15);
        const bw = r * L.w;
        fire
          .moveTo(bx - bw, by + r * 0.15)
          .bezierCurveTo(bx - bw * 1.2, by - r * 0.4, tipX - bw * 0.4, tipY + r * 0.5, tipX, tipY)
          .bezierCurveTo(tipX + bw * 0.4, tipY + r * 0.5, bx + bw * 1.2, by - r * 0.4, bx + bw, by + r * 0.15)
          .fill({ color: L.colour, alpha: L.alpha });
      }
    }
    for (let i = 0; i < 5; i++) {
      const k = (t * 0.8 + i / 5) % 1;
      fire
        .circle(
          h.x - r * (0.2 + k * 0.8) + Math.sin(i * 4 + t * 3) * r * 0.4,
          h.y - r * (1.3 + k * 2.4),
          r * 0.08 * (1 - k * 0.6),
        )
        .fill({
          color: 0xffb03c,
          alpha: 1 - k,
        });
    }
  }
}
