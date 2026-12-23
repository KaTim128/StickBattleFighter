/**
 * The rest of the Chain Cage's venue (owner, 23/12/2026: no empty space anywhere around the arena). The two far walls, the floor and the upper floors
 * carry on far past what the camera frames, so whatever the screen's shape it is filled: roof girders, ducts, barred windows, a high catwalk, lamps,
 * chains, and a floor of stores and drums behind the outer crowd. Scenery only; drawn once.
 */
import type { Graphics } from 'pixi.js';
import { BOSS_ROOM, CAGE_MARGIN_M, CATWALK, GALLERY_EDGE_M, GALLERY_Z_M, REACH_M, scatter } from './cage-crowd';
import { chain, type P3, quad, seg } from './cage-draw';
import { iso } from './projection';

/** How high the far walls go: past the top of any screen. */
const ROOF_M = 46;
/** Brickwork up to here; poured concrete above. */
const BRICK_TOP_M = 6.6;

/** A point `u` along the upper-right (side 0) or upper-left (side 1) far wall, `out` metres into the hall. */
const on = (side: number, u: number, z: number, out = 0): P3 =>
  side === 0 ? [u, out - CAGE_MARGIN_M, z] : [out - CAGE_MARGIN_M, u, z];

const lamp = (g: Graphics, at: P3, radius: number, alpha: number): void => {
  const p = iso(...at);
  g.circle(p.x, p.y, radius).fill({ color: 0xffb45e, alpha: alpha * 0.6 });
  g.circle(p.x, p.y, radius * 0.55).fill({ color: 0xffb45e, alpha });
  g.circle(p.x, p.y, 0.13).fill({ color: 0xffd9a0, alpha: 0.95 });
};

/** The floor and both far walls, floor to roof. */
export function drawHall(g: Graphics, size: number): void {
  const o = CAGE_MARGIN_M;
  const far = size + o + REACH_M;
  g.poly(
    quad([
      [-o, -o, 0],
      [far, -o, 0],
      [far, far, 0],
      [-o, far, 0],
    ]),
  ).fill(0x1d1b1e);
  for (const side of [0, 1]) {
    g.poly(quad([on(side, -o, 0), on(side, far, 0), on(side, far, ROOF_M), on(side, -o, ROOF_M)])).fill(
      side === 0 ? 0x29252b : 0x201d23,
    );
    for (let z = 0.6; z < BRICK_TOP_M; z += 0.6) seg(g, on(side, -o, z), on(side, far, z), 0.025, 0x151317, 0.8);
    let n = side * 40;
    for (let z = 0; z < BRICK_TOP_M - 0.6; z += 0.6)
      for (let u = -o + (Math.round(z / 0.6) % 2) * 0.7; u < far; u += 1.4) {
        n++;
        seg(g, on(side, u, z), on(side, u, z + 0.6), 0.025, 0x151317, 0.8);
        // A few patched and stained blocks.
        if (scatter(n) > 0.9)
          g.poly(quad([on(side, u, z), on(side, u + 1.2, z), on(side, u + 1.2, z + 0.55), on(side, u, z + 0.55)])).fill(
            { color: scatter(n + 1) > 0.5 ? 0x3a2a24 : 0x131216, alpha: 0.5 },
          );
      }
    // Poured concrete above: big panels, stains and tie holes.
    for (let z = BRICK_TOP_M + 2.6; z < ROOF_M; z += 2.6)
      seg(g, on(side, -o, z), on(side, far, z), 0.05, 0x141216, 0.8);
    for (let u = -o; u < far; u += 3.3) {
      seg(g, on(side, u, BRICK_TOP_M), on(side, u, ROOF_M), 0.05, 0x141216, 0.7);
      for (let z = BRICK_TOP_M + 0.6; z < 24; z += 2.6) {
        const hole = iso(...on(side, u + 0.4, z));
        g.circle(hole.x, hole.y, 0.06).fill(0x121014);
        n++;
        if (scatter(n) > 0.72)
          g.poly(
            quad([on(side, u + 0.7, z), on(side, u + 1.1, z), on(side, u + 1, z - 1.7), on(side, u + 0.85, z - 1.3)]),
          ).fill({ color: scatter(n + 2) > 0.6 ? 0x3b2a20 : 0x121014, alpha: 0.45 });
      }
    }
    // Pipes under the roof beam, and the big air ducts high up.
    for (const [z, colour, width] of [
      [5.75, 0x6a4f3e, 0.17],
      [5.4, 0x45555a, 0.17],
      [11.2, 0x4b4d54, 0.75],
      [12.4, 0x5a4535, 0.3],
    ] as const) {
      seg(g, on(side, -o, z, 0.05), on(side, far, z, 0.05), width, colour);
      if (width > 0.5)
        for (let u = 0; u < far; u += 2.2)
          seg(g, on(side, u, z - 0.36, 0.06), on(side, u, z + 0.36, 0.06), 0.09, 0x33353b);
    }
    // Barred windows onto other dim rooms, high up.
    for (let u = 1.2; u < far - 3; u += 6.9)
      for (const z of [13.6, 20]) {
        g.poly(quad([on(side, u, z), on(side, u + 2.4, z), on(side, u + 2.4, z + 1.7), on(side, u, z + 1.7)])).fill(
          0x100d10,
        );
        g.poly(quad([on(side, u, z), on(side, u + 2.4, z), on(side, u + 2.4, z + 0.8), on(side, u, z + 0.8)])).fill({
          color: scatter(u * 3 + z + side) > 0.5 ? 0xc77a32 : 0x8c3326,
          alpha: 0.2,
        });
        for (let b = 0; b <= 2.4; b += 0.6)
          seg(g, on(side, u + b, z, 0.04), on(side, u + b, z + 1.7, 0.04), 0.07, 0x494b52);
      }
    for (let u = 1.6; u < far; u += 4.6) {
      // Lamps under the upper floor and along the top, each with its pool of light on the wall.
      for (const z of [2.25, 5]) lamp(g, on(side, u, z, 0.05), 0.75, 0.1);
      lamp(g, on(side, u + 2.3, 10, 0.3), 1.3, 0.07);
      seg(g, on(side, u + 2.3, 10.2, 0.3), on(side, u + 2.3, 11, 0.05), 0.07, 0x55575e);
    }
    // Riveted steel columns holding the roof up.
    for (let u = -0.6; u <= far; u += (size + 1.2) / 4) {
      seg(g, on(side, u, 0, 0.1), on(side, u, ROOF_M, 0.1), 0.34, 0x3a3c43);
      seg(g, on(side, u + 0.11, 0, 0.1), on(side, u + 0.11, ROOF_M, 0.1), 0.06, 0x585b63);
      for (let z = 0.4; z < 18; z += 0.8) {
        const rivet = iso(...on(side, u - 0.07, z, 0.1));
        g.circle(rivet.x, rivet.y, 0.045).fill(0x8a8d95);
      }
    }
    // Girders across the wall, cross-braced.
    for (const z of [BRICK_TOP_M, 16.8, 23.5]) {
      seg(g, on(side, -o, z, 0.1), on(side, far, z, 0.1), 0.3, 0x3a3c43);
      if (z > BRICK_TOP_M)
        for (let u = -o; u < far; u += 1.6)
          seg(g, on(side, u, z, 0.1), on(side, u + 0.8, z + 0.7, 0.1), 0.06, 0x45474e);
    }
    // Long chains hanging from above, between the lamps.
    for (let u = 3.4; u < far; u += 7.7) {
      const [x, y, z] = on(side, u, 16.8, 0.35);
      chain(g, x, y, z, 2.4 + scatter(u + side) * 2.6);
    }
    // It gets darker the higher you look.
    for (const z of [9.5, 14, 19, 25])
      g.poly(quad([on(side, -o, z, 0.4), on(side, far, z, 0.4), on(side, far, ROOF_M), on(side, -o, ROOF_M)])).fill({
        color: 0x07060a,
        alpha: 0.2,
      });
  }
}

/** A deck along a far wall with its front edge, braced off the wall. */
function deck(g: Graphics, side: number, from: number, to: number, z: number, depth: number): void {
  for (let u = from + 0.4; u < to; u += 3.1)
    seg(g, on(side, u, z - 1), on(side, u, z - 0.2, depth - 0.1), 0.13, 0x45474e);
  g.poly(quad([on(side, from, z), on(side, to, z), on(side, to, z, depth), on(side, from, z, depth)])).fill(
    side === 0 ? 0x3b3a40 : 0x333238,
  );
  g.poly(
    quad([
      on(side, from, z, depth),
      on(side, to, z, depth),
      on(side, to, z - 0.3, depth),
      on(side, from, z - 0.3, depth),
    ]),
  ).fill(side === 0 ? 0x57545a : 0x48464c);
}

function rail(g: Graphics, side: number, from: number, to: number, z: number, depth: number): void {
  for (let u = from; u <= to; u += 1.05) seg(g, on(side, u, z, depth), on(side, u, z + 0.85, depth), 0.06, 0x777b83);
  seg(g, on(side, from, z + 0.85, depth), on(side, to, z + 0.85, depth), 0.11, 0x9a9da5);
  seg(g, on(side, from, z + 0.42, depth), on(side, to, z + 0.42, depth), 0.04, 0x777b83);
}

/** How far the upper floor's edge stands out from the wall. */
const GALLERY_DEPTH_M = CAGE_MARGIN_M - GALLERY_EDGE_M;

/** The upper floor's deck along both far walls (the upper-right one breaks for the boss room), and the high catwalk. */
export function drawDecks(g: Graphics, size: number): void {
  const far = size + CAGE_MARGIN_M + REACH_M;
  deck(g, 0, -CAGE_MARGIN_M, BOSS_ROOM.fromM, GALLERY_Z_M, GALLERY_DEPTH_M);
  deck(g, 0, BOSS_ROOM.toM + 0.4, far, GALLERY_Z_M, GALLERY_DEPTH_M);
  deck(g, 1, -CAGE_MARGIN_M, far, GALLERY_Z_M, GALLERY_DEPTH_M);
  for (const side of [0, 1]) deck(g, side, -CAGE_MARGIN_M, far, CATWALK.z, CATWALK.depthM);
}

/** The rails in front of the people on them. */
export function drawRails(g: Graphics, size: number): void {
  const far = size + CAGE_MARGIN_M + REACH_M;
  // The two upper-floor rails meet at the corner.
  const corner = GALLERY_DEPTH_M - CAGE_MARGIN_M;
  rail(g, 0, corner, BOSS_ROOM.fromM, GALLERY_Z_M, GALLERY_DEPTH_M);
  rail(g, 0, BOSS_ROOM.toM + 0.4, far, GALLERY_Z_M, GALLERY_DEPTH_M);
  rail(g, 1, corner, far, GALLERY_Z_M, GALLERY_DEPTH_M);
  for (const side of [0, 1]) rail(g, side, CATWALK.depthM - CAGE_MARGIN_M, far, CATWALK.z, CATWALK.depthM);
}

/** A stacked crate or an oil drum standing on the floor. */
function stores(g: Graphics, x: number, y: number, seed: number): void {
  if (scatter(seed) > 0.5) {
    const s = 0.9 + scatter(seed + 1) * 0.5;
    g.poly(
      quad([
        [x, y + s, 0],
        [x + s, y + s, 0],
        [x + s, y + s, s],
        [x, y + s, s],
      ]),
    ).fill(0x4a3a28);
    g.poly(
      quad([
        [x + s, y, 0],
        [x + s, y + s, 0],
        [x + s, y + s, s],
        [x + s, y, s],
      ]),
    ).fill(0x3b2e20);
    g.poly(
      quad([
        [x, y, s],
        [x + s, y, s],
        [x + s, y + s, s],
        [x, y + s, s],
      ]),
    ).fill(0x5c4932);
    seg(g, [x, y + s, 0], [x + s, y + s, s], 0.06, 0x2b2118);
  } else {
    const foot = iso(x, y, 0);
    const colour = scatter(seed + 2) > 0.5 ? 0x5a2a24 : 0x2f4048;
    g.ellipse(foot.x, foot.y, 0.4, 0.2).fill(colour);
    g.rect(foot.x - 0.4, foot.y - 1, 0.8, 1).fill(colour);
    g.ellipse(foot.x, foot.y - 1, 0.4, 0.2).fill(0x55585f);
    for (const h of [0.3, 0.72]) g.rect(foot.x - 0.42, foot.y - h, 0.84, 0.08).fill(0x1c1d21);
  }
}

/** The hall floor beyond the fence: slab joints, stains, pools of lamp light, stores and drums behind the crowd, and steel posts with lamps. */
export function drawOuterFloor(g: Graphics, size: number): void {
  const o = CAGE_MARGIN_M;
  const far = size + o + REACH_M;
  for (let u = -o + 3; u < far; u += 3) seg(g, [u, -o, 0], [u, far, 0], 0.04, 0x121114, 0.8);
  for (let v = -o + 3; v < far; v += 3) seg(g, [-o, v, 0], [far, v, 0], 0.04, 0x121114, 0.8);
  // Everything out here keeps clear of the ring and the rows of people round it.
  const clear = size + 5.8;
  let n = 500;
  for (let x = -0.5; x < size + 30; x += 2.9)
    for (let y = -0.5; y < size + 30; y += 2.9) {
      if (x < clear && y < clear) continue;
      n += 3;
      const px = x + (scatter(n) - 0.5) * 1.6;
      const py = y + (scatter(n + 1) - 0.5) * 1.6;
      const pick = scatter(n + 2);
      const at = iso(px, py, 0);
      if (pick > 0.66) stores(g, px, py, n + 7);
      else if (pick > 0.52) g.ellipse(at.x, at.y, 1.5, 0.75).fill({ color: 0xffb45e, alpha: 0.07 });
      else if (pick > 0.3)
        g.ellipse(at.x, at.y, 0.3 + pick, 0.15 + pick * 0.4).fill({
          color: pick > 0.42 ? 0x42201d : 0x111013,
          alpha: 0.6,
        });
    }
  for (const [x, y] of [
    [size + 8, -1],
    [size + 8, 8],
    [-1, size + 8],
    [8, size + 8],
    [size + 9, size + 9],
  ] as const) {
    seg(g, [x, y, 0], [x, y, 3.6], 0.22, 0x3a3c43);
    lamp(g, [x, y, 3.7], 1.1, 0.09);
    const foot = iso(x, y, 0);
    g.ellipse(foot.x, foot.y, 2.4, 1.2).fill({ color: 0xffb45e, alpha: 0.05 });
  }
}
