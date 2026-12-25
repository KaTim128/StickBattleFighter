import type { BeastBody, BoneName, V3 } from '../data/presentation/beast-bodies';
import type { BeastPose } from './beast-pose';

/** Where every bone of an animal has carried its flesh. Points are (forward, height, side) in metres. */

/** Three rows of a turn and a shift: `out[r] = m[r*4] * fw + m[r*4+1] * z + m[r*4+2] * side + m[r*4+3]`. */
export type Affine = Float64Array;

export const affine = (): Affine => Float64Array.of(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0);

/** `out = a then b` applied to points as a(b(p)); `out` must not be `a` or `b`. */
export function compose(a: Affine, b: Affine, out: Affine): void {
  for (let r = 0; r < 3; r++) {
    const o = r * 4;
    for (let c = 0; c < 4; c++)
      out[o + c] = a[o]! * b[c]! + a[o + 1]! * b[4 + c]! + a[o + 2]! * b[8 + c]! + (c === 3 ? a[o + 3]! : 0);
  }
}

/** Turned about a point: `pitch` tips the nose down, `yaw` swings it to its leading side, `roll` lifts that side. */
export function turn(m: Affine, at: V3, pitch: number, yaw: number, roll: number): void {
  const [cp, sp, cy, sy, cr, sr] = [
    Math.cos(pitch),
    Math.sin(pitch),
    Math.cos(yaw),
    Math.sin(yaw),
    Math.cos(roll),
    Math.sin(roll),
  ];
  // Rows of yaw * pitch * roll.
  m[0] = cy * cp;
  m[1] = cy * sp * cr + sy * sr;
  m[2] = cy * sp * sr - sy * cr;
  m[4] = -sp;
  m[5] = cp * cr;
  m[6] = cp * sr;
  m[8] = sy * cp;
  m[9] = sy * sp * cr - cy * sr;
  m[10] = sy * sp * sr + cy * cr;
  for (let r = 0; r < 3; r++) {
    const o = r * 4;
    m[o + 3] = at[r]! - (m[o]! * at[0] + m[o + 1]! * at[1] + m[o + 2]! * at[2]);
  }
}

export class Skeleton {
  readonly bones: Readonly<Record<string, Affine>>;
  private readonly body: BeastBody;
  private readonly local = affine();
  private readonly step = affine();
  private readonly whole = affine();

  constructor(body: BeastBody) {
    this.body = body;
    this.bones = Object.fromEntries(body.bones.map((b) => [b.name, affine()]));
  }

  /** `wide` and `tall`: narrower and taller while it is still part man (1, 1 full grown). */
  bend(pose: BeastPose, wide = 1, tall = 1): void {
    const { body, local, step, whole } = this;
    const c = pose.body;
    // Its own weight first (stretched along the spine, sunk onto its feet), then tipped, rolled, reared and turned about.
    whole.fill(0);
    whole[0] = (1 + c.stretch) * wide;
    whole[5] = (1 - c.squash) * tall;
    whole[10] = (1 + c.squash * 0.3) * wide;
    const middle: V3 = [body.centre[0] * wide, body.centre[1] * tall, 0];
    turn(local, middle, c.pitch, 0, c.roll);
    compose(local, whole, step);
    turn(local, [body.rearOn[0] * wide, body.rearOn[1], 0], c.rear, 0, 0);
    compose(local, step, whole);
    turn(local, [0, 0, 0], 0, c.turn, 0);
    compose(local, whole, step);
    whole.set(step);
    whole[3]! += c.forward;
    whole[7]! += c.up;
    for (const b of body.bones) {
      const angle = pose.bones[b.name] ?? 0;
      const sway = pose.sway[b.name] ?? 0;
      const mirror = b.pivot[2] < 0 ? -1 : 1;
      if (b.wing) turn(local, b.pivot, 0, sway * mirror, angle * mirror);
      else turn(local, b.pivot, angle, sway, 0);
      compose(b.parent ? this.bones[b.parent]! : whole, local, this.bones[b.name]!);
    }
  }

  at(bone: BoneName, p: V3): V3 {
    const m = this.bones[bone]!;
    return [
      m[0]! * p[0] + m[1]! * p[1] + m[2]! * p[2] + m[3]!,
      m[4]! * p[0] + m[5]! * p[1] + m[6]! * p[2] + m[7]!,
      m[8]! * p[0] + m[9]! * p[1] + m[10]! * p[2] + m[11]!,
    ];
  }
}
