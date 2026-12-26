import type { BeastMove } from '../abilities/ability-def';
import type { BoneName } from '../data/presentation/beast-bodies';
import type { Carriage } from './beast-pose';

/**
 * How each of Mimic's fifteen animal abilities is acted out (owner brief 25/12/2026: every one its own movement, never a borrowed punch). Each is posed part by
 * part as the ability runs: the warning, the rush or leap, the strike, the hold and the recovery. Signs are those of `beast-pose.ts`.
 */
export type MovePart = 'windup' | 'hop' | 'travel' | 'strike' | 'grip' | 'recover';

export interface MoveAct {
  readonly move: BeastMove;
  readonly part: MovePart;
  /** How far through this part (0 to 1), and seconds into it. */
  readonly k: number;
  readonly s: number;
}

type Angles = Partial<Record<BoneName, number>>;
type Turns = Angles;

/** The pose being built: the body's carriage and each bone, up-and-down and side to side. */
export interface Posing {
  readonly body: Carriage;
  readonly b: Angles;
  readonly sway: Turns;
  /** Stride phase and clock, for a gallop or a tremble. */
  readonly stride: number;
  readonly t: number;
}

const clamp = (k: number) => Math.min(1, Math.max(0, k));
const ease = (k: number) => clamp(k) ** 2 * (3 - 2 * clamp(k));
/** Up and back down over the part. */
const arch = (k: number) => Math.sin(clamp(k) * Math.PI);
const mix = (a: number, b: number, k: number) => a + (b - a) * k;

/** Near and far foreleg (upper, lower), near and far hind leg. */
const fore = (n1: number, n2: number, f1 = n1 * 0.92, f2 = n2 * 0.9): Angles => ({
  nf1: n1,
  nf2: n2,
  ff1: f1,
  ff2: f2,
});
const hind = (n1: number, n2: number, f1 = n1 * 0.92, f2 = n2 * 0.9): Angles => ({
  nh1: n1,
  nh2: n2,
  fh1: f1,
  fh2: f2,
});

/** Poses the body for one moment of a move and says how far the jaws open (0 shut, 1 a full roar). */
type Acting = (p: Posing, part: MovePart, k: number, s: number) => number;

/** Rending Claws: when the first swipe lands, one swipe in this long, and when the backhand begins. */
const FIRST_SWIPE_S = 0.05;
const SWIPE_S = 0.14;
const BACKHAND_AT_S = 0.75;

/** Death Roll: how many times over, when in the grip the rolling stops for the slam, and how far the jaws stand open round a body. */
const ROLLS = 4;
export const ROLL_ENDS_AT = 0.86;
const HOLDING_GAPE = 0.42;

const ACTING: Readonly<Record<BeastMove, Acting>> = {
  // Gorilla: both arms right up over his head, then his whole weight brought down on the two fists.
  fistCrush: ({ body, b, t }, part, k) => {
    const up = part === 'windup' ? ease(k * 1.25) : part === 'strike' ? 1 - ease(k / 0.2) : 0;
    const hit =
      part === 'strike'
        ? arch((k - 0.12) / 0.88 / 2 + 0.25) * ease((k - 0.1) / 0.15)
        : part === 'recover'
          ? 1 - ease(k)
          : 0;
    body.rear = -0.78 * up;
    body.squash = 0.24 * hit;
    body.forward = -0.08 * up + 0.22 * hit;
    const shake = up > 0.95 ? Math.sin(t * 40) * 0.02 : 0;
    Object.assign(b, fore(-1.3 * up - 0.42 * hit + shake, -0.5 * up + 0.2 * hit), hind(0.5 * up, 0.15 * up));
    b.head = 0.34 * up + 0.24 * hit;
    b.chest = -0.06 * up + 0.12 * hit;
    return Math.max(up, hit * 0.7);
  },
  // Gorilla: gathered low, thrown at his foe with his arms wide, then either heaving them overhead or landing with both fists.
  primalCrash: ({ body, b, sway }, part, k) => {
    if (part === 'windup') {
      const c = ease(k * 1.3);
      body.squash = 0.28 * c;
      body.forward = -0.2 * c;
      Object.assign(b, fore(0.35 * c, 0.25 * c), hind(-0.45 * c, 0.8 * c));
      b.head = -0.2 * c;
      return 0.3 * c;
    }
    if (part === 'travel') {
      body.pitch = mix(-0.42, 0.3, ease(k));
      body.stretch = 0.12 * arch(k);
      Object.assign(b, fore(mix(-1.5, -1.0, k), -0.35), hind(mix(0.85, -0.3, ease(k)), 0.45));
      sway.nf1 = 0.35 * arch(k);
      sway.ff1 = -0.35 * arch(k);
      return 1;
    }
    if (part === 'grip') {
      // Up over his head at arm's length, a beat, and down.
      const up = k < 0.72 ? ease(k / 0.45) : 1 - ease((k - 0.72) / 0.2);
      body.rear = -0.82 * up;
      body.squash = 0.2 * (1 - up);
      body.forward = 0.2 * (1 - up);
      Object.assign(b, fore(-1.45 * up - 0.5 * (1 - up), -0.25), hind(0.52 * up, 0.12));
      b.head = 0.4 * up;
      return 0.6 + 0.4 * up;
    }
    const hit = part === 'strike' ? 1 - ease(k) * 0.4 : 0.6 * (1 - ease(k));
    body.squash = 0.26 * hit;
    body.forward = 0.18 * hit;
    Object.assign(b, fore(-0.4 * hit, 0.15 * hit), hind(-0.35 * hit, 0.55 * hit));
    b.head = 0.22 * hit;
    return hit;
  },
  // Gorilla: planted and twisted right round, then one arm flung across in front of him, the body following it.
  haymaker: ({ body, b, sway }, part, k) => {
    const wound = part === 'windup' ? ease(k * 1.2) : part === 'strike' ? 1 - ease(k / 0.35) : 0;
    const through = part === 'strike' ? ease(k / 0.55) : part === 'recover' ? 1 - ease(k) : 0;
    body.turn = 0.75 * wound - 0.85 * through;
    body.rear = -0.42 * Math.max(wound, through);
    body.forward = -0.1 * wound + 0.24 * through;
    body.roll = 0.14 * wound - 0.16 * through;
    Object.assign(b, fore(-0.95 * Math.max(wound, through), -0.12, 0.25 * through, 0.2), hind(0.3, 0.12, -0.2, 0.3));
    sway.nf1 = 1.05 * wound - 0.75 * through;
    b.head = 0.12;
    sway.head = -0.5 * wound + 0.45 * through;
    return 0.4 * wound + through;
  },
  // Panther: belly to the floor, a flat dash, one claw and then the other, and a slide out the far side.
  predatorRush: ({ body, b, sway, t }, part, k) => {
    if (part === 'windup') {
      const c = ease(k * 1.4);
      body.squash = 0.3 * c;
      body.forward = -0.22 * c;
      Object.assign(b, fore(-0.25 * c, 0.5 * c), hind(-0.5 * c, 0.95 * c));
      sway.body = Math.sin(t * 24) * 0.02 * c; // the haunches settling before the spring
      b.head = -0.12 * c;
      b.tail1 = 0.25 * c;
      return 0.15;
    }
    if (part === 'travel') {
      body.squash = 0.16;
      body.stretch = 0.14 * arch(k);
      const near = arch(k / 0.6);
      const far = arch((k - 0.4) / 0.6);
      Object.assign(
        b,
        fore(-1.35 * near + 0.5 * far, -0.2 * near, -1.35 * far + 0.5 * near, -0.2 * far),
        hind(0.75, 0.3),
      );
      sway.nf1 = 0.6 * near;
      sway.ff1 = -0.6 * far;
      body.turn = 0.16 * (near - far);
      b.head = -0.05;
      b.tail1 = 0.2;
      return 0.8;
    }
    // Skidding on spread feet as it comes about.
    const skid = 1 - ease(k);
    body.squash = 0.18 * skid;
    body.roll = 0.2 * skid;
    Object.assign(b, fore(-0.55 * skid, 0.1), hind(-0.45 * skid, 0.6 * skid));
    sway.tail1 = 0.5 * skid;
    sway.tail2 = 0.5 * skid;
    return 0.3 * skid;
  },
  // Panther: a stalking half circle, then claw after claw from a half rise, and the back of one paw to finish.
  rendingClaws: ({ body, b, sway, stride }, part, k, s) => {
    if (part === 'windup') {
      body.squash = 0.16;
      Object.assign(b, {
        ...fore(Math.sin(stride) * 0.4, 0.25, -Math.sin(stride) * 0.4, 0.25),
        ...hind(-Math.sin(stride) * 0.4, 0.3, Math.sin(stride) * 0.4, 0.3),
      });
      b.head = -0.16 + 0.08 * Math.sin(k * 8);
      return 0.25;
    }
    if (part === 'strike' && s < BACKHAND_AT_S) {
      // Paw over paw on its haunches: each one circles up, comes down forward on the blow and rakes back low while the other is on its way.
      const up = ease(s / 0.1);
      const turn = ((s - FIRST_SWIPE_S) / (SWIPE_S * 2)) * Math.PI * 2;
      // Lifted folded and high (the elbow bent), thrown out straight and hauled down to rake under its chest.
      const paw = (a: number) => [-1.0 - 0.9 * Math.sin(a), -0.1 + 1.3 * Math.max(0, Math.cos(a))] as const;
      const near = paw(turn);
      const far = paw(turn + Math.PI);
      body.rear = -0.48 * up;
      body.forward = (0.14 + 0.09 * Math.cos(turn * 2)) * up;
      body.turn = 0.24 * Math.sin(turn) * up;
      body.roll = 0.1 * Math.sin(turn) * up;
      Object.assign(b, fore(near[0] * up, near[1] * up, far[0] * up, far[1] * up), hind(0.3 * up, 0.22 * up));
      sway.nf1 = 0.28 * Math.cos(turn) * up;
      sway.ff1 = -0.28 * Math.cos(turn + Math.PI) * up;
      sway.head = 0.16 * Math.sin(turn) * up;
      b.head = -0.08 + 0.1 * Math.cos(turn * 2);
      b.chest = 0.11 * Math.cos(turn * 2);
      return 0.85;
    }
    // The backhand: drawn across the chest, then flung out.
    const out = part === 'strike' ? ease((s - BACKHAND_AT_S - 0.09) / 0.12) : 1 - ease(k);
    const drawn = part === 'strike' ? ease((s - BACKHAND_AT_S) / 0.1) * (1 - out) : 0;
    body.turn = -0.7 * drawn + 0.6 * out;
    body.rear = -0.42 * Math.max(drawn, out);
    body.forward = 0.2 * out;
    Object.assign(b, fore(-1.05 * Math.max(drawn, out), 0.35 * drawn, -0.1, 0.4), hind(0.25, 0.15));
    sway.nf1 = -0.95 * drawn + 1.15 * out;
    return 0.5 + 0.5 * out;
  },
  // Panther: up and over, turning right over in the air, hind claws driven down behind it.
  huntersLeap: ({ body, b, sway }, part, k) => {
    if (part === 'windup') {
      const c = ease(k * 1.3);
      body.squash = 0.3 * c;
      body.pitch = -0.16 * c;
      Object.assign(b, fore(-0.2 * c, 0.35 * c), hind(-0.55 * c, 1 * c));
      b.head = -0.25 * c;
      return 0.2;
    }
    if (part === 'travel') {
      const kick = ease((k - 0.5) / 0.22);
      body.pitch = mix(-0.6, 0.15, ease(k / 0.5)) - 0.45 * kick;
      body.roll = ease((k - 0.2) / 0.42) * Math.PI * 2;
      body.stretch = 0.12 * arch(k / 0.6) - 0.06 * kick;
      Object.assign(b, fore(-0.7 + 0.9 * kick, 0.3), hind(0.7 - 1.75 * kick, 0.4 - 0.55 * kick));
      sway.tail1 = 0.7 * Math.sin(k * 9);
      sway.tail2 = 0.8 * Math.sin(k * 9 - 0.8);
      b.head = 0.1 + 0.2 * kick;
      return 0.9;
    }
    const c = arch(0.35 + k * 0.65);
    body.squash = 0.26 * c;
    Object.assign(b, fore(-0.25 * c, 0.45 * c), hind(-0.3 * c, 0.55 * c));
    b.head = 0.1 * c;
    return 0.3 * c;
  },
  // Crocodile: jaws wide, a snap, then over and over with whoever is in them, and a slam.
  deathRoll: ({ body, b, sway, t }, part, k) => {
    if (part === 'windup') {
      const c = ease(k * 1.3);
      body.squash = 0.16 * c;
      body.forward = -0.24 * c;
      Object.assign(b, fore(-0.15 * c, 0.3 * c), hind(-0.25 * c, 0.4 * c));
      b.head = -0.26 * c;
      sway.head = 0.24 * c;
      return 1.15 * c;
    }
    if (part === 'travel') {
      body.stretch = 0.1;
      Object.assign(b, fore(0.45, 0.3), hind(0.55, 0.3));
      b.head = -0.12;
      return 1.15;
    }
    if (part === 'grip') {
      // Jaws clamped on the body, legs folded flat, and the whole length of it spun over and over, gathering speed; then heaved up and slammed down.
      const q = clamp(k / ROLL_ENDS_AT);
      const slam = ease((k - ROLL_ENDS_AT) / 0.12);
      body.roll = (ROLLS * Math.PI * 2 * (q + ease(q))) / 2;
      body.stretch = 0.08 * arch(q);
      Object.assign(b, fore(0.9, 0.3), hind(0.9, 0.3));
      b.head = -0.4 * arch((k - ROLL_ENDS_AT + 0.04) / 0.12) + 0.3 * slam;
      sway.tail1 = Math.sin(t * 15) * 0.32 * (1 - slam);
      sway.tail2 = Math.sin(t * 15 - 0.9) * 0.5 * (1 - slam);
      return HOLDING_GAPE;
    }
    // A last worry of the head with whatever is left in its teeth.
    const left = 1 - ease(k);
    sway.head = Math.sin(k * 24) * 0.24 * left;
    b.head = -0.1 * left;
    return 0.35 * left;
  },
  // Crocodile: coiled on itself, then the whole body thrown round and the tail coming through straight.
  tailSweep: ({ body, b, sway }, part, k) => {
    const coil = part === 'windup' ? ease(k * 1.2) : part === 'strike' ? 1 - ease(k / 0.25) : 0;
    const whip = part === 'strike' ? arch(k) : 0;
    body.turn = part === 'recover' ? 0 : -0.55 * coil + (part === 'strike' ? ease(k) * Math.PI * 2 : 0);
    body.squash = 0.12 * coil;
    body.stretch = 0.08 * whip;
    body.roll = -0.16 * whip;
    sway.tail1 = 0.45 * coil - 0.5 * whip;
    sway.tail2 = 0.55 * coil - 0.45 * whip;
    sway.tail3 = 0.6 * coil - 0.4 * whip;
    sway.head = -0.4 * coil + 0.35 * whip;
    Object.assign(b, fore(-0.25 * whip, 0.2 * coil, 0.3 * whip), hind(0.2 * whip, 0.25 * coil, -0.25 * whip));
    return 0.3 + 0.5 * whip;
  },
  // Crocodile: flat and dead still, then the whole length of it surging in behind the jaws.
  predatorLunge: ({ body, b, sway, t }, part, k) => {
    if (part === 'windup') {
      const c = ease(k * 1.6);
      body.squash = 0.34 * c;
      body.forward = -0.32 * c;
      Object.assign(b, fore(0.3 * c, 0.4 * c), hind(-0.55 * c, 0.85 * c));
      b.head = 0.05 * c;
      return 0.1 + 0.2 * ease((k - 0.7) / 0.3);
    }
    if (part === 'travel') {
      body.stretch = 0.2 * arch(0.2 + k * 0.6);
      body.pitch = -0.08;
      Object.assign(b, fore(0.75, 0.2), hind(0.85, 0.15));
      for (const [bone, far] of [
        ['tail1', 0.2],
        ['tail2', 0.35],
        ['tail3', 0.5],
      ] as const)
        sway[bone] = Math.sin(t * 22 - far * 5) * far;
      b.head = -0.18;
      return 1.2;
    }
    // The jaws clap shut and toss up as the weight behind them arrives.
    const left = 1 - ease(k);
    body.forward = 0.24 * left;
    body.squash = 0.12 * arch(k);
    b.head = -0.42 * arch(0.3 + k * 0.7);
    b.chest = -0.1 * left;
    return 1.2 * (1 - ease(k / 0.18));
  },
  // Eagle: reared back with the wings high behind it, then both thrown forward together.
  wingBlast: ({ body, b, sway }, part, k) => {
    const back = part === 'windup' ? ease(k * 1.3) : part === 'strike' ? 1 - ease(k / 0.3) : 0;
    const beat = part === 'strike' ? ease(k / 0.35) : part === 'recover' ? 1 - ease(k) : 0;
    body.pitch = -0.5 * back - 0.3 * beat;
    body.up = 0.22 * back;
    body.forward = -0.12 * back + 0.08 * beat;
    const lift = 0.2 + 1.0 * back - 0.45 * beat;
    Object.assign(b, { nw1: lift, fw1: lift, nw2: 0.1 + 0.5 * back - 0.4 * beat, fw2: 0.1 + 0.5 * back - 0.4 * beat });
    Object.assign(sway, {
      nw1: 0.5 * back - 0.95 * beat,
      fw1: 0.5 * back - 0.95 * beat,
      nw2: 0.3 * back - 0.6 * beat,
      fw2: 0.3 * back - 0.6 * beat,
    });
    Object.assign(b, { nf1: -0.4 * beat, nf2: 0, head: 0.25 * back, tail1: 0.35 * beat });
    return 0.8 * beat;
  },
  // Eagle: a shallow swoop, one foot and then the other, banking away to brake.
  aerialRake: ({ body, b, sway, t }, part, k) => {
    if (part === 'windup') {
      const beat = Math.sin(t * 24);
      body.pitch = -0.32 * ease(k * 1.5);
      body.up = 0.3 * ease(k);
      Object.assign(b, {
        nw1: 0.35 + beat * 0.7,
        fw1: 0.35 + beat * 0.7,
        nw2: beat * 0.5,
        fw2: beat * 0.5,
        nf1: 0.4,
        nf2: 0.3,
      });
      return 0.6;
    }
    if (part === 'travel') {
      const [first, second] = [arch(k / 0.62), arch((k - 0.36) / 0.62)];
      body.pitch = mix(0.4, -0.35, ease(k * 1.4));
      body.roll = 0.5 * (first - second);
      Object.assign(b, {
        nw1: 0.55,
        fw1: 0.55,
        nw2: 0.25,
        fw2: 0.25,
        nf1: 0.2 - 1.35 * first,
        nf2: -0.3 * first,
        ff1: 0.2 - 1.35 * second,
        ff2: -0.3 * second,
      });
      Object.assign(sway, { nw1: 0.3, fw1: 0.3 });
      return 0.7;
    }
    const brake = 1 - ease(k);
    const beat = Math.sin(t * 22) * 0.4 * brake;
    body.pitch = -0.5 * brake;
    body.roll = -0.45 * brake;
    Object.assign(b, {
      nw1: 0.6 * brake + beat,
      fw1: 0.6 * brake + beat,
      nw2: 0.2 * brake,
      fw2: 0.2 * brake,
      nf1: -0.3 * brake,
      tail1: 0.5 * brake,
    });
    Object.assign(sway, { nw1: -0.55 * brake, fw1: -0.55 * brake });
    return 0.2;
  },
  // Eagle: a spring up and away on two hard beats, rolled on one wing, then a folded stoop with both feet thrown out at the end of it.
  skyReposition: ({ body, b, sway }, part, k) => {
    if (part === 'windup' || part === 'hop') {
      const up = part === 'hop' ? k : 0;
      const beat = Math.cos(up * Math.PI * 4);
      body.pitch = -0.45 * arch(up);
      body.roll = 0.75 * arch(up);
      body.squash = part === 'windup' ? 0.2 : 0;
      Object.assign(b, {
        nw1: 0.25 + beat * 0.95,
        fw1: 0.25 + beat * 0.95,
        nw2: beat * 0.6,
        fw2: beat * 0.6,
        nf1: 0.6 * up,
        nf2: 0.5 * up,
      });
      return 0.5;
    }
    if (part === 'travel') {
      const out = ease((k - 0.45) / 0.35);
      body.pitch = mix(0.75, -0.45, out);
      Object.assign(b, {
        nw1: 0.12 + 0.75 * out,
        fw1: 0.12 + 0.75 * out,
        nw2: 0.3 * out,
        fw2: 0.3 * out,
        nf1: mix(0.5, -1.25, out),
        nf2: -0.35 * out,
        head: 0.35 * out,
      });
      Object.assign(sway, { nw1: 0.8 * (1 - out), fw1: 0.8 * (1 - out), nw2: 0.7 * (1 - out), fw2: 0.7 * (1 - out) });
      return 1;
    }
    const brake = 1 - ease(k);
    body.pitch = -0.4 * brake;
    Object.assign(b, { nw1: 0.8 * brake, fw1: 0.8 * brake, nf1: -0.6 * brake, tail1: 0.45 * brake });
    Object.assign(sway, { nw1: -0.4 * brake, fw1: -0.4 * brake });
    return 0.4 * brake;
  },
  // Bear: the head drawn back over the shoulders with the jaws open, thrown in, and then shaken.
  crushingBite: ({ body, b, sway }, part, k) => {
    if (part === 'windup') {
      const c = ease(k * 1.3);
      body.rear = -0.3 * c;
      body.forward = -0.2 * c;
      Object.assign(b, fore(0.25 * c, 0.2 * c), hind(-0.15 * c, 0.35 * c));
      b.head = -0.42 * c;
      b.chest = -0.12 * c;
      return 1.1 * c;
    }
    if (part === 'travel') {
      body.stretch = 0.1;
      body.pitch = -0.1;
      Object.assign(b, fore(-0.95, -0.25), hind(0.6, 0.3));
      b.head = mix(-0.3, 0.3, ease(k));
      return 1.15;
    }
    const left = 1 - ease(k);
    body.forward = 0.2 * left;
    b.head = 0.34 * left;
    sway.head = Math.sin(k * 26) * 0.3 * left;
    sway.chest = Math.sin(k * 26 - 0.6) * 0.08 * left;
    return 0.16;
  },
  // Bear: scraping the floor with his head down, a rolling gallop, and one paw ripped upward out of it.
  rampage: ({ body, b, sway, stride, t }, part, k) => {
    if (part === 'windup') {
      const c = ease(k * 1.5);
      body.squash = 0.14 * c;
      body.forward = -0.2 * c;
      Object.assign(b, fore(Math.sin(t * 15) * 0.5 * c, 0.4 * c, -0.1 * c, 0.1), hind(-0.3 * c, 0.5 * c));
      b.head = 0.5 * c;
      return 0.4 * c;
    }
    if (part === 'travel') {
      const heave = Math.sin(stride);
      body.up = Math.max(0, Math.sin(stride + 0.6)) * 0.1;
      body.pitch = Math.cos(stride) * 0.09 + 0.05;
      Object.assign(
        b,
        fore(
          heave * 0.95,
          Math.max(0, -Math.cos(stride)) * 0.9,
          Math.sin(stride + 0.45) * 0.95,
          Math.max(0, -Math.cos(stride + 0.45)) * 0.9,
        ),
        hind(
          -heave * 0.8,
          Math.max(0, Math.cos(stride)) * 0.7,
          -Math.sin(stride + 0.45) * 0.8,
          Math.max(0, Math.cos(stride + 0.45)) * 0.7,
        ),
      );
      b.head = 0.5 + heave * 0.06;
      b.chest = 0.06 * heave;
      return 0.35;
    }
    const rise = part === 'strike' ? ease(k / 0.5) : 1 - ease(k);
    body.rear = -0.62 * rise;
    body.forward = 0.2 * rise;
    body.turn = part === 'strike' ? mix(0.3, -0.25, ease(k / 0.5)) : -0.25 * rise;
    Object.assign(
      b,
      fore(part === 'strike' ? mix(0.6, -1.55, ease(k / 0.5)) : -1.55 * rise, -0.2 * rise, -0.3 * rise, 0.4 * rise),
      hind(0.42 * rise, 0.15),
    );
    sway.nf1 = 0.3 * rise;
    b.head = mix(0.5, -0.15, rise) * (part === 'strike' ? 1 : rise);
    return rise;
  },
  // Bear: up to his full height with the paws spread, a roar, and down.
  groundPound: ({ body, b, sway, t }, part, k) => {
    const up = part === 'windup' ? ease(k * 1.35) : part === 'strike' ? 1 - ease(k / 0.24) : 0;
    const hit =
      part === 'strike' ? ease((k - 0.14) / 0.12) * (1 - 0.3 * k) : part === 'recover' ? 0.7 * (1 - ease(k)) : 0;
    body.rear = -0.95 * up;
    body.squash = 0.24 * hit;
    body.forward = 0.2 * hit;
    Object.assign(b, fore(-0.75 * up - 0.32 * hit, -0.35 * up + 0.12 * hit), hind(0.62 * up, 0.12 * up));
    sway.nf1 = 0.4 * up;
    sway.ff1 = -0.4 * up;
    b.head = 0.3 * up + 0.2 * hit + (up > 0.9 ? Math.sin(t * 34) * 0.03 : 0);
    return Math.max(up * 1.1, hit * 0.6);
  },
};

export function actMove(p: Posing, a: MoveAct): number {
  return ACTING[a.move](p, a.part, a.k, a.s);
}
