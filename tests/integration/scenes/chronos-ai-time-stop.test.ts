import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { SceneManager } from '../../../src/core/scene';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

const STEP = 1 / 60;

/**
 * Owner, 04/12/2026: Chronos's computer player should use Time Stop to hit a frozen opponent as often as it can, not dodge about while the
 * arena is stopped. The opponent is Chronos (the computer), the player stands still (the frozen target).
 */
describe('Chronos AI during Time Stop', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('keeps striking the frozen opponent and does not dodge while time is stopped', async () => {
    const intents = new PlayerIntents();
    const scene = new FightArenaScene(
      { ...TRAINING_YARD, playerStart: { x: 14, y: 13 }, dummyStart: { x: 15.2, y: 13 } },
      new Container(),
      intents,
      () => ({ width: 1280, height: 720 }),
      false,
      { player: 'inferno', opponent: 'chronos', fightBack: true, difficulty: 'expert' },
    );
    const scenes = new SceneManager();
    await scenes.switchTo(() => scene);
    const run = (seconds: number) => {
      for (let i = 0; i < Math.round(seconds / STEP); i++) {
        scenes.update(STEP);
        scenes.render(1, STEP);
      }
    };
    run(0.2);
    scene.dummyFighter.caster!.fillMeter();
    let stopFrames = 0;
    let dodgeFrames = 0;
    let attacksThrown = 0;
    let lastAttack: unknown = null;
    for (let i = 0; i < 60 * 25 && stopFrames < 180; i++) {
      run(STEP);
      if (scene.timeStopView.active) {
        stopFrames++;
        if (scene.dummyFighter.combatant.state === 'dodging') dodgeFrames++;
        const atk = scene.dummyFighter.combo.attack;
        if (atk && atk !== lastAttack) attacksThrown++;
        lastAttack = atk;
      }
    }
    expect(stopFrames, 'Chronos stops time with his ultimate').toBeGreaterThan(60);
    expect(dodgeFrames, 'and does not dodge while it is stopped').toBe(0);
    expect(attacksThrown, 'and strikes the frozen opponent').toBeGreaterThan(2);
    scenes.clear();
  }, 60_000);
});
