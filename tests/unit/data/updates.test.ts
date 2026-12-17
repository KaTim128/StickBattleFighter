import { describe, expect, it } from 'vitest';
import { LATEST_UPDATE, UPDATES } from '../../../src/data/presentation/updates';

const key = (d: string): number => Number(d.slice(6) + d.slice(3, 5) + d.slice(0, 2));

describe('the menu update record (owner, 12/12/2026; every update kept, 17/12/2026)', () => {
  it('has a newest entry with a DD/MM/YYYY date and at least one line', () => {
    expect(LATEST_UPDATE).toBe(UPDATES[0]);
    expect(LATEST_UPDATE.date).toMatch(/^\d{2}\/\d{2}\/\d{4}$/);
    expect(LATEST_UPDATE.items.length).toBeGreaterThan(0);
  });

  it('gives every entry its own id, so none overwrites another and "seen" is remembered per update', () => {
    const ids = UPDATES.map((u) => u.id);
    expect(ids.every((i) => /^[a-z0-9-]+$/.test(i))).toBe(true);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('lists the newest first (dates never go up as the list goes down)', () => {
    for (let i = 1; i < UPDATES.length; i++)
      expect(key(UPDATES[i - 1]!.date), `${UPDATES[i - 1]!.id} before ${UPDATES[i]!.id}`).toBeGreaterThanOrEqual(
        key(UPDATES[i]!.date),
      );
  });

  it('repeats no line within or across entries', () => {
    const lines = UPDATES.flatMap((u) => u.items);
    expect(new Set(lines).size).toBe(lines.length);
  });

  it('never names a model', () => {
    for (const u of UPDATES) expect(JSON.stringify(u)).not.toMatch(/claude|sonnet|opus|haiku/i);
  });
});
