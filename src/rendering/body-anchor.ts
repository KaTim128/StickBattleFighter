/**
 * Where a point `h` metres up a fighter's body is when the body is tilted about its feet (a knockdown): a sideways screen shift, a height
 * over the floor and the tilt itself. Things bolted to the body (Geargrind's wire plug and back launcher) use it so they fall with him.
 */
export interface BodyTilt {
  readonly facing: 1 | -1;
  readonly tilt: number;
  readonly hop: { readonly heightM: number };
}

export function tiltedPoint(f: BodyTilt, h: number): { neckDx: number; neckZ: number; rot: number } {
  const rot = -f.facing * f.tilt;
  return { neckDx: h * Math.sin(rot), neckZ: f.hop.heightM + h * Math.cos(rot), rot };
}
