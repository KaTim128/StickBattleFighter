import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { BUILT_IN_LIBRARY } from '../../../src/characters/library';
import { playableFighters } from '../../../src/characters/roster';
import { SceneManager } from '../../../src/core/scene';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

const STEP = 1 / 60;
const fighterIds = playableFighters(BUILT_IN_LIBRARY).map((c) => c.id);

describe('every fighter fights during a Punch Clash', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it.each(fighterIds)(
    '%s throws strikes with its arms and does not stand frozen',
    async (id) => {
      const scene = new FightArenaScene(
        TRAINING_YARD,
        new Container(),
        new PlayerIntents(),
        () => ({ width: 1280, height: 720 }),
        false,
        { player: id, opponent: 'inferno' },
      );
      const scenes = new SceneManager();
      await scenes.switchTo(() => scene);
      for (let i = 0; i < 210; i++) {
        scenes.update(STEP);
        scenes.render(1, STEP);
      }
      scene.clashes.start();
      let minReach = Infinity;
      let maxReach = -Infinity;
      for (let i = 0; i < 150; i++) {
        scenes.update(STEP);
        scenes.render(1, STEP);
        if (i < 30) continue; // past the face-off
        const fists = scene.playerFighter.view?.limbTips().fists ?? [];
        for (const f of fists) {
          minReach = Math.min(minReach, f.x);
          maxReach = Math.max(maxReach, f.x);
        }
      }
      // Its own fighting style: the clash uses the fighter's own jab and hook clips.
      const ids = scene.playerFighter.def.animation.clipIds;
      expect(ids.ClashLoop.length > 0).toBe(true);
      expect(ids.ClashLoop).toEqual(expect.arrayContaining([ids.Jab[0]]));
      expect(scene.clashes.active).toBe(true);
      // The hands travel out and back: a still fighter would show almost no spread.
      expect(maxReach - minReach, `${id} hand travel`).toBeGreaterThan(0.25);
      scenes.clear();
    },
    60_000,
  );
});
