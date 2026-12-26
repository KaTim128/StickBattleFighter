import { beforeAll, describe, expect, it } from 'vitest';
import type { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { FightSim } from '../../../src/online/fight-sim';
import type { InputFrame } from '../../../src/online/protocol';
import type { FightSnapshot } from '../../../src/online/snapshot';
import { initPhysics } from '../../../src/physics/physics-world';

/** Zanei online (owner, 23/12/2026): the server owns his shadows, and only the ones he blinds are told that they are. */
describe('online: Zanei', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('sends his clones, his statue and the veil over an opponent in the snapshot, and lets them go again', async () => {
    const sim = await FightSim.create({
      arena: 'colosseum',
      seats: [{ fighter: 'zanei' }, { fighter: 'inferno' }],
    });
    let last: FightSnapshot | null = null;
    const kinds = new Set<string>();
    let blinded = 0;
    let self = 0;
    const run = (s: number) => {
      for (let i = 0; i < s * 60; i++)
        for (const snap of sim.advance(1 / 60)) {
          last = snap;
          for (const shade of snap.shades ?? []) kinds.add(shade.kind);
          blinded = Math.max(blinded, snap.fighters[1]!.vl?.[0] ?? 0);
          self = Math.max(self, snap.fighters[0]!.vl?.[0] ?? 0);
        }
    };
    let seq = 0;
    const input = (over: Partial<InputFrame>) =>
      sim.input(0, { seq: ++seq, mx: 0, my: 0, melee: false, sprint: false, press: [], ...over } as InputFrame);
    run(6); // past the countdown
    const { playerFighter: me, dummyFighter: foe } = (sim as unknown as { scene: FightArenaScene }).scene;
    me.body!.setTranslation({ x: foe.x - 3, y: foe.y }, true);
    run(0.2);
    input({ press: ['a1'] });
    run(1.2);
    expect(blinded).toBeGreaterThan(1);
    expect(self).toBe(0);
    input({ press: ['a3'] });
    run(0.5);
    input({ press: ['a2'] });
    run(0.8);
    expect(kinds).toContain('statue');
    expect(kinds).toContain('clone');
    run(8);
    expect(last!.shades ?? []).toHaveLength(0);
    sim.dispose();
  }, 60_000);
});
