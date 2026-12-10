import { describe, expect, it } from 'vitest';
import { LATEST_UPDATE, UPDATES } from '../../../src/data/presentation/updates';

describe('the menu update note (owner, 12/12/2026)', () => {
  it('has a newest entry with a DD/MM/YYYY date and at least one line', () => {
    expect(LATEST_UPDATE).toBe(UPDATES[0]);
    expect(LATEST_UPDATE.date).toMatch(/^\d{2}\/\d{2}\/\d{4}$/);
    expect(LATEST_UPDATE.items.length).toBeGreaterThan(0);
  });

  it('never names a model', () => {
    for (const u of UPDATES) expect(JSON.stringify(u)).not.toMatch(/claude|sonnet|opus|haiku/i);
  });
});
