import type { Graphics } from 'pixi.js';

/**
 * Kahrok's thrown weapons, drawn the same way in his hand and in flight so the weapon he winds up with is the one that leaves him: a tomahawk, a stone-tipped spear
 * and a weighted rope net. Each takes its centre, the direction it points (radians) and a scale; `o` is the outline width added around the dark shape.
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

const rot = (cx: number, cy: number, a: number, x: number, y: number): [number, number] => {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [cx + x * c - y * s, cy + x * s + y * c];
};

/** A tomahawk: a wrapped wooden haft with a bearded steel blade and a stone poll on one side. `a` is the haft direction (the head is at +x). */
export function drawTomahawk(g: Graphics, cx: number, cy: number, a: number, k: number, o: number): void {
  const pt = (x: number, y: number): [number, number] => rot(cx, cy, a, x * k, y * k);
  const haft = [pt(-0.3, -0.026), pt(0.2, -0.032), pt(0.2, 0.032), pt(-0.3, 0.026)].flat();
  g.poly(haft).fill(OUT);
  g.poly(haft).stroke({ width: 0.02 + o * 2, color: OUT, join: 'round' });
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
  g.poly(blade).fill(OUT);
  g.poly(blade).stroke({ width: 0.026 + o * 2, color: OUT, join: 'round' });
  g.poly(blade).fill(0xb9bec4);
  g.poly([...pt(0.17, -0.04), ...pt(0.3, -0.19), ...pt(0.33, -0.11), ...pt(0.2, -0.01)]).fill({
    color: 0xffffff,
    alpha: 0.55,
  });
  g.poly([...pt(0.2, 0.05), ...pt(0.33, 0.09), ...pt(0.3, 0.16), ...pt(0.16, 0.04)]).fill({
    color: 0x5c6168,
    alpha: 0.7,
  });
  const poll = [pt(0.1, -0.035), pt(0.03, -0.07), pt(0.0, -0.01), pt(0.04, 0.05), pt(0.1, 0.035)].flat();
  g.poly(poll).fill(OUT);
  g.poly(poll).fill(STONE);
  g.circle(...pt(0.1, 0.0), 0.034 * k).fill(RED); // the red binding where the head meets the haft
}

/** A spear: a long wooden shaft with a red-wrapped grip, feathers near the butt and a pointed stone head lashed on. `a` is the way it points (the tip is at +x). */
export function drawSpear(g: Graphics, cx: number, cy: number, a: number, k: number, o: number): void {
  const pt = (x: number, y: number): [number, number] => rot(cx, cy, a, x * k, y * k);
  const shaft = [pt(-0.78, -0.018), pt(0.62, -0.022), pt(0.62, 0.022), pt(-0.78, 0.018)].flat();
  g.poly(shaft).fill(OUT);
  g.poly(shaft).stroke({ width: 0.014 + o * 2, color: OUT, join: 'round' });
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
    g.poly(f).fill(OUT);
    g.poly(f).fill(sgn < 0 ? RED : 0xf1e6d0);
  }
  // The stone head: a long leaf of chipped grey rock with a lit edge, lashed on with red cord.
  const head = [pt(0.56, -0.05), pt(0.7, -0.06), pt(0.9, 0), pt(0.7, 0.06), pt(0.56, 0.05)].flat();
  g.poly(head).fill(OUT);
  g.poly(head).stroke({ width: 0.02 + o * 2, color: OUT, join: 'round' });
  g.poly(head).fill(STONE);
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
  const pt = (u: number, v: number): [number, number] => rot(cx, cy, spin, u * rr, v * rr * (0.55 + 0.45 * open));
  g.ellipse(cx, cy, rr * 1.04 + o, rr * (0.55 + 0.45 * open) * 1.04 + o).fill({ color: OUT, alpha: 0.35 });
  for (let i = -n; i <= n; i++) {
    const t = i / n;
    const len = Math.sqrt(Math.max(0, 1 - t * t));
    g.moveTo(...pt(t, -len))
      .lineTo(...pt(t, len))
      .stroke({ width: 0.016 + o, color: ROPE, alpha: 0.95, cap: 'round' });
    g.moveTo(...pt(-len, t))
      .lineTo(...pt(len, t))
      .stroke({ width: 0.016 + o, color: ROPE, alpha: 0.95, cap: 'round' });
  }
  for (let i = -n + 1; i < n; i++)
    for (let j = -n + 1; j < n; j++) {
      const u = i / n;
      const v = j / n;
      if (u * u + v * v <= 1) g.circle(...pt(u, v), 0.014).fill(ROPE_LIT);
    }
  // The rim cord and the four stone weights.
  const rim: number[] = [];
  for (let i = 0; i < 20; i++) rim.push(...pt(Math.cos((i / 20) * Math.PI * 2), Math.sin((i / 20) * Math.PI * 2)));
  g.poly(rim).stroke({ width: 0.022, color: ROPE, join: 'round' });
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
    g.poly(shape).stroke({ width: 0.02 + o * 2, color: OUT, join: 'round' });
    g.poly(shape).fill(WOOD);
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
