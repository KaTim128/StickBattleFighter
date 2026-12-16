import type { Graphics } from 'pixi.js';
import type { Pillar, SurfRide, Tide, WaterWorld } from '../abilities/water-world';

type Point = { x: number; y: number };
type Project = (x: number, y: number, z?: number) => Point;
/** Hands a depth-sorted layer for a solid at this floor spot (so fighters in front of it are drawn over it). */
export type WaterLayer = (at: { x: number; y: number }, bias?: number) => Graphics;

/**
 * Aquaris's water, drawn from the water world's state every frame (owner, 16/12/2026): the surf's stream under his feet with a wake that lengthens as it
 * speeds up (and a long streak while he dashes), the rotating Water Vortex ring round a warded fighter, the pillars (ripples on the floor, then a
 * depth-sorted column with a splashing base) and Ocean's Wrath (a body of water with a curling crest at its front and foam behind it). Presentation only.
 */
const OUT = 0x06182e;
const DEEP = 0x0b3a78;
const BODY = 0x1f7fe0;
const LIGHT = 0x5fd0ff;
const FOAM = 0xe6fbff;
const TRAIL_POINTS = 14;

const ease = (k: number): number => 1 - (1 - Math.min(1, Math.max(0, k))) ** 3;
const clamp01 = (k: number): number => Math.min(1, Math.max(0, k));

/** Where each rider has been lately (presentation only: it feeds the wake and is dropped once the ride is gone). */
const wakes = new Map<string, Point[]>();

function drawRide(f: Graphics, P: Project, layer: WaterLayer, r: SurfRide, at: Point | null, t: number): void {
  if (!at) return;
  const trail = wakes.get(r.casterId) ?? [];
  const last = trail[trail.length - 1];
  if (!last || Math.hypot(last.x - at.x, last.y - at.y) > 0.12) trail.push({ x: at.x, y: at.y });
  while (trail.length > TRAIL_POINTS) trail.shift();
  wakes.set(r.casterId, trail);
  const dash = r.phase === 'dash';
  // The wake: a ribbon that thins toward its tail, wider and brighter during the dash.
  for (let i = 1; i < trail.length; i++) {
    const k = i / trail.length;
    const a = trail[i - 1]!;
    const b = trail[i]!;
    f.moveTo(a.x, a.y)
      .lineTo(b.x, b.y)
      .stroke({ width: (dash ? 0.9 : 0.6) * k, color: BODY, alpha: 0.5 * k });
    f.moveTo(a.x, a.y)
      .lineTo(b.x, b.y)
      .stroke({ width: (dash ? 0.4 : 0.22) * k, color: FOAM, alpha: 0.6 * k });
  }
  // The stream under his feet: a disc of water with two travelling ripples and a little spray.
  const fast = clamp01(r.speedMps / 12);
  f.ellipse(at.x, at.y, 0.7 + 0.2 * fast, 0.45 + 0.12 * fast).fill({ color: BODY, alpha: 0.55 });
  f.ellipse(at.x, at.y, 0.7 + 0.2 * fast, 0.45 + 0.12 * fast).stroke({ width: 0.04, color: FOAM, alpha: 0.7 });
  for (let k = 0; k < 2; k++) {
    const u = (t * 1.6 + k * 0.5) % 1;
    f.ellipse(at.x, at.y, 0.5 + u * 0.9, 0.32 + u * 0.55).stroke({ width: 0.03, color: LIGHT, alpha: 0.5 * (1 - u) });
  }
  const g = layer(at, 0.02);
  const head = P(at.x, at.y, 0.1);
  for (let k = 0; k < 4; k++) {
    const a = t * 9 + k * 1.57;
    g.circle(head.x + Math.cos(a) * 0.35, head.y - 0.1 - Math.abs(Math.sin(a * 1.3)) * 0.35, 0.05).fill({
      color: FOAM,
      alpha: 0.7,
    });
  }
}

/** A rotating ring of water round a fighter whose shots are warded: three bright arcs turning at different heights, with a droplet on each. */
function drawWard(f: Graphics, P: Project, layer: WaterLayer, at: Point, t: number): void {
  const g = layer(at, 0.03);
  for (let h = 0; h < 3; h++) {
    const z = 0.25 + h * 0.5;
    const spin = t * (3.4 - h * 0.7) * (h % 2 === 0 ? 1 : -1);
    for (let a = 0; a < 3; a++) {
      const a0 = spin + a * ((Math.PI * 2) / 3);
      const pts: Point[] = [];
      for (let s = 0; s <= 8; s++) {
        const ang = a0 + (s / 8) * 1.4;
        pts.push(P(at.x + Math.cos(ang) * 0.95, at.y + Math.sin(ang) * 0.95, z + Math.sin(ang * 2 + t * 3) * 0.06));
      }
      g.moveTo(pts[0]!.x, pts[0]!.y);
      for (const p of pts.slice(1)) g.lineTo(p.x, p.y);
      g.stroke({ width: 0.09, color: LIGHT, alpha: 0.75 });
      const tip = pts[pts.length - 1]!;
      g.circle(tip.x, tip.y, 0.07).fill({ color: FOAM, alpha: 0.9 });
    }
  }
  f.ellipse(at.x, at.y, 0.95, 0.6).stroke({ width: 0.04, color: BODY, alpha: 0.5 });
}

const PILLAR_RISE_S = 0.22;
const PILLAR_H_M = 2.5;

function drawPillar(f: Graphics, P: Project, layer: WaterLayer, p: Pillar, t: number): void {
  const d = p.spec;
  if (p.delayS > 0) return;
  const r = d.radiusM;
  if (!p.erupted) {
    // The ground ripples: rings pulling in toward where it will come up.
    const k = clamp01(p.ageS / d.warnS);
    for (let i = 0; i < 3; i++) {
      const u = (k * 1.5 + i / 3) % 1;
      f.ellipse(p.x, p.y, r * (1.8 - u * 1.1), r * (1.8 - u * 1.1) * 0.62).stroke({
        width: 0.04,
        color: LIGHT,
        alpha: 0.7 * u,
      });
    }
    f.ellipse(p.x, p.y, r, r * 0.62).fill({ color: BODY, alpha: 0.25 * k });
    return;
  }
  const since = p.ageS - d.warnS;
  const left = d.lifeS - since;
  const rise = ease(since / PILLAR_RISE_S);
  const fall = left < 0.35 ? clamp01(left / 0.35) : 1;
  const h = Math.max(0.05, PILLAR_H_M * rise * fall);
  const g = layer({ x: p.x, y: p.y });
  // A column of water: a body that sways a little, a lighter face, rippling bands, and a rounded crown.
  const sway = Math.sin(t * 5 + p.x) * 0.05;
  const base = (a: number): Point => P(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r * 0.9, 0);
  const top = (a: number): Point => P(p.x + Math.cos(a) * r * 0.85 + sway, p.y + Math.sin(a) * r * 0.77, h);
  const pts: number[] = [];
  for (let i = 0; i <= 12; i++) {
    const a = Math.PI + (i / 12) * Math.PI; // the half toward the camera is its visible front
    const b = base(a);
    pts.push(b.x, b.y);
  }
  for (let i = 12; i >= 0; i--) {
    const a = Math.PI + (i / 12) * Math.PI;
    const tp = top(a);
    pts.push(tp.x, tp.y);
  }
  f.ellipse(p.x, p.y, r * 1.25, r * 0.78).fill({ color: DEEP, alpha: 0.35 });
  g.poly(pts).fill({ color: BODY, alpha: 0.82 });
  g.poly(pts).stroke({ width: 0.03, color: OUT, alpha: 0.7 });
  for (let b = 1; b < 5; b++) {
    const z = (h * b) / 5;
    const l = P(p.x - r * 0.9, p.y, z);
    const rr = P(p.x + r * 0.9, p.y, z);
    g.moveTo(l.x, l.y)
      .quadraticCurveTo((l.x + rr.x) / 2, l.y + 0.12 + Math.sin(t * 4 + b) * 0.05, rr.x, rr.y)
      .stroke({ width: 0.04, color: LIGHT, alpha: 0.55 });
  }
  const crown = P(p.x + sway, p.y, h);
  g.ellipse(crown.x, crown.y, r * 0.85, r * 0.5).fill({ color: LIGHT, alpha: 0.9 });
  g.ellipse(crown.x, crown.y, r * 0.5, r * 0.28).fill({ color: FOAM, alpha: 0.8 });
  // Splash at the base: rings widening over its first moments and a few droplets thrown out.
  const splash = clamp01(since / 0.5);
  f.ellipse(p.x, p.y, r * (1.1 + splash * 0.9), r * (1.1 + splash * 0.9) * 0.62).stroke({
    width: 0.05,
    color: FOAM,
    alpha: 0.8 * (1 - splash),
  });
  for (let i = 0; i < 6; i++) {
    const a = i * 1.047 + p.x;
    const rr = r * (0.8 + splash * 1.2);
    const d0 = P(p.x + Math.cos(a) * rr, p.y + Math.sin(a) * rr * 0.6, Math.sin(splash * Math.PI) * 0.6);
    g.circle(d0.x, d0.y, 0.06).fill({ color: FOAM, alpha: 0.85 * (1 - splash * 0.6) });
  }
}

function drawTide(f: Graphics, P: Project, layer: WaterLayer, w: Tide, t: number): void {
  const d = w.spec;
  const { dir } = w;
  const nx = -dir.y;
  const ny = dir.x;
  const front = w.frontM;
  const back = Math.max(0, front - d.depthM);
  const at = (along: number, across: number): Point => ({
    x: w.x0 + dir.x * along + nx * across,
    y: w.y0 + dir.y * along + ny * across,
  });
  const half = d.widthM / 2;
  // The body of the wave on the floor, with foam streaks along it.
  const quad = [at(back, -half), at(front, -half), at(front, half), at(back, half)];
  f.poly(quad.flatMap((p) => [p.x, p.y])).fill({ color: BODY, alpha: 0.5 });
  for (let i = 0; i < 6; i++) {
    const across = -half + ((i + 0.5) / 6) * d.widthM;
    const a = at(back + (front - back) * 0.15, across);
    const b = at(front - 0.1, across + Math.sin(t * 6 + i) * 0.15);
    f.moveTo(a.x, a.y).lineTo(b.x, b.y).stroke({ width: 0.05, color: FOAM, alpha: 0.5 });
  }
  // The crest: a curling wall of water along the front, tallest in the middle, drawn among the fighters so those it has not reached stay in front of it.
  const mid = at(front, 0);
  const g = layer({ x: mid.x, y: mid.y });
  const steps = 14;
  const lower: Point[] = [];
  const upper: Point[] = [];
  for (let i = 0; i <= steps; i++) {
    const u = (i / steps) * 2 - 1;
    const hgt = (1.3 + 0.9 * (1 - u * u)) * (0.92 + 0.08 * Math.sin(t * 7 + i));
    const p = at(front, u * half);
    lower.push(P(p.x, p.y, 0));
    const lip = at(front + 0.45 * (1 - u * u), u * half);
    upper.push(P(lip.x, lip.y, hgt));
  }
  g.poly([...lower, ...upper.reverse()].flatMap((p) => [p.x, p.y])).fill({ color: BODY, alpha: 0.88 });
  g.poly([...lower].flatMap((p) => [p.x, p.y])).stroke({ width: 0.05, color: FOAM, alpha: 0.8 });
  const lip = [...upper].reverse();
  g.moveTo(lip[0]!.x, lip[0]!.y);
  for (const p of lip.slice(1)) g.lineTo(p.x, p.y);
  g.stroke({ width: 0.12, color: FOAM, alpha: 0.95 });
  for (let i = 0; i < 10; i++) {
    const u = ((i * 0.37 + t * 0.9) % 1) * 2 - 1;
    const p = at(front + 0.3, u * half);
    const pt = P(p.x, p.y, 1.6 + Math.sin(t * 8 + i) * 0.4);
    g.circle(pt.x, pt.y, 0.06).fill({ color: FOAM, alpha: 0.9 });
  }
}

/** Draw Aquaris's water: floor effects into `f`, the standing and rolling solids into depth-sorted layers from `layer`. */
export function drawWater(
  f: Graphics,
  P: Project,
  world: WaterWorld,
  t: number,
  layer: WaterLayer,
  at: (id: string) => Point | null,
  wards: readonly Point[],
): void {
  const live = new Set<string>();
  for (const r of world.rides) {
    live.add(r.casterId);
    drawRide(f, P, layer, r, at(r.casterId), t);
  }
  for (const id of [...wakes.keys()]) if (!live.has(id)) wakes.delete(id);
  for (const w of wards) drawWard(f, P, layer, w, t);
  for (const p of world.pillars) drawPillar(f, P, layer, p, t);
  for (const w of world.tides) drawTide(f, P, layer, w, t);
}
