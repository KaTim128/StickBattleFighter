import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { SceneManager } from '../../../src/core/scene';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

const STEP = 1 / 60;
/**
 * Owner, 20/12/2026: Bohemeth jumped straight through a wrecked trailer. A jump taken while already touching the side let the body slip in (the pass-over rule only stopped
 * fighters that entered from outside), and one that cleared the top could drop down inside. Nobody ends inside a piece taller than their jump; a jump high enough to clear it
 * (Aerion) lands beyond it.
 */
describe('jumping against scenery', () => {
  beforeAll(async () => {
    await initPhysics();
  });
  for (const id of ['bohemeth', 'aerion', 'rampage', 'goliath', 'inferno']) {
    it(`${id} never ends inside the trailer`, async () => {
      const intents = new PlayerIntents();
      const scene = new FightArenaScene(
        {
          ...TRAINING_YARD,
          props: [{ kind: 'wrecked-trailer', x: 20, y: 8 }],
          playerStart: { x: 12, y: 8 },
          dummyStart: { x: 28, y: 17 },
        },
        new Container(),
        intents,
        () => ({ width: 1280, height: 720 }),
        false,
        { player: id },
      );
      const scenes = new SceneManager();
      await scenes.switchTo(() => scene);
      const p = scene.playerFighter;
      let inside = 0;
      let maxH = 0;
      for (let i = 0; i < 60 * 8; i++) {
        intents.setMove('t', { x: 1, y: 0 });
        if (i % 20 === 0) intents.pressJump();
        scenes.update(STEP);
        scenes.render(1, STEP);
        maxH = Math.max(maxH, p.hop.heightM);
        if (p.x > 15.9 && p.x < 24.1 && Math.abs(p.y - 8) < 1.2 && p.hop.heightM < 2.9) inside++;
      }
      expect(inside, `${id} ended up inside the trailer`).toBe(0);
      if (id !== 'aerion') expect(p.x, `${id} passed through`).toBeLessThan(16);
    });
  }
});
