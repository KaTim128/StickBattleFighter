import { describe, expect, it } from 'vitest';
import {
  FINAL_WAVE,
  FIRST_WAVE_DELAY_S,
  HordeDirector,
  INTERMISSION_S,
  waveCounts,
  waveSpec,
} from '../../../src/modes/survival/waves';

const rng = () => 0.5;

describe('zombie waves', () => {
  it('every wave is bigger than the one before, and the types arrive in order', () => {
    const total = (w: number) => Object.values(waveCounts(w)).reduce((a, b) => a + b, 0);
    for (let w = 2; w <= FINAL_WAVE; w++) expect(total(w)).toBeGreaterThan(total(w - 1));
    expect(waveCounts(1).runner).toBe(0);
    expect(waveCounts(1).brute).toBe(0);
    expect(waveCounts(2).runner).toBeGreaterThan(0);
    expect(waveCounts(2).brute).toBe(0);
    expect(waveCounts(3).brute).toBe(1);
    expect(waveCounts(FINAL_WAVE).brute).toBeGreaterThan(waveCounts(3).brute);
  });

  it('a queue holds exactly the wave counts, and arrivals speed up while the cap stays phone friendly', () => {
    const s = waveSpec(6, 1, rng);
    const c = waveCounts(6);
    expect(s.queue.filter((k) => k === 'walker')).toHaveLength(c.walker);
    expect(s.queue.filter((k) => k === 'runner')).toHaveLength(c.runner);
    expect(s.queue.filter((k) => k === 'brute')).toHaveLength(c.brute);
    expect(waveSpec(10, 1, rng).spawnEveryS).toBeLessThan(waveSpec(1, 1, rng).spawnEveryS);
    expect(waveSpec(FINAL_WAVE, 1.6, rng).maxAlive).toBeLessThanOrEqual(22);
  });

  it('difficulty scales the numbers', () => {
    expect(waveCounts(5, 1.6).walker).toBeGreaterThan(waveCounts(5, 0.7).walker);
  });

  it('runs calm → wave → cleared → calm, and wins after the final wave', () => {
    const d = new HordeDirector(1, rng);
    let alive = 0;
    expect(d.step(FIRST_WAVE_DELAY_S - 0.5, alive)).toEqual([]);
    expect(d.phase).toBe('calm');
    let sent = 0;
    for (let w = 1; w <= FINAL_WAVE; w++) {
      // Run the wave: every zombie sent is killed one step later.
      for (let i = 0; i < 4000 && d.phase !== 'won' && !(d.phase === 'calm' && d.wave === w + 1); i++) {
        const out = d.step(0.1, alive);
        sent += out.length;
        alive += out.length;
        if (alive > 0 && i % 3 === 0) {
          alive--;
          d.onKill();
        }
      }
      if (w < FINAL_WAVE) {
        expect(d.phase).toBe('calm');
        expect(d.cleared).toBe(true);
        expect(d.calmS).toBeCloseTo(INTERMISSION_S, 5);
      }
    }
    expect(d.phase).toBe('won');
    expect(d.kills).toBe(sent);
  });

  it('never sends more than the cap alive and a lost run stays lost', () => {
    const d = new HordeDirector(1.6, rng);
    let alive = 0;
    let peak = 0;
    for (let i = 0; i < 300; i++) {
      alive += d.step(0.1, alive).length;
      peak = Math.max(peak, alive);
    }
    expect(peak).toBeLessThanOrEqual(waveSpec(1, 1.6, rng).maxAlive);
    d.lose();
    expect(d.phase).toBe('lost');
    expect(d.step(1, 0)).toEqual([]);
  });

  it('Endless never wins: waves keep coming past the final wave and stay capped', () => {
    const d = new HordeDirector(1, rng, null);
    let alive = 0;
    let peak = 0;
    for (let i = 0; i < 60000 && d.wave <= FINAL_WAVE + 3; i++) {
      const out = d.step(0.1, alive);
      alive += out.length;
      peak = Math.max(peak, alive);
      if (alive > 0 && i % 2 === 0) {
        alive--;
        d.onKill();
      }
    }
    expect(d.wave).toBeGreaterThan(FINAL_WAVE);
    expect(d.phase).not.toBe('won');
    expect(peak).toBeLessThanOrEqual(22);
    expect(waveCounts(FINAL_WAVE + 5).walker).toBeGreaterThan(waveCounts(FINAL_WAVE).walker);
  });

  it('a shorter run length wins on that wave', () => {
    const d = new HordeDirector(1, rng, 2);
    let alive = 0;
    for (let i = 0; i < 20000 && d.phase !== 'won'; i++) {
      alive += d.step(0.1, alive).length;
      if (alive > 0) {
        alive--;
        d.onKill();
      }
    }
    expect(d.phase).toBe('won');
    expect(d.wave).toBe(2);
  });
});
