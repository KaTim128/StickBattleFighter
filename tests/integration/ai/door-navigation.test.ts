import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { HOUSE_FIGHT } from '../../../src/arenas/house-fight';
import { SceneManager } from '../../../src/core/scene';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

/** Owner, 02/12/2026: an AI whose foe is in the next room walks to the door and through it; it does not pound the wall. */
describe('the AI finds the door in The House', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('a fighter in the north bedroom walks out of its door to the foe in the living room, never hitting through the wall', async () => {
    const scene = new FightArenaScene(
      { ...HOUSE_FIGHT, props: [] },
      new Container(),
      new PlayerIntents(),
      () => ({ width: 1280, height: 720 }),
      false,
      {
        player: 'inferno',
        opponent: 'shroud',
        difficulty: 'hard',
        match: { spectate: true },
      },
    );
    const scenes = new SceneManager();
    await scenes.switchTo(() => scene);
    for (let i = 0; i < 60 * 6; i++) scenes.update(1 / 60);
    const a = scene.playerFighter;
    const b = scene.dummyFighter;
    // A in the bedroom north of the wall at y = 6.5, B straight below it in the living room; the bedroom's door is 3.5 m to the east of the straight line.
    a.placeAt({ x: 9.6, y: 2 });
    b.placeAt({ x: 9.6, y: 10 });
    let metAtS = Infinity;
    let hitThroughWall = false;
    let last = { a: a.combatant.hp, b: b.combatant.hp };
    for (let i = 0; i < 60 * 30; i++) {
      scenes.update(1 / 60);
      const sameRoom = (a.y - 6.5) * (b.y - 6.5) > 0;
      if (sameRoom && metAtS === Infinity) metAtS = i / 60;
      // The wall runs along y = 6.5 from x 8.9 to 12.6; the doorway is x 12.6 to 13.8, so only a pair well clear of it has solid wall between them.
      const clearOfDoor = (x: number) => x < 11.8 || x > 14.6;
      const wallBetween =
        !sameRoom && clearOfDoor(a.x) && clearOfDoor(b.x) && Math.min(Math.abs(a.y - 6.5), Math.abs(b.y - 6.5)) > 0.9;
      // (A slow drain of a fraction of a point a step is the match's own damage over time, not a blow; blows are several points.)
      if (wallBetween && (a.combatant.hp < last.a - 2 || b.combatant.hp < last.b - 2)) {
        hitThroughWall = true;
      }
      last = { a: a.combatant.hp, b: b.combatant.hp };
    }
    expect(hitThroughWall).toBe(false);
    expect(metAtS, 'it goes out by the door and meets its foe').toBeLessThan(12);
    scenes.clear();
  }, 120_000);
});
