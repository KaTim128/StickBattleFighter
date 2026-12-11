import type { Graphics } from 'pixi.js';
import type { Projectile } from '../abilities/ability-world';

type Point = { x: number; y: number };
type Project = (x: number, y: number, z?: number) => Point;

/** A horned heart clinging to a target, as the ability world reports it. */
export interface HeartView {
  readonly x: number;
  readonly y: number;
  readonly ageS: number;
  readonly fuseS: number;
}

/**
 * Crazella's shots, drawn from the ability world's state: Sweet Kiss's pink heart in flight, the horned red heart that clings and swells until it bursts,
 * Lights Out's tumbling cloth and Flying Handbag's spinning bag with its sharp contents. Flat shapes in the same units as the other projectile art.
 */
const OUTLINE = 0x3a1224;
const PINK = 0xff6fa8;
const PINK_LIGHT = 0xffd0e2;
const RED = 0xe0243e;
const RED_DARK = 0x7a0f22;

/** The classic heart outline as a closed polygon, centred on (cx, cy), `r` wide, point down. */
function heartPoints(cx: number, cy: number, r: number, rot = 0): number[] {
  const out: number[] = [];
  const n = 28;
  const cos = Math.cos(rot);
  const sin = Math.sin(rot);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const hx = 16 * Math.sin(a) ** 3;
    const hy = -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a));
    const x = (hx / 17) * r;
    const y = (hy / 17) * r;
    out.push(cx + x * cos - y * sin, cy + x * sin + y * cos);
  }
  return out;
}

function heart(g: Graphics, c: Point, r: number, fill: number, rot = 0): void {
  g.poly(heartPoints(c.x, c.y, r, rot)).fill(fill);
  g.poly(heartPoints(c.x, c.y, r, rot)).stroke({ width: r * 0.14, color: OUTLINE, join: 'round' });
  g.ellipse(c.x - r * 0.3, c.y - r * 0.25, r * 0.16, r * 0.1).fill({ color: 0xffffff, alpha: 0.7 });
}

const HEIGHT_M = 1.0;

/** Draw this shot if it is one of Crazella's; false leaves it to the usual projectile art. */
export function cheerProjectile(g: Graphics, P: Project, p: Projectile, t: number): boolean {
  const id = p.def.vfx;
  if (id !== 'sweet-kiss' && id !== 'lights-out' && id !== 'flying-handbag') return false;
  const c = P(p.x, p.y, HEIGHT_M);
  if (id === 'sweet-kiss') {
    p.trail.forEach((q, i) => {
      const k = (i + 1) / (p.trail.length + 1);
      const tc = P(q.x, q.y, HEIGHT_M);
      heart(g, tc, 0.12 * k, PINK_LIGHT);
    });
    const pulse = 1 + 0.12 * Math.sin(t * 22);
    g.circle(c.x, c.y, 0.5 * pulse).fill({ color: PINK, alpha: 0.22 });
    heart(g, c, 0.36 * pulse, PINK, Math.sin(t * 9) * 0.25);
  } else if (id === 'lights-out') {
    // A cloth: a flapping rectangle with a wavy hem, tumbling through the air.
    const rot = t * 14;
    const flap = Math.sin(t * 30) * 0.08;
    const half = 0.34;
    const pts: number[] = [];
    for (const [x, y] of [
      [-half, -half * 0.7],
      [half, -half * 0.7 + flap],
      [half, half * 0.7 - flap],
      [-half, half * 0.7],
    ] as const) {
      pts.push(c.x + x * Math.cos(rot) - y * Math.sin(rot), c.y + x * Math.sin(rot) + y * Math.cos(rot));
    }
    g.poly(pts).fill(0xf4e3ee);
    g.poly(pts).stroke({ width: 0.035, color: OUTLINE, join: 'round' });
    g.moveTo(pts[0]!, pts[1]!).lineTo(pts[4]!, pts[5]!).stroke({ width: 0.03, color: 0xd99ab8 });
  } else {
    // The handbag: a pink body with a gold clasp, a strap, and blades and needles poking out of the top; it spins end over end.
    const rot = t * 17;
    const at = (x: number, y: number): Point => ({
      x: c.x + x * Math.cos(rot) - y * Math.sin(rot),
      y: c.y + x * Math.sin(rot) + y * Math.cos(rot),
    });
    for (const [x0, y0, x1, y1] of [
      [-0.1, -0.08, -0.2, -0.3],
      [0, -0.08, 0.02, -0.34],
      [0.1, -0.08, 0.22, -0.28],
    ] as const) {
      const a = at(x0, y0);
      const b = at(x1, y1);
      g.moveTo(a.x, a.y).lineTo(b.x, b.y).stroke({ width: 0.04, color: 0xdfe4ee, cap: 'round' });
    }
    const body = [at(-0.24, -0.1), at(0.24, -0.1), at(0.28, 0.2), at(-0.28, 0.2)].flatMap((q) => [q.x, q.y]);
    g.poly(body).fill(PINK);
    g.poly(body).stroke({ width: 0.04, color: OUTLINE, join: 'round' });
    const clasp = at(0, -0.02);
    g.circle(clasp.x, clasp.y, 0.045).fill(0xffd36a);
  }
  return true;
}

/** Sweet Kiss's heart on its target: red and horned, beating faster and swelling as the fuse runs out. */
export function drawHearts(g: Graphics, P: Project, hearts: readonly HeartView[], t: number): void {
  for (const h of hearts) {
    const k = Math.min(1, h.ageS / Math.max(0.01, h.fuseS));
    const beat = 1 + (0.1 + 0.25 * k) * Math.sin(t * (10 + 26 * k));
    const c = P(h.x, h.y, 1.75);
    const r = (0.2 + 0.16 * k) * beat;
    g.circle(c.x, c.y, r * 1.9).fill({ color: RED, alpha: 0.15 + 0.2 * k });
    // The horns first, so the heart sits over their roots.
    for (const side of [-1, 1] as const) {
      g.poly([
        c.x + side * r * 0.35,
        c.y - r * 0.75,
        c.x + side * r * 0.85,
        c.y - r * 1.5,
        c.x + side * r * 0.95,
        c.y - r * 0.55,
      ])
        .fill(RED_DARK)
        .stroke({ width: r * 0.1, color: OUTLINE, join: 'round' });
    }
    heart(g, c, r, RED);
  }
}
