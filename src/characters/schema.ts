/**
 * DATA-DRIVEN CHARACTER CONFIGURATION (owner request 11/11/2026, TD-039).
 *
 * A stickman is ONE Character Definition (JSON) that references reusable
 * profiles by id. Shared systems (movement, combat, animation, hit areas,
 * clash, damage, defeat) read the RESOLVED character at runtime; there are no
 * character-name checks anywhere in shared code. Administrators create or edit
 * characters by editing JSON under `src/data/characters/` or with the admin
 * editor (`admin.html`), and every bundle is validated before use.
 */

// ---------------------------------------------------------------- animation

/** Gameplay states an Animation Profile maps to animation clips. */
export const ANIMATION_STATES = [
  'Idle',
  // Each fighter's own Heavy Attack (owner, 12/11/2026).
  'HeavyAttack',
  'Walk',
  'Run',
  'StartRun',
  'StopRun',
  'Turn',
  'JumpAnticipation',
  'JumpTakeoff',
  'JumpRise',
  'JumpApex',
  'Fall',
  'Land',
  'HardLand',
  'FightingStance',
  'Jab',
  'StraightPunch',
  'Hook',
  'Uppercut',
  'HeavyPunch',
  'FrontKick',
  'SideKick',
  'RoundhouseKick',
  'BackKick',
  'AxeKick',
  'SpinningKick',
  'JumpingFrontKick',
  'JumpingSideKick',
  'JumpingRoundhouseKick',
  'DownwardAerialKick',
  'AerialSpinningKick',
  'BlockHigh',
  'BlockMid',
  'BlockLow',
  'Parry',
  'Dodge',
  'LightHit',
  'HeavyHit',
  'AirborneHit',
  'Knockback',
  'WallImpact',
  'Knockdown',
  'GetUp',
  'ClashEntry',
  'ClashLoop',
  'ClashWin',
  'ClashLose',
  'ClashFinisher',
  'ClashStalemate',
  'Faint',
  'Defeat',
  'Disintegration',
  'BladeSlashA',
  'BladeSlashB',
  'BladeCross',
  'BladeThrust',
  'BladeFinale',
  'BladeHammer',
  'LongSlashA',
  'LongSlashB',
  'LongSpin',
  'LongSweep',
] as const;
export type AnimationState = (typeof ANIMATION_STATES)[number];

/** States every character must be able to show (directly or through fallbacks). */
export const REQUIRED_STATES: readonly AnimationState[] = [
  'Idle',
  'Walk',
  'Run',
  'JumpRise',
  'Fall',
  'Land',
  'FightingStance',
  'BlockHigh',
  'LightHit',
  'Knockdown',
  'GetUp',
  'ClashLoop',
  'ClashFinisher',
  'Faint',
  'Defeat',
];

/**
 * Maps states to clip ids (one clip, or several to vary between). `extends`
 * names the next profile in the fallback chain (usually a combat-style
 * profile, which extends the shared default).
 */
export interface AnimationProfile {
  readonly id: string;
  readonly extends?: string;
  readonly states: Partial<Record<AnimationState, string | readonly string[]>>;
}

// ---------------------------------------------------------------- moves

/**
 * How a move is started on Button 1 (the five-button layout, INV-9, is kept):
 * `tap`, `tap-forward` (tap while moving towards where you face), `air-tap`
 * (in the air), `falling-tap` (in the air on the way down) and `heavy` (the Heavy Attack key,
 * owner 12/11/2026: each fighter's own heavy blow, started from the ground).
 */
export const MOVE_INPUTS = ['tap', 'tap-forward', 'air-tap', 'falling-tap', 'heavy'] as const;
export type MoveInput = (typeof MOVE_INPUTS)[number];

export type MoveCategory = 'punch' | 'kick';

export interface MoveDef {
  readonly id: string;
  readonly displayName?: string;
  /** Which animation state shows this move (looked up in the Animation Profile). */
  readonly animationState: AnimationState;
  readonly category: MoveCategory;
  /** `kick` blows can break doors; heavy moves knock down. */
  readonly heavy: boolean;
  readonly aerial: boolean;
  /** Seconds (deterministic fixed-step timing, not frames). */
  readonly startupS: number;
  readonly activeS: number;
  readonly recoveryS: number;
  /** When the next combo move may start, as a fraction 0..1 of the recovery. */
  readonly cancelAt: number;
  /** Capsule hit area from the body to reach. */
  readonly hitbox: { readonly reachM: number; readonly radiusM: number };
  /** Counts only when the fist touches the body (see AttackDef.contact). */
  readonly contact?: boolean;
  /** A blow thrown through a portal (see AttackDef.portalM). */
  readonly portalM?: number;
  /** The blow stays live through its active window, each target hit once (see AttackDef.sweep). */
  readonly sweep?: boolean;
  /** A short pressurised water jet along the blow (see AttackDef.jet). */
  readonly jet?: boolean;
  readonly damage: number;
  /** Impact strength for doors and furniture. */
  readonly strength: number;
  readonly knockbackMps: number;
  /** Forward push on the attacker as it strikes, m/s. */
  readonly lungeMps: number;
  /** Movement allowed while attacking (0..1). */
  readonly moveFactor: number;
  /** How the contact feels (flash, sparks, recoil, hit-stop, shake): src/data/combat/impacts.ts. */
  readonly impact: 'knuckle-light' | 'knuckle-heavy' | 'kick' | 'fire' | 'fire-heavy';
  /** Extra camera shake and zoom punch when it connects with anything. */
  readonly shake: number;
  readonly zoomPunch: number;
  /** Combo routes: which move follows on each input (missing = the combo ends). */
  readonly next?: Partial<Record<MoveInput, string>>;
  /** Effect played on contact (Effects library id), on top of the profile's defaults. */
  readonly effect?: string;
  /**
   * This move's own contact sound (a sound-board id, master plan B18): played once when the blow lands
   * on a fighter. Absent = the Audio Profile's sound for the move's category.
   */
  readonly sfx?: string;
  readonly status?: {
    readonly burn?: { readonly dps: number; readonly durationS: number };
    /** The target bleeds (Shroud's knife). */
    readonly bleed?: boolean;
    /** The bleeding also deals this much damage per second while it lasts (Kamaw's sickle). */
    readonly bleedDps?: number;
    /** A chance on each landed hit to paralyse the target for `durationS` (Dr. Puncture's finger taps): it cuts an attack short, like Static. */
    readonly paralyse?: { readonly chance: number; readonly durationS: number };
    /** Toxicity stacks the target gets when this hit lands (Vexoris, TD-115); once per hit. */
    readonly poison?: number;
    /** Infection (zombies): a stack lasting `durationS`, each stack leaving the target `attackFactor` of its damage. */
    readonly infection?: { readonly durationS: number; readonly attackFactor: number; readonly defenceFactor?: number };
  };
  /** The target bounces off the floor (downward kicks). */
  readonly groundBounce?: boolean;
  /** Capabilities this move needs (it is removed from the moveset when any is off). */
  readonly requires?: readonly CapabilityKey[];
}

export interface MovesetProfile {
  readonly id: string;
  /** The first move for each input when no combo is running. */
  readonly starters: Partial<Record<MoveInput, string>>;
  readonly moves: readonly MoveDef[];
}

// ---------------------------------------------------------------- stats

export interface StatsProfile {
  readonly id: string;
  readonly maxHp: number;
  readonly maxStamina: number;
  readonly staminaRegenPerS: number;
  readonly staminaRegenDelayS: number;
  readonly movement: {
    readonly maxSpeedMps: number;
    readonly accelMps2: number;
    readonly decelMps2: number;
    readonly jumpSpeedMps: number;
    readonly gravityMps2: number;
    /** Airborne top speed relative to the ground one: above 1 a jump carries further sideways (Bohemeth). Default 1. */
    readonly jumpCarry?: number;
  };
  /**
   * A heavy landing (Bohemeth): coming down from at least `minHeightM` shoves every opponent within `radiusM` away at up to `knockbackMps`
   * (falling off with distance) and staggers it for `staggerS`, with dust and a shake. No damage. Absent: landings do nothing to others.
   */
  readonly landingImpact?: {
    readonly radiusM: number;
    readonly knockbackMps: number;
    readonly minHeightM: number;
    readonly staggerS: number;
  };
  readonly body: { readonly footRadiusM: number; readonly massKg: number };
  readonly power: number;
  readonly defence: number;
  /** Dodging skill (custom fighters' Avoid): above 1 the dodge comes back sooner and is untouchable for longer. Default 1. */
  readonly avoid?: number;
  readonly critChance: number;
  readonly critMultiplier: number;
  readonly knockbackResistance: number;
  readonly multipliers: {
    readonly attackSpeed: number;
    readonly punchDamage: number;
    readonly kickDamage: number;
    readonly aerialDamage: number;
    readonly knockback: number;
    readonly movementSpeed: number;
    readonly jumpForce: number;
    readonly clashPower: number;
    /**
     * How well his martial art turns clash blows aside (owner, 26/11/2026): Wing Chun parries clash shots best (0.2), silat turns them aside well (0.12), kung fu and karate help a
     * little (0.06). Adds to the clash factor; default 0.
     */
    readonly clashParry?: number;
    /** Custom clash modifier (Clash Admin Panel, 17/12/2026): added to the clash multiplier, may be negative. Default 0. */
    readonly clashModifier?: number;
    /** Special clash traits (0 or more, default 0): Heavy Fists, Powerful Kicks and Grappling Expertise count by the kind of clash. */
    readonly heavyFists?: number;
    readonly powerfulKicks?: number;
    readonly grapplingExpertise?: number;
    readonly specialCharge: number;
  };
  /** 0..1: shortens hit stun. */
  readonly hitStunResistance: number;
  /** A barrier that always stands round this fighter until a blow breaks it (the Spiritual Monk's Jade Barrier). */
  readonly ward?: import('../combat/ward').WardSpec;
  /**
   * Handling objects (Phase 7, spec §6.3 and §8: each fighter interacts with objects its own way):
   * the heaviest thing it can lift, how hard it throws, and whether what it throws catches fire.
   * Optional; defaults: 15 kg, ×1, no fire.
   */
  readonly objects?: ObjectHandling;
}

export interface ObjectHandling {
  readonly maxLiftKg: number;
  /** Multiplies throw speed (square root) and impact damage. */
  readonly throwPower: number;
  /** Thrown objects burst into flame: flammable ones burn, hits set the target alight. */
  readonly ignitesThrown?: boolean;
  /**
   * Can pick up movable furniture (drawer units, chairs) as well as small throwables, up to
   * `maxLiftKg` (Rampage's Heavy Throw, owner 12/11/2026). Default false.
   */
  readonly liftsFurniture?: boolean;
  /**
   * Multiplies the damage this fighter's blows and abilities do to breakable wall sections
   * (Inferno, owner 12/11/2026: "significantly better at breaking walls"). Default 1.
   */
  readonly wallBreakPower?: number;
  /** Multiplies how long it takes to heave a thing up (Bohemeth, owner 26/11/2026: 1.25, a touch slower than Titan). Default 1. */
  readonly liftTimeFactor?: number;
}

export const DEFAULT_OBJECT_HANDLING: ObjectHandling = { maxLiftKg: 15, throwPower: 1, ignitesThrown: false };

// ---------------------------------------------------------------- effects and audio

/** Effect ids come from the effects library (src/characters/libraries.ts). */
export interface EffectsProfile {
  readonly id: string;
  readonly punchImpact: string;
  readonly kickImpact: string;
  readonly heavyImpact: string;
  readonly blockImpact: string;
  /** Around the fists and feet while attacking (null = none). */
  readonly limbTrail: string | null;
  /** A constant glow or particles around the character (null = none). */
  readonly aura: string | null;
  readonly clash: string;
  readonly finisher: string;
  readonly disintegration: string;
  /** Hit flash colour (the struck fighter blends to it). */
  readonly flashColour: string;
  readonly shakeScale: number;
  readonly hitstopScale: number;
  /** How the head is drawn: a plain round head (default) or a living flame that lights the room (TD-045). */
  readonly head?: HeadStyle;
  /** The ordinary dodge briefly turns the fighter into this (Vesper: a bat); no extra invulnerability (owner spec 6.1). */
  readonly dodgeForm?: 'bat';
  /**
   * How the body is drawn: plain outlined limbs (default) or a living flame (owner, 11/11/2026:
   * Inferno's "entire body should look genuinely fiery"): glowing layered limbs with ember-dark
   * edges, charred streaks, a white-hot core and flame tongues licking up from the joints.
   */
  readonly body?: BodyStyle;
  /** Something held in the lead hand (Necro's staff, a skeleton's bone blade, owner 12/11/2026). */
  readonly held?: HeldItem;
}

export const HEAD_STYLES = ['round', 'flame', 'brute', 'hood', 'skull', 'mask'] as const;
export type HeadStyle = (typeof HEAD_STYLES)[number];
/** `magma`: Inferno's premium model (owner, 13/11/2026; src/rendering/magma-model.ts). */
export const BODY_STYLES = [
  'solid',
  'flame',
  'muscle',
  'robe',
  'bones',
  'bones-brute',
  'cloak',
  'magma',
  'rift',
  'soldier',
  'winged',
  'samurai',
  'psychic',
  'mechanic',
  'sonic',
  'storm',
  'vampire',
  'kelp',
  'gunslinger',
  'temporal',
  'crystal',
  'ink',
  'inkclone',
  'tribesman',
  'tribesman-ochre',
  'inkbeast',
  'magix',
  'sorcerer',
  'witch',
  'monk',
  'ninja',
  'jade-monkey',
  'jade-guardian',
  'jade-celestial',
  'elder',
  'rabbit',
  'bohemeth',
  'weathered',
  'rotten',
  'ghoul',
  'shambler',
  'halfDead',
  'stone',
  'cheer',
  'doctor',
  'hunter',
  'tide',
] as const;
export type BodyStyle = (typeof BODY_STYLES)[number];
export const HELD_ITEMS = [
  'staff',
  'bone-sword',
  'knife',
  'katana',
  'brush',
  'ink-sword',
  'ink-bow',
  'wand',
  'shield-sword',
  'pistols',
  'sickle',
  'pompoms',
  'needle-fingers',
  'club',
  'tomahawk',
  'tribal-spear',
  'cane',
  'greatsword',
  'jade-staff',
  'tower-shields',
] as const;
export type HeldItem = (typeof HELD_ITEMS)[number];

/** Sound ids come from the sound board; several per event are picked between for variety. */
export interface AudioProfile {
  readonly id: string;
  readonly lightPunch: readonly string[];
  readonly heavyPunch: readonly string[];
  readonly lightKick: readonly string[];
  readonly heavyKick: readonly string[];
  readonly block: readonly string[];
  readonly parry: readonly string[];
  readonly footstep: readonly string[];
  readonly jump: readonly string[];
  readonly land: readonly string[];
  readonly wallImpact: readonly string[];
  readonly clash: readonly string[];
  readonly finisher: readonly string[];
  readonly defeat: readonly string[];
  readonly disintegration: readonly string[];
  readonly voice?: readonly string[];
}

export interface AiProfile {
  readonly id: string;
  /** Seconds between attacks when it may attack. */
  readonly attackEveryS: number;
  /** 0..1: chance to follow a strike with another. */
  readonly aggression: number;
  /** Punch Clash mashing speed, presses per second. */
  readonly clashMashRate: number;
  /** How quickly it stops after being shoved, m/s². */
  readonly settleDecelMps2: number;
  readonly reactionS: number;
  /** The brain design this profile uses, when the profile was made by a settings override (its own id is then `<fighter>-ai-custom`). */
  readonly designId?: string;
  /** Admin changes to the brain design, by dotted path (`meleeBias`, `preferredRangeM.0`, `tactics.a1.weight`): numbers only (Phase 3, 06/12/2026). */
  readonly brain?: Readonly<Record<string, number>>;
}

export interface UnlockProfile {
  readonly unlockedByDefault: boolean;
  /** Price in in-game tokens (never real money; server-validated in Phase 14). */
  readonly tokenCost: number;
  readonly requirement: string;
}

// ---------------------------------------------------------------- capabilities

export const CAPABILITY_KEYS = [
  'canWalk',
  'canRun',
  'canJump',
  'canDoubleJump',
  'canPunch',
  'canKick',
  'canBlock',
  'canParry',
  'canUseCombos',
  'canUseAerialPunches',
  'canUseAerialKicks',
  'canUseDownwardKick',
  'canUseSpinningKick',
  'canUsePunchClash',
  'canWallBounce',
  'canGroundBounce',
  'canDisintegrate',
  /** Its hits flinch, push, interrupt and freeze the target (false for summoned skeletons: they only hurt; B5). */
  'staggersTargets',
  'usesElementalEffects',
  'usesFireEffects',
  'usesElectricEffects',
  'usesIceEffects',
  'isBossCharacter',
  'isPlayable',
  'isAIControlled',
] as const;
export type CapabilityKey = (typeof CAPABILITY_KEYS)[number];
export type Capabilities = Readonly<Record<CapabilityKey, boolean>>;

// ---------------------------------------------------------------- definition

export interface CharacterDefinition {
  readonly id: string;
  readonly displayName: string;
  readonly description: string;
  /** Another definition this one starts from (the Base Stickman template); its fields fill any left out here. */
  readonly template?: string;
  /** `summon`: a minion raised by an ability (never playable, never in the menu). */
  readonly characterType: 'fighter' | 'boss' | 'training' | 'summon';
  readonly element: 'none' | 'fire' | 'electric' | 'ice' | 'shadow' | 'earth' | 'water';
  readonly combatStyle: string;
  readonly profiles: {
    readonly animation: string;
    readonly moveset: string;
    readonly stats: string;
    readonly effects: string;
    readonly audio: string;
    readonly ai: string;
  };
  /** The drawn stickman: skeleton proportions and colours. */
  readonly rig: {
    readonly bones: {
      readonly spine: number;
      readonly neck: number;
      readonly headRadius: number;
      readonly upperArm: number;
      readonly foreArm: number;
      readonly thigh: number;
      readonly shin: number;
      /** Four-armed fighters (Bohemeth): metres below the chest where the lower pair of shoulders sits. */
      readonly lowerArms?: number;
    };
    readonly colour: string;
    readonly colourBack: string;
    readonly outline: string;
    readonly limbWidthM: number;
    readonly outlineWidthM: number;
    /**
     * Drawn size relative to a standard fighter (owner, 12/11/2026: Rampage "two times the size
     * of Inferno"). Scales the whole figure; collision size and reach stay in the stats and moves.
     */
    readonly scale?: number;
    /** Pants colour for muscle bodies (owner, 12/11/2026: "should at least have pants on"). */
    readonly pants?: string;
    /** Glow colour of a redesigned fighter's armour seams, core and veins (admin fighter settings). */
    readonly glow?: string;
    /** Skin parts worn over the body style (Stickman Builder, `part-library.ts`): part id to field values. */
    readonly parts?: Readonly<Record<string, Readonly<Record<string, number>>>>;
    /** Main body colour of a custom fighter; the lit, shade and back tones are derived from it. */
    readonly skinColour?: string;
    /** A new fighter (Stickman Builder and Generator): the head is drawn plain, with no eyes, mouth or mask (owner, 10/12/2026). */
    readonly featureless?: boolean;
  };
  readonly capabilities: Partial<Capabilities>;
  readonly unlock: UnlockProfile;
  /** Abilities and ultimate kit id (null = none, e.g. a training dummy). */
  readonly abilityKit: string | null;
}

/** Everything loaded for the game: definitions and profiles by id. */
export interface CharacterLibrary {
  readonly characters: Readonly<Record<string, CharacterDefinition>>;
  readonly animation: Readonly<Record<string, AnimationProfile>>;
  readonly moveset: Readonly<Record<string, MovesetProfile>>;
  readonly stats: Readonly<Record<string, StatsProfile>>;
  readonly effects: Readonly<Record<string, EffectsProfile>>;
  readonly audio: Readonly<Record<string, AudioProfile>>;
  readonly ai: Readonly<Record<string, AiProfile>>;
}

/** Safe limits for configuration values (validation, owner: "validate all values"). */
export const LIMITS = {
  maxHp: [1, 100000],
  maxStamina: [0, 1000],
  staminaRegenPerS: [0, 500],
  staminaRegenDelayS: [0, 10],
  maxSpeedMps: [0.5, 15],
  accelMps2: [1, 300],
  decelMps2: [1, 300],
  jumpSpeedMps: [0, 20],
  gravityMps2: [1, 100],
  footRadiusM: [0.1, 1],
  massKg: [10, 1000],
  power: [0.1, 10],
  defence: [0.1, 10],
  critChance: [0, 1],
  critMultiplier: [1, 5],
  knockbackResistance: [0, 1],
  hitStunResistance: [0, 0.9],
  wardSoakHp: [0, 400],
  wardReformS: [1, 60],
  wardStunS: [0, 1],
  multiplier: [0.1, 5],
  clashParry: [0, 1],
  clashModifier: [-0.5, 1],
  clashTrait: [0, 1],
  moveTimeS: [0.01, 3],
  moveRecoveryS: [0, 3],
  cancelAt: [0, 1],
  reachM: [0.2, 3],
  radiusM: [0.05, 2],
  damage: [0, 2000],
  strength: [0, 5000],
  knockbackMps: [0, 30],
  lungeMps: [0, 20],
  moveFactor: [0, 1],
  shake: [0, 1],
  zoomPunch: [0, 0.2],
  aggression: [0, 1],
  clashMashRate: [0, 30],
  attackEveryS: [0.1, 30],
  settleDecelMps2: [1, 200],
  reactionS: [0, 5],
  shakeScale: [0, 3],
  hitstopScale: [0, 3],
  boneM: [0.02, 1.5],
  sizeScale: [0.5, 2.5],
  maxLiftKg: [0, 500],
  throwPower: [0.2, 3],
} as const satisfies Record<string, readonly [number, number]>;
