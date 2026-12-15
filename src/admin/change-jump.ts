import type { ChangeRow } from '../config/config-diff';

/**
 * Where a recorded change lives (owner, 15/12/2026: every change in the change list has a button that takes the admin to the exact setting). A change row's key is
 * `<fighter>|<category>|<sub>|<path>`; the fighter panel names its fields `stats:<path>`, `ab:<slot>:<path>` and so on. Pure, so a test can check every category.
 */
export type ChangeTarget =
  | { readonly kind: 'fighter'; readonly fighter: string; readonly fieldKey: string; readonly slot?: string }
  | { readonly kind: 'setting'; readonly settingId: string };

export function changeTarget(row: Pick<ChangeRow, 'key' | 'kind'>): ChangeTarget | null {
  const [who, category, sub = '', path = ''] = row.key.split('|');
  if (row.kind === 'setting' || category === 'setting') return path ? { kind: 'setting', settingId: path } : null;
  if (!who || !path) return null;
  switch (category) {
    case 'stats':
      return { kind: 'fighter', fighter: who, fieldKey: `stats:${path}` };
    case 'ai':
      return { kind: 'fighter', fighter: who, fieldKey: `ai:${path}` };
    case 'brain':
      return { kind: 'fighter', fighter: who, fieldKey: `brain:${path}` };
    case 'definition':
      return { kind: 'fighter', fighter: who, fieldKey: `def:${path}` };
    case 'moves':
      return sub ? { kind: 'fighter', fighter: who, fieldKey: `move:${sub}:${path}` } : null;
    case 'abilities':
      return sub ? { kind: 'fighter', fighter: who, fieldKey: `ab:${sub}:${path}`, slot: sub } : null;
    default:
      return null;
  }
}
