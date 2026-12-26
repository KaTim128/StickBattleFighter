import type { BeastMoveDelivery } from '../../abilities/ability-def';
import type { Beast } from '../../abilities/beast-world';
import { attackDuration } from '../../combat/attacks';
import type { FighterDef } from '../../data/fighters/fighter-def';
import { BEAST_BODIES } from '../../data/presentation/beast-bodies';
import type { MoveAct } from '../../rendering/beast-moves';
import {
  type BeastAct,
  type BeastAnim,
  type BeastPose,
  beastPose,
  blendPose,
  otherSideLeads,
} from '../../rendering/beast-pose';
import type { BeastDrawing } from '../../rendering/beast-view';
import { heavyStridePerM } from '../../rendering/heavy-beasts';
import {
  morphShape,
  type Part,
  type PersonBuild,
  type PersonPose,
  personShape,
  type Shape,
  swollen,
} from '../../rendering/person-shapes';
import type { FighterEntity } from './fighter-entity';

/** What to draw in place of the stickman while Mimic is reshaped, or reshaping (presentation only: it reads the sim and changes nothing). */
export interface BeastFrame {
  /** The person still showing: himself on the way in or out of an animal, or one person becoming another. */
  readonly person: {
    readonly shape: Shape;
    readonly heading: number;
    readonly colour: number;
    /** Parts in a colour of their own (his robe and trousers). */
    readonly tints?: Partial<Record<Part, number>>;
    readonly alpha: number;
  } | null;
  readonly animal: BeastDrawing | null;
  /** The fighter's own figure is there as well: he is himself again while the beaten animal fades from him. */
  readonly himself?: boolean;
  /** Width of the shadow beside a stickman's. */
  readonly shadow: number;
}

/** Mimic as himself: small, thin and bent. */
const ELDER: PersonBuild = { heightK: 0.94, widthK: 0.85, hunch: 1 };
/** His skin, and what he wears, on the way in and out of an animal. */
const OLD_SKIN = 0xcdb294;
const OLD_CLOTHES = { spine: 0xe2e6e8, foreL: 0xcfd5d9, foreR: 0xe2e6e8, hindL: 0x372742, hindR: 0x46315a } as const;
/** Beyond this speed the animal is walking, m/s. */
const WALKING_MPS = 0.4;
/** Faster than this it gallops (an eagle glides), m/s. */
const RUNNING_MPS = 3.4;
/** Stride phase gained per metre covered, radians: a gallop takes longer strides. */
const STRIDE_PER_M = 3.2;
const RUN_STRIDE_PER_M = 2;
/** How quickly it turns, and eases from one pose into the next (per second). */
const TURN_RATE = 14;
/** How long an animal takes to pass out. */
const FAINT_S = 0.72;
/** How long a beaten animal takes to fade from him once it lies still. */
const FADE_S = 0.2;
const BLEND_RATE = 22;
const LAND_S = 0.24;
/** A throw's follow-through, as long as the fight keeps it. */
const THROW_SHOW_S = 0.28;
/** A gorilla or bear swinging round on the spot faster than this steps round with its feet, radians a second; each radian is this much ground. */
const STEPPING_RAD_S = 1.4;
const STEP_ROUND_M = 0.5;
/** Someone nearer than this is right under it: the heavy blow comes down on them instead of across. */
const UNDER_M = 1.35;
/** The hide each animal's body takes on while it is still part man. */
const HIDE = { gorilla: 0x4a4547, panther: 0x2c2934, crocodile: 0x5d5a40, eagle: 0x5c3a24, bear: 0x7a4c2a } as const;

const buildOf = (def: FighterDef): PersonBuild => {
  if (def.id === 'mimic') return ELDER;
  const widthK = Math.min(2, Math.max(0.8, def.body.footRadiusM / 0.35));
  return { heightK: 0.9 + widthK * 0.1, widthK, hunch: 0 };
};

const clamp = (k: number) => Math.min(1, Math.max(0, k));
const mix = (a: number, b: number, k: number) => a + (b - a) * k;

function mixColour(a: number, b: number, k: number): number {
  const ch = (shift: number) => Math.round(mix((a >> shift) & 255, (b >> shift) & 255, k)) << shift;
  return ch(16) | ch(8) | ch(0);
}

/** What the fight says of the animal's body this frame, beyond the ability driving it. */
interface Doing {
  readonly moving: boolean;
  readonly running: boolean;
  readonly airborne: boolean;
  /** How far through heaving up what it holds (1: overhead), or null; and 1 falling to 0 just after a throw. */
  readonly carry: number | null;
  readonly thrown: number;
  /** 0 to 1 through the touch-down, or null. */
  readonly landing: number | null;
  /** The tap or heavy attack under way: how far through, and which. */
  readonly attack: {
    readonly k: number;
    readonly heavy: boolean;
    readonly other: boolean;
    readonly hit: number;
    readonly close: boolean;
  } | null;
}

/** How long the part of an ability it is in lasts. */
function partS(b: Beast, m: BeastMoveDelivery): number {
  if (b.phase === 'windup') return m.windupS;
  if (b.phase === 'hop') return m.hop?.s ?? 0;
  if (b.phase === 'travel') return b.travelS;
  if (b.phase === 'strike') return m.strikeS;
  if (b.phase === 'grip') return m.grip?.holdS ?? 0;
  return m.recoverS;
}

/** The ability it is making and how far through, or null. */
function moveOf(b: Beast): MoveAct | null {
  const m = b.move?.delivery;
  if (m?.type !== 'beastMove' || b.phase === 'morph' || b.phase === 'free' || b.phase === 'revert') return null;
  return { move: m.move, part: b.phase, k: clamp(b.phaseS / Math.max(0.01, partS(b, m))), s: b.phaseS };
}

function animOf(
  b: Beast,
  doing: Doing,
): Pick<BeastAct, 'anim' | 'k' | 'move' | 'other' | 'hit' | 'close' | 'carry' | 'thrown'> {
  const move = moveOf(b);
  if (move) return { anim: 'move', k: move.k, move };
  if (doing.attack) {
    const { heavy, ...blow } = doing.attack;
    return { anim: heavy ? 'strike' : 'swipe', ...blow };
  }
  if (doing.airborne) return { anim: 'leap', k: 0.5 };
  if (doing.landing !== null) return { anim: 'land', k: doing.landing };
  const hands = {
    ...(doing.carry === null ? {} : { carry: doing.carry }),
    ...(doing.thrown ? { thrown: doing.thrown } : {}),
  };
  if (doing.running) return { anim: 'run', k: 0, ...hands };
  return { anim: doing.moving ? 'walk' : 'idle', k: 0, ...hands };
}

/** What is remembered of one animal between frames: its gait, its turning, how it stood last, and how far it is off its feet. */
interface Memory {
  stride: number;
  heading: number | null;
  /** How fast it swung round last frame, radians a second. */
  turned: number;
  /** Which side strikes: the one toward the viewer. */
  lead: 1 | -1;
  pose: BeastPose | null;
  wasAloft: boolean;
  landS: number;
  down: number;
  hurt: number;
  /** The heavy blow under way comes down on someone right under it (settled as it begins). */
  close: boolean;
}

/** The animals being drawn, one screen's worth. */
export class BeastFrames {
  private readonly memories = new Map<string, Memory>();
  private clockS = 0;

  step(dtS: number): void {
    this.clockS += dtS;
  }

  private memory(name: string): Memory {
    let m = this.memories.get(name);
    if (!m) {
      m = {
        stride: 0,
        heading: null,
        turned: 0,
        lead: 1,
        pose: null,
        wasAloft: false,
        landS: 0,
        down: 0,
        hurt: 0,
        close: false,
      };
      this.memories.set(name, m);
    }
    return m;
  }

  /** How the animal holds itself this frame, eased from how it stood last frame. */
  private pose(f: FighterEntity, beast: Beast, m: Memory, speed: number, foeM: number, dtS: number): BeastPose {
    const c = f.combatant;
    const aloft = f.airborne || beast.phase === 'travel' || beast.phase === 'hop';
    if (m.wasAloft && !aloft) m.landS = LAND_S;
    m.wasAloft = aloft;
    m.landS = Math.max(0, m.landS - dtS);
    const attack = f.combo.attack;
    if (!attack || f.combo.progress < 0.08) m.close = foeM < UNDER_M;
    const act = animOf(beast, {
      moving: speed > WALKING_MPS,
      running: speed > RUNNING_MPS,
      airborne: f.airborne,
      carry: f.carrying ? (f.liftS > 0 && f.liftTotalS > 0 ? 1 - f.liftS / f.liftTotalS : 1) : null,
      thrown: Math.min(1, f.throwFollowS / THROW_SHOW_S),
      landing: m.landS > 0 ? 1 - m.landS / LAND_S : null,
      attack: attack
        ? {
            k: f.combo.progress,
            heavy: attack.heavy,
            other: f.combo.step % 2 === 0,
            hit: attack.windupS / attackDuration(attack),
            close: m.close,
          }
        : null,
    });
    m.hurt = c.state === 'stunned' ? Math.min(1, m.hurt + dtS * 16) : Math.max(0, m.hurt - dtS * 5);
    // Down it goes at its own pace, whatever put it there, and gathers itself up the same way as it gets to its feet.
    if (beast.beaten || c.state === 'knockdown' || c.state === 'ko') m.down = Math.min(1, m.down + dtS / FAINT_S);
    else m.down = c.state === 'gettingUp' ? Math.min(m.down, 1 - c.getUpProgress) : Math.max(0, m.down - dtS * 5);
    const now: BeastAct = {
      ...act,
      stride: m.stride,
      t: this.clockS,
      hurt: m.hurt,
      down: m.down,
      out: c.isKo || beast.beaten,
    };
    const to = beastPose(beast.d.beast, now);
    m.pose = m.pose ? blendPose(m.pose, to, 1 - Math.exp(-BLEND_RATE * dtS)) : to;
    return m.pose;
  }

  /** What to draw for `f` this frame, or null when it is drawn as a stickman. `foeM`: how far off its nearest foe is, metres. */
  of(f: FighterEntity, beast: Beast | null, foeM: number, dtS: number): BeastFrame | null {
    const stolen = f.persona && f.persona.ageS < f.persona.morphS ? f.persona : null;
    if (!beast && !stolen && !f.unmorph) {
      this.memories.delete(f.name);
      return null;
    }
    const m = this.memory(f.name);
    const v = f.body?.linvel();
    const going = v ? Math.hypot(v.x, v.y) : 0;
    const beastKind = beast?.d.beast;
    const heavy = beastKind === 'gorilla' || beastKind === 'bear' ? beastKind : null;
    const turning = heavy && m.heading !== null ? Math.abs(m.turned) : 0;
    const speed =
      going < WALKING_MPS && turning > STEPPING_RAD_S ? Math.max(WALKING_MPS * 1.1, turning * STEP_ROUND_M) : going;
    const run = speed > RUNNING_MPS;
    const perM = heavy ? heavyStridePerM(heavy, run) : run ? RUN_STRIDE_PER_M : STRIDE_PER_M;
    m.stride = (m.stride + speed * perM * dtS) % (Math.PI * 2);
    const walk: PersonPose = { walking: speed > WALKING_MPS, stride: m.stride };
    const aim = beast?.move ? beast.dir : f.aim;
    const wanted = Math.atan2(aim.y, aim.x);
    const from = m.heading ?? wanted;
    const gap = Math.atan2(Math.sin(wanted - from), Math.cos(wanted - from));
    const heading = from + gap * (1 - Math.exp(-TURN_RATE * dtS));
    m.turned = dtS > 0 ? (heading - from) / dtS : 0;
    m.heading = heading;
    const own = f.def.look.limb;

    if (!beast) {
      // Stolen Persona: the old body swells or shrinks into the copy, and back.
      const [before, after, k] = stolen
        ? [stolen.own, f.def, stolen.ageS / stolen.morphS]
        : [f.unmorph!.from, f.def, f.unmorph!.ageS / f.unmorph!.morphS];
      const shape = morphShape(personShape(buildOf(before), walk), personShape(buildOf(after), walk), k);
      return { person: { shape, heading, colour: own, alpha: 1 }, animal: null, shadow: 1 };
    }

    const kind = beast.d.beast;
    const rig = BEAST_BODIES[kind];
    // The paw it strikes with is the one the viewer can see; seen end-on it keeps the one it had.
    const shown = Math.cos(heading) - Math.sin(heading);
    const lead = Math.abs(shown) > 0.25 ? (shown > 0 ? 1 : -1) : m.lead;
    if (lead !== m.lead && m.pose) m.pose = otherSideLeads(m.pose);
    m.lead = lead;
    const pose = this.pose(f, beast, m, speed, foeM, dtS);
    if (beast.beaten) {
      const left = clamp((beast.d.beatenS - beast.phaseS) / FADE_S);
      return {
        person: null,
        animal: { kind, pose, heading, lead, alpha: left, wide: 1, tall: 1 },
        himself: left < 0.6,
        shadow: mix(1, rig.shadow, left),
      };
    }
    const grown =
      beast.phase === 'morph'
        ? clamp(beast.phaseS / beast.d.morphS)
        : beast.phase === 'revert'
          ? 1 - clamp(beast.phaseS / beast.d.revertS)
          : 1;
    // His body swells and stoops, taking on the hide, and the animal comes out of it: upright and narrow at first, then dropping to its full length.
    const out = clamp((grown - 0.3) / 0.45);
    const settle = clamp((grown - 0.3) / 0.7);
    const animal: BeastDrawing | null =
      out > 0
        ? { kind, pose, heading, lead, alpha: out, wide: mix(0.42, 1, settle), tall: mix(1.25, 1, settle) }
        : null;
    const person =
      grown < 0.75
        ? {
            shape: swollen(personShape(ELDER, walk), 1 + grown * 1.9, clamp(grown * 1.4)),
            heading,
            colour: mixColour(OLD_SKIN, HIDE[kind], clamp(grown * 1.8)),
            tints: Object.fromEntries(
              Object.entries(OLD_CLOTHES).map(([part, c]) => [part, mixColour(c, HIDE[kind], clamp(grown * 1.5))]),
            ),
            alpha: 1 - clamp((grown - 0.5) / 0.25),
          }
        : null;
    return { person, animal, shadow: mix(1, rig.shadow, grown) };
  }
}
