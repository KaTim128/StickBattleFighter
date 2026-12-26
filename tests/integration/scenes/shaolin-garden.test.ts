import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { SceneManager } from '../../../src/core/scene';
import type { ArenaLayout } from '../../../src/data/arenas/arena-layout';
import { BRIDGE, SHAOLIN_GARDEN } from '../../../src/data/arenas/shaolin-garden';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';
import { buildArenaView } from '../../../src/rendering/arena-view';

const STEP = 1 / 60;

async function fight(layout: ArenaLayout, opponent = 'training-dummy', spectate = false) {
  const intents = new PlayerIntents();
  const scene = new FightArenaScene(
    layout,
    new Container(),
    intents,
    () => ({ width: 1280, height: 720 }),
    false,
    spectate
      ? { player: 'inferno', opponent, match: { spectate: true }, difficulty: 'hard' }
      : { player: 'inferno', opponent },
  );
  const scenes = new SceneManager();
  await scenes.switchTo(() => scene);
  const run = (seconds: number, each?: () => void): void => {
    for (let i = 0; i < seconds / STEP; i++) {
      scenes.update(STEP);
      scenes.render(1, STEP);
      each?.();
    }
  };
  return { scene, scenes, intents, run };
}

describe('Shaolin Training Garden in a fight (owner, 26/12/2026)', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('draws its temple and water behind the fighters and only petals and leaves above them', () => {
    const view = buildArenaView(SHAOLIN_GARDEN);
    const order = view.world.children.map((c) => c.label);
    const actors = view.world.getChildIndex(view.actors.container);
    for (const behind of ['shaolin-backdrop', 'shaolin-back'])
      expect(order.indexOf(behind), behind).toBeGreaterThanOrEqual(0);
    for (const behind of ['shaolin-backdrop', 'shaolin-back']) expect(order.indexOf(behind)).toBeLessThan(actors);
    expect(order.indexOf('shaolin-air')).toBeGreaterThan(actors);
    for (let i = 0; i < 90; i++) view.update!(STEP);
    view.destroy();
  });

  it('the countdown sets the two fighters twelve metres apart', async () => {
    const f = await fight(SHAOLIN_GARDEN);
    f.scene.startIntro();
    f.run(0.5);
    const { playerFighter: a, dummyFighter: b } = f.scene;
    expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(11);
    f.scenes.clear();
  });

  it('a fighter can cross the bridge, but walks into the pond nowhere', async () => {
    const mid = (BRIDGE.y0 + BRIDGE.y1) / 2;
    const over = await fight({ ...SHAOLIN_GARDEN, playerStart: { x: 12, y: mid }, dummyStart: { x: 40, y: 22 } });
    over.run(0.6);
    over.intents.setMove('t', { x: -1, y: 0 });
    over.run(4);
    expect(over.scene.playerFighter.x).toBeLessThan(BRIDGE.x0 + 0.6);
    over.scenes.clear();

    const pond = await fight({ ...SHAOLIN_GARDEN, playerStart: { x: 12, y: 16.5 }, dummyStart: { x: 40, y: 22 } });
    pond.run(0.6);
    pond.intents.setMove('t', { x: -1, y: 0 });
    pond.run(3);
    expect(pond.scene.playerFighter.x).toBeGreaterThan(9.7);
    pond.scenes.clear();
  });

  it('two AI fighters started on opposite sides of the water find each other', async () => {
    const f = await fight(
      { ...SHAOLIN_GARDEN, playerStart: { x: 1.3, y: 22.5 }, dummyStart: { x: 14, y: 28 } },
      'kenshiro',
      true,
    );
    let nearest = 99;
    f.run(12, () => {
      const { playerFighter: a, dummyFighter: b } = f.scene;
      nearest = Math.min(nearest, Math.hypot(a.x - b.x, a.y - b.y));
      for (const x of [a, b]) {
        expect(x.x > 0 && x.x < SHAOLIN_GARDEN.widthM).toBe(true);
        expect(x.y > 0 && x.y < SHAOLIN_GARDEN.heightM).toBe(true);
      }
    });
    expect(nearest).toBeLessThan(2.5);
    f.scenes.clear();
  });
});
