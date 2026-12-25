/**
 * A smooth curve through moments: it never stops between two of them on the way, and never overshoots one it turns back at (monotone cubic).
 * With a `period` the moments are a loop, the last running into the first; without one the curve starts and ends at rest.
 */
export function curveAt(at: readonly number[], v: readonly number[], x: number, period?: number): number {
  const n = at.length;
  const last = n - 1;
  if (period === undefined) {
    if (n === 1 || x <= at[0]!) return v[0]!;
    if (x >= at[last]!) return v[last]!;
  }
  let i = last;
  while (i > 0 && at[i]! > x) i--;
  const next = (k: number): number => (k + 1) % n;
  const gap = (k: number): number => (k < last ? at[k + 1]! - at[k]! : (period ?? 0) + at[0]! - at[last]!);
  const slope = (k: number): number => (v[next(k)]! - v[k]!) / Math.max(1e-6, gap(k));
  const tangent = (k: number): number => {
    if (period === undefined && (k === 0 || k === last)) return 0;
    const before = (k + n - 1) % n;
    const [a, b] = [slope(before), slope(k)];
    if (a * b <= 0) return 0;
    const [g, h] = [gap(before), gap(k)];
    const [w1, w2] = [2 * h + g, h + 2 * g];
    return (w1 + w2) / (w1 / a + w2 / b);
  };
  const j = next(i);
  const h = Math.max(1e-6, gap(i));
  const k = Math.min(1, (x - at[i]!) / h);
  const [k2, k3] = [k * k, k * k * k];
  return (
    (2 * k3 - 3 * k2 + 1) * v[i]! +
    (k3 - 2 * k2 + k) * h * tangent(i) +
    (3 * k2 - 2 * k3) * v[j]! +
    (k3 - k2) * h * tangent(j)
  );
}
