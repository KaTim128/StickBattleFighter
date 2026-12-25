import type { Bull } from '../../abilities/ink-world';
import { type BisonMotion, bisonLeg, bisonMotion, legPhase } from '../../vfx/bison-motion';
import { type Affine, affine, compose, turn } from '../beast-skeleton';

/** Points are (forward, height, side) in metres, as the animals' are. */
type V3 = readonly [number, number, number];

interface Leg {
  readonly fore: boolean;
  /** Upper leg, shank, hoof. */
  readonly bones: readonly [string, string, string];
  /** Shoulder or hip, knee or hock, fetlock, as modelled. */
  readonly at: readonly [V3, V3, V3];
}
const leg = (fore: boolean, side: 1 | -1): Leg => {
  const k = `${side > 0 ? 'n' : 'f'}${fore ? 'f' : 'h'}`;
  const z = side * (fore ? 0.28 : 0.255);
  return {
    fore,
    bones: [`${k}1`, `${k}2`, `${k}3`],
    at: fore
      ? [
          [0.5, 0.98, z],
          [0.56, 0.52, z * 1.04],
          [0.55, 0.16, z * 1.04],
        ]
      : [
          [-0.88, 0.98, z],
          [-1.05, 0.5, z * 1.02],
          [-0.96, 0.16, z * 1.02],
        ],
  };
};

/** The Ancient Bison's joints as modelled (`scripts/models/bison.mjs` builds the body round them). */
export const BISON_REST = {
  /** The withers' and the rump's own turning point, and where the head hangs from the neck. */
  middle: [-0.25, 1.1, 0] as V3,
  neck: [1.12, 1.04, 0] as V3,
  jaw: [1.2, 0.84, 0] as V3,
  legs: [leg(true, 1), leg(true, -1), leg(false, 1), leg(false, -1)],
  tail: [
    [-1.36, 1.3, 0],
    [-1.56, 1.06, 0],
    [-1.62, 0.74, 0],
  ] as readonly [V3, V3, V3],
};
export const BISON_BONES: readonly string[] = [
  'rump',
  'chest',
  'head',
  'jaw',
  'tail1',
  'tail2',
  ...BISON_REST.legs.flatMap((l) => l.bones),
];

const move = (m: Affine, p: V3): [number, number, number] => [
  m[0]! * p[0] + m[1]! * p[1] + m[2]! * p[2] + m[3]!,
  m[4]! * p[0] + m[5]! * p[1] + m[6]! * p[2] + m[7]!,
  m[8]! * p[0] + m[9]! * p[1] + m[10]! * p[2] + m[11]!,
];

/** Carries the stretch of limb modelled from `a` to `b` onto the line from `p` to `q`, in the upright plane it swings in. */
function align(m: Affine, a: V3, b: V3, p: V3, q: V3): void {
  const from = Math.atan2(b[1] - a[1], b[0] - a[0]);
  const to = Math.atan2(q[1] - p[1], q[0] - p[0]);
  const k = Math.hypot(q[0] - p[0], q[1] - p[1]) / Math.hypot(b[0] - a[0], b[1] - a[1]);
  // Longer or shorter only along itself.
  const [c, s, cf, sf] = [Math.cos(to), Math.sin(to), Math.cos(from), Math.sin(from)];
  m[0] = c * k * cf + s * sf;
  m[1] = c * k * sf - s * cf;
  m[4] = s * k * cf - c * sf;
  m[5] = s * k * sf + c * cf;
  m[2] = m[6] = m[8] = m[9] = 0;
  m[10] = 1;
  m[3] = p[0] - m[0]! * a[0] - m[1]! * a[1];
  m[7] = p[1] - m[4]! * a[0] - m[5]! * a[1];
  m[11] = p[2] - a[2];
}

/** The body's bones for one bison: `pose` fills them from the fight. */
export class BisonRig {
  readonly bones: Readonly<Record<string, Affine>> = Object.fromEntries(BISON_BONES.map((n) => [n, affine()]));
  private readonly local = affine();
  private readonly step = affine();

  pose(b: Bull, t: number): BisonMotion {
    const m = bisonMotion(b, t);
    const { bones, local } = this;
    const { middle, neck, jaw, tail } = BISON_REST;
    const back = m.pawing ? -m.coil * 0.2 : 0;
    // The forehand sinks as the head goes down and rolls over the shoulders in the gallop; the rump sinks as it coils to drive off.
    const rise = -(m.roll + m.tip) / 0.8;
    turn(bones.chest!, middle, m.dip * 0.75 - m.settle * 0.5 + rise, 0, 0);
    bones.chest![3]! += back;
    bones.chest![7]! += m.bob - m.settle * 0.35 - m.dip * 0.1;
    turn(bones.rump!, middle, -m.settle * 0.55 + rise - m.dip * 0.12, 0, 0);
    bones.rump![3]! += back;
    bones.rump![7]! += m.bob - m.settle * 0.8 + m.dip * 0.12;

    turn(local, neck, -0.32 * m.headUp + m.sp * 0.24 + (m.pawing ? m.prep * 0.12 : 0) - m.recoil * 0.9 + m.sway, 0, 0);
    compose(bones.chest!, local, bones.head!);
    const pant = m.running || m.pawing ? 0.09 + 0.07 * Math.sin(t * 9) : 0.02 + 0.02 * Math.sin(t * 2);
    turn(local, jaw, pant + m.recoil * 0.5, 0, 0);
    compose(bones.head!, local, bones.jaw!);

    const flick = Math.sin(t * 6) * 0.12;
    turn(local, tail[0], 0.15 + m.sp * 1.25 + flick * 0.5, flick, 0);
    compose(bones.rump!, local, bones.tail1!);
    turn(local, tail[1], m.sp * 0.35 + Math.sin(t * 6 - 1) * 0.2, flick, 0);
    compose(bones.tail1!, local, bones.tail2!);

    // The side turned to the viewer leads, and its forefoot is the one that scrapes the ground.
    const towardViewer = m.hx - m.hy >= 0 ? 1 : -1;
    for (const l of BISON_REST.legs) this.stride(l, m, b.speed, t, l.at[0][2] * towardViewer > 0);

    // Leaning into a corner, and up in the air over something small.
    for (const bone of Object.values(bones)) {
      for (let c = 0; c < 4; c++) bone[8 + c]! += b.lean * (0.3 * bone[4 + c]! - 0.1 * bone[c]!);
      bone[7]! += m.lift / m.Z;
    }
    return m;
  }

  /** One leg: the hoof goes where the stride puts it, and the knee (forward) or the hock (back) bends to let it. */
  private stride(l: Leg, m: BisonMotion, speed: number, t: number, near: boolean): void {
    const [top, knee, ankle] = l.at;
    const fw = l.fore ? 0.9 : -1;
    const { fx, fz } = bisonLeg(m, speed, t, fw, l.fore, legPhase(l.fore, near), l.fore && near);
    const hip = move(this.bones[l.fore ? 'chest' : 'rump']!, top);
    const foot: V3 = [ankle[0] + (fx - fw) * 0.8, ankle[1] + fz, ankle[2]];
    const upper = Math.hypot(knee[0] - top[0], knee[1] - top[1]);
    const lower = Math.hypot(ankle[0] - knee[0], ankle[1] - knee[1]);
    const [dx, dy] = [foot[0] - hip[0], foot[1] - hip[1]];
    const far = Math.hypot(dx, dy);
    // A leg reaching further than it is long is drawn a little longer rather than leaving its hoof behind.
    const k = Math.max(1, far / (upper + lower - 0.005));
    const cos = ((upper * k) ** 2 + far ** 2 - (lower * k) ** 2) / (2 * upper * k * far);
    const bend = Math.acos(Math.min(1, Math.max(-1, cos))) * (l.fore ? 1 : -1);
    const along = Math.atan2(dy, dx) + bend;
    const joint: V3 = [hip[0] + Math.cos(along) * upper * k, hip[1] + Math.sin(along) * upper * k, knee[2]];
    align(this.bones[l.bones[0]]!, top, knee, hip, joint);
    align(this.bones[l.bones[1]]!, knee, ankle, joint, foot);
    // The hoof tips toe-down as it swings through.
    turn(this.step, ankle, Math.min(1.1, fz * 2), 0, 0);
    this.bones[l.bones[2]]!.set(this.step);
    this.bones[l.bones[2]]![3]! += foot[0] - ankle[0];
    this.bones[l.bones[2]]![7]! += foot[1] - ankle[1];
  }
}
