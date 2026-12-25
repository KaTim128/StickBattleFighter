import type { BeastKind } from '../abilities/ability-def';
import { BEAST_BODIES, type BoneName } from '../data/presentation/beast-bodies';
import { actMove, type MoveAct } from './beast-moves';

/**
 * How Mimic's animals move (owner, 24/12/2026: each stalks, gallops, attacks, recovers, flinches and falls after its own nature). A pose is how far each bone is
 * turned, and how the whole body is carried. Angles are radians: in `bones` they swing in the upright plane the animal faces along (a leg swings forward on a
 * negative angle, a head dips on a positive one; a wing lifts on a positive one), in `sway` from side to side (a wing sweeps back). Pure numbers;
 * `beast-view.ts` draws them.
 */
export type BeastAnim =
  | 'idle'
  | 'walk'
  | 'run'
  | 'leap'
  | 'land'
  | 'swipe'
  | 'strike'
  /** An ability of its own: `move` says which and how far through. */
  | 'move';

export interface BeastAct {
  readonly anim: BeastAnim;
  /** How far through the action (0 to 1). */
  readonly k: number;
  readonly move?: MoveAct;
  /** Stride phase (radians) and clock (seconds). */
  readonly stride: number;
  readonly t: number;
  /** Jolted by a blow, and knocked down, 0 to 1. */
  readonly hurt: number;
  readonly down: number;
  /** The blow is the other paw's turn: blows alternate. */
  readonly other?: boolean;
  /** How far a gorilla is still up on his two feet between punches, 0 to 1. */
  readonly stood?: number;
}

/** The whole body: raised on its hind feet, pitched or rolled about its middle, moved (metres) and squashed onto its feet. */
export interface Carriage {
  rear: number;
  pitch: number;
  /** Rolled about its own length, radians. */
  roll: number;
  /** Whirled about, radians: half a turn puts its tail to its target. */
  turn: number;
  forward: number;
  up: number;
  squash: number;
  stretch: number;
}

export interface BeastPose {
  readonly bones: Partial<Record<BoneName, number>>;
  readonly sway: Partial<Record<BoneName, number>>;
  readonly body: Carriage;
}

const clamp = (k: number) => Math.min(1, Math.max(0, k));
const ease = (k: number) => k * k * (3 - 2 * k);

/** An attack's weight over its length: drawn back (to -0.35), thrown forward (to 1), then settled (0). */
export function strikeCurve(k: number): number {
  if (k < 0.3) return -0.35 * ease(clamp(k / 0.3));
  if (k < 0.55) return -0.35 + 1.35 * ease((k - 0.3) / 0.25);
  return 1 - ease(clamp((k - 0.55) / 0.45));
}

type Angles = Partial<Record<BoneName, number>>;
const add = (into: Angles, more: Angles) => {
  for (const [name, angle] of Object.entries(more) as [BoneName, number][]) into[name] = (into[name] ?? 0) + angle;
};

const LEGS = ['nh', 'nf', 'fh', 'ff'] as const;

/** Four legs in step: a walk sets one foot down after another, a gallop throws the fore pair and then drives with the hind pair. */
function gait(a: BeastAct, step: number): Angles {
  const out: Angles = {};
  LEGS.forEach((leg, i) => {
    const fore = leg.endsWith('f');
    const phase =
      a.anim === 'run'
        ? a.stride + (fore ? 0 : Math.PI) + (leg.startsWith('n') ? 0 : 0.45)
        : a.stride - (i * Math.PI) / 2;
    const reach = a.anim === 'run' ? 1.75 : 1;
    // The foot folds up as it swings through and straightens to take the weight.
    const lift = Math.max(0, -Math.cos(phase));
    out[`${leg}1`] = Math.sin(phase) * step * reach;
    out[`${leg}2`] = lift * step * (fore ? 1.7 : 1.4) * reach;
  });
  return out;
}

/** Forelegs folded back or thrown out ahead, and hind legs gathered or driven out behind. */
const legs = (fore: number, foreLow: number, hind: number, hindLow: number): Angles => ({
  nf1: fore,
  ff1: fore * 0.9,
  nf2: foreLow,
  ff2: foreLow * 0.9,
  nh1: hind,
  fh1: hind * 0.9,
  nh2: hindLow,
  fh2: hindLow * 0.9,
});

/** A gorilla up on his two feet with his fists raised, `up` of the way there. */
const STOOD_REAR = -0.92;
function standUp(body: Carriage, b: Angles, up: number): void {
  body.rear += STOOD_REAR * up;
  body.forward += 0.3 * up;
  add(b, {
    nf1: 0.1 * up,
    ff1: 0.2 * up,
    nf2: -1.35 * up,
    ff2: -1.45 * up,
    nh1: 0.62 * up,
    fh1: 0.42 * up,
    nh2: 0.3 * up,
    fh2: 0.42 * up,
    head: 0.66 * up,
    chest: 0.14 * up,
  });
}

function quadruped(kind: Exclude<BeastKind, 'eagle'>, a: BeastAct): BeastPose {
  const rig = BEAST_BODIES[kind];
  const body: Carriage = { rear: 0, pitch: 0, roll: 0, turn: 0, forward: 0, up: 0, squash: 0, stretch: 0 };
  const b: Angles = {};
  const sway: Angles = {};
  const { anim, k, t, stride } = a;
  const breath = Math.sin(t * (kind === 'panther' ? 2.6 : 1.9));
  /** How far the jaws open: 0 shut, 1 a full roar. */
  let gape = kind === 'crocodile' ? 0.05 : 0.08;
  const e = strikeCurve(k);
  const back = Math.max(0, -e) / 0.35;
  const blow = Math.max(0, e);

  if (anim === 'idle') {
    add(b, { chest: breath * 0.012, head: -breath * 0.022 + Math.sin(t * 0.7) * 0.05 });
    body.squash = breath * 0.008;
    const stood = a.stood ?? 0;
    if (kind === 'gorilla' && stood > 0) standUp(body, b, ease(clamp(stood)));
    else if (kind === 'gorilla') {
      // Every so often he heaves his shoulders up and drums on his chest.
      const drum = Math.sin(clamp((t % 7) / 1.3) * Math.PI);
      if (t % 7 < 1.3) {
        const beat = Math.sin(t * 26) * 0.16;
        body.rear = -0.34 * drum;
        add(b, {
          nf1: (-0.75 + beat) * drum,
          nf2: -0.95 * drum,
          ff1: (-0.4 - beat) * drum,
          ff2: 0.7 * drum,
          head: -0.12 * drum,
        });
      }
    }
  } else if (anim === 'walk' || anim === 'run') {
    const run = anim === 'run';
    add(b, gait(a, rig.step));
    const heave = Math.sin(stride * (run ? 1 : 2));
    body.up = run ? Math.max(0, Math.sin(stride + 0.6)) * (kind === 'crocodile' ? 0.03 : 0.12) : Math.abs(heave) * 0.02;
    body.pitch = run ? Math.cos(stride) * (kind === 'crocodile' ? 0.03 : 0.075) : 0;
    if (kind === 'panther') {
      // Low and stalking at a walk, the head carried level; the spine gathers and springs at a run.
      body.squash = run ? 0 : 0.1;
      body.stretch = run ? -Math.sin(stride) * 0.07 : 0;
      add(b, {
        chest: run ? Math.sin(stride) * 0.12 : 0.03,
        head: run ? -Math.sin(stride) * 0.12 : -0.06 + heave * 0.03,
      });
    } else if (kind === 'crocodile') {
      // The body swings from side to side over the crawling legs.
      add(sway, { chest: Math.sin(stride) * 0.13, head: -Math.sin(stride) * 0.12 });
      gape = 0.1;
    } else {
      // Heavy shoulders rolling over each knuckle or paw.
      add(b, {
        chest: heave * (run ? 0.09 : 0.035),
        head: -heave * (run ? 0.09 : 0.05) + (kind === 'bear' ? 0.05 : 0),
      });
    }
  } else if (a.move) {
    gape = Math.max(gape, actMove({ body, b, sway, stride, t }, a.move));
  } else if (anim === 'leap') {
    body.pitch = -0.28 + k * 0.5;
    body.stretch = 0.1 * Math.sin(k * Math.PI);
    if (kind === 'crocodile') {
      body.pitch = -0.06;
      body.stretch = 0.12;
      add(b, legs(0.45, 0.3, 0.55, 0.3));
      gape = 1.15;
    } else {
      // Thrown out long off the hind legs, forepaws reaching for the target.
      add(b, legs(-0.85, kind === 'gorilla' ? -0.7 : -0.25, 0.7, 0.35));
      add(b, { head: -0.1 });
      gape = 0.9;
    }
  } else if (anim === 'land') {
    const c = Math.sin(clamp(k) * Math.PI);
    body.squash = 0.2 * c;
    add(b, legs(-0.22 * c, 0.4 * c, -0.2 * c, 0.35 * c));
    add(b, { head: 0.14 * c, chest: 0.06 * c });
  } else if (kind === 'gorilla' && anim === 'swipe') {
    // On his two feet: a straight punch from the shoulder, the other fist kept up, the whole trunk turning in behind it.
    standUp(body, b, 1);
    add(b, { nf1: 0.45 * back - 0.72 * blow, nf2: -0.2 * back + 1.32 * blow, ff1: 0.15 * blow, head: 0.04 * blow });
    body.turn = 0.22 * back - 0.34 * blow;
    body.forward += 0.24 * blow - 0.1 * back;
    sway.nf1 = 0.16 * blow;
    sway.head = 0.2 * blow;
    gape = Math.max(gape, blow * 0.6);
  } else if (kind === 'gorilla') {
    // On his two feet: both fists right up over his head, then smashed down through whoever is in front of him. They stop at his waist, never the floor.
    const up = k < 0.5 ? ease(clamp(k / 0.36)) : 0;
    const down = k < 0.4 ? 0 : k < 0.55 ? ease((k - 0.4) / 0.15) : 1 - ease(clamp((k - 0.68) / 0.32));
    standUp(body, b, 1);
    const raised = up * (1 - down);
    add(b, {
      nf1: -2.05 * raised + 0.12 * down,
      ff1: -2.05 * raised + 0.04 * down,
      nf2: 0.95 * raised + 1.25 * down,
      ff2: 0.95 * raised + 1.3 * down,
      head: -0.2 * raised + 0.12 * down,
      chest: -0.12 * raised + 0.12 * down,
    });
    body.rear += -0.1 * raised + 0.24 * down;
    body.forward += -0.12 * raised + 0.24 * down;
    body.squash = 0.06 * down;
    gape = Math.max(gape, raised, down);
  } else if (anim === 'swipe' || anim === 'strike') {
    body.forward = blow * 0.3 - back * 0.1;
    if (kind === 'crocodile') {
      // A snap of the jaws, or the whole tail lashed through.
      if (anim === 'swipe') {
        gape = k < 0.5 ? ease(clamp(k / 0.3)) * 1.2 : 0;
        add(b, { head: -0.22 * back + 0.12 * blow, chest: -0.08 * back });
        body.forward += blow * 0.1;
      } else {
        // It whirls right round and the tail comes through straight, at full stretch, as its back is turned.
        body.turn = ease(clamp((k - 0.2) / 0.66)) * Math.PI * 2;
        add(sway, {
          tail1: 0.35 * back - 0.45 * blow,
          tail2: 0.4 * back - 0.4 * blow,
          tail3: 0.45 * back - 0.35 * blow,
          head: 0.2 * blow,
        });
        body.stretch = 0.05 * blow;
      }
    } else {
      // Half up on the hind legs, claws spread: one paw raked across, or for a heavy blow both of them, flung wide and brought raking in together.
      const both = anim === 'strike';
      const tall = kind === 'bear' ? 0.62 : 0.42;
      const up = ease(clamp(k / 0.24)) * (1 - ease(clamp((k - 0.68) / 0.32)));
      /** The rake itself: 0 with the claws flung wide and high, 1 with them right across and down. */
      const cut = ease(clamp((k - 0.28) / 0.3));
      const rise = tall * (both ? 1.25 : 1) * up;
      body.rear = -rise;
      body.forward += rise * 0.25;
      const reach = (-1.75 + 1.25 * cut) * up;
      const bend = (-0.25 + 0.3 * cut) * up;
      add(b, {
        nf1: reach,
        nf2: bend,
        ff1: both ? reach : 0.25 * up,
        ff2: both ? bend : -0.8 * up,
        nh1: rise * 0.7,
        fh1: rise * 0.55,
        nh2: rise * 0.35,
        fh2: rise * 0.45,
        head: rise * 0.75 - 0.08 * blow,
      });
      const across = (1 - 1.75 * cut) * up;
      sway.nf1 = across;
      if (both) sway.ff1 = -across;
      else {
        body.turn = (0.32 - 0.7 * cut) * up;
        sway.head = (0.35 * cut - 0.15) * up;
      }
      gape = Math.max(gape, blow);
    }
  }

  if (kind === 'panther' || kind === 'crocodile') {
    // A cat's tail curls and flicks; a crocodile's sways with its stride.
    const cat = kind === 'panther';
    const beat = anim === 'walk' || anim === 'run' ? stride : t * (cat ? 1.7 : 1.1);
    const far = cat ? 0.2 : anim === 'walk' || anim === 'run' ? 0.2 : 0.09;
    if (cat) add(b, { tail2: Math.sin(beat * 0.7) * 0.12, tail3: Math.sin(beat * 0.7 - 0.9) * 0.2 });
    // An ability that uses the tail has it to itself.
    if (sway.tail1 === undefined || !a.move)
      add(sway, {
        tail1: Math.sin(beat) * far,
        tail2: Math.sin(beat - 0.8) * far * 1.3,
        tail3: Math.sin(beat - 1.6) * far * 1.8,
      });
  }
  // A jolt rocks it back with the head thrown up; a knockdown drops it onto its side, legs out and head down.
  add(b, { head: -0.32 * a.hurt, chest: -0.08 * a.hurt });
  body.forward -= 0.14 * a.hurt;
  gape = Math.max(gape, a.hurt * 0.8);
  if (a.down > 0) {
    const d = ease(clamp(a.down));
    body.squash += 0.42 * d;
    body.pitch += 0.05 * d;
    add(b, legs(-0.6 * d, 0.25 * d, 0.5 * d, -0.1 * d));
    add(b, { head: 0.36 * d, chest: 0.08 * d });
    // The long heavy tail drops flat with it.
    if (kind === 'crocodile') add(b, { tail1: -0.2 * d, tail2: -0.08 * d });
  }
  b.jaw = rig.gape * Math.min(1.15, gape);
  const pose = { bones: b, sway, body };
  return a.other && anim === 'swipe' && kind !== 'crocodile' ? otherSideLeads(pose) : pose;
}

function eagle(a: BeastAct): BeastPose {
  const { anim, k, t } = a;
  const body: Carriage = { rear: 0, pitch: 0, roll: 0, turn: 0, forward: 0, up: 0, squash: 0, stretch: 0 };
  const e = strikeCurve(k);
  const blow = anim === 'swipe' || anim === 'strike' ? Math.max(0, e) : 0;
  /** Wingbeats a second, how deep, and how far the wings are swept back. */
  let [rate, depth] = [1.5, 0.34];
  let legsOut = -0.15;
  if (anim === 'walk') [rate, depth] = [2.4, 0.46];
  else if (anim === 'run') {
    // At speed it holds its wings out and glides, with a beat now and then.
    const beating = t % 1.6 < 0.5;
    [rate, depth] = beating ? [2, 0.4] : [0.6, 0.06];
    body.pitch = 0.1;
    legsOut = 0.7;
  } else if (anim === 'land') {
    // Braking: wings thrown forward and beating hard.
    const c = 1 - clamp(k);
    [rate, depth] = [3.2, 0.5];
    body.pitch = -0.35 * c;
  } else if (anim === 'leap') [rate, depth] = [3, 0.55];
  const phase = t * rate * Math.PI * 2;
  // The down-stroke bites and lifts the body; the tips trail the roots.
  const beat = Math.sin(phase) * depth;
  const trail = Math.sin(phase - 0.9) * depth;
  body.up += -Math.cos(phase) * depth * 0.12;
  const sway: Angles = {};
  const bones: Angles = {
    nw1: 0.22 + beat * 1.3,
    nw2: 0.06 + trail * 1.1,
    fw1: 0.22 + beat * 1.3,
    fw2: 0.06 + trail * 1.1,
    tail1: Math.sin(t * 2.1) * 0.05 + body.pitch * 0.3,
    head: -body.pitch * 0.55,
    nf1: legsOut,
    nf2: legsOut * 0.6,
  };
  if (anim === 'swipe' || anim === 'strike') {
    // It rocks back and throws its talons, one beat of the wings behind a heavy blow.
    body.pitch = -0.42 * Math.max(blow, -e * 1.5);
    body.forward = blow * 0.35;
    add(bones, { nf1: -0.45 * blow, nf2: -0.3 * blow, head: 0.25 * blow });
    if (anim === 'strike') add(bones, { nw1: 0.6 * blow, nw2: 0.35 * blow, fw1: 0.6 * blow, fw2: 0.35 * blow });
  }
  let gape = Math.max(blow, a.hurt);
  if (a.move) {
    for (const name of Object.keys(body) as (keyof Carriage)[]) body[name] = 0;
    gape = Math.max(a.hurt, actMove({ body, b: bones, sway, stride: a.stride, t }, a.move));
  }
  bones.jaw = BEAST_BODIES.eagle.gape * gape;
  add(bones, { head: -0.3 * a.hurt, nw1: 0.4 * a.hurt, fw1: 0.4 * a.hurt });
  body.pitch -= 0.25 * a.hurt;
  if (a.down > 0) {
    // Struck out of the air: down on the floor with its wings fallen open.
    const d = ease(clamp(a.down));
    for (const name of Object.keys(bones) as BoneName[]) bones[name] = bones[name]! * (1 - d);
    add(bones, { nw1: -0.1 * d, nw2: -0.1 * d, fw1: 0.05 * d, fw2: -0.15 * d, head: 0.5 * d, nf1: 0.9 * d });
    body.up -= BEAST_BODIES.eagle.aloftM * d;
    body.squash = 0.35 * d;
    body.pitch = body.pitch * (1 - d) + 0.12 * d;
  }
  // Its feet go together unless it is striking with one at a time.
  bones.ff1 ??= bones.nf1!;
  bones.ff2 ??= bones.nf2!;
  return { bones, sway, body };
}

export function beastPose(kind: BeastKind, act: BeastAct): BeastPose {
  return kind === 'eagle' ? eagle(act) : quadruped(kind, act);
}

/** The other side leads: near and far limbs change places, so the body itself has not moved. */
const swapped = (from: Angles): Angles => {
  const out: Angles = {};
  for (const [name, angle] of Object.entries(from) as [BoneName, number][])
    out[(/^n[fhw]/.test(name) ? `f${name.slice(1)}` : /^f[fhw]/.test(name) ? `n${name.slice(1)}` : name) as BoneName] =
      angle;
  return out;
};
/** Everything that leans to one side leans the same way in the room once the leading side is the other one. */
const reversed = (from: Angles): Angles => {
  const out = swapped(from);
  for (const name of Object.keys(out) as BoneName[]) if (!/^[nf]w/.test(name)) out[name] = -out[name]!;
  return out;
};
export const otherSideLeads = (p: BeastPose): BeastPose => ({
  bones: swapped(p.bones),
  sway: reversed(p.sway),
  body: { ...p.body, roll: -p.body.roll, turn: -p.body.turn },
});

const blendAngles = (from: Angles, to: Angles, k: number): Angles => {
  const out: Angles = {};
  for (const name of new Set([...Object.keys(from), ...Object.keys(to)]) as Set<BoneName>) {
    const a = from[name] ?? 0;
    out[name] = a + ((to[name] ?? 0) - a) * k;
  }
  return out;
};
/** The short way round from one angle to another. */
const round = (from: number, to: number, k: number): number =>
  from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * k;

/** `k` of the way from one pose to the next, so no pose ever snaps into another. */
export function blendPose(from: BeastPose, to: BeastPose, k: number): BeastPose {
  const body = { ...to.body };
  for (const key of Object.keys(body) as (keyof Carriage)[])
    body[key] = from.body[key] + (to.body[key] - from.body[key]) * k;
  // A roll or a whirl keeps up with its own speed, and ends the short way round.
  body.roll = round(from.body.roll, to.body.roll, Math.min(1, k * 2));
  body.turn = round(from.body.turn, to.body.turn, Math.min(1, k * 2));
  return { bones: blendAngles(from.bones, to.bones, k), sway: blendAngles(from.sway, to.sway, k), body };
}
