import { beforeAll, describe, expect, it } from 'vitest';
import { FightSim } from '../../../src/online/fight-sim';
import type { FightSnapshot } from '../../../src/online/snapshot';
import { initPhysics } from '../../../src/physics/physics-world';

/** Online 2 vs 2 with AI bots (owner, 03/12/2026): the server's own fighter AI plays the bot seats; the players' seats still take controls. */
describe('online 2 vs 2 with bots', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  const run = (sim: FightSim, seconds: number): FightSnapshot | undefined => {
    let last: FightSnapshot | undefined;
    for (let i = 0; i < seconds * 20; i++) last = sim.advance(0.05).at(-1) ?? last;
    return last;
  };

  it('two players against two bots: the bots walk up and fight on their own', async () => {
    const sim = await FightSim.create({
      arena: 'office',
      mode: '2v2',
      difficulty: 'hard',
      seats: [
        { fighter: 'inferno' },
        { fighter: 'shroud' },
        { fighter: 'shroud', bot: true },
        { fighter: 'inferno', bot: true },
      ],
    });
    const start = sim.advance(0.05).at(-1);
    const end = run(sim, 6);
    expect(end?.fighters).toHaveLength(4);
    const moved = (seat: number) =>
      Math.hypot(
        end!.fighters[seat]!.x - (start?.fighters[seat]?.x ?? 0),
        end!.fighters[seat]!.y - (start?.fighters[seat]?.y ?? 0),
      );
    expect(moved(2) + moved(3)).toBeGreaterThan(1); // nobody drives the bots but the AI
    sim.dispose();
  });

  it('one player a side with a bot partner each: the bot partners move too', async () => {
    const sim = await FightSim.create({
      arena: 'office',
      mode: '2v2',
      difficulty: 'normal',
      seats: [
        { fighter: 'inferno' },
        { fighter: 'shroud', bot: true },
        { fighter: 'inferno' },
        { fighter: 'shroud', bot: true },
      ],
    });
    const start = sim.advance(0.05).at(-1);
    const end = run(sim, 6);
    const moved = (seat: number) =>
      Math.hypot(
        end!.fighters[seat]!.x - (start?.fighters[seat]?.x ?? 0),
        end!.fighters[seat]!.y - (start?.fighters[seat]?.y ?? 0),
      );
    expect(moved(1) + moved(3)).toBeGreaterThan(1);
    sim.dispose();
  });
});
