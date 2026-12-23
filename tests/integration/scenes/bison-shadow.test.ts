import { Container, type Graphics } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { SceneManager } from '../../../src/core/scene';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';
import { floorOval } from '../../../src/vfx/bison-vfx';

/** Owner, 23/12/2026: the Ancient Bison's shadow lay far from it, its screen place having been put through the floor's projection a second time. */
const STEP = 1 / 60;

describe("the Ancient Bison's shadow", () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('is an oval centred on the point given, longest along the heading', () => {
    const p = floorOval(7, 3, 0, 1, 2, 1);
    const xs = p.filter((_, i) => i % 2 === 0);
    const ys = p.filter((_, i) => i % 2 === 1);
    expect((Math.min(...xs) + Math.max(...xs)) / 2).toBeCloseTo(7, 6);
    expect((Math.min(...ys) + Math.max(...ys)) / 2).toBeCloseTo(3, 6);
    expect(Math.max(...ys) - Math.min(...ys)).toBeCloseTo(4, 6);
    expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(2, 6);
  });

  it('lies under the bison on the floor layer, in map metres', async () => {
    const scene = new FightArenaScene(
      { ...TRAINING_YARD, props: [] },
      new Container(),
      new PlayerIntents(),
      () => ({ width: 1280, height: 720 }),
      false,
      { player: 'kahrok', opponent: 'training-dummy', fightBack: false },
    );
    const scenes = new SceneManager();
    await scenes.switchTo(() => scene);
    const p = scene.playerFighter;
    p.placeAt({ x: 8, y: 13 });
    scene.dummyFighter.placeAt({ x: 23, y: 13 });
    const abilities = scene.abilities!;
    const world = abilities.world;
    world.release(p.name, p.caster!.def('ult'), { x: 23, y: 13 }, abilities);
    const floor = (scene as unknown as { vfx: { floor: Graphics } }).vfx.floor;
    let checked = 0;
    for (let i = 0; i < 300; i++) {
      scenes.update(STEP);
      scenes.render(1, STEP);
      const bull = world.ink.bulls[0];
      if (!bull || i % 30 !== 0 || bull.shown < 0.5) continue;
      const b = floor.getLocalBounds();
      // Everything on the floor layer is the shadow and what else lies by the bison: all of it is round the bison itself.
      expect(bull.x).toBeGreaterThan(b.minX - 0.5);
      expect(bull.x).toBeLessThan(b.maxX + 0.5);
      expect(bull.y).toBeGreaterThan(b.minY - 0.5);
      expect(bull.y).toBeLessThan(b.maxY + 0.5);
      expect(b.width).toBeLessThan(8);
      expect(b.height).toBeLessThan(8);
      checked++;
    }
    expect(checked).toBeGreaterThan(2);
    scenes.clear();
  }, 60_000);
});
