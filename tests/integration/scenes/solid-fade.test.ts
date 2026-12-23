import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { SceneManager } from '../../../src/core/scene';
import type { ArenaLayout } from '../../../src/data/arenas/arena-layout';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import type { PropPlacement } from '../../../src/data/objects/props';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';
import { BULKY_ALPHA, OCCLUDED_ALPHA } from '../../../src/rendering/occlusion-fader';

/** Owner, 23/12/2026: a fighter behind a car must not look as if they were standing inside it. */
async function fadeBehind(kind: PropPlacement['kind']): Promise<number> {
  const arena: ArenaLayout = { ...TRAINING_YARD, props: [{ kind, x: 16, y: 13 }] };
  const scene = new FightArenaScene(
    arena,
    new Container(),
    new PlayerIntents(),
    () => ({ width: 1280, height: 720 }),
    false,
    { player: 'inferno', opponent: 'training-dummy', fightBack: false },
  );
  const scenes = new SceneManager();
  await scenes.switchTo(() => scene);
  scene.playerFighter.placeAt({ x: 15.6, y: 11.8 });
  for (let i = 0; i < 90; i++) {
    scenes.update(1 / 60);
    scenes.render(1, 1 / 60);
  }
  const node = (scene as unknown as { view: { props: Map<number, Container> } }).view.props.get(0)!;
  const alpha = node.alpha;
  scenes.clear();
  return alpha;
}

describe('see-through objects in front of a fighter', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('a car stays clearly solid; a small tall object still fades right back', async () => {
    expect(await fadeBehind('wrecked-car')).toBeCloseTo(BULKY_ALPHA, 2);
    expect(await fadeBehind('vending-machine')).toBeCloseTo(OCCLUDED_ALPHA, 2);
  }, 30_000);
});
