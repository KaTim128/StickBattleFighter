import { beforeAll, describe, expect, it } from 'vitest';
import { FightSim } from '../../../src/online/fight-sim';
import type { InputFrame } from '../../../src/online/protocol';
import type { FighterSnap } from '../../../src/online/snapshot';
import { SERVER_TICK_HZ } from '../../../src/online/tick';
import { initPhysics } from '../../../src/physics/physics-world';

const frame = (seq: number, over: Partial<InputFrame> = {}): InputFrame => ({
  seq,
  mx: 0,
  my: 0,
  melee: false,
  sprint: false,
  press: [],
  ...over,
});

describe('FightSim (the server fight)', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('sends one snapshot per tick: 20 a second, and acknowledges inputs', async () => {
    const sim = await FightSim.create({ arena: 'colosseum', seats: [{ fighter: 'inferno' }, { fighter: 'shroud' }] });
    let snaps = 0;
    let last = null;
    sim.input(1, frame(7));
    for (let i = 0; i < 60 * 3; i++)
      for (const s of sim.advance(1 / 60)) {
        snaps++;
        last = s;
      }
    expect(snaps).toBe(SERVER_TICK_HZ * 3);
    expect(last!.acked[1]).toBe(7);
    sim.dispose();
  }, 60_000);

  it('seat two walks and punches seat one through input frames alone, and the fight can end', async () => {
    const sim = await FightSim.create({ arena: 'colosseum', seats: [{ fighter: 'inferno' }, { fighter: 'shroud' }] });
    let seq = 0;
    let first = null;
    let last = null;
    for (let t = 0; t < 60 * 120 && !sim.result; t++) {
      const cur = last ?? first;
      if (t % 3 === 0 && cur) {
        const [a, b] = cur.fighters as [FighterSnap, FighterSnap];
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        const d = Math.hypot(dx, dy) || 1;
        sim.input(
          1,
          frame(++seq, { mx: d > 1.2 ? dx / d : 0, my: d > 1.2 ? dy / d : 0, melee: d < 1.6 && (t / 3) % 6 === 0 }),
        );
      }
      for (const s of sim.advance(1 / 60)) {
        first ??= s;
        last = s;
      }
    }
    expect(first).not.toBeNull();
    // Seat two (shroud) moved from where it began, and seat one was hurt by it (it never acts: no input).
    expect(
      Math.hypot(last!.fighters[1]!.x - first!.fighters[1]!.x, last!.fighters[1]!.y - first!.fighters[1]!.y),
    ).toBeGreaterThan(1);
    expect(last!.fighters[0]!.hp).toBeLessThan(first!.fighters[0]!.hp);
    expect(sim.result?.winner).toBe('p2');
    sim.dispose();
  }, 120_000);

  it('a stalled host resumes instead of replaying a burst', async () => {
    const sim = await FightSim.create({ arena: 'colosseum', seats: [{ fighter: 'inferno' }, { fighter: 'shroud' }] });
    expect(sim.advance(30).length).toBeLessThanOrEqual(Math.ceil(0.25 * SERVER_TICK_HZ));
    sim.dispose();
  }, 60_000);

  it('a player whose frames stop is let go of: their fighter stops instead of running on, and the other screens are told', async () => {
    const sim = await FightSim.create({ arena: 'colosseum', seats: [{ fighter: 'inferno' }, { fighter: 'shroud' }] });
    sim.input(0, frame(1, { mx: 1 }));
    sim.takeRelay(0);
    let first = null;
    let late = null;
    for (let t = 0; t < 60 * 4; t++) {
      for (const sn of sim.advance(1 / 60)) {
        first ??= sn;
        if (t >= 60 * 3) late = sn;
      }
    }
    // It walked for a little over a second, then stopped (a steady walk for 4 s would have covered four times as much).
    const a = first!.fighters[0]!;
    const b = late!.fighters[0]!;
    expect(b.x - a.x).toBeGreaterThan(0.5);
    const stopped = sim.takeRelay(0);
    expect(stopped.at(-1)).toMatchObject({ mx: 0, my: 0, melee: false, sprint: false });
    // A new frame from the player still works afterwards.
    expect(sim.input(0, frame(stopped.at(-1)!.seq + 1, { mx: -1 }))).toBe(true);
    sim.dispose();
  }, 60_000);
});
