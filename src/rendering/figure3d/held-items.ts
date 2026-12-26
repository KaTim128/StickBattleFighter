import type { Point } from '../../animation/skeleton';
import type { HammerArm } from '../hydraulic-arms';
import type { PropMesh } from './figure-mesh';
import type { PropRack } from './prop-rack';

/**
 * Where the pieces of each held item lie (their models: `scripts/models/props.mjs`). Every item is laid on the line its flat drawing has, so grips, swings
 * and reach are the same either way.
 */

/** Held things are rolled a little toward the viewer, so their upper side shows and they are seen to be solid. */
export const HELD_ROLL_RAD = 0.36;

export const angleOf = (from: Point, to: Point): number => Math.atan2(to.y - from.y, to.x - from.x);
const beyond = (p: Point, a: number, m: number): Point => ({ x: p.x + Math.cos(a) * m, y: p.y + Math.sin(a) * m });
const apart = (a: Point, b: Point): number => Math.hypot(b.x - a.x, b.y - a.y);

/**
 * The angle a hilt makes when a fist is closed round it (owner, 25/12/2026: "make sure that all stickmen who are holding a weapon are holding it
 * correctly"): it crosses the palm, so it stands up from the forearm by `crossRad` instead of running along it like a longer arm. As the arm reaches
 * out for a cut or a thrust the wrist lets it through, down to a third of that. A hanging arm keeps it crossed, the point ahead.
 */
export function gripAngle(shoulder: Point, elbow: Point, hand: Point, crossRad: number): number {
  const arm = apart(shoulder, elbow) + apart(elbow, hand) || 1;
  const straight = Math.min(1, Math.max(0, (apart(shoulder, hand) / arm - 0.8) / 0.18));
  const ahead = Math.min(1, Math.max(0, (hand.x - shoulder.x) / arm));
  const fore = angleOf(elbow, hand);
  return fore - crossRad * wristTurn(fore) * (1 - 0.67 * straight * ahead);
}

/** How far the wrist turns a hilt by the forearm's own angle (radians; 0 = straight ahead, negative = upward). */
const WRIST_TURNS = [
  [-Math.PI, 1],
  [-2.5, 0.9],
  [-1.95, 0],
  [-1.4, -0.55],
  [-0.8, 0.35],
  [0, 1],
  [Math.PI, 1],
] as const;

/**
 * Up from a level or a hanging arm, but forward, out over the guard, from an upright one, so a raised blade never lies back across the face. Pulled right
 * back over the shoulder it is cocked again.
 */
function wristTurn(fore: number): number {
  for (let i = 1; i < WRIST_TURNS.length; i++) {
    const [a, from] = WRIST_TURNS[i - 1]!;
    const [b, to] = WRIST_TURNS[i]!;
    if (fore <= b) return from + ((to - from) * (fore - a)) / (b - a);
  }
  return 1;
}

/** How far each hilt stands up from the forearm in a bent arm. */
export const GRIP_CROSS_RAD = { sickle: 1.25, wand: 0.8, blade: 1.05, club: 1.1, boomerang: 0.9 } as const;

/** A one-piece item at a point, along an angle. */
export const layAt = (mesh: PropMesh, at: Point, angle: number, size = 1, roll = HELD_ROLL_RAD): PropMesh =>
  mesh.lay({ x: at.x, y: at.y, angle, long: size, wide: size, roll });

const KATANA_BLADE_M = 0.95;
/** The guard stands this far past the lead hand. */
const KATANA_GUARD_M = 0.05;

/** The katana out of its scabbard: the hilt runs from `pommel` through the lead hand, the blade `lengthM` on from there along `angle`. */
export function layKatana(mesh: PropMesh, pommel: Point, front: Point, angle: number, lengthM: number): void {
  const guard = beyond(front, angle, KATANA_GUARD_M);
  const roll = HELD_ROLL_RAD;
  mesh
    .lay({ ...pommel, angle: angleOf(pommel, guard), long: apart(pommel, guard), roll })
    .lay({ ...front, angle, long: lengthM / KATANA_BLADE_M, roll }, 1)
    .lay({ ...guard, angle, roll, yaw: 0.35 }, 2);
}

/** The katana in its scabbard with `pullM` of blade showing: `mouth` is the scabbard's mouth and `out` the angle of the hilt leaving it. */
export function laySheathed(mesh: PropMesh, mouth: Point, out: number, pullM: number, hiltM: number): void {
  const guard = beyond(mouth, out, pullM);
  const angle = out + Math.PI;
  const roll = -HELD_ROLL_RAD;
  mesh
    .lay({ ...beyond(guard, out, hiltM), angle, long: hiltM, roll })
    .lay({ ...guard, angle, long: Math.max(0.001, pullM / KATANA_BLADE_M), wide: pullM > 0.002 ? 1 : 0.001, roll }, 1)
    .lay({ ...guard, angle, roll, yaw: 0.35 }, 2);
}

/** The great brush, or the spear it grows into (`form` 0..1), held by both hands. Gives the tip. */
export function layBrush(rack: PropRack, rear: Point, front: Point, t: number, form: number): Point | null {
  const mesh = rack.take(form > 0.02 ? 'ink-spear' : 'brush');
  if (!mesh) return null;
  const angle = angleOf(rear, front);
  const butt = beyond(rear, angle, -0.5);
  const socket = beyond(front, angle, 0.62 + 0.85 * form);
  mesh.lay({ ...butt, angle, long: apart(butt, socket), roll: HELD_ROLL_RAD });
  if (form > 0.02) {
    const k = (0.3 + 0.35 * form) / 0.65;
    mesh.lay({ ...socket, angle, long: k, wide: 0.7 + 0.3 * form, roll: HELD_ROLL_RAD + Math.sin(t * 2) * 0.08 }, 1);
    return beyond(socket, angle, 0.65 * k);
  }
  const sway = angle + Math.sin(t * 5.2) * 0.05;
  mesh.lay({ ...socket, angle: sway, roll: HELD_ROLL_RAD }, 1);
  return beyond(socket, sway, 0.62);
}

/** Necro's staff from its foot along `angle`; the skull on top stays upright, facing the way he does and turned to the viewer. */
export function layStaff(mesh: PropMesh, foot: Point, angle: number): void {
  mesh.lay({ ...foot, angle, roll: HELD_ROLL_RAD });
}

/** The crescent of a chained sickle with its base ring at `base`; its own short handle shows only when it is on the chain. */
export function layKama(mesh: PropMesh, base: Point, angle: number, size: number, handle: boolean): void {
  layAt(mesh, base, angle, size);
  const shown = handle ? size : 0.0001;
  mesh.lay({ ...base, angle, long: shown, wide: shown, roll: HELD_ROLL_RAD }, 1);
}

/** How far past the leading hand the greatsword's guard stands, and how long its blade is. */
const GREATSWORD_GUARD_M = 0.07;
const GREATSWORD_BLADE_M = 1.58;

/** The celestial's greatsword in both hands, pointing along `angle`, `form` (0..1) of its blade grown. Gives the tip. */
export function layGreatsword(mesh: PropMesh, front: Point, angle: number, form: number): Point {
  const guard = beyond(front, angle, GREATSWORD_GUARD_M);
  const k = Math.max(0.001, form);
  mesh.lay({ ...guard, angle, long: k, roll: HELD_ROLL_RAD }).lay({ ...front, angle, roll: HELD_ROLL_RAD }, 1);
  return beyond(guard, angle, GREATSWORD_BLADE_M * k);
}

/** The Monkey King's staff: how far it stands out past his leading hand, and behind it. */
export const STAFF_AHEAD_M = 1.18;
const STAFF_BEHIND_M = 0.86;

/** It lies along `angle` through the leading hand; `reach` and `girth` are how many times its own length ahead and thickness it has grown to. Gives both ends. */
export function layMonkeyStaff(
  mesh: PropMesh,
  hand: Point,
  angle: number,
  { reach, girth, form }: { readonly reach: number; readonly girth: number; readonly form: number },
): { readonly tip: Point; readonly butt: Point } {
  const k = Math.max(0.02, form);
  const tip = beyond(hand, angle, STAFF_AHEAD_M * reach * k);
  const butt = beyond(hand, angle, -STAFF_BEHIND_M * k);
  const roll = HELD_ROLL_RAD;
  const end = Math.min(1, k * 2) * (0.6 + 0.4 * girth);
  mesh
    .lay({ ...butt, angle, long: apart(butt, tip), wide: girth, roll })
    .lay({ ...tip, angle: angle + Math.PI, long: end, wide: girth, roll }, 1)
    .lay({ ...butt, angle, long: Math.min(1, k * 2), wide: girth, roll }, 2);
  return { tip, butt };
}

/** One of the Guardian's tower shields: strapped along the forearm, always upright, its face to the front (`turn` radians toward the viewer). */
export function layTowerShield(mesh: PropMesh, elbow: Point, hand: Point, turn: number): Point {
  const at = { x: hand.x + (hand.x - elbow.x) * 0.12, y: hand.y + 0.05 };
  // It leans a little with the arm behind it.
  mesh.lay({ ...at, angle: Math.max(-0.4, Math.min(0.4, (hand.x - elbow.x) * 0.5 - 0.12)), yaw: turn });
  return at;
}

/** Mimic's walking stick between the hand's end and its foot. */
export function layCane(mesh: PropMesh, top: Point, foot: Point): void {
  const angle = angleOf(foot, top);
  mesh.lay({ ...foot, angle, long: apart(foot, top), roll: 0.3 }).lay({ ...top, angle, roll: 0.3 }, 1);
}

/** One of Siege Protocol's arms at charge `k`: the barrel grows and its plates swing out. Gives the muzzle. */
export function layCannon(mesh: PropMesh, elbow: Point, hand: Point, k: number): Point {
  const angle = angleOf(elbow, hand);
  const base = beyond(elbow, angle, 0.04);
  const tip = beyond(hand, angle, 0.35 + 0.7 * k);
  const roll = HELD_ROLL_RAD;
  mesh
    .lay({ ...base, angle, long: apart(base, tip), roll })
    .lay({ ...base, angle, roll, yaw: 0.2 }, 1)
    .lay({ ...tip, angle, roll, yaw: 0.35 }, 2);
  for (let i = 0; i < 3; i++) {
    const at = beyond(elbow, angle, 0.25 + i * 0.3);
    const out = 0.08 + 0.3 * Math.min(1, Math.max(0, k * 1.4 - i * 0.18));
    for (const side of [-1, 1]) {
      const swing = angle + side * Math.atan2(out, 0.1);
      mesh.lay({ ...at, angle: swing, long: Math.hypot(out, 0.1), roll }, 3 + i * 2 + (side > 0 ? 1 : 0));
    }
  }
  return tip;
}

/** One of Overdrive Protocol's hammer arms: `rear` (its turret, boom and elbow) comes out from behind the backpack, `front` reaches over the shoulder. */
export function layHammerArm(rear: PropMesh, front: PropMesh, a: HammerArm, size: number): void {
  const roll = HELD_ROLL_RAD;
  const boom = angleOf(a.root, a.elbow);
  const fore = angleOf(a.elbow, a.fist);
  rear
    .lay({ ...a.root, angle: boom, long: apart(a.root, a.elbow), wide: size, roll })
    .lay({ ...a.elbow, angle: fore, long: size, wide: size }, 1)
    .lay({ ...a.root, angle: boom, long: size, wide: size, roll }, 5);
  front
    .lay({ ...a.elbow, angle: fore, long: size, wide: size, roll }, 2)
    .lay({ ...a.elbow, angle: fore, long: apart(a.elbow, a.fist), wide: size, roll }, 3)
    .lay({ ...a.fist, angle: a.angle, long: size, wide: size, roll, yaw: 0.3 }, 4);
}

/** One of the Repulsion Blaster's arms. Gives the emitter. */
export function layRepulsor(mesh: PropMesh, elbow: Point, hand: Point, k: number): Point {
  const angle = angleOf(elbow, hand);
  const base = beyond(elbow, angle, 0.12);
  const tip = beyond(hand, angle, 0.2 * k);
  const roll = HELD_ROLL_RAD;
  mesh
    .lay({ ...base, angle, long: apart(base, tip), roll })
    .lay({ ...base, angle, roll, yaw: 0.2 }, 1)
    .lay({ ...tip, angle, roll, yaw: 0.4 }, 2);
  return tip;
}

/** A gun modelled in its own measure `S`, with the point (`along`, `down`) of it in the hand. */
export function layGun(
  mesh: PropMesh,
  grip: Point,
  angle: number,
  S: number,
  along: number,
  down: number,
  alpha: number,
): void {
  const [ux, uy] = [Math.cos(angle), Math.sin(angle)];
  mesh.alpha = alpha;
  layAt(mesh, { x: grip.x - (ux * along - uy * down) * S, y: grip.y - (uy * along + ux * down) * S }, angle, S, 0.3);
}
