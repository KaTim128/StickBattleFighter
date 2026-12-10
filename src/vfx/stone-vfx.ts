import type { Graphics } from 'pixi.js';
import {
  CRUMBLE_S,
  PILLAR_SINK_S,
  PILLAR_STAND_S,
  ROCK_BURST_S,
  ROCK_HOVER_M,
  type StoneFist,
  type StoneHands,
  type StoneLine,
  type StonePillar,
  type StoneRock,
  type StoneWall,
  type StoneWorld,
  wallHealth,
} from '../abilities/stone-world';

type Point = { x: number; y: number };
type Project = (x: number, y: number, z?: number) => Point;
/** Hands a depth-sorted layer for a solid at this floor spot (so fighters in front of it are drawn over it). */
export type StoneLayer = (at: { x: number; y: number }, bias?: number) => Graphics;

/**
 * Quarrion's stone, drawn from the stone world's state every frame: the wall (rising, standing, cracking as it is worn down, sliding, crumbling), the four
 * cannon boulders (each its own shape and tumble), the line of slabs, the warning ring and giant fist, the two snaring hands, and the quake (spreading floor cracks,
 * ringed warnings, pillars). Flat things (warning rings, cracks, shadows) go on the floor layer; solids are small prisms drawn among the fighters in depth order.
 */
const OUTLINE = 0x1d1a16;
const TOP = 0xb3a692;
const SIDE_A = 0x8a7f70;
const SIDE_B = 0x6a6054;
const DARK = 0x3e372f;
const GOLD = 0xe2c887;
const DUST = 0x9b8f7c;

const ease = (k: number): number => 1 - (1 - Math.min(1, Math.max(0, k))) ** 3;
const clamp01 = (k: number): number => Math.min(1, Math.max(0, k));

/** An upright prism on an oriented rectangle: its sides (back to front by depth) then its top. `lean` shears the top sideways (screen metres). */
function prism(
  g: Graphics,
  P: Project,
  c: { x: number; y: number },
  dir: Point,
  halfAlong: number,
  halfAcross: number,
  z0: number,
  z1: number,
  tint = 0,
  lean = 0,
): void {
  const px = -dir.y;
  const py = dir.x;
  const corner = (a: number, b: number, z: number): Point => {
    const p = P(c.x + dir.x * a + px * b, c.y + dir.y * a + py * b, z);
    return z > z0 ? { x: p.x + lean, y: p.y } : p;
  };
  const cs = [
    [-halfAlong, -halfAcross],
    [halfAlong, -halfAcross],
    [halfAlong, halfAcross],
    [-halfAlong, halfAcross],
  ] as const;
  const faces = cs
    .map((a, i) => {
      const b = cs[(i + 1) % 4]!;
      const pts = [corner(a[0], a[1], z0), corner(b[0], b[1], z0), corner(b[0], b[1], z1), corner(a[0], a[1], z1)];
      return { pts, depth: (pts[0]!.y + pts[1]!.y) / 2, shade: i % 2 === 0 ? SIDE_A : SIDE_B };
    })
    .sort((m, n) => m.depth - n.depth);
  for (const fc of faces.slice(1)) {
    g.poly(fc.pts).fill({ color: fc.shade });
    g.poly(fc.pts).stroke({ width: 0.02, color: OUTLINE, alpha: 0.9, join: 'round' });
  }
  const top = cs.map((a) => corner(a[0], a[1], z1));
  g.poly(top).fill({ color: TOP });
  g.poly(top).stroke({ width: 0.02, color: OUTLINE, alpha: 0.9, join: 'round' });
  if (tint > 0) {
    for (const fc of faces.slice(1)) g.poly(fc.pts).fill({ color: 0xffffff, alpha: tint * 0.5 });
    g.poly(top).fill({ color: 0xffffff, alpha: tint * 0.6 });
  }
}

/** A rough boulder: an irregular rounded body with a lit side, a dark underside and a few chips. `look` picks its shape. */
function boulder(
  g: Graphics,
  P: Project,
  x: number,
  y: number,
  z: number,
  r: number,
  look: number,
  spin: number,
): void {
  const c = P(x, y, z);
  const n = 9;
  const pts: Point[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + spin;
    const wob = 0.82 + 0.26 * Math.abs(Math.sin(i * (1.7 + look * 0.6) + look));
    pts.push({ x: c.x + Math.cos(a) * r * wob, y: c.y + Math.sin(a) * r * wob * 0.9 });
  }
  g.poly(pts).fill({ color: SIDE_B });
  g.poly(pts).stroke({ width: 0.03, color: OUTLINE, alpha: 0.95, join: 'round' });
  g.circle(c.x - r * 0.25, c.y - r * 0.3, r * 0.62).fill({ color: SIDE_A, alpha: 0.9 });
  g.circle(c.x - r * 0.38, c.y - r * 0.42, r * 0.3).fill({ color: TOP, alpha: 0.85 });
  const cut = spin + look;
  g.moveTo(c.x + Math.cos(cut) * r * 0.2, c.y + Math.sin(cut) * r * 0.2)
    .lineTo(c.x + Math.cos(cut + 0.5) * r * 0.75, c.y + Math.sin(cut + 0.5) * r * 0.75)
    .stroke({ width: 0.02, color: OUTLINE, alpha: 0.7 });
}

/** Cracks across a prism's face, more of them the more it is worn down. */
function cracks(g: Graphics, P: Project, w: StoneWall, height: number, damage: number): void {
  const n = Math.floor(damage * 7);
  const px = -w.dirY;
  const py = w.dirX;
  const hw = w.spec.widthM / 2;
  const hd = w.spec.thicknessM / 2;
  for (let i = 0; i < n; i++) {
    const u = ((i * 0.37 + 0.13) % 1) * 2 - 1;
    const a = P(w.x + w.dirX * hd + px * hw * u, w.y + w.dirY * hd + py * hw * u, height * 0.95);
    const m = P(
      w.x + w.dirX * hd + px * hw * (u + 0.08 * ((i % 3) - 1)),
      w.y + w.dirY * hd + py * hw * (u + 0.08),
      height * 0.5,
    );
    const b = P(w.x + w.dirX * hd + px * hw * (u - 0.05), w.y + w.dirY * hd + py * hw * (u - 0.05), height * 0.05);
    g.moveTo(a.x, a.y).lineTo(m.x, m.y).lineTo(b.x, b.y).stroke({ width: 0.025, color: OUTLINE, alpha: 0.85 });
  }
}

/** A puff of dust at floor point (x, y): soft, fading discs. */
function puff(f: Graphics, x: number, y: number, r: number, alpha: number): void {
  f.circle(x, y, r).fill({ color: DUST, alpha: alpha * 0.35 });
  f.circle(x, y, r * 0.6).fill({ color: DUST, alpha: alpha * 0.3 });
}

/** A warning ring on the floor that pulses and fills in as the time runs out. */
function warnRing(f: Graphics, x: number, y: number, r: number, k: number, t: number): void {
  const pulse = 0.55 + 0.45 * Math.sin(t * 16);
  f.circle(x, y, r).fill({ color: GOLD, alpha: 0.1 + 0.2 * k });
  f.circle(x, y, r).stroke({ width: 0.06, color: 0xffd36a, alpha: 0.45 + 0.4 * pulse });
  f.circle(x, y, r * (1 - 0.75 * k)).stroke({ width: 0.035, color: 0xfff0c8, alpha: 0.7 });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + t;
    f.moveTo(x + Math.cos(a) * r * 0.2, y + Math.sin(a) * r * 0.2)
      .lineTo(x + Math.cos(a + 0.2) * r * 0.9, y + Math.sin(a + 0.2) * r * 0.9)
      .stroke({ width: 0.03, color: OUTLINE, alpha: 0.5 * k });
  }
}

function drawWall(f: Graphics, P: Project, layer: StoneLayer, w: StoneWall, t: number): void {
  const d = w.spec;
  const full = 1.7;
  const rise = w.phase === 'rise' ? ease(w.ageS / d.riseS) : 1;
  const crumble = w.phase === 'crumble' ? clamp01(w.crumbleS / CRUMBLE_S) : 0;
  const h = full * rise * (1 - crumble * 0.9);
  const dir = { x: w.dirX, y: w.dirY };
  const g = layer({ x: w.x, y: w.y });
  const hurt = clamp01(1 - w.hurtS / 0.15);
  if (rise < 1) puff(f, w.x, w.y, d.widthM * 0.4 * rise, 0.7 * (1 - rise));
  f.ellipse(w.x, w.y, d.widthM * 0.6, d.thicknessM * 0.9).fill({ color: 0x000000, alpha: 0.25 * rise });
  if (h <= 0.01) return;
  // The wall is built of three chunky blocks side by side, each a little off in height, so it reads as rough-hewn stone and splits along them when it breaks.
  const px = -w.dirY;
  const py = w.dirX;
  const blocks = 3;
  const bw = d.widthM / blocks;
  for (let i = 0; i < blocks; i++) {
    const off = (i - (blocks - 1) / 2) * bw;
    const bh = h * (0.9 + 0.1 * Math.sin(i * 2.1 + 1));
    const drop = crumble * (0.4 + 0.3 * ((i * 5) % 3));
    prism(
      g,
      P,
      { x: w.x + px * off, y: w.y + py * off },
      dir,
      d.thicknessM / 2,
      bw / 2 - 0.02,
      -drop,
      Math.max(0.05, bh - drop),
      hurt,
      crumble * (i - 1) * 0.15,
    );
  }
  const damage = 1 - wallHealth(w);
  if (damage > 0.1 && crumble === 0) cracks(g, P, w, h, damage);
  if (w.phase === 'slide') {
    for (let i = 0; i < 3; i++)
      puff(
        f,
        w.x - w.dirX * (d.thicknessM / 2 + 0.2 * i) + px * (i - 1) * 0.8,
        w.y - w.dirY * (d.thicknessM / 2 + 0.2 * i) + py * (i - 1) * 0.8,
        0.3 + 0.1 * i,
        0.6,
      );
  }
  if (crumble > 0) {
    for (let i = 0; i < 8; i++) {
      const a = i * 0.9 + w.x;
      const fall = crumble * crumble;
      const p = P(
        w.x + Math.cos(a) * crumble * 1.1,
        w.y + Math.sin(a) * crumble * 0.8,
        Math.max(0, 0.9 - fall * 1.2 + 0.4 * Math.sin(crumble * 3 + i)),
      );
      g.circle(p.x, p.y, 0.09 + 0.03 * (i % 3)).fill({ color: i % 2 ? SIDE_A : SIDE_B });
    }
  }
  void t;
}

function drawRock(f: Graphics, P: Project, layer: StoneLayer, r: StoneRock, t: number): void {
  const g = layer({ x: r.x, y: r.y }, 0.01);
  const radius = r.spec.radiusM * 1.1;
  if (r.phase === 'burst') {
    const k = clamp01(r.burstS / ROCK_BURST_S);
    puff(f, r.x, r.y, 0.4 + k * 1.2, 1 - k);
    for (let i = 0; i < 7; i++) {
      const a = i * 0.9 + r.index;
      const p = P(
        r.x + Math.cos(a) * k * 1.2,
        r.y + Math.sin(a) * k * 0.9,
        Math.max(0, r.z + 0.4 * Math.sin(k * 3) - k * k * 0.6),
      );
      g.circle(p.x, p.y, 0.1 * (1 - k * 0.5)).fill({ color: i % 2 ? SIDE_A : SIDE_B, alpha: 1 - k });
    }
    return;
  }
  const rise = r.phase === 'rise' ? ease(r.ageS / r.spec.riseS) : 1;
  const z = r.phase === 'rise' ? r.z : r.z;
  f.ellipse(r.x, r.y, radius * 0.9, radius * 0.5).fill({ color: 0x000000, alpha: 0.3 * rise });
  if (r.phase === 'rise') puff(f, r.x, r.y, radius * (1.5 - rise), 0.6 * (1 - rise));
  if (r.phase === 'fly') {
    for (let i = 1; i <= 4; i++) {
      const p = P(r.x - r.vx * 0.03 * i, r.y - r.vy * 0.03 * i, z);
      g.circle(p.x, p.y, radius * (1 - i * 0.18)).fill({ color: DUST, alpha: 0.28 - i * 0.05 });
    }
  }
  boulder(g, P, r.x, r.y, z, radius * (0.5 + 0.5 * rise), r.look, r.spin + t * 0);
  void ROCK_HOVER_M;
}

/**
 * One continuous ridge of rock (owner, 12/12/2026): the slabs are drawn as pieces of the same formation, each joined to its neighbours at a shared height,
 * wider at the foot than on its flat top (a squat mountain ridge, not separate blocks). Each piece is drawn in its own depth layer so fighters and
 * furniture in front of or behind any part of the ridge are drawn correctly. The ends are capped.
 */
function ridgePiece(
  g: Graphics,
  P: Project,
  c: Point,
  dir: Point,
  halfAlong: number,
  halfAcross: number,
  hBack: number,
  hFront: number,
  capBack: boolean,
  capFront: boolean,
  seed: number,
): void {
  const px = -dir.y;
  const py = dir.x;
  const inset = 0.78;
  const at = (a: number, b: number, z: number): Point => P(c.x + dir.x * a + px * b, c.y + dir.y * a + py * b, z);
  const foot = (a: number, b: number): Point => at(a, b, 0);
  const crest = (a: number, b: number, h: number): Point => at(a, b * inset, h);
  const left = [
    foot(-halfAlong, -halfAcross),
    foot(halfAlong, -halfAcross),
    crest(halfAlong, -halfAcross, hFront),
    crest(-halfAlong, -halfAcross, hBack),
  ];
  const right = [
    foot(-halfAlong, halfAcross),
    foot(halfAlong, halfAcross),
    crest(halfAlong, halfAcross, hFront),
    crest(-halfAlong, halfAcross, hBack),
  ];
  const faces = [
    { pts: left, depth: (left[0]!.y + left[1]!.y) / 2, shade: SIDE_B },
    { pts: right, depth: (right[0]!.y + right[1]!.y) / 2, shade: SIDE_A },
  ].sort((m, n) => m.depth - n.depth);
  const caps: Point[][] = [];
  if (capBack)
    caps.push([
      foot(-halfAlong, -halfAcross),
      foot(-halfAlong, halfAcross),
      crest(-halfAlong, halfAcross, hBack),
      crest(-halfAlong, -halfAcross, hBack),
    ]);
  if (capFront)
    caps.push([
      foot(halfAlong, -halfAcross),
      foot(halfAlong, halfAcross),
      crest(halfAlong, halfAcross, hFront),
      crest(halfAlong, -halfAcross, hFront),
    ]);
  for (const f of faces) g.poly(f.pts).fill({ color: f.shade });
  for (const cap of caps) {
    g.poly(cap).fill({ color: DARK });
    g.poly(cap).stroke({ width: 0.02, color: OUTLINE, alpha: 0.85, join: 'round' });
  }
  const top = [
    crest(-halfAlong, -halfAcross, hBack),
    crest(halfAlong, -halfAcross, hFront),
    crest(halfAlong, halfAcross, hFront),
    crest(-halfAlong, halfAcross, hBack),
  ];
  g.poly(top).fill({ color: TOP });
  // Only the long edges are outlined (no seam between neighbouring pieces), so the ridge reads as one rock.
  for (const f of faces) {
    const [f0, f1, f2, f3] = f.pts as [Point, Point, Point, Point];
    g.moveTo(f0.x, f0.y).lineTo(f1.x, f1.y).stroke({ width: 0.025, color: OUTLINE, alpha: 0.85, cap: 'round' });
    g.moveTo(f3.x, f3.y).lineTo(f2.x, f2.y).stroke({ width: 0.025, color: OUTLINE, alpha: 0.85, cap: 'round' });
  }
  g.moveTo(top[0]!.x, top[0]!.y).lineTo(top[1]!.x, top[1]!.y).stroke({ width: 0.02, color: OUTLINE, alpha: 0.6 });
  g.moveTo(top[3]!.x, top[3]!.y).lineTo(top[2]!.x, top[2]!.y).stroke({ width: 0.02, color: OUTLINE, alpha: 0.6 });
  // Rough faces: a few jagged cracks and a lighter chipped patch on the lit side, placed from the piece's own seed so they never flicker.
  for (const f of faces) {
    const [f0, f1, f2, f3] = f.pts as [Point, Point, Point, Point];
    for (let i = 0; i < 2; i++) {
      const u = 0.2 + ((seed * 0.37 + i * 0.41) % 0.6);
      const a = { x: f3.x + (f2.x - f3.x) * u, y: f3.y + (f2.y - f3.y) * u };
      const m = {
        x: (f0.x + (f1.x - f0.x) * (u + 0.1) + a.x) / 2,
        y: (f0.y + (f1.y - f0.y) * (u + 0.1) + a.y) / 2 + 0.05,
      };
      const e = { x: f0.x + (f1.x - f0.x) * (u - 0.05), y: f0.y + (f1.y - f0.y) * (u - 0.05) };
      g.moveTo(a.x, a.y)
        .lineTo(m.x + 0.06, m.y)
        .lineTo(e.x, e.y)
        .stroke({ width: 0.02, color: OUTLINE, alpha: 0.6 });
    }
  }
}

function drawLine(f: Graphics, P: Project, layer: StoneLayer, l: StoneLine): void {
  const d = l.spec;
  const dir = { x: l.dirX, y: l.dirY };
  /** The ridge's crest height at a distance along the line: one smooth, uneven profile shared by every piece. */
  const crest = (dist: number): number => 0.9 + 0.1 * Math.sin(dist * 0.9) + 0.05 * Math.sin(dist * 2.3);
  const heightOf = (i: number): number => {
    const s = l.slabs[i];
    if (!s) return 0;
    const rise = ease(s.ageS / 0.12);
    const sink = clamp01((s.ageS - d.lingerS) / 0.4);
    return rise * (1 - sink);
  };
  for (let i = 0; i < l.slabs.length; i++) {
    const s = l.slabs[i]!;
    const k = heightOf(i);
    const h = k * crest(d.startM + i * d.segM);
    const rise = ease(s.ageS / 0.12);
    const sink = clamp01((s.ageS - d.lingerS) / 0.4);
    puff(f, s.x, s.y, 0.5 + 0.4 * (1 - rise), 0.8 * (1 - clamp01(s.ageS / 0.5)));
    if (h < 0.04) continue;
    const g = layer({ x: s.x, y: s.y });
    f.ellipse(s.x, s.y, d.widthM * 0.55, d.segM * 0.5).fill({ color: 0x000000, alpha: 0.22 * rise * (1 - sink) });
    // Its two ends meet its neighbours at the shared height, so the top runs on unbroken from one piece to the next.
    const edge = (j: number, at: number): number =>
      crest(at) * (j < 0 || j >= l.slabs.length ? k : (heightOf(j) + k) / 2);
    const back = edge(i - 1, d.startM + (i - 0.5) * d.segM);
    const front = edge(i + 1, d.startM + (i + 0.5) * d.segM);
    ridgePiece(
      g,
      P,
      { x: s.x, y: s.y },
      dir,
      d.segM * 0.5,
      d.widthM / 2,
      back,
      front,
      i === 0,
      i === l.slabs.length - 1,
      s.index + 1,
    );
  }
}

/** A stone fist driven up through the floor: a thick forearm column topped with four knuckles and a thumb. */
function fistShape(g: Graphics, P: Project, x: number, y: number, h: number, r: number, facing: Point): void {
  const dir = { x: facing.x, y: facing.y };
  prism(g, P, { x, y }, dir, r * 0.8, r * 0.8, 0, Math.max(0.1, h - r * 1.2), 0, 0);
  const top = h;
  const base = P(x, y, top - r * 0.8);
  g.roundRect(base.x - r * 1.05, base.y - r * 1.5, r * 2.1, r * 1.9, r * 0.5).fill({ color: SIDE_A });
  g.roundRect(base.x - r * 1.05, base.y - r * 1.5, r * 2.1, r * 1.9, r * 0.5).stroke({
    width: 0.04,
    color: OUTLINE,
    alpha: 0.95,
  });
  for (let i = 0; i < 4; i++) {
    const kx = base.x - r * 0.8 + i * r * 0.53;
    g.roundRect(kx - r * 0.24, base.y - r * 1.62, r * 0.48, r * 0.8, r * 0.2).fill({ color: i % 2 ? TOP : SIDE_A });
    g.roundRect(kx - r * 0.24, base.y - r * 1.62, r * 0.48, r * 0.8, r * 0.2).stroke({
      width: 0.03,
      color: OUTLINE,
      alpha: 0.9,
    });
  }
  g.circle(base.x - r * 1.05, base.y - r * 0.4, r * 0.34).fill({ color: SIDE_B });
  g.circle(base.x - r * 1.05, base.y - r * 0.4, r * 0.34).stroke({ width: 0.03, color: OUTLINE, alpha: 0.9 });
}

function drawFist(f: Graphics, P: Project, layer: StoneLayer, fist: StoneFist, t: number): void {
  const d = fist.spec;
  if (fist.phase === 'warn') {
    warnRing(f, fist.x, fist.y, d.radiusM, clamp01(fist.phaseS / d.warnS), t);
    return;
  }
  const full = 3.2;
  const h =
    fist.phase === 'erupt' ? full * ease(fist.phaseS / 0.18) : full * (1 - clamp01(fist.phaseS / PILLAR_SINK_S));
  const g = layer({ x: fist.x, y: fist.y });
  puff(f, fist.x, fist.y, d.radiusM * (0.8 + 0.5 * clamp01(fist.phaseS / 0.4)), 0.6 * (1 - clamp01(fist.phaseS / 0.8)));
  f.circle(fist.x, fist.y, d.radiusM * 1.05).stroke({ width: 0.05, color: OUTLINE, alpha: 0.5 });
  if (h > 0.05) fistShape(g, P, fist.x, fist.y, h, d.radiusM * 0.55, { x: 1, y: 0 });
}

function drawHands(f: Graphics, P: Project, layer: StoneLayer, hd: StoneHands, t: number): void {
  const d = hd.spec;
  const R = d.radiusM;
  let open = 1;
  let rise = 1;
  let broken = 0;
  if (hd.phase === 'warn') {
    const k = clamp01(hd.phaseS / d.warnS);
    warnRing(f, hd.x, hd.y, R, k, t);
    rise = ease(k * 1.4);
  } else if (hd.phase === 'close') open = 1 - ease(hd.phaseS / d.closeS);
  else if (hd.phase === 'hold') open = 0;
  else broken = clamp01(hd.phaseS / 0.5);
  const reach = R * (0.95 * open + 0.25 * (1 - open));
  const g = layer({ x: hd.x, y: hd.y });
  if (hd.phase === 'hold') {
    f.circle(hd.x, hd.y, R * 0.9).fill({ color: GOLD, alpha: 0.12 + 0.08 * Math.sin(t * 20) });
  }
  for (const side of [-1, 1]) {
    const bx = hd.x;
    const by = hd.y + side * reach;
    const hh = (1.9 * rise - broken * 1.2) * (1 - broken * 0.5);
    if (hh <= 0.05) continue;
    const dir = { x: 1, y: 0 };
    const lean = -side * 0.35 * (1 - open) * 0 - side * 0.15 * (1 - open);
    prism(g, P, { x: bx, y: by + side * broken * 0.9 }, dir, R * 0.7, R * 0.28, 0, hh * 0.8, 0, 0);
    // The fingers: four stone columns bending in over the middle as the hand closes.
    for (let i = 0; i < 4; i++) {
      const fx = bx - R * 0.5 + i * (R * 0.33);
      const fy = by - side * R * 0.2 * (1 - open) + side * broken * 0.9;
      prism(
        g,
        P,
        { x: fx, y: fy },
        dir,
        R * 0.12,
        R * 0.1,
        hh * 0.75,
        hh,
        0,
        lean * 2 + (broken > 0 ? side * broken * 0.4 : 0),
      );
    }
  }
  if (broken > 0) {
    for (let i = 0; i < 9; i++) {
      const a = i * 0.7;
      const p = P(
        hd.x + Math.cos(a) * R * broken * 1.1,
        hd.y + Math.sin(a) * R * broken * 1.1,
        Math.max(0, 0.8 - broken * broken),
      );
      g.circle(p.x, p.y, 0.11).fill({ color: i % 2 ? SIDE_A : SIDE_B, alpha: 1 - broken * 0.6 });
    }
    puff(f, hd.x, hd.y, R * (0.5 + broken), 0.7 * (1 - broken));
  }
}

function drawPillar(f: Graphics, P: Project, layer: StoneLayer, p: StonePillar, quakeAge: number, t: number): void {
  const warnS = 0.8;
  if (p.phase === 'wait') {
    const left = p.atS - quakeAge;
    if (left < warnS) warnRing(f, p.x, p.y, p.radiusM, clamp01(1 - left / warnS), t);
    return;
  }
  const full = p.big ? 5 : 3;
  const h = p.phase === 'erupt' ? full * ease(p.phaseS / 0.2) : full * (1 - clamp01(p.phaseS / PILLAR_SINK_S));
  const g = layer({ x: p.x, y: p.y });
  puff(f, p.x, p.y, p.radiusM * (1 + 0.6 * clamp01(p.phaseS / 0.5)), 0.7 * (1 - clamp01(p.phaseS / PILLAR_STAND_S)));
  if (h > 0.05) {
    const jag = { x: Math.cos(p.x * 3), y: Math.sin(p.y * 3) };
    prism(g, P, { x: p.x, y: p.y }, jag, p.radiusM * 0.85, p.radiusM * 0.85, 0, h, 0, p.big ? 0 : 0.1);
    prism(
      g,
      P,
      { x: p.x + 0.2, y: p.y - 0.15 },
      { x: -jag.y, y: jag.x },
      p.radiusM * 0.45,
      p.radiusM * 0.45,
      h * 0.6,
      h * 1.08,
      0,
      -0.05,
    );
  }
}

/** Draw all of Quarrion's stone: floor marks into `f`, solids into depth-sorted layers from `layer`. */
export function drawStone(
  f: Graphics,
  _g: Graphics,
  P: Project,
  world: StoneWorld,
  t: number,
  layer: StoneLayer,
): void {
  for (const w of world.walls) drawWall(f, P, layer, w, t);
  for (const l of world.lines) drawLine(f, P, layer, l);
  for (const fist of world.fists) drawFist(f, P, layer, fist, t);
  for (const h of world.hands) drawHands(f, P, layer, h, t);
  for (const q of world.quakes) {
    // The floor splits outward from the centre over the first part of the quake, with dust rising from the cracks.
    const spread = ease(q.ageS / q.spec.crackS);
    const r = q.spec.radiusM * spread;
    f.circle(q.x, q.y, q.spec.radiusM).fill({ color: DARK, alpha: 0.12 * spread });
    f.circle(q.x, q.y, q.spec.radiusM).stroke({ width: 0.05, color: GOLD, alpha: 0.35 + 0.2 * Math.sin(t * 10) });
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + Math.sin(i * 7.1) * 0.15;
      const mid = r * (0.45 + 0.1 * Math.sin(i * 3.3));
      f.moveTo(q.x, q.y)
        .lineTo(q.x + Math.cos(a + 0.12) * mid, q.y + Math.sin(a + 0.12) * mid)
        .lineTo(q.x + Math.cos(a - 0.05) * r, q.y + Math.sin(a - 0.05) * r)
        .stroke({ width: 0.07, color: OUTLINE, alpha: 0.9 });
      f.moveTo(q.x, q.y)
        .lineTo(q.x + Math.cos(a + 0.12) * mid, q.y + Math.sin(a + 0.12) * mid)
        .lineTo(q.x + Math.cos(a - 0.05) * r, q.y + Math.sin(a - 0.05) * r)
        .stroke({ width: 0.02, color: 0xffd36a, alpha: 0.7 * spread });
      if (spread > 0.2 && i % 2 === 0) puff(f, q.x + Math.cos(a) * r * 0.8, q.y + Math.sin(a) * r * 0.8, 0.35, 0.5);
    }
    for (const p of q.pillars) drawPillar(f, P, layer, p, q.ageS, t);
  }
  for (const r of world.rocks) drawRock(f, P, layer, r, t);
}
