/**
 * The two fighters of a team with the least health left, for the top bars while watching a 4 vs 4 (owner, 26/12/2026).
 * A knocked-out fighter gives its bar to the next lowest; with one left there is one bar. A fighter already shown keeps its
 * place, so bars do not trade sides on every blow, and an equal one never pushes it out. The last to fall stays, at 0.
 */
export function weakestTwo<T>(team: readonly T[], shown: readonly T[], hp: (f: T) => number): T[] {
  const alive = team.filter((f) => hp(f) > 0);
  if (alive.length === 0) return shown.slice(0, 1);
  const rank = (f: T): number => (shown.includes(f) ? 0 : 1);
  const low = [...alive].sort((a, b) => hp(a) - hp(b) || rank(a) - rank(b)).slice(0, 2);
  const kept = shown.map((f) => (low.includes(f) ? f : undefined));
  const fresh = low.filter((f) => !shown.includes(f));
  return [kept[0] ?? fresh.shift(), kept[1] ?? fresh.shift()].filter((f) => f !== undefined);
}
