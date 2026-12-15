/**
 * Finding the field behind a validation message (owner, 15/12/2026: a button takes the admin straight to the field that caused a genuine error).
 * Pure: the panel gives it the fields it shows and the message it got back; the message may name the setting (its label, "Max health") or its
 * path ("stats.maxHp"). A message that names nothing the panel shows returns null, and the button is not offered.
 */
export interface LocatableField {
  readonly key: string;
  readonly label: string;
}

const norm = (s: string): string => s.toLowerCase();

/** The last part of a field key: `stats:maxHp` is `maxHp`, `ab:a1:payload.burn.dps` is `payload.burn.dps`. */
export function pathOf(key: string): string {
  const parts = key.split(':');
  return parts.length > 2 ? parts.slice(2).join(':') : (parts[1] ?? key);
}

export function findProblemField(problem: string, fields: readonly LocatableField[]): string | null {
  const text = norm(problem);
  let best: { key: string; score: number } | null = null;
  const slot = /\b(a[1-5]|ult)\b/.exec(text)?.[1] ?? null;
  for (const f of fields) {
    let score = 0;
    const label = norm(f.label.replace(/\s*\(.*\)\s*$/, '').trim());
    if (label.length > 2 && text.includes(label)) score = 100 + label.length;
    const path = norm(pathOf(f.key));
    if (score === 0 && path.length > 1) {
      const escaped = path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      if (new RegExp(`(^|[^a-z0-9_])${escaped}($|[^a-z0-9_])`).test(text)) score = 50 + path.length;
    }
    if (score === 0) continue;
    // An ability setting belongs to the slot the message names, when it names one.
    if (f.key.startsWith('ab:') && slot !== null && f.key.split(':')[1] !== slot) continue;
    if (!best || score > best.score) best = { key: f.key, score };
  }
  return best?.key ?? null;
}
