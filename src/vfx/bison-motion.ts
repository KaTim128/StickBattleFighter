import type { Bull } from '../abilities/ink-world';

/** How Kahrok's Ancient Bison moves, read off the fight each frame: shared by its solid body and its flat drawing. */
export const clamp01 = (k: number): number => Math.max(0, Math.min(1, k));
const ease = (k: number): number => k * k * (3 - 2 * k);

export type BisonMotion = ReturnType<typeof bisonMotion>;

export function bisonMotion(b: Bull, t: number) {
  const spec = b.spec;
  const Z = spec.scale ?? 1;
  const hx = Math.cos(b.heading);
  const hy = Math.sin(b.heading);
  // It fades into view at the floor's edge and runs in; it is never drawn coming up through the floor.
  const fade = b.phase === 'fade' ? clamp01(b.phaseS / 0.8) : 0;
  const alpha = b.shown * (1 - fade);
  const pawing = b.phase === 'paw';
  const running = b.phase === 'charge' || b.phase === 'slow' || b.phase === 'form' || b.phase === 'turn';
  const sp = running ? clamp01(b.speed / spec.speedMps) : 0;
  const prep = pawing ? clamp01(b.phaseS / spec.pawS) : b.phase === 'turn' ? 0.2 : running ? 1 : 0; // head up as it walks round
  // Coil: in the last third of the paw it sinks back onto its haunches, ready to drive off.
  const coil = pawing ? ease(clamp01((prep - 0.62) / 0.38)) : 0;
  // Head and front end go down as it prepares; after a heavy blow in the charge (speed dipping) the head tosses up.
  const recoil =
    running && b.phase !== 'turn' && sp < 0.8 && b.ageS > spec.formS + spec.pawS + 1 ? (0.8 - sp) * 1.2 : 0;
  const stride = running ? b.gait * 0.9 : 0;
  // Over something small: the whole animal arcs up and down, nose first up then down, with its legs gathered under it.
  const air = spec.leap && b.leapM > 0 ? clamp01(1 - b.leapM / b.leapSpanM) : 0;
  const tuck = Math.sin(air * Math.PI);
  const lift = tuck * (spec.leap?.heightM ?? 0);
  const tip = Math.sin(air * Math.PI * 2) * 0.22;
  const bob = running ? Math.sin(stride * 2) * 0.07 * sp : pawing ? Math.sin(t * 5) * 0.02 : Math.sin(t * 2) * 0.015;
  const roll = running ? Math.sin(stride * 2 + 0.6) * 0.06 * sp : 0; // the hump rolls over the shoulders
  const dip = ease(clamp01(prep * 2)) * 0.22 * (1 - coil * 0.8); // front end drops as the head lowers
  const settle = coil * 0.2; // sinks onto the haunches
  const sway = running ? Math.sin(stride * 2 + 0.3) * 0.05 : pawing ? Math.sin(t * 7) * 0.03 : 0;
  /** 1 with its head up, 0 once it is lowered to charge. */
  const headUp = 1 - ease(clamp01(prep * 1.4));
  return {
    Z,
    hx,
    hy,
    alpha,
    pawing,
    running,
    sp,
    prep,
    coil,
    recoil,
    stride,
    tuck,
    lift,
    tip,
    bob,
    roll,
    dip,
    settle,
    sway,
    headUp,
  };
}

/** Where a leg is in the stride beside the others; `near`: on the side turned to the viewer, which leads. */
export const legPhase = (front: boolean, near: boolean): number => (front ? 0 : Math.PI * 0.7) + (near ? 0 : 0.35);

/**
 * One leg this frame: its hoof (`fx` forward of the body's middle, `fz` off the floor) and its knee or hock, from a hip `fw` forward. `paws`: the foreleg that
 * scrapes the ground.
 */
export function bisonLeg(
  m: BisonMotion,
  speed: number,
  t: number,
  fw: number,
  front: boolean,
  offs: number,
  paws: boolean,
): { hipZ: number; fx: number; fz: number; kneeFw: number; kneeZ: number } {
  const { pawing, running, stride, sp, tuck } = m;
  const hipZ = front ? 1.05 : 1.0;
  let fx = fw;
  let fz = 0;
  let kneeFw = fw + (front ? 0.06 : -0.1);
  let kneeZ = hipZ * 0.5;
  if (pawing && front) {
    if (paws) {
      // One front hoof dragged back across the ground, again and again; the other knee is bent under the weight.
      const s = (t * 2.6) % 1;
      const back = s < 0.5 ? -0.6 * (s / 0.5) : -0.6 * (1 - (s - 0.5) / 0.5);
      fx = fw + 0.35 + back;
      fz = s < 0.5 ? 0.02 : 0.32 * Math.sin(((s - 0.5) / 0.5) * Math.PI);
      kneeFw = fw + 0.35;
      kneeZ = 0.62;
    } else {
      kneeFw = fw + 0.28;
      kneeZ = 0.5;
      fx = fw + 0.1;
    }
  } else if (running && speed > 0.6) {
    const c = ((((stride + offs) / (Math.PI * 2)) % 1) + 1) % 1;
    const reach = c < 0.55 ? 0.5 - (c / 0.55) * 1.0 : -0.5 + ease((c - 0.55) / 0.45) * 1.0;
    fx = fw + reach * (0.5 + 0.5 * sp);
    fz = c < 0.55 ? 0 : Math.sin(((c - 0.55) / 0.45) * Math.PI) * 0.42 * sp;
    kneeFw = (fw + fx) / 2 + (front ? 0.14 : -0.16);
    kneeZ = hipZ * 0.5 + fz * 0.5;
  }
  if (tuck > 0) {
    // In the air the forelegs fold under the chest and the hind legs trail, then reach down again to land.
    fx += ((front ? fw + 0.45 : fw - 0.45) - fx) * tuck;
    fz += (0.55 - fz) * tuck;
    kneeFw += ((front ? fw + 0.5 : fw - 0.12) - kneeFw) * tuck;
    kneeZ += ((front ? 0.72 : 0.68) - kneeZ) * tuck;
  }
  return { hipZ, fx, fz, kneeFw, kneeZ };
}
