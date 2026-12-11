import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import type { FighterEntity } from '../../../src/app/scenes/fighter-entity';
import { SceneManager } from '../../../src/core/scene';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

const STEP = 1 / 60;
type Hurdler = {
  aiShouldHurdle(f: FighterEntity, move: { x: number; y: number }): boolean;
  climbing: { solids: { x0: number; y0: number; x1: number; y1: number; topM: number }[] };
};

/** Owner, 13/12/2026: the AI kept jumping at random when an obstacle was in front of it. A hop over furniture is now for being held up by it, and rationed. */
describe('an AI hops furniture only when it is held up, and not again straight away', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('no hop while walking free, one hop when pressed against a low piece, then a pause', async () => {
    const scene = new FightArenaScene(
      TRAINING_YARD,
      new Container(),
      new PlayerIntents(),
      () => ({ width: 1280, height: 720 }),
      false,
      { player: 'inferno', opponent: 'quarrion' },
    );
    const scenes = new SceneManager();
    await scenes.switchTo(() => scene);
    for (let i = 0; i < 210; i++) {
      scenes.update(STEP);
      scenes.render(1, STEP);
    }
    const ai = scene.dummyFighter;
    const w = scene as unknown as Hurdler;
    w.climbing.solids.push({ x0: ai.x + 0.8, y0: ai.y - 0.6, x1: ai.x + 1.6, y1: ai.y + 0.6, topM: 0.5 });
    ai.combo.interrupt(); // between blows
    const ahead = { x: 1, y: 0 };
    ai.aiStuckS = 0; // walking free: the obstacle is ahead but nothing holds it up
    expect(w.aiShouldHurdle(ai, ahead)).toBe(false);
    ai.aiStuckS = 0.3; // pressed against it
    expect(w.aiShouldHurdle(ai, ahead)).toBe(true);
    expect(w.aiShouldHurdle(ai, ahead)).toBe(false); // not again straight away
    scenes.clear();
  }, 60_000);
});
