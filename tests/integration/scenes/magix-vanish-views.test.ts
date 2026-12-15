import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { SceneManager } from '../../../src/core/scene';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

const STEP = 1 / 60;

/**
 * Owner, 15/12/2026: Disappearing Act is shown per viewer. The real opponent online sees nothing of Magix (not even the shimmer from close by), a
 * spectator sees a small ring on the floor and no character, Magix sees himself as he is, and everyone sees him again when it ends.
 */
async function setup(opts: { player: string; opponent: string; online?: boolean; spectate?: boolean; gap?: number }) {
  const scene = new FightArenaScene(
    { ...TRAINING_YARD, playerStart: { x: 13, y: 13 }, dummyStart: { x: 13 + (opts.gap ?? 1), y: 13 } },
    new Container(),
    new PlayerIntents(),
    () => ({ width: 1280, height: 720 }),
    false,
    {
      player: opts.player,
      opponent: opts.opponent,
      fightBack: false,
      ...(opts.spectate ? { match: { spectate: true } } : {}),
    },
  );
  const scenes = new SceneManager();
  await scenes.switchTo(() => scene);
  if (opts.online) (scene as unknown as { onlineClient: boolean }).onlineClient = true;
  const run = (s: number) => {
    for (let i = 0; i < Math.round(s / STEP); i++) {
      scenes.update(STEP);
      scenes.render(1, STEP);
    }
  };
  run(0.3);
  return { scene, scenes, run };
}

function vanish(scene: FightArenaScene, who: 'player' | 'dummy'): void {
  const f = who === 'player' ? scene.playerFighter : scene.dummyFighter;
  f.combatant.stamina = 100;
  (scene as unknown as { abilities: { tryCast(f: unknown, slot: string): unknown } }).abilities.tryCast(f, 'a1');
}

describe('Disappearing Act per viewer', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('a human opponent online sees nothing of him, even standing right beside him, and sees him again afterwards', async () => {
    const { scene, scenes, run } = await setup({ player: 'inferno', opponent: 'magix', online: true, gap: 0.9 });
    vanish(scene, 'dummy');
    run(1);
    const magix = scene.dummyFighter;
    expect(magix.buff?.invisible).toBe(true);
    expect(magix.view?.root.alpha).toBe(0);
    expect(magix.vanishRing === null || magix.vanishRing.visible === false).toBe(true);
    run(5); // it runs out
    expect(magix.buff?.invisible).not.toBe(true);
    expect(magix.view?.root.alpha).toBeGreaterThan(0.95);
    scenes.clear();
  });

  it('Magix sees himself normally on his own screen', async () => {
    const { scene, scenes, run } = await setup({ player: 'magix', opponent: 'inferno', online: true, gap: 6 });
    vanish(scene, 'player');
    run(1);
    expect(scene.playerFighter.buff?.invisible).toBe(true);
    expect(scene.playerFighter.view?.root.alpha).toBeGreaterThan(0.95);
    scenes.clear();
  });

  it('a spectator sees a ring on the floor and no character', async () => {
    const { scene, scenes, run } = await setup({ player: 'inferno', opponent: 'magix', spectate: true, gap: 6 });
    vanish(scene, 'dummy');
    run(0.4); // (the computer plays both sides and soon strikes, which ends it)
    const magix = scene.dummyFighter;
    expect(magix.buff?.invisible).toBe(true);
    expect(magix.view?.root.alpha).toBe(0);
    expect(magix.vanishRing?.visible).toBe(true);
    scenes.clear();
  });

  it('in a fight against the computer it is as before: caught only from very close', async () => {
    const near = await setup({ player: 'inferno', opponent: 'magix', gap: 1 });
    vanish(near.scene, 'dummy');
    near.run(1);
    expect(near.scene.dummyFighter.view?.root.alpha).toBeGreaterThan(0.2);
    near.scenes.clear();
    const far = await setup({ player: 'inferno', opponent: 'magix', gap: 6 });
    vanish(far.scene, 'dummy');
    far.run(1);
    expect(far.scene.dummyFighter.view?.root.alpha).toBeLessThan(0.01);
    far.scenes.clear();
  });
});
