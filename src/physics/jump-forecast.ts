/**
 * Where a jump will land (parkour readability, owner 10/12/2026). Pure: it replays the hop's own rules (gravity, and the first
 * surface under the feet while falling) with the horizontal speed held, so the marker, the trajectory dots and the body pose all
 * agree with what the engine will do if the player keeps going.
 */
export interface JumpStart {
  readonly x: number;
  readonly y: number;
  readonly heightM: number;
  readonly verticalSpeedMps: number;
}

export interface JumpForecast {
  /** Where the feet will touch down. */
  readonly x: number;
  readonly y: number;
  /** What they land on, metres above the floor (0 = the floor itself). */
  readonly floorM: number;
  /** Seconds until touchdown. */
  readonly timeS: number;
  /** The arc: a point every `FORECAST_DOT_S`, with its height, ending at the touchdown. */
  readonly path: readonly { x: number; y: number; z: number }[];
}

const STEP_S = 1 / 40;
const MAX_S = 3;
/** Seconds between the dots drawn along the arc. */
export const FORECAST_DOT_S = 0.08;

/** `supportAt(x, y, heightM)`: the top of the highest surface under that point not above `heightM` (0 = the floor). */
export function forecastLanding(
  from: JumpStart,
  velocity: { readonly x: number; readonly y: number },
  gravityMps2: number,
  supportAt: (x: number, y: number, heightM: number) => number,
): JumpForecast | null {
  let { x, y, heightM, verticalSpeedMps } = from;
  const path: { x: number; y: number; z: number }[] = [{ x, y, z: heightM }];
  let sinceDot = 0;
  for (let t = 0; t < MAX_S; t += STEP_S) {
    const lastH = heightM;
    verticalSpeedMps -= gravityMps2 * STEP_S;
    heightM += verticalSpeedMps * STEP_S;
    x += velocity.x * STEP_S;
    y += velocity.y * STEP_S;
    sinceDot += STEP_S;
    if (verticalSpeedMps < 0) {
      const floorM = supportAt(x, y, lastH);
      if (heightM <= floorM) {
        path.push({ x, y, z: floorM });
        return { x, y, floorM, timeS: t + STEP_S, path };
      }
    }
    if (sinceDot >= FORECAST_DOT_S) {
      sinceDot = 0;
      path.push({ x, y, z: heightM });
    }
  }
  return null;
}
