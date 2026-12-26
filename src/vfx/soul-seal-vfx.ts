import type { Graphics } from 'pixi.js';
import type { SoulSealView } from '../abilities/soul-seal-world';

type Project = (x: number, y: number, z?: number) => { x: number; y: number };

const DEEP = 0x14051f;
const VIOLET = 0x7a35d0;
const BRIGHT = 0xb98cff;
const PALE = 0xecdcff;
/** A linked symbol under a fighter is a little smaller than the one that had to be escaped. */
const LINK_SCALE = 0.75;

/**
 * Soul Tether's death symbol, flat on the floor (`f`, in world metres; the floor layer projects it) with wisps in the air (`g`, at projected points). While it charges a bright arc closes round its rim and its inner star fills in; once linked it
 * rides under the bound fighter, turning and beating, with wisps rising off it.
 */
export function drawSoulSeals(
  f: Graphics,
  g: Graphics,
  P: Project,
  seals: readonly SoulSealView[],
  timeS: number,
): void {
  for (const s of seals) {
    const k = Math.min(1, s.t / Math.max(0.01, s.dur));
    const alpha = s.phase === 'fade' ? 1 - k : 1;
    const charge = s.phase === 'charge' ? k : 1;
    const r = s.radiusM * (s.phase === 'link' ? LINK_SCALE : 1);
    const beat = s.phase === 'link' ? 0.5 + 0.5 * Math.sin(timeS * 7) : 0;
    const at = (a: number, rr: number) => ({ x: s.x + Math.cos(a) * rr, y: s.y + Math.sin(a) * rr });
    const ring = (rr: number, from = 0, to = Math.PI * 2) =>
      Array.from({ length: 37 }, (_, i) => at(from + ((to - from) * i) / 36, rr));
    const path = (pts: readonly { x: number; y: number }[], color: number, width: number, a: number) => {
      f.moveTo(pts[0]!.x, pts[0]!.y);
      for (const p of pts.slice(1)) f.lineTo(p.x, p.y);
      f.stroke({ color, width, alpha: a * alpha });
    };

    f.poly(ring(r).flatMap((p) => [p.x, p.y])).fill({ color: DEEP, alpha: (0.3 + 0.3 * charge) * alpha });
    path(ring(r), VIOLET, 0.07, 0.55 + 0.35 * beat);
    path(ring(r * 0.82), VIOLET, 0.035, 0.6);
    // The charge: a pale arc closing round the rim.
    path(ring(r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * charge), PALE, 0.085, 0.95);
    // A five-pointed star drawn in one stroke, a stroke at a time as it charges.
    const turn = timeS * (s.phase === 'link' ? 0.9 : 0.35);
    for (let i = 0; i < 5; i++) {
      const lit = Math.min(1, Math.max(0, charge * 5 - i));
      const from = at(turn + (i * 4 * Math.PI) / 5, r * 0.82);
      const to = at(turn + ((i + 1) * 4 * Math.PI) / 5, r * 0.82);
      path([from, to], VIOLET, 0.035, 0.4);
      if (lit > 0)
        path([from, { x: from.x + (to.x - from.x) * lit, y: from.y + (to.y - from.y) * lit }], BRIGHT, 0.06, 0.9);
    }
    // Bone-like runes between the rings, turning the other way, waking one by one.
    for (let i = 0; i < 10; i++) {
      const a = -turn * 1.4 + (i / 10) * Math.PI * 2;
      const woken = charge * 10 >= i;
      const colour = woken ? BRIGHT : VIOLET;
      const a0 = woken ? 0.95 : 0.35;
      path([at(a, r * 0.86), at(a, r * 0.97)], colour, 0.045, a0);
      path([at(a - 0.05, r * (i % 2 ? 0.9 : 0.94)), at(a + 0.05, r * (i % 2 ? 0.9 : 0.94))], colour, 0.045, a0);
    }
    // The skull at its heart.
    const u = r * 0.2;
    const bone = (0.25 + 0.6 * charge) * alpha;
    f.ellipse(s.x, s.y - u * 0.15, u, u * 0.85).fill({ color: BRIGHT, alpha: bone });
    f.rect(s.x - u * 0.45, s.y + u * 0.45, u * 0.9, u * 0.45).fill({ color: BRIGHT, alpha: bone });
    for (const side of [-1, 1])
      f.ellipse(s.x + side * u * 0.38, s.y - u * 0.1, u * 0.26, u * 0.24).fill({ color: DEEP, alpha });
    // Wisps rising once it has hold.
    const wisps = s.phase === 'link' ? 7 : Math.round(charge * 4);
    for (let i = 0; i < wisps; i++) {
      const life = (timeS * 0.8 + i * 0.37) % 1;
      const w = at(i * 2.4 + turn, r * 0.7);
      const p = P(w.x, w.y, life * (s.phase === 'link' ? 1.3 : 0.6));
      g.circle(p.x, p.y, 0.07 * (1 - life)).fill({ color: i % 2 ? BRIGHT : PALE, alpha: (1 - life) * 0.8 * alpha });
    }
  }
}
