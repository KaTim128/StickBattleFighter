import type { Graphics } from 'pixi.js';

/**
 * Kahrok's thrown weapons, drawn the same way in his hand and in flight so the weapon he winds up with is the one that leaves him: a tomahawk, a stone-tipped spear
 * and a weighted rope net. Each takes its centre, the direction it points (radians) and a scale; `o` is the fighter's outline width; the weapons take only a fine line from it (`weaponLine`), so the
 * blades and their edges read sharply (owner, 22/12/2026).
 */
const OUT = 0x1c0f07;
const WOOD = 0x7a4e2a;
const WOOD_LIT = 0xa87a4a;
const RED = 0xb3261c;
const TAN = 0xc9a06a;
const STONE = 0x8d8a84;
const STONE_LIT = 0xc4c1b8;
const ROPE = 0x6b4a2a;
const ROPE_LIT = 0x9a7440;

/** The dark line round a weapon: half the fighter's outline width in all, so about a quarter of it shows outside the shape. */
export const weaponLine = (o: number): number => o * 0.5;

const rot = (cx: number, cy: number, a: number, x: number, y: number): [number, number] => {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [cx + x * c - y * s, cy + x * s + y * c];
};

/** How far a held tomahawk's haft turns up from the line of the forearm, and how far up the haft from the grip its drawing is centred. */
const GRIP_TURN_RAD = 1.35;
const GRIP_FROM_CENTRE_M = 0.17;

/**
 * Where a held tomahawk is drawn (owner, 22/12/2026): the haft crosses the fist (which sits `fistM` beyond the wrist) with the head up, and turns with
 * the forearm, so it stays gripped through every pose and swing.
 */
export function heldTomahawk(
  elbow: { readonly x: number; readonly y: number },
  hand: { readonly x: number; readonly y: number },
  fistM: number,
): { x: number; y: number; angle: number } {
  const l = Math.hypot(hand.x - elbow.x, hand.y - elbow.y) || 1;
  const ux = (hand.x - elbow.x) / l;
  const uy = (hand.y - elbow.y) / l;
  const angle = Math.atan2(uy, ux) - GRIP_TURN_RAD;
  return {
    x: hand.x + ux * fistM + Math.cos(angle) * GRIP_FROM_CENTRE_M,
    y: hand.y + uy * fistM + Math.sin(angle) * GRIP_FROM_CENTRE_M,
    angle,
  };
}

/** A tomahawk: a wrapped wooden haft with a bearded steel blade and a stone poll on one side. `a` is the haft direction (the head is at +x). */
export function drawTomahawk(g: Graphics, cx: number, cy: number, a: number, k: number, o: number): void {
  const pt = (x: number, y: number): [number, number] => rot(cx, cy, a, x * k, y * k);
  const haft = [pt(-0.3, -0.026), pt(0.2, -0.032), pt(0.2, 0.032), pt(-0.3, 0.026)].flat();
  g.poly(haft).stroke({ width: weaponLine(o), color: OUT, join: 'round' });
  g.poly(haft).fill(WOOD);
  g.moveTo(...pt(-0.28, -0.01))
    .lineTo(...pt(0.18, -0.014))
    .stroke({ width: 0.012 * k, color: WOOD_LIT, alpha: 0.8, cap: 'round' });
  // Red and tan wraps on the grip.
  for (let i = 0; i < 3; i++) {
    const x = -0.26 + i * 0.07;
    g.moveTo(...pt(x, -0.034))
      .lineTo(...pt(x + 0.03, 0.034))
      .stroke({ width: 0.026 * k, color: i % 2 ? TAN : RED });
  }
  // The head: a bearded blade swept forward, and a stone poll behind it.
  const blade = [pt(0.14, -0.04), pt(0.3, -0.2), pt(0.36, -0.12), pt(0.34, 0.1), pt(0.3, 0.17), pt(0.14, 0.04)].flat();
  g.poly(blade).fill(0xb9bec4);
  g.poly(blade).stroke({ width: weaponLine(o), color: OUT, join: 'miter' });
  g.poly([...pt(0.17, -0.04), ...pt(0.3, -0.19), ...pt(0.33, -0.11), ...pt(0.2, -0.01)]).fill({
    color: 0xffffff,
    alpha: 0.55,
  });
  g.poly([...pt(0.2, 0.05), ...pt(0.33, 0.09), ...pt(0.3, 0.16), ...pt(0.16, 0.04)]).fill({
    color: 0x5c6168,
    alpha: 0.7,
  });
  // The honed cutting edge, a bright line just inside the outline.
  g.moveTo(...pt(0.302, -0.185))
    .lineTo(...pt(0.35, -0.116))
    .lineTo(...pt(0.33, 0.095))
    .lineTo(...pt(0.296, 0.155))
    .stroke({ width: 0.009 * k, color: 0xffffff, alpha: 0.9, cap: 'round' });
  const poll = [pt(0.1, -0.035), pt(0.03, -0.07), pt(0.0, -0.01), pt(0.04, 0.05), pt(0.1, 0.035)].flat();
  g.poly(poll).fill(STONE);
  g.poly(poll).stroke({ width: weaponLine(o), color: OUT, join: 'miter' });
  g.circle(...pt(0.1, 0.0), 0.034 * k).fill(RED); // the red binding where the head meets the haft
}

/** Kahrok's tribal horn, held at (cx, cy): a curved, banded animal horn whose mouthpiece reaches back to his lips and whose wide bell lifts forward. */
export function drawHorn(g: Graphics, cx: number, cy: number, o: number): void {
  const mouth = { x: cx - 0.17, y: cy - 0.08 };
  const belly = { x: cx + 0.18, y: cy + 0.17 };
  const bell = { x: cx + 0.52, y: cy - 0.24 };
  const left: number[] = [];
  const right: [number, number][] = [];
  const at = (k: number) => ({
    x: (1 - k) ** 2 * mouth.x + 2 * k * (1 - k) * belly.x + k * k * bell.x,
    y: (1 - k) ** 2 * mouth.y + 2 * k * (1 - k) * belly.y + k * k * bell.y,
  });
  const edge = (k: number, side: number): [number, number] => {
    const p = at(k);
    const a = at(Math.max(0, k - 0.05));
    const b = at(Math.min(1, k + 0.05));
    const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const half = 0.02 + 0.085 * k * k;
    return [p.x - ((b.y - a.y) / l) * half * side, p.y + ((b.x - a.x) / l) * half * side];
  };
  for (let i = 0; i <= 10; i++) {
    left.push(...edge(i / 10, 1));
    right.push(edge(i / 10, -1));
  }
  const shape = [...left, ...right.reverse().flat()];
  g.poly(shape).fill(0xe8d9ae);
  g.poly(shape).stroke({ width: weaponLine(o), color: OUT, join: 'round' });
  for (const [k, colour] of [
    [0.3, TAN],
    [0.55, RED],
    [0.88, TAN],
  ] as const)
    g.moveTo(...edge(k, 1.05))
      .lineTo(...edge(k, -1.05))
      .stroke({ width: 0.026, color: colour, cap: 'round' });
}

/** Rings of sound rolling out of the horn's bell once it is at his lips (`blow` 0..1, the cast's progress). */
export function drawHornSound(g: Graphics, cx: number, cy: number, blow: number): void {
  if (blow < 0.3 || blow >= 1) return;
  const bell = { x: cx + 0.52, y: cy - 0.24 };
  for (let i = 0; i < 3; i++) {
    const k = (blow * 4 + i / 3) % 1;
    const r = 0.08 + k * 0.34;
    g.moveTo(bell.x + Math.cos(-1.5) * r, bell.y + Math.sin(-1.5) * r)
      .arc(bell.x, bell.y, r, -1.5, 0.3)
      .stroke({ width: 0.022, color: 0xffe2a8, alpha: (1 - k) * 0.85, cap: 'round' });
  }
}

/** A spear: a long wooden shaft with a red-wrapped grip, feathers near the butt and a pointed stone head lashed on. `a` is the way it points (the tip is at +x). */
export function drawSpear(g: Graphics, cx: number, cy: number, a: number, k: number, o: number): void {
  const pt = (x: number, y: number): [number, number] => rot(cx, cy, a, x * k, y * k);
  const shaft = [pt(-0.78, -0.018), pt(0.62, -0.022), pt(0.62, 0.022), pt(-0.78, 0.018)].flat();
  g.poly(shaft).stroke({ width: weaponLine(o), color: OUT, join: 'round' });
  g.poly(shaft).fill(WOOD);
  g.moveTo(...pt(-0.76, -0.006))
    .lineTo(...pt(0.6, -0.009))
    .stroke({ width: 0.008 * k, color: WOOD_LIT, alpha: 0.8, cap: 'round' });
  for (let i = 0; i < 3; i++) {
    const x = -0.1 + i * 0.06;
    g.moveTo(...pt(x, -0.026))
      .lineTo(...pt(x + 0.03, 0.026))
      .stroke({ width: 0.022 * k, color: i % 2 ? TAN : RED });
  }
  // Two feathers at the butt.
  for (const sgn of [-1, 1]) {
    const f = [pt(-0.76, 0), pt(-0.66, sgn * 0.07), pt(-0.5, sgn * 0.05), pt(-0.56, 0)].flat();
    g.poly(f).fill(sgn < 0 ? RED : 0xf1e6d0);
    g.poly(f).stroke({ width: weaponLine(o), color: OUT, join: 'round' });
  }
  // The stone head: a long leaf of chipped grey rock with a lit edge, lashed on with red cord.
  const head = [pt(0.56, -0.05), pt(0.7, -0.06), pt(0.9, 0), pt(0.7, 0.06), pt(0.56, 0.05)].flat();
  g.poly(head).fill(STONE);
  g.poly(head).stroke({ width: weaponLine(o), color: OUT, join: 'miter' });
  g.poly([...pt(0.58, -0.04), ...pt(0.7, -0.05), ...pt(0.88, -0.003), ...pt(0.62, 0.0)]).fill({
    color: STONE_LIT,
    alpha: 0.85,
  });
  g.poly([...pt(0.62, 0.0), ...pt(0.88, 0.003), ...pt(0.7, 0.055), ...pt(0.58, 0.045)]).fill({
    color: 0x4f4d49,
    alpha: 0.7,
  });
  for (let i = 0; i < 2; i++)
    g.moveTo(...pt(0.52 + i * 0.04, -0.034))
      .lineTo(...pt(0.54 + i * 0.04, 0.034))
      .stroke({ width: 0.02 * k, color: RED });
}

/**
 * Kahrok's club: a tapered, knotted wooden haft with a leather grip and a big chipped stone head lashed across its end. (`cx`,`cy`) is the hand, `a` the way the
 * haft points, `line` the width of its dark outline.
 */
export function drawClub(g: Graphics, cx: number, cy: number, a: number, line: number): void {
  const pt = (x: number, y: number): [number, number] => rot(cx, cy, a, x, y);
  const shape = (points: readonly (readonly [number, number])[]) => g.poly(points.flatMap(([x, y]) => pt(x, y)));
  const edge = { width: line, color: OUT, join: 'miter' } as const;

  // The haft: slim at the grip, swelling towards the head, with a knot, two grain lines and a lit upper edge.
  const haft = [
    [-0.15, -0.03],
    [0.14, -0.034],
    [0.3, -0.05],
    [0.5, -0.058],
    [0.5, 0.058],
    [0.33, 0.052],
    [0.24, 0.062],
    [0.15, 0.036],
    [-0.15, 0.03],
  ] as const;
  shape(haft).fill(WOOD);
  shape(haft).stroke(edge);
  g.moveTo(...pt(-0.13, -0.016))
    .lineTo(...pt(0.42, -0.032))
    .stroke({ width: 0.012, color: WOOD_LIT, cap: 'round' });
  g.moveTo(...pt(0.18, 0.012))
    .lineTo(...pt(0.44, 0.022))
    .stroke({ width: 0.006, color: 0x4a2c14, cap: 'round' });
  g.circle(...pt(0.235, 0.028), 0.016).fill(0x4a2c14);
  // The pommel, then the leather grip wound over the haft.
  g.circle(...pt(-0.165, 0), 0.042).fill(0x5e3a1c);
  g.circle(...pt(-0.165, 0), 0.042).stroke({ width: line, color: OUT });
  for (let i = 0; i < 5; i++) {
    const x = -0.12 + i * 0.045;
    g.moveTo(...pt(x, -0.032))
      .lineTo(...pt(x + 0.026, 0.032))
      .stroke({ width: 0.022, color: i % 2 ? TAN : RED, cap: 'butt' });
  }

  // The stone head: flat chipped faces that meet in hard ridges, lit from above.
  const head = [
    [0.41, -0.09],
    [0.53, -0.18],
    [0.73, -0.2],
    [0.91, -0.135],
    [0.98, -0.01],
    [0.91, 0.125],
    [0.76, 0.19],
    [0.56, 0.17],
    [0.42, 0.09],
  ] as const;
  shape(head).fill(STONE);
  shape([head[0], head[1], head[2], [0.68, -0.07], [0.5, -0.05]]).fill(STONE_LIT);
  shape([head[2], head[3], head[4], [0.78, -0.02], [0.68, -0.07]]).fill(0xaaa69f);
  shape([[0.78, -0.02], head[4], head[5], head[6], [0.72, 0.07]]).fill(0x67645f);
  shape([[0.5, 0.06], [0.72, 0.07], head[6], head[7], head[8]]).fill(0x4f4d49);
  // The ridges between the faces, a crack and a bright chipped rim.
  g.moveTo(...pt(0.5, -0.05))
    .lineTo(...pt(0.68, -0.07))
    .lineTo(...pt(0.73, -0.2))
    .moveTo(...pt(0.68, -0.07))
    .lineTo(...pt(0.78, -0.02))
    .lineTo(...pt(0.98, -0.01))
    .moveTo(...pt(0.78, -0.02))
    .lineTo(...pt(0.72, 0.07))
    .lineTo(...pt(0.76, 0.19))
    .stroke({ width: 0.007, color: 0x3a3833 });
  g.moveTo(...pt(0.6, -0.05))
    .lineTo(...pt(0.64, 0.02))
    .lineTo(...pt(0.6, 0.11))
    .stroke({ width: 0.008, color: 0x2e2c29, cap: 'round' });
  g.moveTo(...pt(0.54, -0.168))
    .lineTo(...pt(0.72, -0.186))
    .lineTo(...pt(0.89, -0.125))
    .stroke({ width: 0.01, color: 0xeeeae0, cap: 'round' });
  shape(head).stroke(edge);

  // Rawhide crossed over the neck binds the stone on, and a red and white tassel hangs from the knot.
  for (let i = 0; i < 3; i++) {
    const x = 0.385 + i * 0.04;
    g.moveTo(...pt(x, -0.085))
      .lineTo(...pt(x + 0.045, 0.085))
      .moveTo(...pt(x + 0.045, -0.085))
      .lineTo(...pt(x, 0.085))
      .stroke({ width: 0.016, color: i % 2 ? RED : TAN, cap: 'round' });
  }
  for (const [x, y, colour] of [
    [0.29, 0.17, RED],
    [0.36, 0.2, 0xf1e6d0],
  ] as const) {
    g.moveTo(...pt(0.41, 0.08))
      .lineTo(...pt(x, y))
      .stroke({ width: 0.018, color: colour, cap: 'round' });
  }
}

/**
 * A rope net. `open` runs 0 (a gathered bundle) to 1 (fully spread); `r` is the spread radius at full size. The mesh is a grid of cords with a knot at each crossing and
 * four stone weights on the rim, so it visibly unfolds as `open` grows. `spin` turns it as it flies.
 */
export function drawNet(
  g: Graphics,
  cx: number,
  cy: number,
  rBundle: number,
  r: number,
  spin: number,
  o: number,
  open = 0,
): void {
  const rr = rBundle + (r - rBundle) * open;
  const n = 4;
  // Thrown open it bellies: the middle hangs back and every cord bows with it.
  const sag = 0.22 * open;
  const pt = (u: number, v: number): [number, number] => {
    const deep = 1 - sag * (1 - Math.min(1, u * u + v * v));
    return rot(cx, cy, spin, u * rr * deep + 0.18 * sag * rr, v * rr * (0.55 + 0.45 * open) * deep);
  };
  // Every cord twice: an ink line, then the rope inside it, so the ground shows through the mesh.
  for (const [width, color] of [
    [0.03 + o, OUT],
    [0.015, ROPE_LIT],
  ] as const) {
    for (let i = -n + 1; i < n; i++) {
      const c = i / n;
      const len = Math.sqrt(1 - c * c);
      for (const across of [false, true]) {
        for (let k = 0; k <= 6; k++) {
          const q = len * (k / 3 - 1);
          const [x, y] = across ? pt(q, c) : pt(c, q);
          if (k === 0) g.moveTo(x, y);
          else g.lineTo(x, y);
        }
        g.stroke({ width, color, cap: 'round', join: 'round' });
      }
    }
  }
  for (let i = -n + 1; i < n; i++)
    for (let j = -n + 1; j < n; j++) {
      const u = i / n;
      const v = j / n;
      if (u * u + v * v <= 0.9) g.circle(...pt(u, v), 0.017).fill(ROPE);
    }
  // The rim cord and the four stone weights.
  const rim: number[] = [];
  for (let i = 0; i < 20; i++) rim.push(...pt(Math.cos((i / 20) * Math.PI * 2), Math.sin((i / 20) * Math.PI * 2)));
  g.poly(rim).stroke({ width: 0.042 + o, color: OUT, join: 'round' });
  g.poly(rim).stroke({ width: 0.024, color: ROPE_LIT, join: 'round' });
  for (let i = 0; i < 4; i++) {
    const ang = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const [wx, wy] = pt(Math.cos(ang), Math.sin(ang));
    g.circle(wx, wy, 0.034).fill(OUT);
    g.circle(wx, wy, 0.026).fill(STONE);
  }
}

/**
 * Dr. Puncture's syringe: a clear glass barrel with a tinted liquid and graduation marks, a steel collar and finger flange, a plunger rod with a thumb pad, and a
 * fine hollow needle. `a` is the way the needle points; `plunge` runs 0 (plunger drawn out, barrel full) to 1 (fully pressed, barrel empty).
 */
export function drawSyringe(g: Graphics, cx: number, cy: number, a: number, k: number, o: number, plunge = 0): void {
  const pt = (x: number, y: number): [number, number] => rot(cx, cy, a, x * k, y * k);
  const GLASS = 0xcfeef0;
  const LIQ = 0x58e0a0;
  const STEEL = 0xb4bcc4;
  const back = -0.2 + 0.18 * plunge; // where the plunger seal sits in the barrel
  // The needle first, so the barrel hides its root.
  g.moveTo(...pt(0.24, 0))
    .lineTo(...pt(0.5, 0))
    .stroke({ width: 0.02 * k + o, color: OUT, cap: 'round' });
  g.moveTo(...pt(0.24, 0))
    .lineTo(...pt(0.5, 0))
    .stroke({ width: 0.012 * k, color: 0xe6edf2, cap: 'round' });
  // The plunger rod and thumb pad.
  const rodEnd = -0.34 + 0.18 * plunge;
  g.moveTo(...pt(back, 0))
    .lineTo(...pt(rodEnd - 0.04, 0))
    .stroke({ width: 0.026 * k + o, color: OUT, cap: 'round' });
  g.moveTo(...pt(back, 0))
    .lineTo(...pt(rodEnd - 0.04, 0))
    .stroke({ width: 0.016 * k, color: 0xdfe5ea, cap: 'round' });
  g.moveTo(...pt(rodEnd - 0.04, -0.06))
    .lineTo(...pt(rodEnd - 0.04, 0.06))
    .stroke({ width: 0.03 * k + o, color: OUT, cap: 'round' });
  g.moveTo(...pt(rodEnd - 0.04, -0.06))
    .lineTo(...pt(rodEnd - 0.04, 0.06))
    .stroke({ width: 0.02 * k, color: 0xe9eef2, cap: 'round' });
  // The barrel: a see-through tube, the liquid filling it from the seal to the tip.
  const barrel = [
    pt(-0.2, -0.05),
    pt(0.2, -0.05),
    pt(0.24, -0.02),
    pt(0.24, 0.02),
    pt(0.2, 0.05),
    pt(-0.2, 0.05),
  ].flat();
  g.poly(barrel).fill(OUT);
  g.poly(barrel).stroke({ width: 0.016 + o * 2, color: OUT, join: 'round' });
  g.poly(barrel).fill({ color: GLASS, alpha: 0.55 });
  if (plunge < 0.98) {
    const liq = [
      pt(back, -0.04),
      pt(0.2, -0.04),
      pt(0.23, -0.015),
      pt(0.23, 0.015),
      pt(0.2, 0.04),
      pt(back, 0.04),
    ].flat();
    g.poly(liq).fill({ color: LIQ, alpha: 0.9 });
    g.moveTo(...pt(back + 0.02, -0.025))
      .lineTo(...pt(0.18, -0.025))
      .stroke({ width: 0.01 * k, color: 0xd8ffe8, alpha: 0.8, cap: 'round' });
  }
  g.moveTo(...pt(-0.18, -0.052))
    .lineTo(...pt(0.18, -0.052))
    .stroke({ width: 0.008 * k, color: 0xffffff, alpha: 0.7, cap: 'round' });
  for (let i = 0; i < 5; i++) {
    const x = -0.12 + i * 0.07;
    g.moveTo(...pt(x, 0.05))
      .lineTo(...pt(x, 0.025))
      .stroke({ width: 0.007 * k, color: 0x2a3a40, alpha: 0.85 });
  }
  // The black rubber seal, the steel collar at the tip and the finger flange.
  g.moveTo(...pt(back, -0.045))
    .lineTo(...pt(back, 0.045))
    .stroke({ width: 0.04 * k, color: 0x23282c, cap: 'butt' });
  g.moveTo(...pt(0.22, -0.034))
    .lineTo(...pt(0.22, 0.034))
    .stroke({ width: 0.03 * k, color: STEEL, cap: 'butt' });
  g.moveTo(...pt(-0.21, -0.11))
    .lineTo(...pt(-0.21, 0.11))
    .stroke({ width: 0.034 * k + o, color: OUT, cap: 'round' });
  g.moveTo(...pt(-0.21, -0.11))
    .lineTo(...pt(-0.21, 0.11))
    .stroke({ width: 0.022 * k, color: STEEL, cap: 'round' });
}

/**
 * Kahrok's sharp boomerang (owner, 21/12/2026): a hooked V of dark polished wood, the two arms swept back with honed bone edges along the leading side, red
 * binding at the elbow. Spun about its elbow in flight. `a` is the direction the elbow points.
 */
export function drawBoomerang(g: Graphics, cx: number, cy: number, a: number, k: number, o: number): void {
  const pt = (x: number, y: number): [number, number] => rot(cx, cy, a, x * k, y * k);
  const arm = (side: number): number[] =>
    [
      pt(0.06, 0),
      pt(-0.02, side * 0.08),
      pt(-0.16, side * 0.2),
      pt(-0.3, side * 0.27),
      pt(-0.33, side * 0.24),
      pt(-0.2, side * 0.13),
      pt(-0.06, side * 0.03),
    ].flat();
  for (const side of [-1, 1]) {
    const shape = arm(side);
    g.poly(shape).fill(WOOD);
    g.poly(shape).stroke({ width: weaponLine(o), color: OUT, join: 'miter' });
    // The honed edge: a pale sliver along the leading side of each arm.
    g.moveTo(...pt(0.04, side * 0.01))
      .lineTo(...pt(-0.15, side * 0.19))
      .lineTo(...pt(-0.3, side * 0.26))
      .stroke({ width: 0.018 * k, color: STONE_LIT, cap: 'round' });
    g.moveTo(...pt(-0.06, side * 0.05))
      .lineTo(...pt(-0.22, side * 0.18))
      .stroke({ width: 0.012 * k, color: WOOD_LIT, alpha: 0.7, cap: 'round' });
  }
  // The red binding at the elbow.
  g.circle(...pt(0.0, 0), 0.04 * k).fill(RED);
  g.circle(...pt(0.0, 0), 0.04 * k).stroke({ width: 0.012, color: OUT });
}
