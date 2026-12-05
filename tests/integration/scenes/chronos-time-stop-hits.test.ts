import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { SceneManager } from '../../../src/core/scene';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

const STEP = 1 / 60;

/**
 * Planner §4.1 (owner, 05/12/2026): during Time Stop, Chronos (the computer) keeps landing blows on the frozen opponent for the whole window,
 * whatever the starting gap, and the held blows land on resume even if the frozen fighter had its guard up (a fighter held in time cannot guard).
 */
async function timeStop(gapM: number, guard: boolean): Promise<{ held: number; lost: number; stopFrames: number }> {
  const intents = new PlayerIntents();
  const scene = new FightArenaScene(
    { ...TRAINING_YARD, playerStart: { x: 14, y: 13 }, dummyStart: { x: 14 + gapM, y: 13 } },
    new Container(),
    intents,
    () => ({ width: 1280, height: 720 }),
    false,
    { player: 'inferno', opponent: 'chronos', fightBack: true, difficulty: 'expert' },
  );
  const scenes = new SceneManager();
  await scenes.switchTo(() => scene);
  const step = (): void => {
    scenes.update(STEP);
    scenes.render(1, STEP);
  };
  for (let i = 0; i < 12; i++) step();
  scene.dummyFighter.caster!.fillMeter();
  if (guard) intents.meleePress();
  let held = 0;
  let stopFrames = 0;
  let hpAtStop = -1;
  let lost = 0;
  for (let i = 0; i < 60 * 40; i++) {
    step();
    const v = scene.timeStopView;
    if (v.active) {
      if (hpAtStop < 0) hpAtStop = scene.playerFighter.combatant.hp;
      stopFrames++;
      held = Math.max(held, v.held);
    } else if (hpAtStop >= 0) {
      for (let k = 0; k < 6; k++) step();
      lost = hpAtStop - scene.playerFighter.combatant.hp;
      break;
    }
  }
  scenes.clear();
  return { held, lost, stopFrames };
}

describe('Chronos Time Stop: repeated blows on the frozen opponent', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  for (const gapM of [1.1, 1.7, 2.4]) {
    it(`lands several blows from a ${gapM} m start and they all hurt on resume`, async () => {
      const r = await timeStop(gapM, false);
      expect(r.stopFrames, 'Chronos stops time').toBeGreaterThan(60);
      expect(r.held, 'blows held during the stop').toBeGreaterThanOrEqual(4);
      expect(r.lost, 'the held blows hurt when time resumes').toBeGreaterThan(0);
    }, 60_000);
  }

  it('a guard frozen in time does not block the held blows', async () => {
    const open = await timeStop(1.1, false);
    const guarded = await timeStop(1.1, true);
    expect(guarded.held).toBeGreaterThanOrEqual(4);
    // Blocked blows would only chip (a small fraction); unguardable held blows cost about as much as with no guard.
    expect(guarded.lost).toBeGreaterThan(open.lost * 0.5);
  }, 120_000);
});
