/** Bytes per vertex and where its colour starts: as `figure-model.ts` has them. */
const STRIDE = 24;
const COLOUR = 12;
/** Colours nearer than this are one paint: lighter and darker patches of a hue run together, another hue does not. Dark colours need less to differ. */
const SAME = 32;

type Colour = [number, number, number];
const apart = (a: Colour, b: Colour): number => {
  const [r, g, u] = [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const light = r * 0.3 + g * 0.55 + u * 0.15;
  return Math.hypot(light * 0.55, Math.hypot(r - light, g - light, u - light) * 1.5);
};

/**
 * Paints a body in flat colours (owner, 25/12/2026: the stickmen are 2D again, with their details). Bodies were baked with mottled skin and shaded cloth; each
 * point takes the nearest of the body's own main colours, so an area is one clean fill and a seam, crack or stripe keeps its edge. Fire keeps its fade.
 */
export function flatColours(vertices: Uint8Array, flame: ArrayLike<number>): void {
  const count = vertices.byteLength / STRIDE;
  const burning = new Uint8Array(count);
  for (let i = 0; i < flame.length; i++) burning[flame[i]!] = 1;
  const binOf = (o: number): number =>
    ((vertices[o]! >> 4) << 8) | ((vertices[o + 1]! >> 4) << 4) | (vertices[o + 2]! >> 4);
  // How much there is of each colour, and its mean.
  const bins = new Map<number, [number, number, number, number]>();
  for (let v = 0; v < count; v++) {
    if (burning[v]) continue;
    const o = v * STRIDE + COLOUR;
    const key = binOf(o);
    const b = bins.get(key) ?? [0, 0, 0, 0];
    if (b[3] === 0) bins.set(key, b);
    for (let i = 0; i < 3; i++) b[i]! += vertices[o + i]!;
    b[3]++;
  }
  // The most used colour first; the ones close to it are the same paint.
  const paints: Colour[] = [];
  const paintOf = new Map<number, Colour>();
  for (const [key, [r, g, b, n]] of [...bins].sort((x, y) => y[1][3] - x[1][3])) {
    const own: Colour = [Math.round(r / n), Math.round(g / n), Math.round(b / n)];
    let best: Colour | undefined;
    let near = SAME * (0.3 + (0.7 * Math.max(...own)) / 255);
    for (const p of paints) {
      const d = apart(p, own);
      if (d < near) {
        near = d;
        best = p;
      }
    }
    if (!best) paints.push(own);
    paintOf.set(key, best ?? own);
  }
  for (let v = 0; v < count; v++) {
    if (burning[v]) continue;
    const o = v * STRIDE + COLOUR;
    vertices.set(paintOf.get(binOf(o))!, o);
  }
}
