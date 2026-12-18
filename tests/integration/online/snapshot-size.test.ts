import { beforeAll, describe, expect, it } from 'vitest';
import { FightSim } from '../../../src/online/fight-sim';
import { SERVER_TICK_S } from '../../../src/online/tick';
import { initPhysics } from '../../../src/physics/physics-world';

const IDS = ['inferno', 'shroud', 'necro', 'voltar', 'rampage', 'aerion', 'magix', 'kurojin'];

/**
 * Bandwidth guard (18/12/2026): each player gets one snapshot per server tick, so the cost of a fight is the snapshot size times the tick rate. An 8-seat 4 vs 4 fight
 * with every seat played by the AI measured about 950 bytes per snapshot (about 18 kB/s per player at 20 snapshots a second); the budget is three times that, so only a real growth in what a snapshot carries trips it.
 */
describe('online snapshot size', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('an eight-seat fight stays within a modest per-player data rate', async () => {
    const sim = await FightSim.create({
      arena: 'colosseum',
      mode: '4v4',
      seats: IDS.map((fighter) => ({ fighter, bot: true })),
      difficulty: 'normal',
    });
    let bytes = 0;
    let n = 0;
    for (let i = 0; i < 80; i++)
      for (const s of sim.advance(0.25)) {
        bytes += JSON.stringify({ t: 'snap', s }).length;
        n++;
      }
    sim.dispose();
    expect(n).toBeGreaterThan(50);
    const kbPerS = bytes / n / SERVER_TICK_S / 1024;
    expect(kbPerS).toBeLessThan(55);
  }, 120_000);
});
