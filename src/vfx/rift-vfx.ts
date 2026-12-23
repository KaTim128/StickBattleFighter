import type { Graphics } from 'pixi.js';
import {
  type DropRift,
  type EmergeRift,
  emergeFade,
  type JabRift,
  type Rift,
  type RiftWorld,
} from '../abilities/rift-world';
import { iso } from '../rendering/projection';
import { drawGateway, drawGatewayFront } from './rift-gateway';

/**
 * Riftwalker's portals, drawn from the rift list every frame (TD-383): electric cyan rings, a bright blue swirling inside and small white glints.
 * Flat portals go on the floor layer; upright ones, and the arms and legs that come out of them, are drawn among the fighters in depth order.
 */
export const RIFT_CYAN = 0x22e6ff;
const RIFT_BLUE = 0x1668ff;
const RIFT_DEEP = 0x04204f;
const WHITE = 0xeaffff;

export interface RiftLimbLook {
  readonly colour: number;
  readonly outline: number;
  /** Limb width, metres. */
  readonly widthM: number;
}

export interface RiftDrawInput {
  readonly floor: Graphics;
  /** A depth-sorted layer for something standing at this floor spot. */
  readonly solid: (at: { x: number; y: number }, bias?: number) => Graphics;
  readonly timeS: number;
  readonly look: (casterId: string) => RiftLimbLook;
  /** True when this screen must not be shown where `casterId` means to come out (Rift Emergence). */
  readonly hides: (casterId: string) => boolean;
}

const clamp01 = (k: number): number => Math.max(0, Math.min(1, k));

/**
 * One portal centred on screen at (x, y), `rx` by `ry`, turned flat or upright by those two. `open` 0..1 grows it; `hot` brightens it as something
 * is about to come through.
 */
export function drawPortal(
  g: Graphics,
  x: number,
  y: number,
  rx: number,
  ry: number,
  open: number,
  timeS: number,
  hot = 0,
): void {
  const k = clamp01(open);
  if (k <= 0) return;
  const w = rx * k;
  const h = ry * k;
  g.ellipse(x, y, w * 1.2, h * 1.2).fill({ color: RIFT_CYAN, alpha: 0.12 + 0.18 * hot });
  g.ellipse(x, y, w, h).fill({ color: RIFT_DEEP, alpha: 0.92 });
  // Three arms of light spiralling into the middle.
  for (let arm = 0; arm < 3; arm++) {
    const start = timeS * 4.2 + (arm * Math.PI * 2) / 3;
    for (let i = 0; i <= 7; i++) {
      const u = i / 7;
      const a = start + u * 2.6;
      const r = 0.92 - u * 0.78;
      const px = x + Math.cos(a) * w * r;
      const py = y + Math.sin(a) * h * r;
      if (i === 0) g.moveTo(px, py);
      else g.lineTo(px, py);
    }
    g.stroke({ width: 0.04 * k, color: arm === 0 ? RIFT_CYAN : RIFT_BLUE, alpha: 0.85, cap: 'round' });
  }
  g.ellipse(x, y, w, h).stroke({ width: 0.075 + 0.05 * hot, color: RIFT_CYAN, alpha: 0.95 });
  g.ellipse(x, y, w * 0.86, h * 0.86).stroke({ width: 0.025, color: WHITE, alpha: 0.35 + 0.5 * hot });
  for (let i = 0; i < 5; i++) {
    const a = timeS * 2.3 + i * 1.257;
    g.circle(x + Math.cos(a) * w * 1.08, y + Math.sin(a) * h * 1.08, 0.028 * k).fill({ color: WHITE, alpha: 0.85 });
  }
  // Ripples running outward when it is about to be used.
  if (hot > 0) {
    const ph = (timeS * 3) % 1;
    g.ellipse(x, y, w * (1.1 + ph * 0.5), h * (1.1 + ph * 0.5)).stroke({
      width: 0.03,
      color: RIFT_CYAN,
      alpha: (1 - ph) * hot,
    });
  }
}

/** Infinite Drop: light pouring down the shaft between the two portals, thicker and faster as the loops build (`hard` 0..1). */
function fallStreaks(
  g: Graphics,
  r: { x: number; y: number },
  radiusM: number,
  heightM: number,
  timeS: number,
  k: number,
  hard: number,
) {
  const count = 7 + Math.round(hard * 14);
  for (let i = 0; i < count; i++) {
    const a = i * 2.4;
    const u = (timeS * (1.4 + hard * 2.6) + i * 0.37) % 1;
    const x = r.x + Math.cos(a) * radiusM * 0.8;
    const y = r.y + Math.sin(a) * radiusM * 0.4;
    const top = iso(x, y, heightM * (1 - u));
    const tail = iso(x, y, Math.min(heightM, heightM * (1 - u) + 0.35 + hard * 0.9));
    g.moveTo(tail.x, tail.y)
      .lineTo(top.x, top.y)
      .stroke({
        width: 0.03 + hard * 0.025,
        color: i % 3 === 0 ? WHITE : RIFT_CYAN,
        alpha: (0.5 + hard * 0.4) * k,
        cap: 'round',
      });
  }
}

/** Both mouths of the loop bending out of shape: wobbling rings that grow wilder with the speed. */
function warp(g: Graphics, x: number, y: number, rx: number, ry: number, timeS: number, hard: number): void {
  if (hard <= 0) return;
  for (let ring = 0; ring < 1 + Math.round(hard * 2); ring++) {
    const grow = 1.18 + ring * 0.22;
    for (let i = 0; i <= 24; i++) {
      const a = (i * Math.PI) / 12;
      const s = grow * (1 + Math.sin(a * 5 + timeS * (14 + ring * 5)) * 0.14 * hard);
      const px = x + Math.cos(a) * rx * s;
      const py = y + Math.sin(a) * ry * s;
      if (i === 0) g.moveTo(px, py);
      else g.lineTo(px, py);
    }
    g.stroke({ width: 0.03, color: ring === 0 ? WHITE : RIFT_CYAN, alpha: (0.75 - ring * 0.2) * hard });
  }
}

/** The after-image drawn out above the falling body: longer and brighter every loop. */
function trail(g: Graphics, r: DropRift, hard: number): void {
  const long = 0.35 + hard * 1.5;
  for (let i = -2; i <= 2; i++) {
    const x = r.x + i * 0.13;
    const low = Math.max(0, r.z + 0.5 + Math.abs(i) * 0.15);
    const high = Math.min(r.heightM, low + long * (1 - Math.abs(i) * 0.18));
    if (high <= low) continue;
    const a = iso(x, r.y, low);
    const b = iso(x, r.y, high);
    g.moveTo(a.x, a.y)
      .lineTo(b.x, b.y)
      .stroke({
        width: 0.07 - Math.abs(i) * 0.012,
        color: i === 0 ? WHITE : RIFT_CYAN,
        alpha: 0.25 + hard * 0.5,
        cap: 'round',
      });
  }
}

function drawDrop(input: RiftDrawInput, r: DropRift, open: number): void {
  const shut = r.phase === 'close' ? clamp01(1 - r.t / 0.35) : 1;
  const growing = r.phase === 'open' ? open : 1;
  const hard = r.loops / r.of;
  const falling = r.phase === 'sink' || r.phase === 'fall';
  // The floor portal shuts after the last loop, so they land on solid ground.
  const floorOpen = r.phase === 'slam' || r.phase === 'close' ? clamp01(1 - (r.phase === 'slam' ? r.t / 0.07 : 1)) : 1;
  flat(input, r, r.radiusM + 0.1 + hard * 0.15, growing * floorOpen, r.phase === 'open' ? 0.8 : hard);
  const p = iso(r.x, r.y, r.heightM);
  const top = input.solid(r, 1);
  drawPortal(top, p.x, p.y, r.radiusM, r.radiusM * 0.5, growing * shut, input.timeS * (1 + hard * 2), hard);
  if (r.phase === 'close') {
    // Broken floor where they hit.
    for (let i = 0; i < 9; i++) {
      const a = i * 0.7 + 0.3;
      const far = 0.8 + (i % 3) * 0.45 + r.t * 2;
      input.floor
        .moveTo(r.x + Math.cos(a) * 0.35, r.y + Math.sin(a) * 0.35)
        .lineTo(r.x + Math.cos(a) * far, r.y + Math.sin(a) * far)
        .stroke({ width: 0.07 * shut, color: i % 2 === 0 ? WHITE : RIFT_CYAN, alpha: shut, cap: 'round' });
    }
    return;
  }
  fallStreaks(input.solid(r, 0.5), r, r.radiusM, r.heightM, input.timeS, growing * shut, hard);
  if (!falling) return;
  warp(top, p.x, p.y, r.radiusM, r.radiusM * 0.5, input.timeS, hard);
  warp(input.floor, r.x, r.y, r.radiusM + 0.1, r.radiusM + 0.1, input.timeS, hard);
  trail(input.solid(r, 0.7), r, hard);
}

/** Rift Emergence's gateways are this wide (radius, metres). */
const GATE_M = 0.78;
/** The entrance takes this long to seal behind him, and the exit this long into the blow before it starts to. */
const SEAL_S = 0.55;
const EXIT_HOLD_S = 0.14;
/** How solid the exit is while it is still being steered. */
const CHOOSING_ALPHA = 0.5;

const smooth = (k: number): number => {
  const c = clamp01(k);
  return c * c * (3 - 2 * c);
};

/** A gateway on the floor with its near rim in front of whoever is in it. */
function gateway(input: RiftDrawInput, at: { x: number; y: number }, open: number, alpha: number, hot: number): void {
  drawGateway(input.floor, at.x, at.y, GATE_M, open, input.timeS, alpha, hot);
  drawGatewayFront(input.solid(at, 0.2), at.x, at.y, GATE_M, open, input.timeS, alpha);
}

function drawEmerge(input: RiftDrawInput, r: EmergeRift): void {
  const entrance = { x: r.ax, y: r.ay };
  const exit = { x: r.bx, y: r.by };
  if (r.phase === 'enter') {
    gateway(input, entrance, smooth(r.t / 0.18), 1, 0.5);
    return;
  }
  if (r.phase === 'inside') {
    // He is through: it draws shut, and one faint ripple runs out from where it was.
    gateway(input, entrance, 1 - smooth(r.t / SEAL_S), 1, 0.4);
    const after = (r.t - SEAL_S * 0.75) / 0.35;
    if (after > 0 && after < 1)
      input.floor
        .circle(r.ax, r.ay, 0.08 + after * 0.6)
        .stroke({ width: 0.03 * (1 - after), color: RIFT_CYAN, alpha: 0.6 * (1 - after) });
    if (input.hides(r.casterId)) return;
    // Still on the spot he went down, the exit waits for the entrance to seal, so the closing is seen; steered away, it opens at once.
    const apart = clamp01(Math.hypot(r.bx - r.ax, r.by - r.ay) / (GATE_M * 2));
    drawGateway(
      input.floor,
      exit.x,
      exit.y,
      GATE_M,
      smooth((r.t - SEAL_S * (1 - apart)) / 0.25),
      input.timeS,
      CHOOSING_ALPHA,
      0,
    );
    // The time left to choose, running out round the rim.
    homeDial(input.floor, exit, 0.7, 1 - r.t / r.durationS, input.timeS);
    return;
  }
  if (r.phase === 'rise') {
    // Faint at first, then as solid as he is. A screen that had not seen it lets it in over a few frames.
    const seen = input.hides(r.casterId) ? clamp01(r.t / 0.07) : 1;
    gateway(input, exit, 1, Math.max(CHOOSING_ALPHA, emergeFade(r)) * seen, 0.6);
    warp(input.floor, r.bx, r.by, GATE_M, GATE_M, input.timeS, emergeFade(r));
    return;
  }
  if (r.phase !== 'strike') return;
  const fade = emergeFade(r);
  gateway(input, exit, 1 - smooth((r.t - EXIT_HOLD_S) / (0.4 - EXIT_HOLD_S)), Math.max(CHOOSING_ALPHA, fade), 1);
  const burst = clamp01(1 - r.t / 0.35) * fade;
  for (let i = 0; i < 10; i++) {
    const a = i * 0.628;
    const from = iso(r.bx + Math.cos(a) * 0.5, r.by + Math.sin(a) * 0.35, 0.1);
    const to = iso(r.bx + Math.cos(a) * 0.8, r.by + Math.sin(a) * 0.55, 0.5 + (i % 3) * 0.5);
    input
      .solid(exit, 0.6)
      .moveTo(from.x, from.y)
      .lineTo(to.x, to.y)
      .stroke({ width: 0.06 * burst, color: i % 2 === 0 ? WHITE : RIFT_CYAN, alpha: burst, cap: 'round' });
  }
}

/** Dimensional Return: a ring round the floor portal that runs out like a clock over its life, with twelve ticks. */
function homeDial(g: Graphics, at: { x: number; y: number }, r: number, left: number, timeS: number): void {
  const point = (a: number, s: number) => ({ x: at.x + Math.cos(a) * r * s, y: at.y + Math.sin(a) * r * s });
  const end = -Math.PI / 2 + Math.PI * 2 * clamp01(left);
  const first = point(-Math.PI / 2, 1.35);
  g.moveTo(first.x, first.y);
  for (let a = -Math.PI / 2; a < end; a += 0.2) {
    const p = point(a, 1.35);
    g.lineTo(p.x, p.y);
  }
  g.stroke({ width: 0.05, color: WHITE, alpha: 0.8 });
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6 + timeS * 0.4;
    const p = point(a, 1.5);
    const q = point(a, 1.68);
    g.moveTo(p.x, p.y).lineTo(q.x, q.y).stroke({ width: 0.045, color: RIFT_CYAN, alpha: 0.75 });
  }
}

/** Reverse Dimension: a tall doorway with light drawn sideways into its edges. */
function doorway(input: RiftDrawInput, at: { x: number; y: number }, open: number, hot = 0): void {
  const k = clamp01(open);
  if (k <= 0) return;
  const p = iso(at.x, at.y, 1.1);
  const g = input.solid(at, -0.25);
  drawPortal(g, p.x, p.y, 0.46, 1.2, k, input.timeS, hot);
  for (const side of [-1, 1]) {
    g.moveTo(p.x + side * 0.56 * k, p.y - 1.15 * k)
      .lineTo(p.x + side * 0.56 * k, p.y + 1.15 * k)
      .stroke({ width: 0.045, color: RIFT_CYAN, alpha: 0.8, cap: 'round' });
    for (let i = 0; i < 4; i++) {
      const u = (input.timeS * 2 + i * 0.27) % 1;
      const x = p.x + side * (1.3 - u * 0.75);
      const y = p.y - 0.8 + i * 0.52;
      g.moveTo(x, y)
        .lineTo(x - side * 0.28, y)
        .stroke({ width: 0.03, color: WHITE, alpha: 0.6 * u * k, cap: 'round' });
    }
  }
}

/** Dimensional Kick: a round ring bristling with spikes, and at the exit arrows the way the kicked one will fly. */
function burstRing(
  input: RiftDrawInput,
  at: { x: number; y: number },
  open: number,
  hot: number,
  dir?: { x: number; y: number },
) {
  const k = clamp01(open);
  if (k <= 0) return;
  const p = iso(at.x, at.y, 1);
  const g = input.solid(at, -0.25);
  drawPortal(g, p.x, p.y, 0.72, 0.9, k, input.timeS, hot);
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5 - input.timeS * 1.8;
    const long = i % 2 === 0 ? 1.45 : 1.25;
    g.moveTo(p.x + Math.cos(a) * 0.8 * k, p.y + Math.sin(a) * k)
      .lineTo(p.x + Math.cos(a) * 0.72 * long * k, p.y + Math.sin(a) * 0.9 * long * k)
      .stroke({ width: 0.05, color: i % 2 === 0 ? RIFT_CYAN : RIFT_BLUE, alpha: 0.9, cap: 'round' });
  }
  if (!dir) return;
  for (let i = 0; i < 3; i++) {
    const far = 0.7 + i * 0.45 + ((input.timeS * 2) % 0.45);
    const tip = { x: at.x + dir.x * (far + 0.3), y: at.y + dir.y * (far + 0.3) };
    for (const side of [-1, 1]) {
      const wing = { x: at.x + dir.x * far - dir.y * side * 0.3, y: at.y + dir.y * far + dir.x * side * 0.3 };
      input.floor
        .moveTo(wing.x, wing.y)
        .lineTo(tip.x, tip.y)
        .stroke({ width: 0.06, color: RIFT_CYAN, alpha: k * (0.8 - i * 0.2), cap: 'round' });
    }
  }
}

/** Dimensional Reflect: a six-sided mirror pane with a glint sliding across it, not a ring. */
function pane(input: RiftDrawInput, at: { x: number; y: number }, r: number, open: number, hot: number): void {
  const k = clamp01(open);
  if (k <= 0) return;
  const p = iso(at.x, at.y, 1.05);
  const g = input.solid(at, -0.25);
  const hex = (s: number) =>
    Array.from({ length: 6 }, (_, i) => {
      const a = (i * Math.PI) / 3 - Math.PI / 2;
      return [p.x + Math.cos(a) * r * 0.75 * s * k, p.y + Math.sin(a) * r * 1.1 * s * k];
    }).flat();
  g.poly(hex(1.18)).fill({ color: RIFT_CYAN, alpha: 0.12 + 0.2 * hot });
  g.poly(hex(1)).fill({ color: RIFT_DEEP, alpha: 0.6 });
  g.poly(hex(1)).stroke({ width: 0.07, color: RIFT_CYAN, alpha: 0.95 });
  g.poly(hex(0.62)).stroke({ width: 0.03, color: RIFT_BLUE, alpha: 0.9 });
  const u = ((input.timeS * 0.9) % 1) * 2 - 1;
  const x = p.x + u * r * 0.55 * k;
  const h = r * (1 - Math.abs(u) * 0.45) * 0.8 * k;
  g.moveTo(x - 0.12, p.y + h)
    .lineTo(x + 0.12, p.y - h)
    .stroke({ width: 0.06 + 0.04 * hot, color: WHITE, alpha: 0.55 + 0.35 * hot, cap: 'round' });
}

/** An upright portal standing on the floor spot, its centre `z` up. */
function upright(input: RiftDrawInput, at: { x: number; y: number }, z: number, r: number, open: number, hot = 0) {
  const p = iso(at.x, at.y, z);
  drawPortal(input.solid(at, -0.25), p.x, p.y, r * 0.62, r, open, input.timeS, hot);
}

/** A flat portal on the floor. */
function flat(input: RiftDrawInput, at: { x: number; y: number }, r: number, open: number, hot = 0): void {
  // The floor layer is in world metres (the scene projects it), so a round portal is a plain circle here.
  drawPortal(input.floor, at.x, at.y, r, r, open, input.timeS, hot);
}

/** His own limb out in the open: rimmed with energy and trimmed like his suit, so it reads against any floor. */
function limbLine(g: Graphics, pts: { x: number; y: number }[], look: RiftLimbLook): void {
  for (const [width, color, alpha] of [
    [look.widthM + 0.15, RIFT_CYAN, 0.55],
    [look.widthM + 0.07, look.outline, 1],
    [look.widthM, look.colour, 1],
    [look.widthM * 0.22, RIFT_CYAN, 0.9],
  ] as const) {
    g.moveTo(pts[0]!.x, pts[0]!.y);
    for (const p of pts.slice(1)) g.lineTo(p.x, p.y);
    g.stroke({ width, color, alpha, cap: 'round', join: 'round' });
  }
}

/** The Doorway strike: a small upright portal beside the spot, and the gloved fist and forearm coming out of it. */
function drawJab(input: RiftDrawInput, r: JabRift): void {
  const before = r.atS - r.t;
  const open = clamp01(Math.min(r.t / 0.14, (r.endS - r.t) / 0.16));
  const hot = before > 0 ? clamp01(1 - before / r.atS) : 0;
  const mouth = { x: r.px, y: r.py };
  if (before > 0)
    input.floor.circle(r.x, r.y, 0.55).stroke({ width: 0.035, color: RIFT_CYAN, alpha: 0.25 + 0.55 * hot });
  upright(input, mouth, 1.2, 0.4, open, hot);
  const out = before > 0.09 ? 0 : before > 0 ? 1 - before / 0.09 : clamp01(1 - (r.t - r.atS - 0.1) / 0.14);
  if (out <= 0 || open <= 0) return;
  const look = input.look(r.casterId);
  const from = iso(r.px, r.py, 1.2);
  const to = iso(r.x, r.y, 1.15);
  const end = { x: from.x + (to.x - from.x) * out, y: from.y + (to.y - from.y) * out };
  const g = input.solid(mouth, 1.5);
  limbLine(g, [from, end], look);
  g.circle(end.x, end.y, look.widthM * 0.75 + 0.035).fill({ color: look.outline });
  g.circle(end.x, end.y, look.widthM * 0.75).fill({ color: look.colour });
  g.circle(end.x, end.y, look.widthM * 1.35).stroke({ width: 0.03, color: RIFT_CYAN, alpha: 0.85 * out });
}

function drawOne(input: RiftDrawInput, r: Rift): void {
  const open = clamp01(r.t / 0.18);
  if (r.kind === 'home') {
    const k = Math.min(open, r.leftS / 0.25);
    flat(input, r, 0.62, k, r.leftS < 3 ? 0.6 : 0);
    homeDial(input.floor, r, 0.62 * clamp01(k), r.leftS / r.durationS, input.timeS);
    return;
  }
  if (r.kind === 'arrive') {
    const shut = clamp01(1 - r.t / 0.45);
    upright(input, r, 1, 0.9, shut, shut);
    input.floor.circle(r.x, r.y, 0.4 + r.t * 2.6).stroke({ width: 0.08 * shut, color: WHITE, alpha: shut });
    return;
  }
  if (r.kind === 'drop') {
    drawDrop(input, r, open);
    return;
  }
  if (r.kind === 'emerge') {
    drawEmerge(input, r);
    return;
  }
  if (r.kind === 'reverse') {
    const inA = { x: r.ax, y: r.ay };
    const outB = { x: r.bx, y: r.by };
    if (r.phase === 'walk') doorway(input, inA, open);
    if (r.phase === 'gone') {
      doorway(input, inA, 1 - r.t / 0.2);
      doorway(input, outB, open, 1);
    }
    if (r.phase === 'punch') doorway(input, outB, 1 - r.t / 0.3);
    return;
  }
  if (r.kind === 'kick') {
    const fade = r.phase === 'out' ? clamp01(1 - r.t / 0.35) : 1;
    burstRing(input, { x: r.ax, y: r.ay }, open * fade, 0);
    burstRing(input, { x: r.bx, y: r.by }, (r.phase === 'out' ? 1 : open) * fade, r.phase === 'through' ? 1 : 0, {
      x: r.dx,
      y: r.dy,
    });
    return;
  }
  if (r.kind === 'mirror') {
    const k = Math.min(r.t / 0.18, r.leftS / 0.2, 1);
    pane(input, { x: r.ax, y: r.ay }, r.widthM * 0.68, k, r.used ? 0.7 : 0);
    pane(input, { x: r.bx, y: r.by }, r.widthM * 0.55, k, r.used ? 0.7 : 0);
    // A short mark on the floor showing where the exit is aimed.
    const a = { x: r.bx + r.ex * 0.5, y: r.by + r.ey * 0.5 };
    const b = { x: r.bx + r.ex * 1.4, y: r.by + r.ey * 1.4 };
    input.floor
      .moveTo(a.x, a.y)
      .lineTo(b.x, b.y)
      .stroke({ width: 0.07, color: RIFT_CYAN, alpha: 0.5 * k, cap: 'round' });
    return;
  }
  drawJab(input, r);
}

export function drawRifts(input: RiftDrawInput, world: RiftWorld): void {
  for (const r of world.list) drawOne(input, r);
}
