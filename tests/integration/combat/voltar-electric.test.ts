import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { SceneManager } from '../../../src/core/scene';
import { ELECTRIC_STUN } from '../../../src/data/combat/electric-stun';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

async function setup() {
  const scene = new FightArenaScene(
    { ...TRAINING_YARD, props: [], interiorWalls: [], playerStart: { x: 13, y: 13 }, dummyStart: { x: 16, y: 13 } },
    new Container(),
    new PlayerIntents(),
    () => ({ width: 1280, height: 720 }),
    false,
    { player: 'voltar', opponent: 'training-dummy' },
  );
  const scenes = new SceneManager();
  await scenes.switchTo(() => scene);
  for (let i = 0; i < 12; i++) scenes.update(1 / 60);
  const hit = (electric: boolean, roll: number) => {
    (scene as unknown as { rng: () => number }).rng = () => roll;
    return (scene as unknown as { applyStrike: (a: unknown, t: unknown, s: unknown) => boolean }).applyStrike(scene.playerFighter, scene.dummyFighter, {
      damage: 20, heavy: false, knockbackMps: 0, dir: { x: 1, y: 0 }, melee: !electric, impact: 'knuckle-light', noFlinch: true, ...(electric ? { electric: true } : {}),
    });
  };
  return { scene, scenes, hit };
}

describe('Voltar electric stun (spec 5.6)', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('only electrical damage builds the stage; one check per hit; no chaining; physical blows add nothing', async () => {
    const { scene, scenes, hit } = await setup();
    const c = scene.playerFighter.combatant;
    const foe = scene.dummyFighter.combatant;
    hit(false, 0.0); // a physical blow: no progress, no roll
    expect(c.electricDamage).toBe(0);
    expect(foe.state).not.toBe('stunned');
    hit(true, 0.049); // stage 1 is 5 %: a roll under it stuns
    expect(c.electricDamage).toBeGreaterThan(0);
    expect(foe.state).toBe('stunned');
    // Chain protection: an immediate second lucky roll does nothing while protected.
    foe.stun(0); // clear the stun
    (foe as unknown as { stunS: number }).stunS = 0;
    expect(foe.electricImmuneS).toBeGreaterThan(0);
    hit(true, 0.0);
    expect(foe.state).not.toBe('stunned');
    // A roll above the chance does not stun after the protection ends.
    foe.electricImmuneS = 0;
    hit(true, 0.9);
    expect(foe.state).not.toBe('stunned');
    expect(ELECTRIC_STUN.chances).toEqual([0.05, 0.1, 0.15, 0.2, 0.25]);
    expect(scene.topHud.left.electric?.stage).toBeGreaterThanOrEqual(1);
    scenes.clear();
  }, 30_000);
});
