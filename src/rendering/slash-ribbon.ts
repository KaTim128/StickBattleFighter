import type { Graphics } from 'pixi.js';

/** Where a blade was at one moment: its tip and the point its streak reaches in to. */
export interface BladeAt {
  readonly x: number;
  readonly y: number;
  readonly ix: number;
  readonly iy: number;
}

const STEPS = 28;

/**
 * The streak of one cut, as one brush stroke along the blade's path: nothing where the cut began, full behind the blade, closing up as it fades (`fade`
 * 1 = just cut, 0 = gone). `bold` widens it. `ink` is the dark under it, or null for none.
 */
export function drawSlashRibbon(
  g: Graphics,
  cut: readonly BladeAt[],
  fade: number,
  bold: number,
  look: { readonly colour: number; readonly edge: number; readonly ink: number | null; readonly alpha?: number },
): void {
  if (cut.length < 2) return;
  const at = (u: number, x: 'x' | 'ix', y: 'y' | 'iy') => {
    const n = Math.min(cut.length - 2, Math.floor(u));
    const [a, b, c, d] = [cut[Math.max(0, n - 1)]!, cut[n]!, cut[n + 1]!, cut[Math.min(cut.length - 1, n + 2)]!];
    const k = u - n;
    const on = (h: number, i: number, j: number, l: number) =>
      0.5 * (2 * i + (j - h) * k + (2 * h - 5 * i + 4 * j - l) * k * k + (3 * i - h - 3 * j + l) * k * k * k);
    return { x: on(a[x], b[x], c[x], d[x]), y: on(a[y], b[y], c[y], d[y]) };
  };
  const stroke = (outer: number, inner: number) => {
    const out: number[] = [];
    const back: number[] = [];
    for (let q = 0; q <= STEPS; q++) {
      const u = (q / STEPS) * (cut.length - 1);
      const tip = at(u, 'x', 'y');
      const root = at(u, 'ix', 'iy');
      const wide = (q / STEPS) ** 0.8 * (0.25 + 0.75 * fade) * bold;
      const [dx, dy] = [root.x - tip.x, root.y - tip.y];
      out.push(tip.x - dx * outer * wide, tip.y - dy * outer * wide);
      back.unshift(tip.x + dx * inner * wide, tip.y + dy * inner * wide);
    }
    return [...out, ...back];
  };
  const alpha = Math.min(1, fade * 2) * (look.alpha ?? 1);
  if (look.ink !== null) g.poly(stroke(0.1, 0.9)).fill({ color: look.ink, alpha });
  g.poly(stroke(0.04, 0.8)).fill({ color: look.colour, alpha });
  g.poly(stroke(0.02, 0.38)).fill({ color: look.edge, alpha });
  g.poly(stroke(0, 0.14)).fill({ color: 0xffffff, alpha });
}
