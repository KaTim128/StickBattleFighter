import { describe, expect, it } from 'vitest';
import { SURVIVAL, type SurvivalInput, SurvivalSim, seeded, WAVES, ZOMBIES } from '../../../src/modes/survival/sim';

const DT = 1 / 60;
const idle: SurvivalInput = { mx: 0, my: 0, burst: false };

function run(sim: SurvivalSim, seconds: number, input: (sim: SurvivalSim) => SurvivalInput = () => idle): void {
  for (let t = 0; t < seconds && sim.phase !== 'won' && sim.phase !== 'lost'; t += DT) sim.step(DT, input(sim));
}

describe('zombie survival', () => {
  it('spawns every zombie of a wave away from the player, at most maxAlive at once', () => {
    const sim = new SurvivalSim(seeded(7));
    let peak = 0;
    for (let i = 0; i < 60 * 8; i++) {
      sim.step(DT, idle);
      peak = Math.max(peak, sim.zombies.length);
      for (const z of sim.zombies)
        if (z.hp === ZOMBIES[z.kind].hp && z.cooldownS === 0.5)
          expect(Math.hypot(z.x - sim.px, z.y - sim.py)).toBeGreaterThan(SURVIVAL.spawnMinM - 4);
    }
    expect(peak).toBeLessThanOrEqual(SURVIVAL.maxAlive);
    expect(peak).toBeGreaterThan(0);
  });

  it('is repeatable: the same seed and inputs give the same result', () => {
    const a = new SurvivalSim(seeded(3));
    const b = new SurvivalSim(seeded(3));
    run(a, 20);
    run(b, 20);
    expect([a.kills, a.hp, a.zombies.length]).toEqual([b.kills, b.hp, b.zombies.length]);
  });

  it('DX07 shoots the nearest zombie by itself and kills count', () => {
    const sim = new SurvivalSim(seeded(1));
    sim.zombies.push({ id: 99, kind: 'walker', x: sim.px + 5, y: sim.py, hp: 40, cooldownS: 5 });
    run(sim, 2);
    expect(sim.kills).toBeGreaterThan(0);
  });

  it('Burst hits a line of zombies in front and then has to cool down', () => {
    const sim = new SurvivalSim(seeded(1));
    sim.facing = 0;
    sim.zombies = [];
    for (let i = 0; i < 3; i++)
      sim.zombies.push({ id: i, kind: 'brute', x: sim.px + 2 + i, y: sim.py, hp: 150, cooldownS: 9 });
    sim.step(DT, { ...idle, burst: true });
    expect(sim.zombies.some((z) => z.hp < 150)).toBe(true);
    expect(sim.burstLeftS).toBeGreaterThan(5);
    const left = sim.burstLeftS;
    sim.step(DT, { ...idle, burst: true });
    // A second press while cooling down does not fire again: the timer only runs down.
    expect(sim.burstLeftS).toBeLessThan(left);
  });

  it('zombies bite, a brute knocks DX07 back, and DX07 can lose', () => {
    const sim = new SurvivalSim(seeded(1));
    sim.zombies = [{ id: 1, kind: 'brute', x: sim.px + 1, y: sim.py, hp: 9999, cooldownS: 0 }];
    const x0 = sim.px;
    sim.step(DT, idle);
    expect(sim.hp).toBe(SURVIVAL.playerHp - ZOMBIES.brute.damage);
    expect(sim.px).toBeLessThan(x0);
    sim.hp = 1;
    sim.zombies = [{ id: 2, kind: 'walker', x: sim.px + 0.5, y: sim.py, hp: 9999, cooldownS: 0 }];
    sim.step(DT, idle);
    expect(sim.phase).toBe('lost');
  });

  it('moves through the waves to extraction, and reaching it wins', () => {
    const sim = new SurvivalSim(seeded(1));
    sim.hp = 1e6; // a god-mode DX07 proves the flow, not the difficulty
    run(sim, 600, (s) => ({ mx: 0, my: 0, burst: s.burstLeftS === 0 }));
    expect(sim.wave).toBe(WAVES.length - 1);
    expect(sim.phase).toBe('extraction');
    sim.px = sim.extraction.x;
    sim.py = sim.extraction.y;
    sim.step(DT, idle);
    expect(sim.phase).toBe('won');
  });

  it('the arena keeps DX07 inside', () => {
    const sim = new SurvivalSim(seeded(1));
    sim.zombies = [];
    for (let i = 0; i < 600; i++) sim.step(DT, { mx: -1, my: -1, burst: false });
    expect(sim.px).toBeGreaterThanOrEqual(0.4);
    expect(sim.py).toBeGreaterThanOrEqual(0.4);
  });
});
