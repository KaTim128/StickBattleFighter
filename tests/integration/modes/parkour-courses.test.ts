import { beforeAll, describe, expect, it } from 'vitest';
import { COURSES } from '../../../src/modes/parkour/course';
import { initPhysics } from '../../../src/physics/physics-world';
import { makeBot, STEP, setupCourse } from './parkour-bot';

describe('parkour courses on the real fight engine: a player-like bot finishes every course', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  // Every course with a nimble fighter, a heavy one (the shortest hop) and one with a double jump.
  const cases: [string, number][] = [
    ['kenshiro', 0],
    ['goliath', 0],
    ['kenshiro', 1],
    ['goliath', 1],
    ['aerion', 1],
    ['kenshiro', 2],
    ['goliath', 2],
    ['aerion', 2],
  ];
  for (const [fighter, ci] of cases) {
    const course = COURSES[ci]!;
    it(`${fighter} finishes ${course.name}`, async () => {
      const { intents, scene, scenes, tick } = await setupCourse(fighter, course);
      const bot = makeBot(scene, intents, course);
      const run = scene.course!;
      for (let i = 0; i < 400 / STEP && run.phase !== 'finished'; i++) {
        bot();
        tick();
      }
      const log = `phase ${run.phase} progress ${run.progress}/${course.pads.length - 1} falls ${run.falls} t ${run.clockS.toFixed(0)}s`;
      expect(run.phase, log).toBe('finished');
      scenes.clear();
    }, 600_000);
  }
});
