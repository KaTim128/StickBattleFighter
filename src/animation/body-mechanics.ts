import { handsOf, type Limb, legIk, type Pose, wristsOf } from './skeleton';

/**
 * How a body puts its weight into something (owner, 25/12/2026: "the entire body should contribute naturally to the attack rather than having
 * the attacking limb move independently"). Every strike and cast is still its own key poses; this is what happens between them: the legs and
 * hips start, the back and shoulders turn after them, and the elbow or knee opens last. On the way home the limb folds first and the feet settle last.
 */
type LimbName = 'armFront' | 'armBack' | 'legFront' | 'legBack';
/** What lands the blow: one limb, or `both` hands (or the whole body) together. */
export type Blow = LimbName | 'both';

const LIMBS: readonly LimbName[] = ['armFront', 'armBack', 'legFront', 'legBack'];

const smooth = (x: number): number => {
  const c = Math.min(1, Math.max(0, x));
  return c * c * (3 - 2 * c);
};

/** 0 = the foot under the hip, 1 = level with it, 2 = straight up. */
const raised = (l: Limb | undefined): number => (l ? 1 - (Math.cos(l.root) + Math.cos(l.root + l.bend)) / 2 : 0);
const travel = (a: Limb | undefined, b: Limb | undefined): number =>
  a && b ? Math.abs(a.root - b.root) + Math.abs(a.bend - b.bend) / 2 : 0;

/** Which limb a pair of key poses strikes with. */
export function blowOf(chamber: Partial<Pose>, strike: Partial<Pose>): Blow {
  const [front, back] = [raised(strike.legFront), raised(strike.legBack)];
  if (Math.max(front, back) > 0.55) return front >= back ? 'legFront' : 'legBack';
  const [f, b] = [travel(chamber.armFront, strike.armFront), travel(chamber.armBack, strike.armBack)];
  if (Math.min(f, b) > 0.7 * Math.max(f, b)) return 'both';
  return f > b ? 'armFront' : 'armBack';
}

/** How far the body turns and steps: [cocked back, delivered]. `weight` 0 = a quick tap, 1 = everything behind it. */
export function bodyTurn(blow: Blow, weight: number): readonly [Partial<Pose>, Partial<Pose>] {
  const step = [-(0.03 + 0.06 * weight), 0.05 + 0.09 * weight] as const;
  const power = 0.7 + 0.3 * weight;
  const turn = (shoulders: readonly [number, number], hips: readonly [number, number]) =>
    [0, 1].map((i) => ({ twist: shoulders[i]! * power, hips: hips[i]! * power, shiftM: step[i]! })) as [
      Partial<Pose>,
      Partial<Pose>,
    ];
  switch (blow) {
    case 'armFront':
      return turn([0.7, -1], [0.3, -0.5]);
    case 'armBack':
      return turn([-0.7, 1], [-0.4, 0.7]);
    // A kick turns the hip over behind the leg, the shoulders swing the other way to balance it, and the standing foot stays put.
    case 'legFront':
      return turn([-0.4, 0.6], [0.5, -1]).map((p, i) => ({ ...p, shiftM: step[i]! * 0.4 })) as [
        Partial<Pose>,
        Partial<Pose>,
      ];
    case 'legBack':
      return turn([0.4, -0.6], [-0.5, 1]).map((p, i) => ({ ...p, shiftM: step[i]! * 0.4 })) as [
        Partial<Pose>,
        Partial<Pose>,
      ];
    case 'both':
      return turn([-0.45, 0.25], [-0.3, 0.3]);
  }
}

type Window = readonly [from: number, to: number];
interface Order {
  readonly body: Window;
  readonly step: Window;
  readonly head: Window;
  readonly striker: { readonly root: Window; readonly bend: Window };
  readonly arm: Window;
  readonly leg: Window;
}
/** Into the blow: from the floor up, the last joint opening last. */
const OUT: Order = {
  step: [0, 0.75],
  leg: [0, 0.65],
  body: [0.06, 0.8],
  head: [0.1, 0.8],
  arm: [0.06, 0.8],
  striker: { root: [0.16, 0.88], bend: [0.34, 1] },
};
/** Home again: the limb folds back in, the shoulder drops, and the feet settle last. */
const HOME: Order = {
  striker: { root: [0.12, 0.84], bend: [0, 0.6] },
  arm: [0.08, 0.86],
  body: [0.06, 0.9],
  head: [0.05, 0.8],
  leg: [0.18, 1],
  step: [0.1, 1],
};

function inOrder(a: Pose, b: Pose, k: number, blow: Blow, order: Order): Pose {
  if (k <= 0) return a;
  if (k >= 1) return b;
  const at = ([from, to]: Window): number => smooth((k - from) / (to - from));
  const n = (x: number, y: number, w: Window): number => x + (y - x) * at(w);
  const limb = (name: LimbName): Limb => {
    const strikes = blow === name || (blow === 'both' && (name === 'armFront' || name === 'armBack'));
    const rest = name === 'armFront' || name === 'armBack' ? order.arm : order.leg;
    return {
      root: n(a[name].root, b[name].root, strikes ? order.striker.root : rest),
      bend: n(a[name].bend, b[name].bend, strikes ? order.striker.bend : rest),
    };
  };
  const [arm, step, body] = [order.arm, order.step, order.body];
  const lower = (name: 'armFront2' | 'armBack2'): Partial<Pose> => {
    const [p, q] = [a[name], b[name]];
    return p && q ? { [name]: { root: n(p.root, q.root, arm), bend: n(p.bend, q.bend, arm) } } : {};
  };
  return {
    ...a,
    lean: n(a.lean, b.lean, body),
    head: n(a.head, b.head, order.head),
    armFront: limb('armFront'),
    armBack: limb('armBack'),
    legFront: limb('legFront'),
    legBack: limb('legBack'),
    ...lower('armFront2'),
    ...lower('armBack2'),
    twist: n(a.twist ?? 0, b.twist ?? 0, body),
    hips: n(a.hips ?? 0, b.hips ?? 0, step),
    shiftM: n(a.shiftM ?? 0, b.shiftM ?? 0, step),
    liftM: n(a.liftM ?? 0, b.liftM ?? 0, step),
    toes: n(a.toes ?? 0, b.toes ?? 0, step),
    // The wrist lets go last of all, so a blade lags behind the hand and then whips through.
    ...wristsOf(a, b, (hand) => at(blow === hand || blow === 'both' ? order.striker.bend : arm)),
    ...handsOf(a, b, k + HAND_LEAD),
  };
}

/** A hand is closed, or open, before it arrives. */
const HAND_LEAD = 0.3;

/** From cocked to delivered. */
export const deliver = (a: Pose, b: Pose, k: number, blow: Blow): Pose => inOrder(a, b, k, blow, OUT);
/** From delivered back to the stance. */
export const recover = (a: Pose, b: Pose, k: number, blow: Blow): Pose => inOrder(a, b, k, blow, HOME);

/** Carried on past `to` by this share of the way from `from`: the follow-through. An elbow or a knee never opens past straight. */
export function carryOn(from: Pose, to: Pose, share: number): Pose {
  if (share <= 0) return to;
  const on = (a: number, b: number, most: number): number => b + Math.min(most, Math.max(-most, (b - a) * share));
  const out: Pose = {
    ...to,
    lean: on(from.lean, to.lean, 0.14),
    twist: on(from.twist ?? 0, to.twist ?? 0, 0.3),
    hips: on(from.hips ?? 0, to.hips ?? 0, 0.3),
    shiftM: on(from.shiftM ?? 0, to.shiftM ?? 0, 0.03),
  };
  for (const name of LIMBS.slice(0, 2)) {
    const [a, b] = [from[name], to[name]];
    const bend = on(a.bend, b.bend, 0.12);
    out[name] = { root: on(a.root, b.root, 0.2), bend: b.bend >= 0 ? Math.max(0, bend) : Math.min(0, bend) };
  }
  return out;
}

/** A foot hanging between these two heights (in thigh lengths) is meant to be driving off the floor; any higher and the leg is raised on purpose. */
const HANGS = [0.05, 0.75] as const;
/** Puts a hanging foot down (one no higher than `raised`): the hips sink until both feet are on the floor, which makes it a lunge. */
export function planted(pose: Partial<Pose>, raised: number = HANGS[1]): Partial<Pose> {
  const { legFront: f, legBack: b } = pose;
  if (!f || !b) return pose;
  const drop = (l: Limb): number => Math.cos(l.root) + Math.cos(l.root + l.bend);
  const out = (l: Limb): number => Math.sin(l.root) + Math.sin(l.root + l.bend);
  const gap = Math.abs(drop(f) - drop(b));
  if (gap < HANGS[0] || gap > raised) return pose;
  const [fx, bx] = [drop(f) < drop(b) ? out(f) * 0.9 : out(f), drop(b) < drop(f) ? out(b) * 0.9 : out(b)];
  const depth = Math.min(
    Math.max(drop(f), drop(b)),
    ...[fx, bx].map((x) => Math.sqrt(Math.max(0.5, 1.97 ** 2 - x * x))),
  );
  return { ...pose, legFront: legIk(fx, depth, 1, 1), legBack: legIk(bx, depth, 1, 1) };
}

/** The time a body takes to run one move into the next. */
const HANDOVER_S = 0.055;

/**
 * Keeps the body moving when one action takes over from another: whatever the change of plan, the limbs start from where they are and run into the
 * new motion, so a combo flows and a cancelled blow never snaps back.
 */
export class PoseHandover {
  private key = '';
  private shown: Pose | null = null;
  private from: Pose | null = null;
  private ageS = 0;

  /** The pose to draw now that `key` is what the body is doing. */
  next(key: string, pose: Pose, dtS: number): Pose {
    if (key !== this.key) {
      this.from = this.shown && less(this.shown, pose);
      this.ageS = 0;
      this.key = key;
    } else this.ageS += dtS;
    let out = pose;
    if (this.from) {
      const left = Math.exp(-this.ageS / HANDOVER_S);
      if (left < 0.02) this.from = null;
      else out = plus(pose, this.from, left);
    }
    this.shown = out;
    return out;
  }
}

/** The difference of two angles by the shorter way round. */
const turn = (a: number, b: number): number => Math.atan2(Math.sin(a - b), Math.cos(a - b));

function less(a: Pose, b: Pose): Pose {
  const limb = (n: LimbName): Limb => ({ root: turn(a[n].root, b[n].root), bend: turn(a[n].bend, b[n].bend) });
  return {
    lean: a.lean - b.lean,
    head: a.head - b.head,
    armFront: limb('armFront'),
    armBack: limb('armBack'),
    legFront: limb('legFront'),
    legBack: limb('legBack'),
    twist: (a.twist ?? 0) - (b.twist ?? 0),
    hips: (a.hips ?? 0) - (b.hips ?? 0),
    shiftM: (a.shiftM ?? 0) - (b.shiftM ?? 0),
    liftM: (a.liftM ?? 0) - (b.liftM ?? 0),
  };
}

function plus(p: Pose, d: Pose, k: number): Pose {
  const limb = (n: LimbName): Limb => ({ ...p[n], root: p[n].root + d[n].root * k, bend: p[n].bend + d[n].bend * k });
  return {
    ...p,
    lean: p.lean + d.lean * k,
    head: p.head + d.head * k,
    armFront: limb('armFront'),
    armBack: limb('armBack'),
    legFront: limb('legFront'),
    legBack: limb('legBack'),
    twist: (p.twist ?? 0) + d.twist! * k,
    hips: (p.hips ?? 0) + d.hips! * k,
    shiftM: (p.shiftM ?? 0) + d.shiftM! * k,
    liftM: Math.max(0, (p.liftM ?? 0) + d.liftM! * k),
  };
}
