import { type HandPair, SELECT_ACTS, type SelectAct } from './select-acts';

/**
 * Fighter select presentation (owner, 13/11/2026: "Stickman Selection Screen and Unique 2.5D
 * Fighter Stances"): each fighter's title, fighting style and its own selection stance, struck
 * on the fighter's real rig (src/animation/stance.ts). Every fighter faces the same diagonal on
 * the select screen; the stance carries its personality. A new playable fighter adds its entry
 * here (tested: every playable fighter has one, and no two share a stance).
 *
 * Units: feet as a fraction of leg length (thigh + shin) from the pelvis, forward positive; hands
 * as a fraction of arm length (upper arm + forearm) from the shoulders, forward and down
 * positive; angles in degrees (lean: negative leans forward).
 */
export interface SelectStance extends SelectAct {
  /** Shown under the fighter's name, e.g. "The Living Flame". */
  readonly title: string;
  /** How it fights, in one line. */
  readonly style: string;
  readonly pelvis: number;
  readonly leadFoot: number;
  readonly rearFoot: number;
  readonly lean: number;
  readonly head: number;
  /** A portal turning round the lead wrist, 0..1 (Riftwalker). */
  readonly portal?: number;
  /** A small portal he idles over the lead hand, motes drifting round it (Riftwalker's select pose). */
  readonly showcase?: boolean;
  /** Hangs this far above the floor (metres), bobbing a little (Psion floats). */
  readonly floatM?: number;
  /** What its empty hands do, near then far; left out: they hang easy. A thing held is always gripped. */
  readonly hands?: HandPair;
  /** Near hand (the knife hand). `elbowOut`: the elbow points forward instead of back (hands on hips). */
  readonly front: { readonly x: number; readonly y: number; readonly elbowOut?: boolean };
  /** The lower pair of a four-armed fighter (Bohemeth): near and far lower hands. Absent: they trail the upper pair. */
  readonly front2?: { readonly x: number; readonly y: number; readonly elbowOut?: boolean };
  readonly back2?: { readonly x: number; readonly y: number; readonly elbowOut?: boolean };
  /** Far hand (the staff hand). */
  readonly back: { readonly x: number; readonly y: number; readonly elbowOut?: boolean };
  /**
   * How far the body is turned towards the camera, as the sine of the angle (owner, 13/11/2026:
   * "face diagonally towards the camera at approximately 30 to 45 degrees"): 0.5 is 30°, 0.71 is 45°.
   */
  readonly turn: number;
  /** Moves the figure back in its frame, metres; negative moves it forward (a long weapon trailing behind stays in view). */
  readonly backM?: number;
  /** Drawn size on the select screen (1 = as in the arena; the giant is larger). */
  readonly scale: number;
  /**
   * How much the shoulders spread with the turn (default 1). Heavy shoulder armour is built around
   * the profile shoulder line, so an armoured brute keeps its arms there (0) while its hips, legs
   * and chest turn.
   */
  readonly shoulderSpread?: number;
  /** How far a breath moves it: lean (deg), pelvis (fraction of leg), hands (fraction of arm, up). */
  readonly breath: { readonly lean: number; readonly pelvis: number; readonly hands: number };
  /**
   * Extra life over the loop (owner, 26/11/2026): `weight` shifts the weight between the feet or supporting hands (fraction of leg), `head`
   * turns the head a little (deg), `shoulder` rolls the shoulders (deg of lean), and `fidget` is an occasional small move of the free hand
   * (fraction of arm) once per loop.
   */
  readonly idle?: {
    readonly weight?: number;
    readonly head?: number;
    readonly shoulder?: number;
    readonly fidget?: { readonly x: number; readonly y: number };
    /** Lets the near hand sway with the shift too (it holds the chained sickle): fraction of arm. */
    readonly sway?: { readonly x: number; readonly y: number };
  };
}

const STANCES: Readonly<Record<string, SelectStance>> = {
  // Aggressive and ready, like the owner's reference: a wide, coiled kicker's base, weight forward,
  // lead fist up and out, rear fist chambered at the ribs for the next strike.
  inferno: {
    title: 'The Living Flame',
    style: 'Fire taekwondo: controlled kicks and flame bursts at every range',
    pelvis: 0.84,
    leadFoot: 0.42,
    rearFoot: -0.5,
    lean: -12,
    head: 4,
    front: { x: 0.72, y: -0.08 },
    back: { x: 0.28, y: 0.32 },
    turn: 0.62,
    scale: 1,
    breath: { lean: 2, pelvis: 0.012, hands: 0.03 },
  },
  // Heavy, grounded and sure of himself (owner, 13/11/2026: "significantly larger, standing
  // confidently with both hands on his waist"): a wide planted base, chest up, fists on his hips
  // with the elbows thrown out to both sides.
  rampage: {
    title: 'The Unbroken Wall',
    style: 'Judo fighter: throws, takedowns, broken balance and counter grapples',
    pelvis: 0.9,
    leadFoot: 0.3,
    rearFoot: -0.32,
    lean: 2,
    head: -3,
    front: { x: -0.08, y: 0.72 },
    back: { x: 0.06, y: 0.72, elbowOut: true },
    // Owner 03/12/2026: the narrow, upright body of the first reference (turned well round, shoulders not spread at all) in the hands-on-hips stance.
    turn: 0.5,
    shoulderSpread: 0,
    scale: 1.28,
    breath: { lean: 1.5, pelvis: 0.01, hands: 0.02 },
  },
  // Gutrot (owner, 10/12/2026): a slime-caked giant (second reference sheet): feet planted wide, a fat belly forward and heavy hands hanging clear of it.
  gutrot: {
    title: 'The Walking Feast',
    style: 'Slowest fighter alive: soaks everything, sends the dead ahead of him, grabs and bites',
    pelvis: 0.92,
    leadFoot: 0.24,
    rearFoot: -0.26,
    lean: -11,
    head: 24,
    // A corpse on its feet (owner, 26/12/2026): head sunk on the chest, both arms hanging dead outside the belly, and as big as Titan beside him.
    hands: ['claw', 'claw'],
    front: { x: -0.46, y: 0.82 },
    back: { x: 0.5, y: 0.84 },
    turn: 0.5,
    shoulderSpread: 1.12,
    scale: 1.32,
    breath: { lean: 1, pelvis: 0.012, hands: 0.02 },
  },
  // Brock (owner, 16/12/2026): a kung-fu horse-stance strike: feet wide and the knees deep, one fist chambered at the hip, the other hand thrust forward as an
  // open palm at shoulder height, the weight sunk low like a mountain.
  quarrion: {
    title: 'The Mountain Lends Its Weight',
    style: 'Kung-fu earthbender: raises walls, fires rock cannons, and drops stone fists and pillars on a marked spot',
    pelvis: 0.76,
    leadFoot: 0.52,
    rearFoot: -0.48,
    lean: -4,
    head: 2,
    front: { x: 0.92, y: 0.0 },
    back: { x: 0.1, y: 0.5 },
    turn: 0.55,
    shoulderSpread: 1,
    scale: 1.0,
    breath: { lean: 1.2, pelvis: 0.014, hands: 0.02 },
    idle: { weight: 0.04, head: 2, shoulder: 2 },
  },
  // Crazella (owner, 11/12/2026): a cheerleader's stance: feet apart on the balls of the feet, a pompom raised high in each hand, chest up.
  crazella: {
    title: 'Sweetness With Teeth',
    style:
      'Cheerleader: one huge bat swing, a clinging heart bomb, a jealous rage, a knock-out cloth, and an ex who fights for her',
    pelvis: 0.9,
    leadFoot: 0.36,
    rearFoot: -0.3,
    lean: -3,
    head: 0,
    front: { x: 0.34, y: 1.1 },
    back: { x: 0.0, y: 1.05 },
    turn: 0.5,
    shoulderSpread: 1,
    scale: 1.0,
    breath: { lean: 1, pelvis: 0.014, hands: 0.04 },
  },
  // Aquaris (owner, 16/12/2026): the tai chi "Parting the Wild Horse's Mane" posture: a bow stance with the knees bent, the lead hand lifted to shoulder height
  // with the palm turned up as if raised against a rising wave, the rear hand pressed low by the hip, palm down, calming the water. Both hands stay close to the
  // body so each shows at the end of its own sleeve.
  aquaris: {
    title: 'Tide Of The Monastery',
    style:
      'Water martial artist: surfs round the foe, pours a cannon, wards shots with a vortex, throws pillars and calls a wave',
    pelvis: 0.8,
    leadFoot: 0.5,
    rearFoot: -0.42,
    lean: 0,
    head: -2,
    hands: ['open', 'open'],
    front: { x: 0.62, y: 0.02 },
    back: { x: 0.18, y: 0.66 },
    turn: 0.5,
    shoulderSpread: 1,
    scale: 1.0,
    breath: { lean: 1.2, pelvis: 0.016, hands: 0.03 },
    idle: { weight: 0.05, head: 3, shoulder: 2 },
  },
  mimic: {
    title: 'Every Skin but His Own',
    style: 'Shapeshifter: a frail old man, until he is not',
    pelvis: 0.82,
    leadFoot: 0.2,
    rearFoot: -0.2,
    lean: -7,
    head: -14,
    // Both hands on top of his stick, out in front of him and clear of his face.
    front: { x: 0.86, y: 0.42 },
    back: { x: 0.65, y: 0.38 },
    turn: 0.55,
    scale: 1,
    breath: { lean: 1, pelvis: 0.006, hands: 0.008 },
  },
  sorcerer: {
    title: 'The Hooded Star',
    style: 'Ranged spellcaster: frail hands, dangerous from across the room',
    pelvis: 0.93,
    leadFoot: 0.14,
    rearFoot: -0.16,
    lean: 1,
    head: 6,
    // The near hand held out palm-up with its light, the far arm low and away so the cloak hangs open.
    hands: ['open', 'open'],
    front: { x: 0.66, y: 0.24 },
    back: { x: -0.3, y: 0.74 },
    turn: 0.55,
    scale: 1,
    breath: { lean: 0.8, pelvis: 0.008, hands: 0.035 },
  },
  wraithwitch: {
    title: 'The Chained Coven',
    style: 'Chain brute: hooks you, hauls you in and finishes it with his hands',
    pelvis: 0.82,
    leadFoot: 0.34,
    rearFoot: -0.36,
    lean: 5,
    head: 7,
    // As on his picture: the open hand held up at you, the other fist low by the coat.
    hands: ['claw', 'claw'],
    front: { x: 0.74, y: 0.02 },
    back: { x: -0.16, y: 0.8 },
    turn: 0.62,
    scale: 1.04,
    breath: { lean: 1.2, pelvis: 0.012, hands: 0.02 },
    idle: { weight: 0.03, head: 2, shoulder: 2 },
  },
  // Tiger style: sunk wide on both legs, one claw reaching out and one held back by the ribs.
  spiritualmonk: {
    title: 'The Still Abbot',
    style: 'Spirit caller: jade force and tiger claws, a guardian at his side, and a Monkey King to fight as',
    pelvis: 0.76,
    leadFoot: 0.46,
    rearFoot: -0.4,
    lean: -3,
    head: 3,
    hands: ['open', 'open'],
    front: { x: 0.82, y: 0.26 },
    back: { x: 0.34, y: 0.44, elbowOut: false },
    turn: 0.55,
    scale: 1.02,
    breath: { lean: 1, pelvis: 0.014, hands: 0.024 },
    idle: { weight: 0.02, head: 2 },
  },
  puncture: {
    title: 'The Patient Hand',
    style: 'Acupuncturist: pins a nerve, deadens an arm, snaps a reflex and finds the one point that ends it',
    pelvis: 0.62,
    leadFoot: 0.5,
    rearFoot: -0.22,
    lean: -13,
    head: 5,
    hands: ['point', 'loose'],
    front: { x: 1.0, y: 0.72 },
    back: { x: 0.35, y: 0.5, elbowOut: false },
    turn: 0.55,
    shoulderSpread: 1,
    scale: 1.0,
    breath: { lean: 0.8, pelvis: 0.008, hands: 0.012 },
  },
  // Kahrok (owner, 21/12/2026): a wide, low hunter's crouch, the club gripped in the near hand across the body, the far hand resting on his raised knee (22/12/2026).
  kahrok: {
    title: 'The Long Hunt',
    style: 'Hunter: nets the legs, throws the spear and the axe, and ends it with the club or the Ancients',
    pelvis: 0.6,
    // The near knee is on the ground and the far leg is bent in front (owner, 22/12/2026).
    leadFoot: -0.3,
    rearFoot: 0.46,
    lean: -22,
    head: 14,
    // The near hand well out in front and low enough that the upright tomahawk's blade stays clear of his face (owner, 22/12/2026).
    front: { x: 1.0, y: 0.62 },
    // The far hand rests on the raised knee.
    back: { x: 0.28, y: 0.92 },
    turn: 0.5,
    shoulderSpread: 1.15,
    backM: 0.2,
    scale: 1.05,
    breath: { lean: 0.6, pelvis: 0.008, hands: 0.006 },
  },
  // Goliath (owner, 25/12/2026: every fighter with a routine of its own, which replaces the Training Dummy's idle he borrowed): square, chest up, arms loose.
  goliath: {
    title: 'The Dummy That Hits Back',
    style: 'Counter fighter: catches punches, soaks blows, sweeps the floor and refuses to fall',
    pelvis: 0.95,
    leadFoot: 0.22,
    rearFoot: -0.22,
    lean: 3,
    head: -3,
    front: { x: -0.04, y: 0.92 },
    back: { x: -0.3, y: 0.86 },
    turn: 0.5,
    shoulderSpread: 1,
    scale: 1.4, // a tad taller than Titan (1.28 here at a smaller character scale)
    breath: { lean: 1, pelvis: 0.006, hands: 0.015 },
  },
  // Tall and dominant: nearly straight legs, chest up and chin raised, the skull staff planted in
  // his far hand, the near hand lifted with the fingers spread as if a curse is already forming.
  necro: {
    title: 'Keeper of the Grave',
    style: 'Ranged curse-caster: drains, chains and an army of the dead',
    pelvis: 0.96,
    leadFoot: 0.18,
    rearFoot: -0.2,
    lean: 4,
    head: -6,
    hands: ['claw', 'claw'],
    front: { x: 0.62, y: -0.3 },
    back: { x: 0.34, y: 0.6 },
    turn: 0.6,
    scale: 1,
    breath: { lean: 1, pelvis: 0.006, hands: 0.04 },
  },
  // Crouched and hunched, coiled to pounce: knees deep, back curled over, the knife held low and
  // forward, the empty hand trailing behind for balance.
  // Vexoris: a threatening chemical soldier, one hand lifting the glowing poison jar, the other hand low and open,
  // ready to strike; feet planted in a karate stance.
  vexoris: {
    title: 'The Chemist of War',
    style: 'Poison specialist: builds toxicity, area denial and a karate string with a poison splash',
    pelvis: 0.86,
    leadFoot: 0.36,
    rearFoot: -0.36,
    lean: -4,
    head: 2,
    // A swordfighter's guard: the front hand reaches forward at chest height, the back hand is raised beside the jaw to cover the head; feet a shoulder-width apart, weight forward (owner, 21/11/2026).
    front: { x: 0.95, y: 0.28 },
    back: { x: 0.34, y: -0.16 },
    turn: 0.6,
    scale: 1,
    breath: { lean: 1, pelvis: 0.008, hands: 0.025 },
  },
  // Aerion: tall and light, weight on the toes, one wing-arm swept back and open, the other hand raised in invitation.
  aerion: {
    title: 'The Sky Sovereign',
    style: 'Aerial wind warrior: dives, wind blades, lifts enemies and outruns everything',
    pelvis: 0.86,
    leadFoot: 0.28,
    rearFoot: -0.3,
    lean: -5,
    head: 0,
    // Balanced on bent knees, weight on the balls of the feet, both fists up in a loose guard with the wings settled behind.
    hands: ['open', 'open'],
    front: { x: 0.82, y: 0.28 },
    back: { x: 0.5, y: 0.04 },
    turn: 0.6,
    scale: 1,
    breath: { lean: 1.2, pelvis: 0.01, hands: 0.03 },
  },
  // Kenshiro: the middle guard, standing tall and settled: both hands on the hilt in front of the belt, the blade rising toward the eyes of whoever faces him
  // (owner, 26/12/2026: the crouch with outstretched arms looked awkward).
  kenshiro: {
    title: 'The Patient Blade',
    style: 'Sword duelist: perfect parries, counters and precise cuts',
    pelvis: 0.86,
    leadFoot: 0.32,
    rearFoot: -0.34,
    lean: 1,
    head: 0,
    front: { x: 0.58, y: 0.46 },
    back: { x: 0.38, y: 0.56 },
    turn: 0.6,
    scale: 1,
    breath: { lean: 0.6, pelvis: 0.006, hands: 0.012 },
  },
  // Psion: floating, still, both hands open and raised at his sides, palms forward, as if holding the room in place.
  psion: {
    title: 'The Quiet Storm',
    style: 'Telekinetic controller: crushes, hurls and holds from range, shields himself',
    pelvis: 0.96,
    leadFoot: 0.05,
    rearFoot: -0.1,
    lean: -1,
    head: 8,
    // Floating: he hangs above the floor with the legs loose, the hands raised and open in front of him.
    floatM: 0.3,
    hands: ['cup', 'cup'],
    front: { x: 0.5, y: 0.2 },
    back: { x: 0.34, y: 0.3 },
    turn: 0.6,
    scale: 1,
    breath: { lean: 1, pelvis: 0.012, hands: 0.04 },
  },
  // Geargrind: braced and low, the machine arm raised and forward, ready to fire; the other hand tucked back.
  geargrind: {
    title: 'The Field Engineer',
    style: 'Combat engineer: fires a rocket fist, flies a drone, lays magnetic mines, plates up',
    pelvis: 0.92,
    leadFoot: 0.3,
    rearFoot: -0.36,
    lean: -3,
    head: 0,
    // The machine arm straight out in front like a gun barrel, the other hand on the hip, the feet wide and planted.
    front: { x: 0.92, y: 0.1 },
    back: { x: 0.1, y: 0.56 },
    turn: 0.5,
    scale: 1,
    breath: { lean: 1, pelvis: 0.01, hands: 0.02 },
  },
  // Reson: on the beat, weight rocking, one hand at his ear and two fingers of the other pointing.
  reson: {
    title: 'The Tuned Fist',
    style: 'Sonic specialist: a scream, launching punches, defence-breaking screeches and a shattering ultimate',
    pelvis: 0.86,
    leadFoot: 0.3,
    rearFoot: -0.28,
    lean: -2,
    head: -3,
    // Listening: the far hand cups his ear (elbow raised out to the side) while the lead hand is held straight out, two fingers pointing at the opponent.
    hands: ['point', 'loose'],
    front: { x: 0.99, y: 0.0 },
    back: { x: 0.12, y: -0.42, elbowOut: true },
    turn: 0.55,
    scale: 1,
    breath: { lean: 1, pelvis: 0.014, hands: 0.012 },
  },
  // Gunsmith: a duellist's loose stance, one pistol raised and levelled at the viewer, the other held low at the hip, weight on the back foot.
  gunsmith: {
    title: 'The Two-Gun Sharpshooter',
    style: 'Dual-pistol gunslinger: volleys, explosive and ricochet rounds, a rolling dodge and a machine gun',
    pelvis: 0.95,
    leadFoot: 0.2,
    rearFoot: -0.18,
    lean: 0,
    head: 1,
    // Relaxed and confident (owner, 26/11/2026): both arms hang down beside the body with a little bend at the elbow, the shoulders loose.
    front: { x: 0.14, y: 0.86 },
    back: { x: -0.1, y: 0.88 },
    turn: 0.55,
    scale: 1,
    breath: { lean: 0.8, pelvis: 0.01, hands: 0.012 },
    idle: { weight: 0.03, head: 2.5, shoulder: 0.8, fidget: { x: 0.08, y: -0.07 } },
  },
  // Rawa: a low, wide Silat stance: knees bent, weight sunk, the sabit hand forward and low, the rear hand open as a guard.
  rawa: {
    title: 'The Marsh Teacher',
    style: 'Swamp Silat fighter: roots, mist and spores to slow, a hooking pull and a flowing blade combination',
    pelvis: 0.76,
    leadFoot: 0.34,
    rearFoot: -0.3,
    lean: -10,
    head: 4,
    hands: ['chop', 'claw'],
    front: { x: 0.78, y: 0.2 },
    back: { x: 0.18, y: -0.2 },
    turn: 0.55,
    scale: 1,
    breath: { lean: 1.6, pelvis: 0.018, hands: 0.02 },
  },
  // Vesper: an upright, unhurried vampire: weight back, the lead hand raised with the claws open, the cape hand low and trailing.
  vesper: {
    title: 'The Last Tram',
    style: 'Vampire skirmisher: bat volleys, a healing bite, a fast bat flight, a vortex cage and a blood-moon swarm',
    pelvis: 0.92,
    leadFoot: 0.2,
    rearFoot: -0.18,
    lean: -4,
    head: 6,
    hands: ['claw', 'claw'],
    front: { x: 0.72, y: -0.3 },
    back: { x: 0.2, y: 0.5 },
    turn: 0.55,
    scale: 1,
    breath: { lean: 1.2, pelvis: 0.012, hands: 0.02 },
  },
  // Voltar: a Wing Chun guard, narrow stance, lead hand up on the centreline, rear hand tucked behind it, elbows in.
  voltar: {
    title: 'The Living Storm',
    style: 'Lightning speedster: flashes through enemies, zaps to stun, rushes from every side and gathers the sky',
    pelvis: 0.84,
    leadFoot: 0.26,
    rearFoot: -0.2,
    lean: -8,
    head: 4,
    front: { x: 0.7, y: -0.1 },
    back: { x: 0.4, y: 0.2 },
    turn: 0.55,
    scale: 1,
    breath: { lean: 1.4, pelvis: 0.016, hands: 0.02 },
  },
  chronos: {
    title: 'The Second Hand',
    style: 'Time specialist: slowing fields, rewinds, afterimages, ageing and a world-stopping ultimate',
    // Upright, formal and unhurried: standing tall with the feet nearly together, the head level, the dial arm held at the chest as if
    // checking a watch, the other hand clasped behind his back.
    pelvis: 0.97,
    leadFoot: 0.1,
    rearFoot: -0.1,
    lean: 0,
    head: 0,
    front: { x: 0.5, y: 0.2 },
    back: { x: -0.1, y: 0.58 },
    turn: 0.5,
    scale: 1,
    breath: { lean: 0.5, pelvis: 0.006, hands: 0.012 },
  },
  // Prismor: planted wide like a monument, the oversized crystal arm raised across his chest, the other hand loose and open.
  prismor: {
    title: 'The Grown Armoury',
    style:
      'Street fighter: quick, dirty brawling with a greatsword, shield, dual blades, lance and warhammer grown from his arms',
    pelvis: 0.93,
    leadFoot: 0.33,
    rearFoot: -0.33,
    lean: 3,
    head: -4,
    front: { x: 0.44, y: 0.32 },
    back: { x: 0.32, y: 0.26 },
    turn: 0.55,
    scale: 1.04,
    breath: { lean: 1, pelvis: 0.01, hands: 0.02 },
  },
  // Inkmaster: upright and composed before a fresh page, the oversized brush held low in front of him, the free hand tucked at the waist.
  inkmaster: {
    title: 'The Living Brush',
    style: 'Ink painter: waves, a serpent, a bull, clones and a drawn monster',
    // Kung fu bow stance: wide and low, the brush hand forward and low like a guard, the free hand raised in an open palm by the chin.
    pelvis: 0.74,
    leadFoot: 0.42,
    rearFoot: -0.46,
    lean: -7,
    head: 4,
    front: { x: 0.66, y: 0.32 },
    back: { x: 0.28, y: -0.2 },
    turn: 0.52,
    scale: 1,
    breath: { lean: 1, pelvis: 0.01, hands: 0.025 },
  },
  // Magix: a showman's pose, hat tipped, wand flourished out front and the other hand behind his back.
  magix: {
    title: 'The Master Illusionist',
    style: 'Illusionist: vanishing, a rabbit, cards, curses and a borrowed face',
    pelvis: 0.8,
    leadFoot: 0.3,
    rearFoot: -0.34,
    lean: -6,
    head: -3,
    front: { x: 0.7, y: 0.18 },
    back: { x: -0.05, y: 0.55 },
    turn: 0.5,
    scale: 1,
    breath: { lean: 1, pelvis: 0.01, hands: 0.03 },
  },
  // Bohemeth (owner, 26/11/2026, after the "Behemoth, the Quadruple Colossus" reference): a wide, planted power pose facing the viewer.
  // Both upper fists are raised high and out at the sides, elbows bent, like a double flex; both lower fists hang clenched out low and wide,
  // clear of the legs; the face is open. A little taller than before.
  bohemeth: {
    title: 'The Four Armed Brute',
    style: 'Heavyweight wrestler: four-armed grapples, holds, lifts, throws and body slams',
    pelvis: 0.84,
    leadFoot: 0.44,
    rearFoot: -0.44,
    lean: 0,
    head: 0,
    hands: ['fist', 'fist'],
    front: { x: 0.82, y: -0.24 },
    back: { x: -0.52, y: -0.52, elbowOut: true },
    front2: { x: 0.7, y: 0.4 },
    back2: { x: -0.62, y: 0.44 },
    turn: 0.5,
    scale: 1.06,
    breath: { lean: 1.2, pelvis: 0.012, hands: 0.03 },
  },
  // Riftwalker (TD-393, owner: "effortlessly cool", not a fighting stance): at ease with his weight back on one leg and the other foot forward,
  // head tipped, one hand resting at his waist and the other held out loosely with a little portal idling over it.
  riftwalker: {
    title: 'The Open Door',
    turn: 0.62,
    style: 'Portal specialist: strikes from where you are not looking and sends your own shots back',
    pelvis: 0.915,
    leadFoot: 0.36,
    rearFoot: -0.2,
    lean: 10,
    head: 15,
    hands: ['cup', 'loose'],
    front: { x: 0.66, y: 0.46 },
    back: { x: -0.16, y: 0.68 },
    showcase: true,
    backM: 0.3,
    scale: 1,
    breath: { lean: 1, pelvis: 0.006, hands: 0.022 },
    idle: { weight: 0.012, head: 2 },
  },
  // Zanei (owner brief 23/12/2026): folded low over a wide base, one open hand reaching out of the picture, the other fist closed at his chest.
  zanei: {
    title: 'What the Light Left Behind',
    style: 'Shadow ninja: takes away sight, is never where he seems to be, and strikes while you look for him',
    pelvis: 0.655,
    leadFoot: 0.56,
    rearFoot: -0.5,
    lean: -13,
    head: 8,
    hands: ['claw', 'fist'],
    front: { x: 0.94, y: 0.2 },
    back: { x: 0.3, y: 0.34, elbowOut: false },
    turn: 0.6,
    scale: 1.04,
    breath: { lean: 1.3, pelvis: 0.012, hands: 0.02 },
    idle: { weight: 0.018, head: 3 },
  },
  shroud: {
    title: 'The Unseen Blade',
    style: 'Stealth assassin: vanishes, ambushes and strikes from the dark',
    pelvis: 0.72,
    leadFoot: 0.34,
    rearFoot: -0.44,
    lean: -34,
    head: 12,
    front: { x: 0.56, y: 0.5 },
    back: { x: -0.36, y: 0.52 },
    turn: 0.5,
    scale: 1,
    breath: { lean: 2.5, pelvis: 0.014, hands: 0.03 },
  },
};

export const SELECT_STANCES: Readonly<Record<string, SelectStance>> = Object.fromEntries(
  Object.entries(STANCES).map(([id, stance]) => [id, { ...stance, ...SELECT_ACTS[id] }]),
);
