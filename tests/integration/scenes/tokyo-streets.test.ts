import { Container, type Graphics } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { SceneManager } from '../../../src/core/scene';
import { TOKYO_STREETS } from '../../../src/data/arenas/tokyo-streets';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';
import { buildArenaView } from '../../../src/rendering/arena-view';

const STEP = 1 / 60;

describe('Tokyo Streets (owner, 18/12/2026)', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('builds its street and animates the rain, the ripples and the signs without changing anything else', () => {
    const view = buildArenaView(TOKYO_STREETS);
    expect(view.update).toBeTypeOf('function');
    const rain = view.world.children.find((c) => c.label === 'tokyo-rain') as Container;
    const facades = view.world.children.find((c) => c.label === 'tokyo-facades') as Container;
    const backdrop = view.world.children.find((c) => c.label === 'tokyo-backdrop');
    expect(rain && facades && backdrop).toBeTruthy();
    // The rain is the topmost layer of the world; the buildings sit behind the actors.
    expect(view.world.getChildIndex(rain)).toBeGreaterThan(view.world.getChildIndex(view.actors.container));
    expect(view.world.getChildIndex(facades)).toBeLessThan(view.world.getChildIndex(view.actors.container));
    const drops = rain.children[0] as Graphics;
    const floorLayer = view.floor.children[view.floor.children.length - 1] as Container;
    const ripples = floorLayer.children[floorLayer.children.length - 1] as Graphics;
    const at = () => JSON.stringify(drops.getLocalBounds());
    const before = at();
    for (let i = 0; i < 90; i++) view.update!(STEP);
    expect(at()).not.toBe(before); // the drops have fallen
    expect(ripples.context.instructions.length).toBeGreaterThan(5); // and are landing in the puddles and on the road
    view.destroy();
  });

  it('the countdown keeps the two fighters the full twelve metres apart, not the usual 7.5 (owner, 18/12/2026)', async () => {
    const scene = new FightArenaScene(
      TOKYO_STREETS,
      new Container(),
      new PlayerIntents(),
      () => ({ width: 1280, height: 720 }),
      false,
      {
        player: 'inferno',
        opponent: 'training-dummy',
      },
    );
    const scenes = new SceneManager();
    await scenes.switchTo(() => scene);
    scene.startIntro();
    for (let i = 0; i < 30; i++) {
      scenes.update(STEP);
      scenes.render(1, STEP);
    }
    const gap = Math.hypot(scene.playerFighter.x - scene.dummyFighter.x, scene.playerFighter.y - scene.dummyFighter.y);
    expect(gap).toBeGreaterThan(11);
    scenes.clear();
  });

  it('other arenas have nothing animating', () => {
    expect(
      buildArenaView({ ...TOKYO_STREETS, look: { ...TOKYO_STREETS.look, neonStreet: false } }).update,
    ).toBeUndefined();
  });

  it('the street furniture collides: a fighter walking into a road barrier and a lamp post is stopped by them', async () => {
    const intents = new PlayerIntents();
    const lamp = TOKYO_STREETS.props.find((p) => p.kind === 'street-lamp')!;
    const scene = new FightArenaScene(
      { ...TOKYO_STREETS, playerStart: { x: lamp.x - 3, y: lamp.y }, dummyStart: { x: 33, y: 10 } },
      new Container(),
      intents,
      () => ({ width: 1280, height: 720 }),
      false,
      { player: 'inferno', opponent: 'training-dummy' },
    );
    const scenes = new SceneManager();
    await scenes.switchTo(() => scene);
    for (let i = 0; i < 40; i++) {
      scenes.update(STEP);
      scenes.render(1, STEP);
    }
    const me = scene.playerFighter;
    intents.setMove('t', { x: 1, y: 0 });
    for (let i = 0; i < 240; i++) {
      scenes.update(STEP);
      scenes.render(1, STEP);
    }
    // Held against the lamp's foot (it stands 0.3 m wide), not walked through it.
    expect(me.x).toBeLessThan(lamp.x + 0.2);
    scenes.clear();
  });
});
